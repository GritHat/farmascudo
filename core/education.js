/*
 * FarmaScudo – contenuti di sensibilizzazione sui rischi dei farmaci contraffatti.
 * Mostrati quando un annuncio viene bloccato (app, estensione, demone) e nella sezione "Impara".
 * Ogni affermazione è collegata a una fonte pubblica.
 */
(function (root) {
  'use strict';

  const SRC = {
    aifa: { label: 'AIFA – Contrasto al crimine farmaceutico', url: 'https://www.aifa.gov.it/it/web/guest/contrasto-al-crimine-farmaceutico' },
    capsule: { label: 'AIFA – Progetto CAPSULE', url: 'https://www.aifa.gov.it/-/farmaci-contraffatti-sei-annunci-online-illeciti-su-dieci-non-vengono-riconosciuti' },
    who: { label: 'OMS – Allerte su prodotti medici falsificati', url: 'https://www.who.int/teams/regulation-prequalification/incidents-and-SF/full-list-of-who-medical-product-alerts' },
    min: { label: 'Ministero della Salute – Vendita online', url: 'https://www.salute.gov.it/new/it/tema/farmacie/autorizzazione-alla-vendita-line/' },
    doping: { label: 'Legge 376/2000', url: 'https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2000-12-14;376' },
  };

  const TOPICS = {
    generic: {
      title: 'Perché un farmaco venduto così è pericoloso',
      risks: [
        'Un farmaco falso può contenere il principio attivo sbagliato, la dose sbagliata o nessun principio attivo.',
        'Non ha controlli di qualità: può contenere sostanze tossiche o contaminanti.',
        'Senza medico né farmacista nessuno verifica controindicazioni e interazioni con le altre medicine.',
        'Chi vende farmaci illegalmente spesso ruba anche i dati della carta o non spedisce nulla.',
      ],
      src: 'aifa',
    },
    ed: {
      title: 'Pillole per la disfunzione erettile: le più falsificate',
      risks: [
        'Sono i farmaci più sequestrati in Italia: oltre il 60% dei sequestri riguarda questa categoria.',
        'Le pillole false possono avere dosi molto diverse da quelle dichiarate: con alcuni farmaci per il cuore (nitrati) il calo di pressione può essere grave.',
        'Il disturbo può essere il segnale di malattie del cuore o di diabete: vale la pena parlarne con il medico.',
      ],
      src: 'aifa',
    },
    glp1: {
      title: 'Farmaci "dimagranti" e per il diabete: allerta in tutta Europa',
      risks: [
        'In Europa sono state trovate penne false di Ozempic che contenevano insulina: hanno causato ricoveri per ipoglicemia grave.',
        "L'Organizzazione Mondiale della Sanità ha emesso allerte sui farmaci a base di semaglutide falsificati.",
        'Questi farmaci richiedono ricetta e controlli medici: anche quelli autentici possono avere effetti collaterali importanti.',
      ],
      src: 'who',
    },
    cns: {
      title: 'Ansiolitici, sonniferi e antidolorifici oppioidi',
      risks: [
        'Le pillole false possono contenere fentanyl o altri oppioidi sintetici molto potenti: anche una sola dose può causare un\'overdose.',
        'Questi farmaci danno dipendenza: vanno presi solo con ricetta e sotto controllo medico.',
        'Non interrompere né modificare da solo una terapia: chiedi sempre al medico.',
      ],
      src: 'aifa',
    },
    anti: {
      title: 'Antibiotici e antivirali falsi',
      risks: [
        'Un antibiotico falso o sotto dosato non cura l\'infezione e favorisce i batteri resistenti.',
        "Secondo l'OMS, nei Paesi a basso e medio reddito circa 1 prodotto medico su 10 è scadente o falsificato.",
        'Gli antibiotici non servono contro i virus, come quello dell\'influenza: serve sempre una diagnosi.',
      ],
      src: 'who',
    },
    supplement: {
      title: 'Integratori che promettono di curare',
      risks: [
        'Un integratore non cura le malattie: usarlo al posto delle cure può far peggiorare la malattia.',
        'Non interrompere né ridurre i farmaci prescritti senza parlarne con il medico.',
        'Prodotti venduti come "naturali" online possono contenere farmaci non dichiarati in etichetta.',
        'Anche gli integratori possono avere effetti collaterali e interagire con i farmaci.',
      ],
      src: 'aifa',
    },
    doping: {
      title: 'Steroidi e ormoni: doping venduto sui social',
      risks: [
        'Spesso sono contraffatti, con dosi sbagliate o contaminati.',
        'Possono danneggiare cuore, fegato e ormoni, anche in modo permanente: il rischio è maggiore per i ragazzi ancora in crescita.',
        'Usarli senza motivi medici è doping e la loro vendita fuori dai canali autorizzati è un reato.',
      ],
      src: 'doping',
    },
  };

  const SAFE_STEPS = [
    { t: 'Cerca il logo comune europeo', d: 'Cliccandolo si apre la pagina del Ministero della Salute con il nome della farmacia. Se non si apre, non fidarti.' },
    { t: 'Online solo farmaci senza ricetta', d: 'I farmaci con ricetta si ritirano in farmacia. Nessuno può venderli su internet.' },
    { t: 'Mai da social, video, chat o annunci', d: 'Post, video, inserzioni, WhatsApp, Telegram, SMS e siti di annunci non sono mai canali leciti per i farmaci.' },
    { t: 'Hai già comprato o preso un farmaco sospetto?', d: 'Non usarlo, parlane con il medico o il farmacista e segnalalo ad AIFA o ai Carabinieri NAS (112).' },
  ];

  const FACTS = [
    { n: '6 su 10', t: 'annunci illegali di farmaci non vengono riconosciuti dalle persone', src: 'capsule' },
    { n: '> 60%', t: 'dei farmaci sequestrati in Italia sono per la disfunzione erettile', src: 'aifa' },
    { n: '1 su 10', t: 'prodotti medici è scadente o falsificato nei Paesi a basso e medio reddito', src: 'who' },
  ];

  const QUIZ = [
    { q: 'Un\'inserzione su Instagram vende Ozempic "senza ricetta". È legale?',
      o: ['Sì, se il prezzo è conveniente', 'No: i farmaci con ricetta non si vendono online, e mai sui social'], c: 1,
      e: 'I farmaci con obbligo di ricetta non possono essere venduti online e non possono nemmeno essere pubblicizzati al pubblico.' },
    { q: 'Come riconosci una farmacia online autorizzata?',
      o: ['Ha tante recensioni positive', 'Ha il logo comune UE che porta al sito del Ministero della Salute', 'Accetta pagamenti in bitcoin'], c: 1,
      e: 'Le recensioni si possono comprare. Il logo cliccabile che rimanda al Ministero è l\'unica verifica ufficiale.' },
    { q: 'Un conoscente in chat ti offre le compresse avanzate dalla sua terapia. Puoi comprarle?',
      o: ['Sì, se sono ancora sigillate', 'No: i privati non possono vendere farmaci'], c: 1,
      e: 'Solo farmacie e parafarmacie autorizzate possono vendere medicinali, anche se la confezione è integra.' },
    { q: 'Un video su TikTok dice "link in bio" per comprare pillole dimagranti. Cosa fai?',
      o: ['Clicco: se è su TikTok è controllato', 'Non compro: i farmaci non si vendono tramite video e profili social'], c: 1,
      e: 'Le piattaforme non verificano chi vende farmaci. "Link in bio" e messaggi privati portano a venditori illegali.' },
  ];

  function topicOf(drugs) {
    const cats = (drugs || []).map(d => (d.category || '').toLowerCase()).join(' ');
    if (/erettile|marchio non autorizzato/.test(cats)) return 'ed';
    if (/dimagr|diabete|anoressizz/.test(cats)) return 'glp1';
    if (/oppioide|ansiolitic|ipnotic|psicostim|antiepilett/.test(cats)) return 'cns';
    if (/antibiot|antivir|antimalar|antiparass/.test(cats)) return 'anti';
    if (/doping|anabolizz|ormone/.test(cats)) return 'doping';
    return 'generic';
  }

  /**
   * Contenuto educativo per un risultato di analisi.
   * @param {object} r risultato di FarmaScudo.analyze
   * @param {{simple?: boolean, audience?: 'child'|'teen'|'adult'|'senior'}} opts
   */
  function educate(r, opts = {}) {
    const onlySupplement = r && r.inspection && r.inspection.actual === 'supplement' && !(r.drugs || []).length;
    const key = onlySupplement ? 'supplement' : topicOf(r && r.drugs);
    const t = TOPICS[key];
    const risks = [...t.risks];
    if (key !== 'generic' && key !== 'supplement') risks.push(TOPICS.generic.risks[0]);
    const n = opts.simple ? 2 : 4;
    const fact = FACTS[(key === 'ed' ? 1 : key === 'anti' || key === 'glp1' ? 2 : 0)];
    const quiz = QUIZ[r && r.kind === 'video' ? 3 : r && r.kind === 'message' ? 2 : r && r.kind === 'sponsored' ? 0 : 1];
    return {
      topic: key, title: t.title, risks: risks.slice(0, n), source: SRC[t.src],
      fact: { ...fact, source: SRC[fact.src] },
      steps: opts.simple ? SAFE_STEPS.slice(0, 3) : SAFE_STEPS,
      quiz,
      audienceNote: opts.audience === 'teen' || opts.audience === 'child'
        ? 'Se un amico ti propone pillole per dimagrire o per i muscoli, parlane con un adulto di fiducia o con il medico.'
        : opts.audience === 'senior' ? 'Se hai dubbi, chiama il tuo farmacista: la consulenza è gratuita.' : '',
    };
  }

  const api = { educate, topicOf, TOPICS, SAFE_STEPS, FACTS, QUIZ, SOURCES: SRC };
  root.FarmaScudoEdu = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
