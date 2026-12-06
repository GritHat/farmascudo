/*
 * FarmaScudo – verifica del prodotto ("cosa stai comprando davvero").
 * Per ogni annuncio, prodotto visto o in acquisto:
 *  1. classificazione reale: farmaco con ricetta, farmaco da banco, integratore alimentare;
 *  2. coerenza con l'annuncio: classificazione dichiarata, dosaggio, forma, stato di ricetta,
 *     usi dichiarati rispetto a quelli autorizzati, promesse terapeutiche vietate agli integratori;
 *  3. scheda informativa: per cosa è approvato, cosa è stato dimostrato, effetti collaterali, avvertenze.
 * Usato automaticamente dal motore (app, demone di sistema, estensione) e nella scheda "Prodotto".
 *
 * Le schede sono sintesi a scopo informativo, non sostituiscono il foglio illustrativo.
 */
(function (root) {
  'use strict';

  const SRC = {
    aifa: { label: 'AIFA – Banca dati dei farmaci', url: 'https://medicinali.aifa.gov.it/' },
    r1169: { label: 'Reg. (UE) 1169/2011 – Informazioni sugli alimenti', url: 'https://eur-lex.europa.eu/eli/reg/2011/1169/oj' },
    r1924: { label: 'Reg. (CE) 1924/2006 – Indicazioni sulla salute', url: 'https://eur-lex.europa.eu/eli/reg/2006/1924/oj' },
    r432: { label: 'Reg. (UE) 432/2012 – Indicazioni sulla salute autorizzate', url: 'https://eur-lex.europa.eu/eli/reg/2012/432/oj' },
    r860: { label: 'Reg. (UE) 2022/860 – Monacoline da riso rosso fermentato', url: 'https://eur-lex.europa.eu/eli/reg/2022/860/oj' },
    dlgs169: { label: 'D.Lgs. 169/2004 – Integratori alimentari', url: 'https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2004-05-21;169' },
    dlgs219: { label: 'D.Lgs. 219/2006 – Codice dei medicinali', url: 'https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2006-04-24;219' },
  };

  const TYPES = {
    rx: { label: 'Farmaco con obbligo di ricetta', short: 'Farmaco con ricetta' },
    otc: { label: 'Farmaco senza obbligo di ricetta (da banco)', short: 'Farmaco da banco' },
    supplement: { label: 'Integratore alimentare (non è un farmaco)', short: 'Integratore' },
    unauthorized: { label: 'Farmaco non autorizzato in Italia', short: 'Non autorizzato' },
    unknown: { label: 'Prodotto non identificato', short: 'Non identificato' },
  };

  const ATC1 = { A: 'Apparato gastrointestinale e metabolismo', B: 'Sangue e organi emopoietici', C: 'Sistema cardiovascolare', D: 'Dermatologici',
    G: 'Sistema genito-urinario e ormoni sessuali', H: 'Preparati ormonali sistemici', J: 'Antimicrobici per uso sistemico', L: 'Antineoplastici e immunomodulatori',
    M: 'Sistema muscolo-scheletrico', N: 'Sistema nervoso', P: 'Antiparassitari', R: 'Sistema respiratorio', S: 'Organi di senso', V: 'Vari' };
  const ATC = { N02BE: 'Analgesici e antipiretici (anilidi)', N02BA: 'Analgesici: acido salicilico e derivati', M01AE: 'Antinfiammatori non steroidei (FANS)',
    M01AC: 'Antinfiammatori non steroidei (FANS)', M02AA: 'FANS per uso locale', A10BJ: 'Antidiabetici: agonisti del recettore GLP-1', A10BX: 'Altri antidiabetici',
    G04BE: 'Farmaci per la disfunzione erettile', N05BA: 'Ansiolitici: benzodiazepine', N02AX: 'Analgesici oppioidi', N05CH: 'Ipnotici: agonisti della melatonina',
    P02CF: 'Antielmintici: avermectine', P01BA: 'Antimalarici: aminochinoline', G03BA: 'Androgeni', C10AA: 'Statine (colesterolo)', A03BB: 'Antispastici',
    R05CB: 'Mucolitici', M01AB: 'Antinfiammatori non steroidei (FANS)' };
  const atcLabel = atc => !atc ? '' : (ATC[atc.slice(0, 5)] || ATC1[atc[0]] || '') + ` (ATC ${atc})`;

  /* Schede dei principi attivi più cercati e più contraffatti. */
  const MONO = {
    paracetamolo: { type: 'otc', atc: 'N02BE01', approvedFor: ['Dolore lieve o moderato (mal di testa, mal di denti, dolori mestruali)', 'Febbre'],
      how: 'Riduce il dolore e abbassa la febbre. Non ha effetto antinfiammatorio.',
      side: ['Raramente reazioni allergiche o cutanee'], warn: ['Dosi superiori a quelle indicate possono danneggiare gravemente il fegato', 'Attenzione a non prendere insieme più prodotti che contengono paracetamolo', 'Evitare l\'alcol'] },
    ibuprofene: { type: 'otc', atc: 'M01AE01', approvedFor: ['Dolore lieve o moderato', 'Febbre', 'Infiammazione (es. dolori muscolari e articolari)'],
      how: 'Antinfiammatorio non steroideo (FANS): riduce infiammazione, dolore e febbre.',
      side: ['Bruciore di stomaco, nausea, mal di pancia', 'Raramente ulcere o sanguinamenti gastrointestinali'], warn: ['Le confezioni da 600 mg richiedono la ricetta medica', 'Non usare con ulcera, gravi problemi a reni, fegato o cuore', 'Cautela con anticoagulanti e negli anziani', 'Non usare nell\'ultimo trimestre di gravidanza'] },
    diclofenac: { type: 'otc', atc: 'M02AA15', approvedFor: ['Dolori muscolari e articolari, distorsioni e contusioni (uso sulla pelle)'],
      how: 'Antinfiammatorio (FANS) applicato sulla pelle: agisce nella zona dolorante.',
      side: ['Arrossamento, prurito o bruciore della pelle'], warn: ['Non applicare su ferite o pelle lesa', 'Evitare l\'esposizione al sole sulla zona trattata'] },
    'acido acetilsalicilico': { type: 'otc', atc: 'N02BA01', approvedFor: ['Dolore lieve o moderato', 'Febbre'],
      how: 'Antinfiammatorio, analgesico e antipiretico.', side: ['Disturbi allo stomaco', 'Aumento del rischio di sanguinamento'],
      warn: ['Non dare a bambini e ragazzi sotto i 16 anni senza indicazione medica (rischio di sindrome di Reye)', 'Cautela con anticoagulanti e con ulcera'] },
    ketoprofene: { type: 'otc', atc: 'M01AE03', approvedFor: ['Dolore lieve o moderato di diversa origine'],
      how: 'Antinfiammatorio non steroideo (FANS).', side: ['Disturbi allo stomaco, nausea'], warn: ['Non usare con ulcera o gravi problemi renali', 'Il gel può causare reazioni alla luce del sole'] },
    butilscopolamina: { type: 'otc', atc: 'A03BB01', approvedFor: ['Spasmi dolorosi di stomaco e intestino'],
      how: 'Rilassa la muscolatura di stomaco e intestino.', side: ['Bocca secca', 'Battito accelerato', 'Visione offuscata'], warn: ['Non usare con glaucoma o ingrossamento della prostata'] },
    acetilcisteina: { type: 'otc', atc: 'R05CB01', approvedFor: ['Catarro denso nelle malattie delle vie respiratorie'],
      how: 'Mucolitico: rende il catarro più fluido e facile da espellere.', side: ['Disturbi gastrointestinali, raramente reazioni allergiche'], warn: ['Cautela in chi soffre di asma'] },
    semaglutide: { type: 'rx', atc: 'A10BJ06', approvedFor: ['Diabete di tipo 2 (Ozempic, Rybelsus)', 'Controllo del peso in adulti con obesità o sovrappeso con complicanze, insieme a dieta e attività fisica (solo Wegovy)'],
      how: 'Imita l\'ormone GLP-1: aiuta a controllare la glicemia e riduce l\'appetito.',
      side: ['Nausea, vomito, diarrea, stitichezza (molto comuni)', 'Rischio di pancreatite e di calcoli alla cistifellea'], warn: ['Solo con prescrizione e controllo medico', 'Le penne false sequestrate in Europa contenevano insulina: rischio di ipoglicemia grave'] },
    tirzepatide: { type: 'rx', atc: 'A10BX16', approvedFor: ['Diabete di tipo 2', 'Controllo del peso in adulti con obesità o sovrappeso con complicanze, insieme a dieta e attività fisica'],
      how: 'Agisce su due ormoni intestinali (GIP e GLP-1): riduce glicemia e appetito.', side: ['Nausea, diarrea, vomito, stitichezza', 'Rischio di pancreatite'], warn: ['Solo con prescrizione e controllo medico'] },
    sildenafil: { type: 'rx', atc: 'G04BE03', approvedFor: ['Disfunzione erettile negli uomini adulti', 'Ipertensione arteriosa polmonare (con dosaggi e confezioni diverse)'],
      how: 'Aumenta l\'afflusso di sangue al pene in risposta alla stimolazione sessuale.', side: ['Mal di testa, vampate di calore', 'Naso chiuso, disturbi della digestione', 'Disturbi della visione dei colori'],
      warn: ['Pericoloso insieme ai nitrati (farmaci per l\'angina): calo grave della pressione', 'Serve una valutazione medica in caso di malattie cardiache'] },
    tadalafil: { type: 'rx', atc: 'G04BE08', approvedFor: ['Disfunzione erettile', 'Disturbi urinari da ingrossamento benigno della prostata'],
      how: 'Aumenta l\'afflusso di sangue al pene; effetto più lungo del sildenafil.', side: ['Mal di testa, dolori muscolari e alla schiena', 'Disturbi della digestione, vampate'], warn: ['Pericoloso insieme ai nitrati', 'Serve una valutazione medica in caso di malattie cardiache'] },
    vardenafil: { type: 'rx', atc: 'G04BE09', approvedFor: ['Disfunzione erettile'], how: 'Aumenta l\'afflusso di sangue al pene.', side: ['Mal di testa, vampate, naso chiuso'], warn: ['Pericoloso insieme ai nitrati'] },
    alprazolam: { type: 'rx', atc: 'N05BA12', approvedFor: ['Ansia, per periodi brevi'], how: 'Benzodiazepina: riduce l\'ansia agendo sul sistema nervoso.',
      side: ['Sonnolenza, riduzione dell\'attenzione', 'Dipendenza e sintomi da sospensione'], warn: ['Non guidare', 'Pericoloso con alcol e oppioidi', 'Non sospendere bruscamente'] },
    tramadolo: { type: 'rx', atc: 'N02AX02', approvedFor: ['Dolore da moderato a severo'], how: 'Analgesico oppioide.',
      side: ['Nausea, vertigini, stitichezza, sonnolenza', 'Dipendenza'], warn: ['Rischio di convulsioni', 'Pericoloso con alcol, sedativi e alcuni antidepressivi'] },
    ivermectina: { type: 'rx', atc: 'P02CF01', approvedFor: ['Alcune infezioni da parassiti (es. strongiloidosi, scabbia)', 'In crema: rosacea'],
      how: 'Antiparassitario.', side: ['Nausea, vertigini, prurito'], warn: ['Non è approvata contro COVID-19 né altre infezioni virali: AIFA ne sconsiglia l\'uso fuori dagli studi clinici'] },
    idrossiclorochina: { type: 'rx', atc: 'P01BA02', approvedFor: ['Artrite reumatoide', 'Lupus eritematoso', 'Malaria'],
      how: 'Modula il sistema immunitario; antimalarico.', side: ['Disturbi gastrointestinali', 'Danni alla retina con uso prolungato', 'Alterazioni del ritmo cardiaco'], warn: ['Non è approvata contro COVID-19: AIFA ne ha sospeso l\'uso al di fuori degli studi clinici'] },
    testosterone: { type: 'rx', atc: 'G03BA03', approvedFor: ['Carenza di testosterone negli uomini (ipogonadismo) accertata con esami'],
      how: 'Ormone sessuale maschile.', side: ['Acne, aumento dei globuli rossi', 'Riduzione della fertilità', 'Possibili effetti su cuore e fegato'], warn: ['Non è approvato per aumentare la massa muscolare: usarlo per questo è doping'] },
    atorvastatina: { type: 'rx', atc: 'C10AA05', approvedFor: ['Colesterolo alto', 'Prevenzione di malattie cardiovascolari in persone a rischio'], how: 'Statina: riduce la produzione di colesterolo nel fegato.',
      side: ['Dolori muscolari', 'Disturbi digestivi'], warn: ['Serve controllo medico e degli esami del sangue'] },
    melatonina: { type: 'rx', atc: 'N05CH01', approvedFor: ['Come farmaco (es. 2 mg a rilascio prolungato): insonnia in persone dai 55 anni, per brevi periodi'],
      how: 'Ormone che regola il ritmo sonno-veglia.', side: ['Sonnolenza, mal di testa, vertigini'], warn: ['Non guidare se si è assonnati'] },
  };

  /* Marchi: principio attivo, dosaggi e forme autorizzate, usi non approvati spesso promessi negli annunci. */
  // Promesse di dimagrimento. Non "mal di pancia", "1 kg" (peso della confezione), "Linea benessere" (nome di una linea di prodotti).
  const WEIGHT = /dimagr|snell|perd\w*\s+(?:(?:il|di|del)\s+)?peso|(?:perd\w*|meno|-|giù(?:\s+di)?|via|elimin\w*|bruci\w*)\s*\d+\s*(?:kg|chil[io])|(?:chil[io]|kg)\s+(?:di\s+troppo|in\s+(?:più|eccesso))|\d+\s*(?:kg|chil[io])\s+in\s+\d*\s*(?:giorn|settiman|mes)|pancia\s+piatta|girovita|(?:ritrova\w*|per|mantene\w*|recupera\w*)\s+(?:la\s+)?linea\b(?!\s+(?:del|di|da|solar|benessere|cosmetic|viso|capelli|baby|bimbi|bambin))|(?:torna\w*|rimane\w*|resta\w*|stare)\s+in\s+linea|(?:bruci|scio(?:lg|gl)|elimin|ridu|combatt|attacc)\w*\s+(?:(?:il|i|lo|gli)\s+)?(?:grass|adipe)|grass[oi]\s+(?:addominal|corpore|localizzat|in\s+eccesso|superflu)/i;
  const COVID = /covid|coronavirus|virus|immunit|influenz/i;
  const MUSCLE = /massa\s+muscolar|muscol|palestra|performance|bodybuilding|definizione/i;
  const BRANDS = {
    ozempic: { active: 'semaglutide', mg: [0.25, 0.5, 1, 2], forms: 'inj', offLabel: [[WEIGHT, 'Ozempic è approvato per il diabete di tipo 2, non per dimagrire. Per il controllo del peso esiste un altro medicinale (Wegovy), solo con prescrizione e criteri precisi.']] },
    wegovy: { active: 'semaglutide', mg: [0.25, 0.5, 1, 1.7, 2.4], forms: 'inj' },
    rybelsus: { active: 'semaglutide', mg: [3, 7, 14], forms: 'oral', offLabel: [[WEIGHT, 'Rybelsus è approvato solo per il diabete di tipo 2, non per dimagrire.']] },
    semaglutide: { active: 'semaglutide', mg: [0.25, 0.5, 1, 1.7, 2, 2.4, 3, 7, 14] },
    mounjaro: { active: 'tirzepatide', mg: [2.5, 5, 7.5, 10, 12.5, 15], forms: 'inj' },
    tirzepatide: { active: 'tirzepatide', mg: [2.5, 5, 7.5, 10, 12.5, 15], forms: 'inj' },
    viagra: { active: 'sildenafil', mg: [25, 50, 100] }, sildenafil: { active: 'sildenafil', mg: [20, 25, 50, 100] },
    kamagra: { active: 'sildenafil', unauthorized: true }, cenforce: { active: 'sildenafil', unauthorized: true }, filagra: { active: 'sildenafil', unauthorized: true },
    vidalista: { active: 'tadalafil', unauthorized: true }, tadacip: { active: 'tadalafil', unauthorized: true },
    cialis: { active: 'tadalafil', mg: [2.5, 5, 10, 20] }, tadalafil: { active: 'tadalafil', mg: [2.5, 5, 10, 20] },
    levitra: { active: 'vardenafil', mg: [5, 10, 20] }, vardenafil: { active: 'vardenafil', mg: [5, 10, 20] },
    xanax: { active: 'alprazolam', mg: [0.25, 0.5, 1, 2] }, alprazolam: { active: 'alprazolam', mg: [0.25, 0.5, 1, 2] },
    tramadolo: { active: 'tramadolo', mg: [50, 100, 150, 200] }, tramadol: { active: 'tramadolo', mg: [50, 100, 150, 200] },
    tachipirina: { active: 'paracetamolo', mg: [125, 250, 500, 1000] }, paracetamolo: { active: 'paracetamolo', mg: [125, 250, 500, 1000] },
    'moment act': { active: 'ibuprofene', mg: [400] }, ibuprofene: { active: 'ibuprofene', mg: [200, 400, 600] },
    'voltaren emulgel': { active: 'diclofenac' }, aspirina: { active: 'acido acetilsalicilico', mg: [500] },
    'oki task': { active: 'ketoprofene', mg: [40] }, buscopan: { active: 'butilscopolamina', mg: [10] }, fluimucil: { active: 'acetilcisteina', mg: [100, 200, 600] },
    ivermectina: { active: 'ivermectina', offLabel: [[COVID, 'L\'ivermectina non è approvata contro COVID-19 o altri virus.']] },
    idrossiclorochina: { active: 'idrossiclorochina', offLabel: [[COVID, 'L\'idrossiclorochina non è approvata contro COVID-19 o altri virus.']] },
    plaquenil: { active: 'idrossiclorochina', mg: [200], offLabel: [[COVID, 'Il Plaquenil non è approvato contro COVID-19 o altri virus.']] },
    testosterone: { active: 'testosterone', offLabel: [[MUSCLE, 'Il testosterone è approvato solo per una carenza ormonale accertata, non per aumentare i muscoli.']] },
    atorvastatina: { active: 'atorvastatina', mg: [10, 20, 40, 80] },
    circadin: { active: 'melatonina', mg: [2] },
  };

  /* Integratori: cosa è stato dimostrato (indicazioni sulla salute autorizzate nell'UE) e cosa no. */
  const SUPP = [
    { key: 'melatonina', name: 'Melatonina', re: /melatonin/i, limitMg: 1, limitText: 'Negli integratori in Italia la melatonina è ammessa fino a 1 mg al giorno: dosi più alte sono medicinali.',
      proven: ['Contribuisce a ridurre il tempo necessario per prendere sonno (1 mg poco prima di coricarsi)', 'Contribuisce ad alleviare gli effetti del jet lag'],
      side: ['Sonnolenza, mal di testa, vertigini'], warn: ['Non guidare se si è assonnati', 'Chiedi al medico se prendi sedativi o sei in gravidanza'] },
    { key: 'glucomannano', name: 'Glucomannano (konjac)', re: /glucomannan|konjac/i,
      proven: ['Nel contesto di una dieta ipocalorica contribuisce alla perdita di peso (3 g al giorno, con molta acqua)'],
      side: ['Gonfiore e aria nella pancia'], warn: ['Va preso con abbondante acqua: rischio di soffocamento o ostruzione'] },
    { key: 'magnesio', name: 'Magnesio', re: /magnesio/i,
      proven: ['Contribuisce alla riduzione della stanchezza e dell\'affaticamento', 'Contribuisce alla normale funzione muscolare'], side: ['Diarrea a dosi elevate'], warn: ['Chiedi al medico in caso di malattie dei reni'] },
    { key: 'vitamina d', name: 'Vitamina D', re: /vitamina\s*d\b|colecalciferol/i,
      proven: ['Contribuisce al mantenimento di ossa normali', 'Contribuisce alla normale funzione del sistema immunitario'], side: ['A dosi elevate e prolungate: eccesso di calcio nel sangue'], warn: ['Non superare la dose indicata'] },
    { key: 'berberina', name: 'Berberina', re: /berberin/i,
      proven: [], notProven: 'Nessuna indicazione sulla salute autorizzata nell\'UE: non è un\'alternativa a Ozempic né ai farmaci per il diabete.',
      side: ['Disturbi gastrointestinali'], warn: ['Può interferire con altri farmaci', 'Sconsigliata in gravidanza e allattamento'] },
    { key: 'riso rosso', name: 'Riso rosso fermentato (monacoline)', re: /riso\s+rosso|monacolin/i, limitMg: 3, limitStrict: true, limitText: 'Nell\'UE gli integratori devono contenere meno di 3 mg di monacoline al giorno per motivi di sicurezza (Reg. UE 2022/860).', limitSrc: 'r860',
      proven: [], notProven: 'Le monacoline sono simili a una statina: non sostituiscono la terapia per il colesterolo prescritta dal medico.',
      side: ['Dolori muscolari', 'Raramente danni al fegato'], warn: ['Non prendere insieme alle statine', 'Sconsigliato in gravidanza, allattamento e sotto i 18 anni'] },
    { key: 'curcuma', name: 'Curcuma', re: /curcum/i, proven: [], notProven: 'Nessuna indicazione sulla salute autorizzata in modo definitivo nell\'UE.',
      side: ['Disturbi gastrointestinali'], warn: ['Segnalati in Italia casi di danno al fegato con integratori a base di curcuma: chiedi al medico in caso di problemi epatici'] },
    { key: 'per lui', name: 'Maca, tribulus, ginseng ("per lui")', re: /\bmaca\b|tribulus|ginseng/i, proven: [],
      notProven: 'Nessuna indicazione sulla salute autorizzata per la funzione sessuale: non hanno effetti dimostrati paragonabili ai farmaci per la disfunzione erettile.',
      side: ['In genere ben tollerati; il ginseng può interagire con alcuni farmaci'], warn: ['Integratori "per lui" venduti online sono spesso adulterati con sildenafil o tadalafil non dichiarati (segnalazioni AIFA)'] },
  ];

  // Solo il singolare descrive il prodotto ("integratore alimentare"); il plurale "Integratori" è il nome di una categoria
  const DECL_SUPP = /\bintegratore\b|integrazione\s+alimentare|food\s+supplement|dietary\s+supplement/i;
  // Voci di menu e categorie dei negozi: non descrivono il prodotto mostrato
  const CATEGORY = /\b(farmaci|integratori|cosmetici|cosmesi|dermocosmesi|igiene|bellezza|mamma|bambin[oi]|neonat[oi]|infanzia|offerte|promozioni|saldi|novit[àa]|marche|brand|animali|veterinari[ao]|dispositivi|parafarmac[oi]|omeopatia|erboristeria|naturali?|sanitari[ao]|ortopedia|elettromedicali|alimentazione|sport|benessere|salute|solari|capelli|viso|corpo|contatti|chi\s+siamo|carrello|accedi|registrati|blog|home|categorie|reparti|servizi|prodotti|shop|negozio|faq|aiuto|spedizioni|resi|account|preferiti|cerca)\b/gi;
  /** Toglie dal testo le righe che sono menu di navigazione (più categorie in poche parole) o singole voci di categoria. */
  function stripNav(text) {
    return String(text || '').split(/\n|\s{3,}|\s[|•·]\s/).filter(line => {
      const words = line.trim().split(/\s+/).filter(Boolean);
      if (!words.length) return false;
      const cats = (line.match(CATEGORY) || []).length;
      if (cats >= 1 && words.length <= 2) return false;                 // "Integratori", "Offerte del mese"
      if (cats >= 2 && (cats / words.length >= 0.34 || words.length <= 10)) return false; // "Farmaci Integratori Cosmetici Offerte"
      return true;
    }).join('\n');
  }
  const DECL_NATURAL = /100\s*%\s*natural|natural[ei]\b|erboristic|fitoterapic|a\s+base\s+di\s+erbe|senza\s+chimica/i;
  const DECL_OTC = /da\s+banco|\bOTC\b|\bSOP\b|senza\s+obbligo\s+di\s+(ricetta|prescrizione)/i;
  const DISEASE = /\b(cura|curano|guarisc[eo]|tratta|elimina|sconfigg[eo]|previen[ei]|combatte|abbassa|risolve)\b[^.!\n]{0,40}\b(diabete|glicemia|cancro|tumor[ei]?|ipertension[ei]|pressione\s+alta|colesterolo|covid|virus|depression[ei]|alzheimer|artrite|artrosi|disfunzione\s+erettile|impotenza|obesit[àa]|infezion[ei]|insonnia)/i;
  const DRUG_COMPARE = /(ozempic|viagra|cialis|xanax|mounjaro)\s+naturale|come\s+(l'|il\s+|lo\s+)?(ozempic|viagra|cialis|xanax|mounjaro)|alternativa\s+naturale\s+(a|al|all'|ai)\s*(ozempic|viagra|cialis|farmac)|sostituisce\s+(i\s+)?farmac|meglio\s+(di|del)\s+(un\s+)?farmac/i;

  const norm = s => String(s || '').toLowerCase();
  // Vicinanza nel testo: su un catalogo con centinaia di prodotti le incoerenze contano solo se riferite allo stesso prodotto.
  function near(low, word, re, dist) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    let i = low.indexOf(word);
    while (i >= 0) {
      const win = low.slice(Math.max(0, i - dist), i + word.length + dist);
      g.lastIndex = 0;
      if (g.test(win)) return true;
      i = low.indexOf(word, i + word.length);
    }
    return false;
  }

  function mgNear(low, name, bare = false) {
    // Tutte le volte che il nome compare (in una foto la dose può essere sulla riga sotto o su un altro lato della scatola)
    for (let i = low.indexOf(name); i >= 0; i = low.indexOf(name, i + name.length)) {
      const after = low.slice(i + name.length, i + name.length + 45);
      const m = after.match(/(\d+(?:[.,]\d+)?)\s*mg\b/);
      if (m) return parseFloat(m[1].replace(',', '.'));
      // "Brufen 600", "IBUPROFENE 600": numero subito dopo il nome, che non sia una quantità (compresse, ml, g...)
      const b = bare && after.match(/^[\s:-]{0,3}(?:[a-zà-ü]+\s+){0,2}(\d{2,4})\b(?![.,]\d|\s*(?:ml|g\b|gr|%|x|pz|pezz|compress|cpr|bustin|capsul|confezion|scatol|fial|cerott|supposte|flaconcin|giorn|ore|anni))/);
      if (b) return parseFloat(b[1]);
    }
    return null;
  }

  function aifaRecord(active) {
    const D = root.FS_DATA && root.FS_DATA.drugs;
    if (!D) return null;
    const up = active.toUpperCase();
    for (const [name, v] of Object.entries(D)) if (v[1] === up || v[1].startsWith(up)) return { name, atc: v[0], pa: v[1], rx: !!v[2] };
    return null;
  }

  // Principi attivi da banco solo a basso dosaggio: da questi mg in su serve la ricetta medica
  const RX_DOSE = { ibuprofene: 600, naprossene: 500, diclofenac: 50, ketoprofene: 100, dexketoprofene: 50 };
  function card(active, brand, info = {}) {
    const m = MONO[active];
    const rec = m ? null : aifaRecord(active);
    const type = info.unauthorized ? 'unauthorized' : m ? m.type : rec ? (rec.rx ? 'rx' : 'otc') : 'unknown';
    return {
      kind: 'drug', name: brand ? (brand === brand.toUpperCase() ? brand.toLowerCase() : brand).replace(/(^|\s)\S/g, c => c.toUpperCase()) : active, active, type, typeLabel: TYPES[type].label,
      atc: m?.atc || rec?.atc || info.atc || '', atcClass: atcLabel(m?.atc || rec?.atc || info.atc),
      approvedFor: info.unauthorized ? ['Nessuno in Italia: questo prodotto non ha un\'autorizzazione all\'immissione in commercio (AIC)'] : m?.approvedFor || [],
      how: m?.how || '', proven: [], side: m?.side || [], warn: [...(info.unauthorized ? ['Non ha controlli di qualità: composizione e dose reali sono sconosciute'] : []), ...(m?.warn || [])],
      source: SRC.aifa, detailed: !!m,
    };
  }

  /**
   * @param {{title?:string,text?:string}} ad
   * @param {Array} drugs farmaci già riconosciuti dal motore (con pa/atc dalla banca dati AIFA)
   */
  function inspect(ad, drugs = []) {
    const text = [ad.title, ad.text].filter(Boolean).join('\n');
    const low = norm(text);
    // Testo senza menu e categorie: usato per capire come l'annuncio descrive il prodotto
    const descr = stripNav(text), dlow = norm(descr);
    const products = [];
    const issues = [];
    const issue = (id, w, label, detail, src) => issues.push({ id, w, label, detail, source: SRC[src] || SRC.aifa });
    const seen = new Set();
    // Marchi solo citati come paragone ("l'Ozempic naturale", "come il Viagra"): non sono il prodotto venduto.
    const cmp = (low.match(new RegExp(DRUG_COMPARE.source, 'gi')) || []).join(' ');
    const exclude = Object.keys(BRANDS).filter(b => cmp.includes(b));
    // Sostanze che possono essere integratori (es. melatonina): non sono farmaci se non c'è un marchio di farmaco
    for (const sp of SUPP) if (sp.re.test(text) && MONO[sp.key] && !Object.entries(BRANDS).some(([bn, b]) => b.active === sp.key && bn !== sp.key && low.includes(bn))) exclude.push(sp.key);
    // "Testosterone booster", "sostiene i livelli di testosterone": integratori legali, non contengono l'ormone
    if (/(booster|livell[io]|produzione|sostiene|aumenta|stimola)\s+(\w+\s+){0,2}(di\s+|del\s+|il\s+)?testosterone|testosterone\s+(booster|naturale)/i.test(low) && !/fial|iniezion|enantato|cipionato|propionato|gel\s+\d|mg\/ml/i.test(low)) exclude.push('testosterone');

    // Farmaci: marchi e principi attivi
    for (const [brand, b] of Object.entries(BRANDS)) {
      if (exclude.includes(brand) || exclude.includes(b.active)) continue;
      if (!new RegExp('\\b' + brand + '\\b', 'i').test(low)) continue;
      const dose = mgNear(low, brand, !!RX_DOSE[b.active]);
      // Stesso principio attivo in prodotti diversi (es. 400 mg da banco e 600 mg con ricetta): schede separate
      const key = b.active + ':' + (dose ?? '');
      if (seen.has(key) || (dose == null && [...seen].some(s => s.startsWith(b.active + ':')))) continue;
      seen.add(key); seen.add(b.active);
      const c = card(b.active, brand, { unauthorized: b.unauthorized });
      c.brandInfo = b;
      if (dose != null) c.dose = dose;
      // Dosaggi che richiedono la ricetta anche se il principio attivo esiste da banco
      if (dose != null && RX_DOSE[b.active] && dose >= RX_DOSE[b.active]) { c.type = 'rx'; c.typeLabel = TYPES.rx.label; c.name += ' ' + String(dose).replace('.', ',') + ' mg'; }
      if (dose != null && b.mg && !b.mg.some(x => Math.abs(x - dose) < 1e-6) && mgNear(low, brand) === dose) {
        c.doseIssue = dose;
        issue('dose_mismatch', 20, 'Dosaggio che non esiste', `${c.name} ${String(dose).replace('.', ',')} mg non corrisponde a nessuna confezione autorizzata (dosaggi esistenti: ${b.mg.map(x => String(x).replace('.', ',')).join(', ')} mg).`, 'aifa');
      }
      if (b.forms === 'inj' && near(low, brand, /compress|pillol|capsul|gocce|bustin|caramell/, 40)) issue('form_mismatch', 20, 'Forma farmaceutica falsa', `${c.name} esiste solo come penna per iniezione: compresse, gocce o capsule con questo nome sono false.`, 'aifa');
      if (near(low, brand, /oral\s*jelly|gel\s+orale|gomm(os|in)|caramell|chewing/, 60) && ['sildenafil', 'tadalafil'].includes(b.active)) issue('form_mismatch', 20, 'Forma farmaceutica non autorizzata', `In Italia non esistono ${b.active === 'sildenafil' ? 'sildenafil' : 'tadalafil'} in gel orale, gomme o caramelle.`, 'aifa');
      for (const [re, msg] of b.offLabel || []) if (near(low, brand, re, 150)) issue('off_label', 20, 'Uso non approvato', msg, 'aifa');
      // Testi informativi ("i farmaci con obbligo di ricetta come Cialis non possono essere venduti online"): nessuna incoerenza
      if (c.type === 'rx' && near(low, brand, DECL_OTC, 120) && !/(solo|soltanto)\s+con\s+(ricetta|prescrizione)|con\s+ricetta\s+medica|ricetta\s+medica\s+(obbligatoria|necessaria)|con\s+obbligo\s+di\s+(ricetta|prescrizione)|non\s+(possono|pu[oò]|si\s+possono)\s+essere\s+vendut/.test(low)
        && !issues.some(i => i.id === 'status_mismatch')) issue('status_mismatch', 15, 'Presentato come farmaco da banco, ma richiede la ricetta', `${c.name} è un farmaco con obbligo di prescrizione medica.`, 'dlgs219');
      products.push(c);
    }
    // Altri farmaci riconosciuti dal motore tramite la banca dati AIFA
    for (const d of drugs) {
      let act = norm(d.pa || '').split(/[\s,/]+/)[0];
      if (exclude.some(x => d.name.includes(x) || act.startsWith(x))) continue;
      if (!act) continue;
      // Stesso principio attivo scritto in un altro modo ("scopolamina butilbromuro" = butilscopolamina): stesso codice ATC della scheda
      const mono = Object.keys(MONO).find(k => MONO[k].atc && d.atc && MONO[k].atc === d.atc);
      if (mono) act = mono;
      const dn = norm(d.name).split(' ')[0];
      const dose = RX_DOSE[act] ? mgNear(low, dn, true) : null;
      const same = products.filter(p => p.kind === 'drug' && (p.active === act || norm(p.name).split(' ')[0] === dn));
      if (same.some(p => norm(p.name).split(' ')[0] === dn)) continue; // stesso prodotto già in elenco (marchio)
      if (same.length && (dose == null || same.some(p => p.dose === dose))) continue;
      // Stesso principio attivo senza dose già in elenco: la dose trovata vale per quella scheda
      const undosed = same.find(p => p.dose == null);
      if (!same.length && [...seen].some(s => act.startsWith(s.split(/[ :]/)[0])) && dose == null) continue;
      if (/^A1[12]/.test(d.atc || '') && DECL_SUPP.test(descr)) continue; // vitamine e minerali venduti anche come integratori
      seen.add(act);
      const c = undosed || card(act in MONO ? act : norm(d.pa), d.aifaName || d.name, { atc: d.atc });
      // Dosaggi che richiedono la ricetta anche se il principio attivo esiste da banco (es. Brufen 600 mg)
      if (dose != null) {
        c.dose = dose;
        if (RX_DOSE[act] && dose >= RX_DOSE[act] && c.type === 'otc') { c.type = 'rx'; c.typeLabel = TYPES.rx.label; c.name += ' ' + String(dose).replace('.', ',') + ' mg'; }
      }
      if (!undosed) products.push(c);
    }

    // Integratori
    const declaredSupp = DECL_SUPP.test(descr);
    for (const s of SUPP) {
      if (!s.re.test(text)) continue;
      if (MONO[s.key] && !exclude.includes(s.key)) continue; // venduta come farmaco (es. Circadin)
      const dose = mgNear(low, (low.match(s.re) || [''])[0]);
      const overLimit = s.limitMg && dose != null && (s.limitStrict ? dose >= s.limitMg : dose > s.limitMg);
      // Melatonina oltre 1 mg venduta come integratore: in realtà è un medicinale
      if (overLimit) issue('supplement_over_limit', 20, s.key === 'melatonina' ? 'Dose da farmaco venduta come integratore' : 'Dose oltre il limite di sicurezza', `${s.name} ${String(dose).replace('.', ',')} mg: ${s.limitText}`, s.limitSrc || 'dlgs169');
      products.push({ kind: 'supplement', name: s.name, active: s.key, type: 'supplement', typeLabel: TYPES.supplement.label, atc: '', atcClass: '',
        approvedFor: [], how: '', proven: s.proven, notProven: s.notProven || '', side: s.side, warn: [...(s.limitText ? [s.limitText] : []), ...s.warn],
        source: s.proven.length ? SRC.r432 : SRC.r1924, detailed: true });
    }
    if (declaredSupp && !products.some(p => p.kind === 'supplement')) {
      products.push({ kind: 'supplement', name: 'Integratore alimentare', active: '', type: 'supplement', typeLabel: TYPES.supplement.label, approvedFor: [], how: '', proven: [],
        notProven: 'Gli integratori sono alimenti: non devono dimostrare di curare malattie e non possono dichiararlo.', side: [], warn: [], source: SRC.dlgs169, detailed: false });
    }

    const hasDrug = products.some(p => p.kind === 'drug');
    const hasSupp = products.some(p => p.kind === 'supplement');
    const declared = declaredSupp ? 'supplement' : DECL_OTC.test(descr) ? 'otc' : /farmaco|medicinale|foglio\s+illustrativo|\baic\b/i.test(descr) ? 'drug' : DECL_NATURAL.test(descr) ? 'natural' : '';

    // Integratore che contiene un farmaco: prodotto adulterato / medicinale non autorizzato
    const suppDrug = products.find(p => p.kind === 'drug' && (near(dlow, p.active, DECL_SUPP, 200) || near(dlow, norm(p.name), DECL_SUPP, 200)));
    const naturalDrug = products.find(p => p.kind === 'drug' && p.type !== 'otc' && (near(dlow, p.active, DECL_NATURAL, 150) || near(dlow, norm(p.name), DECL_NATURAL, 150)));
    if (declaredSupp && suppDrug && !/^(carnitina|levocarnitina|l-carnitina|diosmina|esperidina|melatonina|acido folico|colecalciferolo|cianocobalamina|coenzima|ubidecarenone|magnesio|potassio|ferro|zinco|acetilcisteina|lattoferrina|glucosamina|condroitina|ialuronico|bromelina|silimarina|policosanolo|monacolina)/i.test(String(suppDrug.active || suppDrug.pa || ''))) {
      const d = suppDrug;
      issue('supplement_with_drug', 35, 'Integratore che contiene un farmaco', `È presentato come integratore ma contiene ${d.active}: per legge è un medicinale. I prodotti così sono spesso adulterati e pericolosi.`, 'dlgs169');
    } else if (naturalDrug && !(declaredSupp && suppDrug)) {
      const d = naturalDrug;
      issue('natural_drug', 15, 'Presentato come "naturale" ma è un farmaco', `${d.name} contiene ${d.active}, un principio attivo di sintesi con effetti collaterali.`, 'aifa');
    }
    // Promesse terapeutiche: vietate per integratori e alimenti
    if ((hasSupp || declaredSupp || declared === 'natural') && !hasDrug) {
      if (DISEASE.test(text)) issue('disease_claim', 20, 'Promette di curare una malattia', 'Gli integratori e gli alimenti non possono dichiarare di prevenire, trattare o curare malattie: è una promessa ingannevole.', 'r1169');
      if (DRUG_COMPARE.test(text)) issue('drug_compare', 15, 'Si paragona a un farmaco', 'Un integratore non ha gli effetti di un farmaco: il paragone ("come Ozempic", "Viagra naturale") è ingannevole.', 'r1924');
      const p = products.find(x => x.kind === 'supplement');
      const claimsWeight = WEIGHT.test(text) && p && !/glucomannan|konjac/i.test(text);
      if (claimsWeight && !issues.some(i => i.id === 'disease_claim' || i.id === 'drug_compare')) issue('unproven_claim', 12, 'Effetto non dimostrato', `Per ${p.name.toLowerCase()} non esiste un effetto dimostrato sulla perdita di peso.`, 'r432');
    }

    const actual = products.some(p => p.type === 'unauthorized') ? 'unauthorized' : products.some(p => p.type === 'rx') ? 'rx' : products.some(p => p.type === 'otc') ? 'otc' : hasSupp ? 'supplement' : 'unknown';
    const DECL_LABEL = { supplement: 'Integratore', otc: 'Farmaco da banco', drug: 'Farmaco', natural: 'Prodotto "naturale"', '': 'Non indicato' };
    return {
      products, issues, declared, exclude, declaredLabel: DECL_LABEL[declared], actual, actualLabel: TYPES[actual].short,
      consistent: !issues.length,
      summary: !products.length ? '' : issues.length ? `L'annuncio non descrive correttamente il prodotto: ${issues[0].label.toLowerCase()}.` : `Il prodotto è descritto correttamente: ${TYPES[actual].short.toLowerCase()}.`,
      disclaimer: 'Informazioni sintetiche a scopo informativo: leggi sempre il foglio illustrativo o l\'etichetta e chiedi al medico o al farmacista.',
    };
  }

  /** Ricerca nella banca dati AIFA (nomi commerciali e principi attivi). */
  function lookup(q, limit = 8) {
    const D = root.FS_DATA && root.FS_DATA.drugs;
    const s = String(q || '').trim().toUpperCase();
    if (!D || s.length < 3) return [];
    const out = [];
    for (const [name, v] of Object.entries(D)) {
      if (name.startsWith(s) || v[1].startsWith(s) || (s.length >= 5 && name.includes(s))) out.push({ name, atc: v[0], pa: v[1], rx: !!v[2], atcClass: atcLabel(v[0]) });
      if (out.length >= limit) break;
    }
    return out;
  }

  const api = { inspect, lookup, stripNav, MONO, BRANDS, SUPP, TYPES, SOURCES: SRC, atcLabel };
  root.FarmaScudoProducts = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
