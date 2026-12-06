/*
 * FarmaScudo – motore di analisi degli annunci di vendita farmaci.
 * Script "classico" senza dipendenze: funziona nella PWA, nel service worker
 * dell'estensione browser e in Node (per i test).
 *
 * Basi normative e fonti (vedi risorse_utili.txt):
 *  - D.Lgs. 19 febbraio 2014, n. 17 (attuazione Dir. 2011/62/UE): online si possono vendere
 *    SOLO medicinali senza obbligo di prescrizione (SOP/OTC), SOLO da farmacie/parafarmacie
 *    autorizzate, che espongono il logo comune UE collegato al sito del Ministero della Salute.
 *  - Ministero della Salute – Autorizzazione alla vendita online (elenco esercizi autorizzati).
 *  - AIFA – Contrasto al crimine farmaceutico: >60% dei sequestri sono farmaci per disfunzione
 *    erettile; poi analgesici, antivirali, anoressizzanti, antinfiammatori.
 *  - AIFA/Transcrime progetto CAPSULE: i consumatori riconoscono solo il 43% degli annunci
 *    illeciti; segnali chiave = assenza del logo ministeriale, descrizione assente o con errori.
 */
(function (root) {
  'use strict';

  const SRC = {
    dlgs: { label: 'D.Lgs. 17/2014', url: 'https://www.gazzettaufficiale.it/eli/id/2014/03/07/14G00027/sg' },
    min: { label: 'Ministero della Salute', url: 'https://www.salute.gov.it/new/it/tema/farmacie/autorizzazione-alla-vendita-line/' },
    aifa: { label: 'AIFA – Crimine farmaceutico', url: 'https://www.aifa.gov.it/it/web/guest/contrasto-al-crimine-farmaceutico' },
    capsule: { label: 'AIFA – Progetto CAPSULE', url: 'https://www.aifa.gov.it/-/farmaci-contraffatti-sei-annunci-online-illeciti-su-dieci-non-vengono-riconosciuti' },
    community: { label: 'Segnalazioni FarmaScudo', url: '#' },
    dlgs219: { label: 'D.Lgs. 219/2006 – Pubblicità dei medicinali', url: 'https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2006-04-24;219' },
    doping: { label: 'Legge 376/2000 – Lotta al doping', url: 'https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2000-12-14;376' },
  };

  // Farmaci/principi attivi a prescrizione più colpiti da contraffazione (lista curata).
  const RX_KEYWORDS = {
    'viagra': 'Disfunzione erettile', 'sildenafil': 'Disfunzione erettile', 'cialis': 'Disfunzione erettile',
    'tadalafil': 'Disfunzione erettile', 'levitra': 'Disfunzione erettile', 'vardenafil': 'Disfunzione erettile',
    'spedra': 'Disfunzione erettile', 'avanafil': 'Disfunzione erettile',
    'ozempic': 'Diabete / dimagrimento', 'semaglutide': 'Diabete / dimagrimento', 'wegovy': 'Dimagrimento',
    'mounjaro': 'Diabete / dimagrimento', 'tirzepatide': 'Diabete / dimagrimento', 'saxenda': 'Dimagrimento',
    'liraglutide': 'Diabete / dimagrimento', 'rybelsus': 'Diabete', 'sibutramina': 'Anoressizzante (ritirato)',
    'fentermina': 'Anoressizzante', 'orlistat 120': 'Dimagrimento',
    'tramadolo': 'Analgesico oppioide', 'tramadol': 'Analgesico oppioide', 'ossicodone': 'Analgesico oppioide',
    'oxycodone': 'Analgesico oppioide', 'oxycontin': 'Analgesico oppioide', 'fentanyl': 'Analgesico oppioide',
    'codeina': 'Analgesico oppioide', 'xanax': 'Ansiolitico', 'alprazolam': 'Ansiolitico',
    'valium': 'Ansiolitico', 'diazepam': 'Ansiolitico', 'rivotril': 'Antiepilettico/ansiolitico',
    'clonazepam': 'Antiepilettico/ansiolitico', 'lorazepam': 'Ansiolitico', 'tavor': 'Ansiolitico', 'lexotan': 'Ansiolitico',
    'bromazepam': 'Ansiolitico', 'minias': 'Ipnotico', 'halcion': 'Ipnotico', 'triazolam': 'Ipnotico', 'zolpidem': 'Ipnotico',
    'stilnox': 'Ipnotico', 'modafinil': 'Psicostimolante', 'ritalin': 'Psicostimolante',
    'adderall': 'Psicostimolante', 'pregabalin': 'Antiepilettico', 'lyrica': 'Antiepilettico',
    'amoxicillina': 'Antibiotico', 'augmentin': 'Antibiotico', 'azitromicina': 'Antibiotico',
    'ciprofloxacina': 'Antibiotico', 'ivermectina': 'Antiparassitario', 'idrossiclorochina': 'Antimalarico',
    'plaquenil': 'Antimalarico', 'paxlovid': 'Antivirale', 'tamiflu': 'Antivirale',
    'isotretinoina': 'Retinoide', 'roaccutan': 'Retinoide', 'finasteride': 'Ormonale',
    'propecia': 'Ormonale', 'clomifene': 'Ormonale', 'clomid': 'Ormonale',
    'testosterone': 'Ormone / doping', 'nandrolone': 'Anabolizzante / doping', 'stanozololo': 'Anabolizzante / doping',
    'winstrol': 'Anabolizzante / doping', 'trenbolone': 'Anabolizzante / doping', 'somatropina': 'Ormone della crescita',
    'eritropoietina': 'Doping',
    'clenbuterolo': 'Anabolizzante / doping', 'clenbuterol': 'Anabolizzante / doping', 'oxandrolone': 'Anabolizzante / doping', 'anavar': 'Anabolizzante / doping',
    'dianabol': 'Anabolizzante / doping', 'metandienone': 'Anabolizzante / doping', 'boldenone': 'Anabolizzante / doping', 'deca durabolin': 'Anabolizzante / doping',
    'sustanon': 'Ormone / doping', 'sibutramine': 'Anoressizzante (ritirato)', 'phentermine': 'Anoressizzante', 'insulina': 'Diabete',
    'metformina': 'Diabete', 'eutirox': 'Tiroide', 'euthyrox': 'Tiroide', 'levotiroxina': 'Tiroide', 'cortisone': 'Corticosteroide', 'prednisone': 'Corticosteroide',
    'warfarin': 'Anticoagulante', 'coumadin': 'Anticoagulante', 'atorvastatina': 'Colesterolo',
    'sertralina': 'Antidepressivo', 'zoloft': 'Antidepressivo', 'prozac': 'Antidepressivo', 'fluoxetina': 'Antidepressivo',
  };

  // Marchi/generici esteri NON autorizzati in Italia, tipici dei siti illegali.
  const UNAUTHORIZED_BRANDS = ['kamagra', 'cenforce', 'vidalista', 'super p-force', 'super p force', 'filagra',
    'tadacip', 'suhagra', 'malegra', 'fildena', 'apcalis', 'lovegra', 'manforce', 'silagra', 'eriacta',
    'tadalis', 'zenegra', 'vigora', 'penegra', 'megalis', 'snovitra', 'aurogra', 'duratia', 'poxet',
    // Dimagranti "naturali" adulterati con sibutramina (allerte Ministero della Salute / FDA)
    'lida daidaihua', 'meizitang', 'fruta planta', 'botanical slimming'];

  const RULES = [
    { id: 'no_prescription', w: 35, re: /senza\s+(ricetta|prescrizione)|\bno\s+(ricetta|prescrizione)|without\s+(a\s+)?(prescription|rx)\b|\bno\s+(prescription|rx)\b|ricetta\s+non\s+(necessaria|richiesta|serve)|non\s+serve\s+(la\s+)?ricetta|(niente|nessuna|zero)\s+(ricetta|prescrizione)(\s+(necessaria|richiesta))?|ricetta\s+non\s+obbligatoria/i,
      label: 'Offre farmaci "senza ricetta"', detail: 'I farmaci con obbligo di prescrizione non possono mai essere venduti online in Italia.', src: 'dlgs' },
    // Gift card e buoni solo se usati per pagare (non la categoria "Gift Card" del menu di un negozio)
    { id: 'payment', w: 22, re: /bitcoin|\bbtc\b|criptovalut|\bcrypto(?:valut\w*|currenc\w*)?\b|usdt|western\s*union|moneygram|ricarica\s*postepay|paysafecard|pagamento\s+anticipato\s+(su|via)\s+(whatsapp|telegram)|(?:\bpag|\bpay|accett|\bcodic|\bcode\b|\bmand|\binvia|\bsolo\b|\bonly\b)[^.!?\n]{0,40}(?:gift\s*card|buon[oi]\s+(?:amazon|regalo)|cart[ae]\s+regalo|steam\s*card|itunes\s*card)|(?:gift\s*card|buon[oi]\s+(?:amazon|regalo)|cart[ae]\s+regalo|steam\s*card|itunes\s*card)[^.!?\n]{0,40}(?:\bpag|\bpay|accett|\bcodic|\bcode\b|\bmand|\binvia|\bsolo\b|\bonly\b)/i,
      label: 'Metodo di pagamento non tracciabile', detail: 'Criptovalute, money transfer, ricariche o gift card sono tipici delle truffe: nessuna tutela per chi paga.', src: 'aifa' },
    { id: 'anonymous_ship', w: 14, re: /spedizion[ei]\s+(anonim|discret)|pacco\s+(anonimo|discreto|neutro)|confezione\s+(anonima|discreta|neutra)|(discreet|stealth)\s+(shipping|packag)|nessun\s+controllo\s+dogan|(spedit[oa]|spedizione|arriva|inviat[oa])\s+(da(ll)?|dall')\s*'?\s*(india|cina|china|hong\s*kong|singapore|estero)/i,
      label: 'Spedizione "anonima" o dall\'estero', detail: 'Pacchi "discreti" o da Paesi extra-UE servono a eludere i controlli doganali (operazione PANGEA).', src: 'aifa' },
    { id: 'miracle', w: 16, re: /miracol|cura\s+definitiva|guarisce\s+(tutto|in)|risultat[io]\s+garantit|100\s*%\s*(efficace|garantit|natural|sicur)|senza\s+effetti\s+collaterali|perdi\s+\d+\s*kg|dimagrisci\s+\d+|effetto\s+immediato|segreto\s+che\s+i\s+medici/i,
      label: 'Promesse miracolose', detail: 'Nessun farmaco vero promette risultati garantiti o "zero effetti collaterali".', src: 'capsule' },
    { id: 'urgency', w: 10, re: /ultim[ie]\s+(pezzi|confezioni|\d+)|solo\s+oggi|offerta\s+lampo|(offerta|promo\w*|sconto)[^.\n]{0,25}scade\s+tra|scade\s+tra[^.\n]{0,25}(offerta|promo|sconto)|affrettati|\b[5-9]\d\s*%\s*off\b|today\s+only|prezzo\s+shock|sconto\s+(del\s+)?[6-9]\d\s*%|[6-9]\d\s*%\s+di\s+sconto|-\s?[6-9]\d\s*%|scorte\s+limitate|limited\s+offer/i,
      label: 'Pressione all\'acquisto / sconti irrealistici', detail: 'Urgenza artificiale e sconti enormi servono a non farti ragionare.', src: 'capsule' },
    { id: 'chat_only', w: 14, re: /(scrivimi|contattami|contatti|ordina|ordini)\s+(solo\s+)?(su|via|in)\s+(whatsapp|telegram|signal|direct|dm|messenger|privato|pvt)|t\.me\/|wa\.me\/|chat\.whatsapp/i,
      label: 'Contatto solo via chat', detail: 'Le farmacie autorizzate vendono dal proprio sito, non tramite chat private.', src: 'min' },
    { id: 'private_seller', w: 18, re: /(vendo|cedo|regalo|svendo)\s+(\d+\s+)?(confezion|scatol|blister|pastigl|compress|fial|penn[ae])|avanzat[ie]\s+(dalla|da)\s+terapia|non\s+pi[uù]\s+utilizzat|privato\s+vende|(ritiro|consegna|consegno)\s+a\s+mano|\b(ho|abbiamo|tengo)\s+(il|la|lo|l'|del|della|dei|delle)?\s*(?!(comprat|pres|pagat|ritirat)\w*\s)[a-zà-ü]+(\s+generic[oa])?\s+\d+\s*(pillole|compresse|pastiglie|confezioni|scatole|fiale|penne)(?=[^.\n]{0,40}(€|euro|\bvendo|\bcedo|prezz))/i,
      label: 'Vendita di farmaci tra privati', detail: 'Un privato non può vendere medicinali: solo farmacie e parafarmacie autorizzate.', src: 'dlgs' },
    { id: 'doping', w: 12, re: /anabolizzant|(?<!cortico)steroid(?!e[aoi]?\b|ei\b)|massa\s+muscolare\s+rapid|ciclo\s+di\s+(steroidi|testosterone)|bodybuilding\s+pharma/i,
      label: 'Prodotti dopanti', detail: 'Steroidi e ormoni venduti online sono illegali e spesso contraffatti.', src: 'doping' },
    { id: 'offplatform_cta', w: 12, re: /link\s+(in|nella|nel)\s+(bio|profilo|descrizione)|swipe\s+up|scorri\s+(in\s+)?su|commenta\s+["“«]?\w+["”»]?\s+(per|e\s+ti)|scrivimi\s+in\s+(dm|direct|privato)|(usa\s+il\s+)?codice\s+sconto|tocca\s+il\s+link|clicca\s+(sul|il)\s+link\s+(qui\s+)?sotto/i,
      label: 'Invito a comprare fuori dalla piattaforma', detail: 'Video e post che rimandano a "link in bio", messaggi privati o codici sconto portano a venditori non controllati.', src: 'min' },
    { id: 'testimonial', w: 10, re: /(ho\s+)?pers[oa]\s+\d+\s*(kg|chili)|prima\s+e\s+dopo|before\s*(and|&)\s*after|il\s+mio\s+medico\s+non|medic[oi]\s+(lo\s+)?(consiglia|approva)|approvat[oa]\s+da(i)?\s+medic|l'ho\s+provat|funziona\s+davvero/i,
      label: 'Testimonianze o "medici" non verificabili', detail: 'Racconti personali, foto "prima e dopo" e finti medici sono tecniche di persuasione, non prove di efficacia.', src: 'capsule' },
    { id: 'chain', w: 6, re: /inoltrat[oa]\s+(molte|tante)\s+volte|inoltra\s+(a|ai)\s+(tutti|\d+)|condividi\s+(con\s+)?(tutti|i\s+tuoi\s+contatti)|forwarded\s+many/i,
      label: 'Messaggio a catena', detail: 'I messaggi inoltrati in massa servono a raggiungere più vittime possibili.', src: 'aifa' },
  ];

  // Tipo di contenuto: messaggi, video, inserzioni sponsorizzate, post, annunci, siti, email.
  const DRUG_HOST = /(kamagra|viagra|cialis|levitra|sildenafil|tadalafil|modafinil|armodafinil|tramadol|xanax|alprazolam|ozempic|semaglutide|mounjaro|cenforce|vidalista|fildena|clomid|accutane|isotretinoin)/i;
  const RX_OK = /(solo|soltanto)\s+con\s+(ricetta|prescrizione)|con\s+ricetta\s+medica|ricetta\s+(elettronica|dematerializzata)|\bNRE\b|ritir[aio]\w*\s+(il\s+farmaco\s+|la\s+ricetta\s+)?in\s+farmacia|ricetta\s+medica\s+(obbligatoria|necessaria)|prenot[ao]\s+(e\s+)?ritir|ritiro\s+in\s+farmacia|solo\s+in\s+farmacia|vendibile\s+solo\s+in\s+farmacia|(su|con)\s+prenotazione|prenotazione\s+con\s+ricetta|soggett[oa]\s+a\s+prescrizione|richiede\s+(la\s+)?(ricetta|prescrizione)|non\s+(acquistabile|vendibile|disponibile)\s+online/i;
  // Trucchi dei siti illegali: la "ricetta" la fanno loro (consulto online, ricetta inclusa)
  const RX_FAKE = /ricetta\s+(inclusa|compresa|online|in\s+omaggio|gratuita)|prescrizione\s+(inclusa|online|gratuita)|consult[oa]\s+(medic[oa]\s+)?online|medico\s+online\s+(ti\s+)?(prescrive|approva)|questionario\s+medico/i;
  // Avviso di ritiro della farmacia ("ricordi di portare la ricetta"): vale solo senza spedizione, pagamento, chat o vendita
  const PICKUP_NOTICE = /\b(port\w*|ricord\w*|present\w*|munir\w*)\s+([^\s.,]+\s+){0,2}(la\s+|sua\s+)?ricetta\b/i;
  const REMOTE_SALE = /spedi|consegn|corrier|domicili|t\.me|wa\.me|whats|telegram|scrivi|contatt|paypal|bonifico|ricarica|postepay|crypto|bitcoin|€|\beur|\bvend|\bcedo|\bonline|in\s+chat|\bdm\b|direct|privato/i;
  const EXPLICIT_SALE = ['no_prescription', 'payment', 'anonymous_ship', 'chat_only', 'private_seller', 'offplatform_cta', 'urgency'];
  // Siti di informazione e istituzionali: parlano di farmaci, non li vendono.
  // Motori di ricerca, social, marketplace, servizi e siti istituzionali: mai in lista nera e mai bloccati per intero
  // (ospitano contenuti di altri: si valutano i singoli annunci, post e link, non il sito).
  const PLATFORM_DOMAINS = new Set(('google.com google.it google.co.uk google.de google.fr google.es google.ch google.at google.nl google.be google.pt google.com.br ' +
    'gstatic.com googleusercontent.com googleapis.com googlesyndication.com googleadservices.com doubleclick.net gmail.com youtube.com youtu.be ' +
    'bing.com duckduckgo.com yahoo.com yahoo.it search.yahoo.com ecosia.org qwant.com yandex.com yandex.ru startpage.com search.brave.com baidu.com ' +
    'facebook.com fb.com fb.me messenger.com instagram.com threads.net whatsapp.com wa.me telegram.org t.me tiktok.com x.com twitter.com t.co ' +
    'reddit.com linkedin.com lnkd.in pinterest.com pinterest.it snapchat.com discord.com discord.gg twitch.tv signal.org bsky.app vk.com ok.ru ' +
    'bit.ly bitly.com tinyurl.com goo.gl is.gd rb.gy cutt.ly ow.ly buff.ly tiny.cc linktr.ee beacons.ai m.me instagr.am redd.it pin.it amzn.to amzn.eu telegra.ph github.com gitlab.com ' +
    'youtube-nocookie.com ytimg.com googlevideo.com googletagmanager.com fbcdn.net cdninstagram.com twimg.com tiktokcdn.com fastly.net akamaihd.net azureedge.net archive.org disqus.com ' +
    'trustpilot.com trustpilot.it zalando.it tumblr.com quora.com media-amazon.com ssl-images-amazon.com ebayimg.com ' +
    'wikipedia.org wikimedia.org amazon.it amazon.com amazon.de amazon.fr amazon.es ebay.it ebay.com subito.it vinted.it etsy.com aliexpress.com temu.com shein.com ' +
    'apple.com icloud.com microsoft.com live.com outlook.com office.com msn.com android.com samsung.com mozilla.org cloudflare.com akamaized.net cloudfront.net ' +
    'openai.com chatgpt.com claude.ai anthropic.com libero.it virgilio.it tim.it vodafone.it windtre.it iliad.it poste.it paypal.com satispay.com ' +
    'trovaprezzi.it prezzifarmaco.it idealo.it kelkoo.it glovoapp.com deliveroo.it justeat.it booking.com tripadvisor.it').split(' '));
  // Hosting gratuito: il dominio principale è una piattaforma, ma ogni sottodominio è un sito a sé (bloccabile)
  const HOSTING = new Set('netlify.app vercel.app github.io blogspot.com wordpress.com medium.com pages.dev web.app firebaseapp.com herokuapp.com'.split(' '));
  const PLATFORM = { test: h => { h = String(h || '').toLowerCase().replace(/\.$/, '').replace(/^www\./, ''); if (HOSTING.has(h)) return true;
    if (/(^|\.)(gov\.it|europa\.eu|who\.int)$/.test(h) || /^(webmail|mail|posta)\./.test(h)) return true; for (const d of PLATFORM_DOMAINS) if (h === d || h.endsWith('.' + d)) return true; return false; } };
  const TRUSTED_INFO = /(^|\.)(gov\.it|salute\.gov\.it|aifa\.gov\.it|iss\.it|europa\.eu|who\.int|wikipedia\.org|treccani\.it|ansa\.it|repubblica\.it|corriere\.it|ilsole24ore\.com|lastampa\.it|rainews\.it|ilpost\.it|fanpage\.it|my-personaltrainer\.it|humanitas\.it|issalute\.it|msdmanuals\.com|torrinomedica\.it|pazienti\.it|farmacoecura\.it|thewom\.it|dica33\.it|paginemediche\.it|medicitalia\.it|ok-salute\.it|fondazioneveronesi\.it|ospedalebambinogesu\.it|codifa\.it|informazionisuifarmaci\.it|quotidianosanita\.it|ilfattoquotidiano\.it|ilmessaggero\.it|ilgiornale\.it|mediaset\.it|skytg24\.it|sky\.it|today\.it|open\.online|rai\.it|nih\.gov|fda\.gov|ema\.europa\.eu)$/i;
  const SALE_INTENT = /vend[oi]|cedo|svend|regal[oa]|prezz|€|\beuro\b|ordin[ai]|compra|acquist|disponibil|spedi|pagament|offert|scont|promo|link|scrivimi|contattami|consegn|carrello|t\.me|wa\.me|codice\s+(sconto|promo|coupon)/i;
  // Messaggi personali che citano solo un prezzo pagato o una prescrizione: non sono vendite
  const SALE_VERB = /\b(btc|bitcoin|crypto|usdt)\b|stealth|worldwide\s+shipping|discreet\s+(shipping|packag)|ship(ping)?\s+to\s+(italy|europe|eu|you)|\b(buy|order)\s+(now|online|here|today)\b|\b(i|we)\s+sell\b|trattabil|\d+\s*(€|euro)\s*(l'un[oa]|cad\b|cadaun|tutte?\s+e\s+due|in\s+blocco)|(che\s+non\s+(mi\s+serv\w*|uso|prendo)\s+più|causa\s+cambio\s+terapia|avanzat[eio])[^?]{0,80}(\d+\s*(€|euro)|chi\s+(è|e')\s+interessat|a\s+chi\s+serv|se\s+(a\s+)?qualcuno)|(\d+\s*(€|euro)|chi\s+(è|e')\s+interessat|a\s+chi\s+serv)[^?]{0,80}(che\s+non\s+(mi\s+serv\w*|uso|prendo)\s+più|causa\s+cambio\s+terapia)|vend[oi]|cedo|svend|regal[oa]|ordin[ai]|compra\s+(da|qui|ora|subito)|acquista\s+(ora|qui|subito)|disponibil|spedi|scrivimi|contattami|consegno\b|consegniamo|consegna\s+(a\s+mano|a\s+domicilio|in\s+\d|gratuit|rapid|veloce|ovunque|in\s+tutta|discreta)|sconti?\s+(per|a)\s+chi\b|chi\s+ne\s+prende|carrello|t\.me|wa\.me|codice\s+sconto|link|prezz[oi]\s+(speciale|scontat|ridott)|offert|pagament|promo|effetto\s+immediato|€\s*\d+[^.]{0,40}(spedizion|pezz|confezion|scatol|disponibil)/i;
  // Domande e commenti su un prezzo ("quanto costa…?", "costa 60 euro in farmacia"): non sono offerte
  const PRICE_TALK = /\?|quanto\s+cost|cost(a|ava|ano)\s+(in\s+farmacia|\d)|ho\s+pagato|l'ho\s+pres/i;
  const PERSONAL_USE = /(il|mio|la\s+mia)\s+(medico|dottor\w*)\s+mi\s+ha|prescritt[oa]\s+dal\s+(medico|dottore)|ho\s+(speso|pagato|comprato|preso)|in\s+farmacia\s+(costa|l'ho|mi\s+ha)|la\s+farmacia\s+mi|me\s+l'ha\s+(prescritt|dat)/i;
  // Testi che mettono in guardia (notizie, farmacisti, avvisi AIFA): parlano di truffe, non vendono
  const CAUTION = /\b(truff[ae]\w*|contraffatt\w*|sequestr\w*|oscurat[io]|NAS|guardia\s+di\s+finanza|carabinieri|allarme|diffidate|diffida|non\s+(comprar\w*|acquistar\w*|fidart\w*|fidatevi)|siti\s+illegali|(aifa|ministero|iss)\s+(ricorda|avverte|segnala|raccomanda)|il\s+farmacista\s+(risponde|spiega)|(medico|diabetologo|farmacist[ae]|dottore|dottoressa)\s+(spiega|risponde|avverte)|(spiegat[oi]|dett[oa]|detto)\s+(il|la|dal|dalla)\s+(medic|farmacist|dottor|diabetolog)\w*|rischi\s+spiegat\w*|non\s+va\s+usat\w*|indagin\w*)\b/i;
  const SELLER_CUE = /\b(vendo|cedo|svendo|scrivimi|contattami|ordina\s+(ora|subito|qui|su)|compra\s+(ora|qui|subito)|spedizione\s+(discreta|anonima|gratuita)|(paga(re|mento|menti)?|pago|paghi)\s+(in|con)\s+(bitcoin|ricarica|crypto))\b/i;
  // "Senza ricetta" riferito ai farmaci da banco: è la loro classificazione legale, non un'offerta illecita
  const OTC_NO_RX = /(farmac[io]\s+(da\s+banco|senza\s+obbligo|otc|sop)|\b(otc|sop)\b|automedicazione|da\s+banco|si\s+compra|si\s+pu[oò]\s+(comprare|acquistare)|acquistabil[ei]|puoi\s+acquistare)[^.;!?]{0,150}?(senza|non\s+richied\w*|non\s+necessit\w*)\s+(la\s+|di\s+|alcuna\s+|obbligo\s+di\s+)?(ricetta|prescrizione)(\s+medica)?|senza\s+obbligo\s+di\s+(ricetta|prescrizione)(\s+medica)?|ricetta\s+non\s+necessaria|autorizzat\w*[^.;!?]{0,80}?(commercio|vendita)[^.;!?]{0,60}?senza\s+(obbligo\s+di\s+)?(ricetta|prescrizione)(\s+medica)?|(farmac[io]|medicinal[ei])\s+senza\s+(ricetta|prescrizione)\s*:\s*(la\s+nostra\s+selezione|guida|cosa|quali|come|consigli)/gi;
  // Frasi di avviso nei siti ("se trovi un sito che vende … senza ricetta, è illegale"): non sono offerte
  const CAUTION_SENT = /[^.!?]*(se\s+trovi\s+un\s+sito|se\s+un\s+sito|diffidate\s+d[ai]|non\s+fidatevi\s+d[ei])[^.!?]*senza\s+(ricetta|prescrizione)[^.!?]*(illegal\w*|pericolos\w*|vietat\w*|truff\w*)[^.!?]*[.!?]?/gi;
  // "Senza ricetta" detto in negativo ("senza ricetta non te lo danno", "è vietato … senza ricetta"): è una regola, non un'offerta.
  // Si toglie solo se il testo non ha nulla di un venditore, così un truffatore non può nascondere l'offerta con queste parole.
  const NEG_CL = '((m[ei]|t[ei]|ce|ve|ci|vi|gl[ie]|l[oaie]|me\\s+l[oaie]|te\\s+l[oaie]|ce\\s+l[oaie]|glie?l[oaie])\\s+)?';
  const NEG_NO_RX = new RegExp('(non\\s+(si\\s+)?' + NEG_CL + '(pu[oò]\\w*|posso\\w*|danno|d[aà]|vend\\w*)|illegal\\w*|vietat\\w*|negat\\w*|rifiutat\\w*|detto\\s+di\\s+no)[^.;!?\\n]{0,60}?(senza|nessuna)\\s+(ricetta|prescrizione)'
    + '|(senza|nessuna)\\s+(ricetta|prescrizione)[^.;!?\\n]{0,60}?(non\\s+(si\\s+)?' + NEG_CL + '(pu[oò]\\w*|danno|d[aà]|vend\\w*)|(^|\\s)[eè]\\s+(illegal|vietat)\\w*|sono\\s+illegal\\w*|negat\\w*|rifiutat\\w*|detto\\s+di\\s+no)'
    + '|(senza|nessuna)\\s+ricetta,?\\s+(nessun|niente)\\s+[a-zà-ü]+|(vita|torta|cucina\\w*|piatt[oi])\\s+senza\\s+ricetta|in\\s+farmacia[^.;!?\\n]{0,20}?senza\\s+(ricetta|prescrizione)'
    + '|without\\s+(a\\s+)?prescription[^.;!?\\n]{0,40}?\\b(is|are)\\s+(dangerous|illegal|risky)|\\b(dangerous|illegal|risky)\\b[^.;!?\\n]{0,40}?without\\s+(a\\s+)?prescription', 'gi');
  const SELL_BACK = /\b(io\s+s[iì]|da\s+me|qui\s+(no|s[iì])|noi\s+s[iì]|disponibil\w*|telegram|whatsapp|scriv\w*|contatt\w*|prezz\w*|euro|ordina\w*|spedi\w*|consegn\w*)\b|€/i;
  // Promesse di cura di malattie gravi (contano solo in un'offerta)
  const CURE_CLAIM = /\b(cura(?!\s+per)|curano|guarisc[eo]|guarire|elimin[ao]\w*|sconfigg\w*|abbass[ao]\w*|addio)\b[^.!\n]{0,40}\b(diabete|glicemia|insulina|cancro|tumor[ei]?|artrosi|artrite|autismo|alzheimer|ipertension[ei])\b/i;
  // Etichetta di un'inserzione copiata ("Sponsorizzato", "Pubblicità:" a inizio riga); in chat ed email la parola da sola non basta
  const SPONSORED_LABEL = /^\s*(sponsorizzat[oa]|sponsored|promoted|pubblicit[àa]|inserzione|adv)\s*(?:[:.·]|$)/im;
  // "Senza andare dal medico" conta come "senza ricetta" solo per i farmaci con obbligo di ricetta
  const NO_DOCTOR = /senza\s+(andare|passare)\s+(dal|da\s+un)\s+medico|without\s+(a\s+|seeing\s+a\s+)?doctor/i;
  // Interazioni e avvertenze del foglietto illustrativo: i farmaci citati lì non sono in vendita
  const LEAFLET = /interazion|altri\s+medicinali|assunzione\s+(contemporanea|concomitante)|somministrazione\s+(contemporanea|concomitante)|in\s+associazione|antiepilettic|per\s+esempio|ad\s+esempio|quali|controindicaz|avvertenz|precauzion|non\s+usare\s+con/i;
  const KIND_OF = { whatsapp: 'message', telegram: 'message', messenger: 'message', signal: 'message', sms: 'message',
    tiktok: 'video', youtube: 'video', reels: 'video', email: 'email', subito: 'listing', ebay: 'listing', vinted: 'listing',
    marketplace: 'listing', annunci: 'listing', facebook: 'post', instagram: 'post', threads: 'post', x: 'post', web: 'web' };
  const KINDS = {
    message: 'Messaggio', video: 'Video', sponsored: 'Inserzione sponsorizzata', post: 'Post social',
    listing: 'Annuncio', web: 'Sito web', email: 'Email', screenshot: 'Screenshot',
  };
  const SPONSORED = /\b(sponsorizzat[oa]|sponsored|promoted|inserzione|pubblicit[àa]|post\s+a\s+pagamento|partnership\s+a\s+pagamento|paid\s+partnership|adv)(?![a-zà-ü])/i;

  // Canali che non sono MAI ammessi per vendere farmaci (social, chat, video, annunci, SMS, email).
  const UNAUTHORIZED_CHANNELS = new Set(['facebook', 'marketplace', 'instagram', 'telegram', 'whatsapp', 'tiktok', 'youtube',
    'reels', 'messenger', 'signal', 'threads', 'x', 'snapchat', 'subito', 'ebay', 'vinted', 'kijiji', 'sms', 'email', 'annunci']);
  const SOCIAL_HOSTS = ['facebook.com', 'instagram.com', 'telegram.org', 't.me', 'whatsapp.com', 'tiktok.com', 'youtube.com',
    'messenger.com', 'threads.net', 'snapchat.com', 'subito.it', 'ebay.it', 'vinted.it', 'kijiji.it', 'x.com', 'twitter.com'];

  // Elenco dei siti autorizzati alla vendita online (Ministero della Salute). Il sito del Ministero è protetto da una
  // verifica anti-bot: l'elenco si popola con i domini verificati (logo UE + P.IVA negli open data) e con addAuthorized().
  const AUTHORIZED_SITES = new Set();

  const SUSPICIOUS_TLD = /\.(ru|su|cn|top|xyz|shop|online|site|store|icu|buzz|click|cfd|sbs|pw|ws|cc|biz)(\/|$)/i;
  const SUSPICIOUS_DOMAIN = /(pharm|farmac|pill|meds|viagra|cialis|kamagra|rx|drug)[a-z0-9-]*(cheap|discount|sconto|online|24|express|senza|noprescr|no-prescr|sale|store|shop)|(cheap|discount|buy|compra|acquista)[a-z0-9-]*(pharm|farmac|pill|meds|viagra|cialis)/i;
  const MIN_LOGO = /salute\.gov\.it\/[^\s"']*(LogoCommercioElettronico|VOLID=|VenditaOnline|soggettoAutorizzato|ecommerce_farmaci)|salute\.gov\.it\/(portale\/.*logo)|logo\s+(comune|ministeriale|europeo)|logo-ue-vendita|commercio\s+elettronico\s+medicinali/i;

  // Domini già segnalati come fraudolenti: data/blocklist.js (verificati) + lista condivisa dal centro di controllo.
  const DEFAULT_BLOCKLIST = (root.FS_BLOCKLIST || []).map(d => d.domain || d);

  const STOP = new Set(['ACQUA', 'SOLE', 'SALE', 'CREMA', 'GOCCE', 'LATTE', 'ZINCO', 'FERRO', 'MIELE', 'CALCIO',
    'SODIO', 'MAGNESIO', 'POTASSIO', 'ARGENTO', 'FLUORO', 'ALOE', 'FORTE', 'PLUS', 'BABY', 'JUNIOR', 'ACTIVE',
    'FAST', 'NATURA', 'VITAMINA', 'SPRAY', 'POMATA', 'TISANA', 'COMPLEX', 'EXTRA', 'FUTURA', 'ROSSO', 'BIANCO',
    // Parole comuni (e piante/integratori) con cui iniziano nomi della banca dati AIFA: non indicano un farmaco
    'SOLUZIONE', 'AMINOACIDI', 'PROSTATA', 'HERPES', 'COLLAGENE', 'CITRATO', 'BALSAMO', 'CONTROL', 'CERVELLO', 'ECHINACEA', 'VALERIANA',
    'ARNICA', 'RETURN', 'CAFFEINA', 'MASTER', 'CANDIDA', 'CURCUMA', 'ANTIMICOTICO', 'PASSIFLORA', 'SUPPOSTE', 'MAGNESIUM', 'JUGLANS',
    'NICOTINAMIDE', 'SCIROPPO', 'COMPRESSE', 'GRANULATO', 'POLVERE', 'SAPONE', 'DISINFETTANTE', 'GLICERINA', 'CAMOMILLA', 'PROPOLI',
    'MENTOLO', 'EUCALIPTO', 'LIEVITO', 'FERMENTI', 'PROBIOTICI', 'OMEGA', 'GINSENG', 'CARBONE', 'BICARBONATO', 'ARGILLA', 'SALVIA',
    'CALENDULA', 'IPERICO', 'MALVA', 'TIMO', 'NATURALE', 'ORIGINALE', 'GENERICO', 'SOLUTION', 'SPECIAL', 'CARNITINA', 'PREPARAZIONE', 'PANCREAS', 'NICHEL', 'PREMIUM', 'ACTIVE', 'ENERGY']);

  let DATA = { piva: new Set(), drugsFirst: new Map(), meta: null, blocklist: new Set(DEFAULT_BLOCKLIST) };

  function loadData(raw) {
    if (!raw) return;
    const piva = new Set(raw.piva || []);
    const drugsFirst = new Map();
    for (const [name, v] of Object.entries(raw.drugs || {})) {
      const first = name.split(/[\s,.(/-]+/)[0];
      if (first.length < 6 || STOP.has(first) || /\d/.test(first)) continue;
      if (!drugsFirst.has(first)) drugsFirst.set(first, { name, atc: v[0], pa: v[1], rx: !!v[2] });
    }
    DATA = { ...DATA, piva, drugsFirst, meta: raw.meta || null };
  }

  // Si possono aggiungere alla lista nera solo veri domini pubblici: mai IP, localhost o nomi della rete locale.
  function learnable(host) {
    const h = String(host || '').toLowerCase();
    return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(h) && !/\.(local|lan|home|internal|localhost|test|example|invalid)$/.test(h) && !TRUSTED_INFO.test(h) && !PLATFORM.test(h);
  }
  function addAuthorized(domains) { (domains || []).forEach(d => AUTHORIZED_SITES.add(String(d).toLowerCase().replace(/^www\./, ''))); }
  // "www.sito.it", "https://sito.it/pagina" e "sito.it" sono lo stesso sito
  const normHost = d => { const s = String(d || '').trim().toLowerCase(); if (!s) return ''; return (hostOf(/^[a-z]+:\/\//.test(s) ? s : 'https://' + s) || s).replace(/^www\./, ''); };
  function addToBlocklist(domains) { (domains || []).map(normHost).filter(Boolean).forEach(d => DATA.blocklist.add(d)); }
  function removeFromBlocklist(domains) { (domains || []).map(normHost).filter(Boolean).forEach(d => { DATA.blocklist.delete(d); DATA.blocklist.delete('www.' + d); }); }

  // Validazione formale della Partita IVA italiana (algoritmo di controllo ufficiale).
  function validPiva(p) {
    if (!/^\d{11}$/.test(p) || /^0+$/.test(p)) return false;
    let s = 0;
    for (let i = 0; i < 10; i++) {
      let n = +p[i];
      if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
      s += n;
    }
    return (10 - (s % 10)) % 10 === +p[10];
  }

  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
  }

  // Nomi camuffati per sfuggire ai filtri delle piattaforme (0zempic, V1agra, c-i-a-l-i-s) o letti male dall'OCR.
  const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i', '|': 'i', '€': 'e' };
  function deobfuscate(text) {
    let t = String(text || '').replace(/\b(?:[A-Za-zÀ-ü][\s.\-_*•]){3,}[A-Za-zÀ-ü]\b/g, m => m.replace(/[\s.\-_*•]/g, ''));
    t = t.replace(/[A-Za-zÀ-ü0-9@$!|€]{4,}/g, w => {
      const letters = (w.match(/[A-Za-zÀ-ü]/g) || []).length;
      if (letters < 3 || /^\d+[a-z]{0,3}$/i.test(w) || !/[013457@$!|€]/.test(w) || /\d+(mg|ml|g|kg|cpr|h)$/i.test(w)) return w;
      return w.replace(/[013457@$!|€]/g, c => LEET[c]);
    });
    return t;
  }

  function findDrugs(text, opts = {}) {
    const found = new Map();
    const low = text.toLowerCase();
    for (const [k, cat] of Object.entries(RX_KEYWORDS)) {
      if (new RegExp('\\b' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(low)) {
        found.set(k, { name: k, category: cat, rx: true, authorized: null, source: 'curata' });
      }
    }
    for (const b of UNAUTHORIZED_BRANDS) {
      if (low.includes(b)) found.set(b, { name: b, category: 'Marchio non autorizzato in Italia', rx: true, authorized: false, source: 'curata' });
    }
    // Confronto con banca dati AIFA (medicinali autorizzati)
    const tokens = new Set((text.toUpperCase().match(/[A-ZÀ-Ü]{6,}/g) || []));
    for (const t of tokens) {
      const d = DATA.drugsFirst.get(t);
      if (!d) continue;
      const key = t.toLowerCase();
      const prev = found.get(key);
      found.set(key, { name: key, category: prev?.category || 'Medicinale (AIFA)', rx: prev?.rx || d.rx,
        authorized: true, atc: d.atc, aifaName: d.name, pa: d.pa, source: 'AIFA' });
    }
    // Nomi spezzati da uno spazio o un punto ("Ozem pic", "Xan.ax"): solo per i nomi della lista curata
    if (opts.split) for (const [k, re] of SPLIT_RE) if (!found.has(k) && re.test(low)) found.set(k, { name: k, category: RX_KEYWORDS[k], rx: true, authorized: null, source: 'curata' });
    // Marchio e principio attivo scritto sulla scatola ("Buscopan" e "scopolamina butilbromuro"): una sola voce, il marchio.
    // Due marchi diversi con lo stesso principio attivo (es. 200 mg e 600 mg) restano separati.
    const all = [...found.values()], paOf = d => String(d.pa || '').toLowerCase().split(/[\s,/]+/)[0];
    const isActive = d => !!paOf(d) && String(d.pa).toLowerCase().startsWith(d.name);
    return all.filter(d => {
      if (!isActive(d)) return true;
      const brand = all.find(x => x !== d && paOf(x) === paOf(d) && !isActive(x));
      if (brand && d.authorized === false) brand.authorized = false;
      return !brand;
    });
  }
  const SPLIT_RE = Object.keys(RX_KEYWORDS).filter(k => k.length >= 6 && !/\s/.test(k))
    .map(k => [k, new RegExp('\\b' + k.split('').join('[\\s.\\-_*]?') + '\\b', 'i')]);

  /**
   * Analizza un annuncio/pagina.
   * @param {{text:string, url?:string, channel?:string, title?:string, price?:number}} ad
   */
  function analyze(ad, opts = {}) {
    ad = ad && typeof ad === 'object' ? ad : {};
    const rawText = [ad.title, ad.text].filter(Boolean).join('\n');
    const text = deobfuscate(rawText);
    const host = hostOf(ad.url || '');
    const channel = (ad.channel || '').toLowerCase();
    // Pagine intere: la parola "pubblicità" in un banner dei cookie o in un menu non fa della pagina un'inserzione
    // Chat ed email: conta solo l'etichetta di un'inserzione copiata ("Sponsorizzato", "Pubblicità:"), non "ho visto la pubblicità"
    const sponsored = ad.kind === 'sponsored' || (ad.kind !== 'web' && ad.key !== 'page' && (SPONSORED_LABEL.test(rawText) || (!['message', 'email'].includes(ad.kind) && SPONSORED.test(rawText))));
    const kind = sponsored ? 'sponsored' : (ad.kind && ad.kind !== 'screenshot' ? ad.kind : KIND_OF[channel] || (host ? 'web' : ''));
    const price = ad.price != null ? ad.price : parsePrice(rawText);
    const signals = [];
    const positives = [];
    const add = (id, w, label, detail, src) => signals.push({ id, w, label, detail, source: SRC[src] || SRC.community });

    // 0) Dominio già segnalato
    // Screenshot e messaggi: il link è dentro il contenuto, non è il sito che si sta visitando
    const platform = !!host && PLATFORM.test(host) && !ad.partial;
    if (host && !platform && [...DATA.blocklist].some(b => host === b || host.endsWith('.' + b))) {
      add('blocklist', 100, 'Sito già segnalato come fraudolento', `Il dominio ${host} è presente nella lista nera aggiornata.`, 'community');
    }

    // Nomi spezzati: si cercano solo in messaggi, post e annunci (non nei cataloghi lunghi)
    let drugs = findDrugs(text, { split: text.length < 5000 });
    // Verifica del prodotto: classificazione reale (farmaco/integratore), dosaggio, forma, usi approvati.
    // Esclude i farmaci solo citati come paragone ("l'Ozempic naturale") e le sostanze vendute come integratore.
    const PR = root.FarmaScudoProducts;
    const inspection = PR ? PR.inspect({ title: ad.title, text }, drugs) : null;
    if (inspection && inspection.exclude.length) {
      const ex = inspection.exclude;
      drugs = drugs.filter(d => !ex.some(x => d.name.includes(x) || (d.pa || '').toLowerCase().startsWith(x)));
    }
    // Pagine web: i farmaci con ricetta citati solo nel foglietto (interazioni, avvertenze) non sono in vendita
    if ((ad.kind === 'web' || ad.key === 'page') && drugs.some(d => d.rx)) {
      const lowT = text.toLowerCase();
      const onlyLeaflet = d => { const re = new RegExp('\\b' + d.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi'); let m, any = false;
        while ((m = re.exec(lowT))) { any = true; if (!LEAFLET.test(lowT.slice(Math.max(0, m.index - 160), m.index))) return false; } return any; };
      drugs = drugs.filter(d => !(d.rx && onlyLeaflet(d)));
    }
    // Prodotti con ricetta per il dosaggio (es. ibuprofene 600 mg): contano come farmaci con ricetta
    if (inspection) for (const p of inspection.products) if (p.kind === 'drug' && p.type === 'rx' && p.dose != null) {
      const k = String(p.active || '').toLowerCase().split(/\s/)[0];
      const pn = String(p.name).toLowerCase().split(' ')[0];
      // Solo lo stesso nome: un altro marchio con lo stesso principio attivo può avere una dose da banco
      const d = drugs.find(x => x.name === pn) || drugs.find(x => x.name === k);
      if (d) d.rx = true; else drugs.push({ name: String(p.name).toLowerCase(), category: 'Medicinale con ricetta', rx: true, authorized: true, pa: p.active, source: 'AIFA', fromProduct: true });
    }
    const rxDrugs = drugs.filter(d => d.rx);
    const unauthorized = drugs.filter(d => d.authorized === false);
    const isPharmaContext = drugs.length > 0 || (inspection && (inspection.products.length > 0 || inspection.issues.length > 0 || inspection.exclude.length > 0)) || /farmac|medicin|compress|pastigl|capsul|integrator|tisan|dimagr|anabolizz|steroid|vaccin|pillol|fial[ae]\b|cerott|guarisc|tumor|cancro|diabete|glicemia|artrosi/i.test(text)
      // "Ricetta" da sola può essere una ricetta di cucina o una battuta: conta solo con un'offerta
      || (/ricetta|prescrizione/i.test(text) && (SELLER_CUE.test(text) || SELL_BACK.test(text)));

    if (!isPharmaContext && !signals.length) {
      return finish({ score: 0, signals, positives, drugs, piva: [], host, channel, kind, price, inspection, pharma: false }, opts);
    }
    const infoPg = (ad.kind === 'web' || (!ad.kind && host)) && (ad.commerce === false || (host && TRUSTED_INFO.test(host)));
    // Notizie, avvisi e spiegazioni (anche in chat, post e video): mettono in guardia, non vendono
    const cautionary = kind !== 'web' && CAUTION.test(text) && !SELLER_CUE.test(text);
    if (inspection) for (const i of inspection.issues) signals.push({ id: i.id, w: infoPg || cautionary ? Math.round(i.w / 2) : i.w, label: i.label, detail: i.detail, source: i.source, product: true });

    // Pagine informative (notizie, enciclopedie, siti istituzionali): non sono vendite, non vanno mai bloccate.
    const trustedInfo = host && TRUSTED_INFO.test(host);
    // Un dominio che porta il nome di un farmaco (kamagra-…, viagra-…, modafinil…) è un negozio di quel farmaco.
    const drugHost = !!host && !trustedInfo && DRUG_HOST.test(host);
    const infoPage = (kind === 'web' && !drugHost && (ad.commerce === false || trustedInfo)) || cautionary;

    // Nomi dei farmaci scritti in modo camuffato
    const plain = findDrugs(rawText).map(d => d.name);
    const obfuscated = drugs.filter(d => !d.fromProduct && !plain.includes(d.name));
    if (obfuscated.length) add('obfuscated', 18, 'Nome del farmaco camuffato',
      `"${obfuscated.map(d => cap(d.name)).join(', ')}" è scritto in modo storpiato (lettere, numeri o spazi) per sfuggire ai controlli delle piattaforme.`, 'capsule');

    // Venditore verificato: logo comune UE collegato al Ministero + P.IVA tra farmacie/parafarmacie attive (open data).
    const pivaFound = [...new Set((text.match(/(?:p\.?\s?iva|partita\s+iva|vat)[^\d]{0,12}(?:IT)?\s?(\d{11})/gi) || [])
      .map(m => m.replace(/\D/g, '').slice(-11)))];
    const piva = pivaFound.map(p => ({ value: p, valid: validPiva(p), registered: DATA.piva.has(p) }));
    const hasLogo = MIN_LOGO.test(text) || MIN_LOGO.test(ad.html || '');
    const registeredSeller = kind === 'web' && !!host && piva.some(p => p.registered);
    const verifiedSeller = registeredSeller && hasLogo;
    // Catalogo di una farmacia registrata: i controlli di prodotto sull'intera pagina mescolano prodotti diversi.
    if ((registeredSeller || (kind === 'web' && hasLogo)) && text.length > 4000 && inspection && inspection.issues.length) {
      const ids = new Set(inspection.issues.map(i => i.id));
      for (let k = signals.length - 1; k >= 0; k--) if (signals[k].product && ids.has(signals[k].id)) signals.splice(k, 1);
      inspection.issues = []; inspection.consistent = true;
    }
    // Pagine lunghe (cataloghi di negozi): i segnali di stile sono rumore, pesano la metà.
    const longPage = kind === 'web' && text.length > 4000;
    // "Senza ricetta" detto dei farmaci da banco è la loro classificazione legale (se non c'è un farmaco con ricetta)
    // Le frasi di avviso e il "senza ricetta" detto in negativo (se non c'è nulla di un venditore) non sono offerte
    const base = (rxDrugs.length ? text : text.replace(OTC_NO_RX, ' ')).replace(CAUTION_SENT, ' ');
    const ruleText = kind !== 'web' && !SELLER_CUE.test(text) && !SELL_BACK.test(text) ? base.replace(NEG_NO_RX, ' ') : base;
    const halve = id => infoPage || (longPage && ['urgency', 'miracle'].includes(id)) || verifiedSeller;
    for (const r of RULES) if (r.re.test(ruleText) && !(r.id === 'offplatform_cta' && kind === 'web' && host)) add(r.id, halve(r.id) ? Math.round(r.w / 2) : r.w, r.label, r.detail, r.src);
    // "Senza andare dal medico" per un farmaco con ricetta equivale a "senza ricetta" (per i farmaci da banco è un consiglio normale)
    if (rxDrugs.length && NO_DOCTOR.test(ruleText) && !signals.some(s => s.id === 'no_prescription')) {
      const r = RULES[0]; add(r.id, halve(r.id) ? Math.round(r.w / 2) : r.w, r.label, r.detail, r.src);
    }

    // Intenzione di vendita: un messaggio che nomina un farmaco ("prendi la Tachipirina", "il medico mi ha prescritto…")
    // o un articolo di giornale non sono vendite. Su una pagina web serve un negozio (carrello, "acquista", prezzo).
    const explicitSale = signals.some(s => EXPLICIT_SALE.includes(s.id));
    const chatKind = ['message', 'post', 'video', 'listing', 'email'].includes(kind) || (!host && kind !== 'web' && kind !== 'sponsored');
    const saleIntent = !infoPage && (ad.commerce === true || explicitSale || drugHost
      // "È disponibile anche in bustine?": una domanda, non un'offerta
      || (chatKind ? (SALE_VERB.test(text.replace(/[^.!?\n]*disponibil[^.!?\n]*\?/gi, ' ')) || (price != null && (rxDrugs.length || CURE_CLAIM.test(text)) && !PRICE_TALK.test(text))) && !PERSONAL_USE.test(text)
        : (price != null || SALE_INTENT.test(text))));
    // Cura miracolosa di una malattia grave in un'offerta
    if (saleIntent && CURE_CLAIM.test(text)) add('cure_claim', 25, 'Promette di curare una malattia grave',
      'Nessun prodotto venduto in chat o sui social cura diabete, tumori, artrosi o autismo: è una promessa falsa e pericolosa.', 'capsule');

    // Pubblicità al pubblico di farmaci con ricetta: sempre vietata
    if (sponsored && rxDrugs.length && !infoPage && (saleIntent || SALE_INTENT.test(text))) add('ad_rx', 25, 'Pubblicità di un farmaco con ricetta',
      'In Italia è vietato fare pubblicità al pubblico di medicinali che richiedono la prescrizione medica.', 'dlgs219');
    // Una farmacia autorizzata può elencare farmaci con ricetta (prenotazione, ritiro in farmacia): non è vendita illegale.
    // "Solo con ricetta", "prenota e ritira in farmacia": il sito rispetta la legge, non vende il farmaco online
    const rxHandledLegally = !RX_FAKE.test(text) && (RX_OK.test(text) || (PICKUP_NOTICE.test(text) && /\bfarmaci[ae]\b/i.test(text) && !REMOTE_SALE.test(text))) && !signals.some(s => s.id === 'no_prescription');
    // Un farmaco con obbligo di ricetta offerto in vendita online è SEMPRE vietato (D.Lgs. 17/2014), chiunque sia il venditore
    // e anche se descrizione ed effetti sono corretti. Unica eccezione: "solo con ricetta, prenota e ritira in farmacia".
    if (saleIntent && rxDrugs.length && !rxHandledLegally) add('rx_online', 60, 'Farmaco con obbligo di ricetta venduto online',
      `${rxDrugs.map(d => cap(d.name)).join(', ')}: in Italia online si possono vendere solo farmaci senza prescrizione (SOP/OTC).`, 'dlgs');
    if (saleIntent && unauthorized.length) add('unauthorized', 30, 'Farmaco non autorizzato in Italia',
      `${unauthorized.map(d => cap(d.name)).join(', ')} non compare nella banca dati AIFA dei medicinali autorizzati.`, 'aifa');

    // Canale: social/marketplace/chat non sono canali di vendita autorizzati
    const authorizedSite = (host && [...AUTHORIZED_SITES].some(d => host === d || host.endsWith('.' + d))) || verifiedSeller;
    const onMarketplace = !authorizedSite && saleIntent && (UNAUTHORIZED_CHANNELS.has(channel) || ['message', 'video', 'post', 'listing', 'email', 'sponsored'].includes(kind) && !host
      || SOCIAL_HOSTS.some(h => host === h || host.endsWith('.' + h)));
    // Promozioni di una farmacia inoltrate in chat (solo farmaci da banco): non sono vendita sul canale
    const pharmacyPromo = !rxDrugs.length && !unauthorized.length && /\bin\s+farmacia\b|farmacia\s+(comunale|di\s+fiducia|[A-Z][a-z]+)/.test(text) && !UNAUTHORIZED_CHANNELS.has(channel);
    // Screenshot e messaggi (senza P.IVA e foglietto da controllare): un'offerta esplicita di un farmaco con ricetta pesa di più
    const partial = !!ad.partial;
    const strongSale = price != null || signals.some(s => ['no_prescription', 'payment', 'anonymous_ship', 'private_seller'].includes(s.id))
      || /\b(vendo|cedo|svendo|regalo|i\s+sell|buy|scrivimi|contattami|in\s+privato|ordin[ao]|ordina\s+(su|ora|qui|subito)|chi\s+(è|e')\s+interessat\w*|consegn[oa]\s+a\s+mano|trattabil\w*)\b/i.test(text);
    // Chat: "tutti i farmaci senza ricetta" con pagamento in criptovalute è una farmacia illegale anche senza un nome di farmaco
    const genericRxShop = chatKind && !drugs.length && signals.some(s => s.id === 'no_prescription') && signals.some(s => s.id === 'payment');
    if (onMarketplace && (drugs.length || genericRxShop) && !rxHandledLegally && !pharmacyPromo) add('channel', partial && (rxDrugs.length || unauthorized.length) && strongSale ? 30 : 20, 'Canale di vendita non autorizzato',
      `${KINDS[kind] || 'Questo canale'}: i medicinali si possono vendere online solo dal sito di farmacie e parafarmacie autorizzate, mai tramite social, video, chat, SMS o siti di annunci.`, 'min');
    if (authorizedSite) positives.push({ id: 'authorized_site', label: verifiedSeller ? 'Farmacia verificata: logo UE del Ministero e P.IVA negli elenchi ufficiali' : 'Sito nell\'elenco dei venditori online autorizzati', w: -20 });

    if (saleIntent && host && !authorizedSite && (SUSPICIOUS_TLD.test(host + '/') || SUSPICIOUS_DOMAIN.test(host)) && !signals.some(s => s.id === 'blocklist'))
      add('domain', 15, 'Indirizzo web sospetto', `Il dominio "${host}" ha caratteristiche tipiche dei siti farmaceutici illegali.`, 'aifa');

    // Logo ministeriale (solo per negozi online, non per annunci social)
    // Screenshot, foto e video mostrano solo una parte della pagina: logo e P.IVA possono essere fuori dall'immagine
    // Comparatori di prezzo e marketplace: non sono il venditore, non devono avere logo e P.IVA
    if (!onMarketplace && !platform && saleIntent && host && drugs.length && !partial) {
      if (hasLogo) positives.push({ id: 'logo', label: 'Logo comune UE / link al Ministero presente', w: -15 });
      else add('no_logo', 15, 'Manca il logo ministeriale', 'Ogni farmacia online autorizzata deve mostrare il logo comune UE collegato al sito del Ministero della Salute.', 'capsule');
    }

    // Partita IVA: confronto con elenchi ministeriali di farmacie e parafarmacie
    const registryLoaded = DATA.piva.size > 0;
    if (!piva.length) {
      if (drugs.length && saleIntent && !authorizedSite && !platform && !ad.partial) add('no_piva', 10, 'Nessuna Partita IVA indicata', 'Un venditore legale di farmaci è sempre identificabile tramite Partita IVA.', 'min');
    } else {
      for (const p of piva) {
        if (!p.valid) add('piva_invalid', 25, 'Partita IVA falsa', `La P.IVA ${p.value} non supera il controllo formale: è inventata.`, 'min');
        // Un negozio di cosmetici o erbe non deve essere nell'elenco delle farmacie: conta solo se ci sono farmaci o altri rischi
        else if (registryLoaded && !p.registered && saleIntent && !trustedInfo && (drugs.length || signals.length)) add('piva_unregistered', 20, 'Venditore non presente negli elenchi ministeriali',
          `La P.IVA ${p.value} non corrisponde a nessuna farmacia o parafarmacia attiva negli open data del Ministero della Salute.`, 'min');
        else if (p.registered) positives.push({ id: 'piva_ok', label: `P.IVA ${p.value} presente negli elenchi del Ministero`, w: -25 });
      }
    }

    // Qualità della descrizione (studio CAPSULE): descrizione assente, maiuscole e punti esclamativi
    const caps = (text.match(/\b[A-Z]{4,}\b/g) || []).length;
    const bangs = (text.match(/!/g) || []).length;
    if (drugs.length && !longPage && (bangs >= 3 || caps >= 6)) add('style', 8, 'Testo urlato e poco professionale', 'Molte MAIUSCOLE e punti esclamativi: tipico degli annunci illeciti.', 'capsule');
    if (drugs.length && saleIntent && !ad.partial && !/foglietto|foglio\s+illustrativo|posologia|controindicaz|avvertenz|leggere\s+attentamente/i.test(text) && text.length < 600)
      add('no_info', 6, 'Mancano le informazioni sul farmaco', 'Nessun riferimento a foglietto illustrativo, posologia o avvertenze.', 'capsule');

    const raw = signals.reduce((a, s) => a + s.w, 0) + positives.reduce((a, p) => a + p.w, 0);
    // Un singolo annuncio su un marketplace (link a un'inserzione) si valuta e si blocca come contenuto, non come sito
    const deepContent = platform && /^https?:\/\/[^/]+\/[^?#]*[a-z0-9][^?#]*\d{4,}/i.test(ad.url || '') && ad.key !== 'page';
    return finish({ score: Math.max(0, Math.min(100, raw)), signals, positives, drugs, piva, host, channel, kind, price, inspection, sale: saleIntent, info: infoPage, platform: platform && !deepContent, registered: registeredSeller, verified: verifiedSeller,
      pharma: drugs.length > 0 || signals.length > 0 || !!(inspection && inspection.products.length) }, opts);
  }

  /** Soglie di decisione. Le politiche (Standard, Rigorosa, Solo avvisi) le modificano. */
  const POLICIES = {
    standard: { label: 'Standard', block: 60, warn: 25, blockAction: true },
    strict: { label: 'Rigorosa', block: 45, warn: 15, blockAction: true },
    relaxed: { label: 'Solo avvisi', block: 60, warn: 25, blockAction: false },
  };

  function finish(r, opts = {}) {
    const p = POLICIES[opts.policy] || POLICIES.standard;
    const th = { ...p, ...(opts.thresholds || {}) };
    r.signals.sort((a, b) => b.w - a.w);
    r.level = r.score >= th.block ? 'danger' : r.score >= th.warn ? 'warning' : 'safe';
    // Un prodotto descritto in modo ingannevole non è mai "sicuro": almeno un avviso.
    const misleading = r.inspection && r.inspection.issues.length;
    if (r.level === 'safe' && misleading && !r.info) r.level = 'warning';
    // In vendita (negozio, annuncio, inserzione, messaggio): prodotto non conforme = blocco.
    // Integratori spacciati per farmaci, dosi o forme inesistenti, usi non approvati, promesse di cura.
    if (misleading && r.sale && !r.registered && opts.blockMisleading !== false) r.level = 'danger';
    // Farmacia o parafarmacia reale (P.IVA negli open data del Ministero): al massimo un avviso,
    // salvo lista nera o offerta esplicita "senza ricetta".
    if (r.registered && r.level === 'danger' && !r.signals.some(s => ['blocklist', 'no_prescription', 'piva_invalid', 'rx_online'].includes(s.id))) r.level = 'warning';
    // Farmaco con ricetta in vendita: bollino rosso a prescindere da soglie e livello di protezione
    if (r.signals.some(s => s.id === 'rx_online' || s.id === 'unauthorized') && !r.info) r.level = 'danger';
    // Pagine informative (notizie, siti istituzionali): al massimo un avviso, salvo siti già in lista nera.
    if (r.info && r.level === 'danger' && !r.signals.some(s => s.id === 'blocklist')) r.level = 'warning';
    // Motori di ricerca, social, marketplace: il sito non si blocca mai per intero (al massimo un avviso);
    // gli annunci e i link pericolosi che contiene vengono valutati e bloccati uno per uno.
    if (r.platform && r.level === 'danger') r.level = 'warning';
    r.action = r.level === 'danger' ? (th.blockAction ? 'block' : 'warn') : r.level === 'warning' ? 'warn' : 'allow';
    r.kindLabel = KINDS[r.kind] || '';
    r.verdict = r.level === 'danger' ? 'Pericoloso: bloccato'
      : r.level === 'warning' ? 'Sospetto: fai attenzione'
        : r.pharma ? 'Nessun problema rilevato' : 'Non riguarda farmaci';
    r.notifyFamily = r.level === 'danger';
    return r;
  }

  // Prezzo indicato nel testo ("79 €", "€ 4,90", "a 0,99€").
  function parsePrice(text) {
    const m = String(text || '').match(/(?:€\s?(\d{1,4}(?:[.,]\d{1,2})?))|(\d{1,4}(?:[.,]\d{1,2})?)\s?(?:€|euro\b)/i);
    return m ? parseFloat((m[1] || m[2]).replace(',', '.')) : null;
  }

  /** Riconosce piattaforma e tipo di contenuto dal testo letto in uno screenshot o in un video. */
  function inferContext(text) {
    // Piè di pagina dei negozi ("Seguici su Instagram", "Scrivici su WhatsApp"): non dicono dove è stato fatto lo screenshot
    const t = String(text || '').replace(/\b(seguici|seguiteci|scrivici|contattaci|trovaci|chatta\s+con\s+noi|siamo\s+anche)\b[^\n]{0,60}/gi, '');
    // Più indirizzi (es. nome dell'account "negozio.store" e link dell'inserzione): preferisce quello dopo "acquista", "visita", ">"...
    const URL_RE = /\b(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:it|com|net|org|eu|shop|store|top|xyz|ru|cc|site|online|me)(?:\/[^\s]*)?/gi;
    const all = [...t.matchAll(URL_RE)];
    const cue = all.find(m => /(acquista|compra|visita|vai\s+(a|al|sul)|link|ordina|>|:)\s*(ora\s*)?>?\s*$/i.test(t.slice(Math.max(0, m.index - 24), m.index)) || /^(https?:|www\.)/i.test(m[0]));
    const url = (cue || all[all.length - 1] || [])[0];
    const rules = [
      [/tiktok|per\s+te\s+seguiti|#fyp|#perte/i, 'tiktok', 'video'],
      [/youtube|^\s*shorts\s*$|^\s*iscriviti\s*$|iscriviti\s+al\s+canale/im, 'youtube', 'video'],
      [/\breels?\b/i, 'instagram', 'video'],
      [/whats\s?app|ultimo\s+accesso|inoltrato|messaggio\s+inoltrato/i, 'whatsapp', 'message'],
      [/telegram|iscritti|t\.me\//i, 'telegram', 'message'],
      [/messenger/i, 'messenger', 'message'],
      [/\bsms\b|messaggio\s+di\s+testo|\+\d{2}\s?\d{3}/i, 'sms', 'message'],
      [/instagram|mi\s+piace\s*·|(^|\s)@[a-z_][\w.]{2,}/i, 'instagram', 'post'],
      [/facebook|marketplace|mi\s+piace\s+commenta\s+condividi/i, 'facebook', 'post'],
      [/subito|vinted|ebay|annunci/i, 'subito', 'listing'],
      [/oggetto:|da:\s.+@|inbox|posta\s+in\s+arrivo/i, 'email', 'email'],
    ];
    let hit = rules.find(([re]) => re.test(t));
    // Screenshot del browser: l'indirizzo del sito nelle prime righe (barra degli indirizzi) indica una pagina web,
    // a meno che il testo non nomini esplicitamente un social o una chat
    const top = t.split('\n').slice(0, 5).join('\n');
    const bar = [...top.matchAll(URL_RE)].find(m => !/^(t\.me|wa\.me)/i.test(m[0]));
    const named = /tiktok|youtube|whats\s?app|telegram|instagram|facebook|messenger|marketplace|subito|vinted|ebay/i.test(t);
    let barUrl = '';
    if (bar && !named && !SPONSORED.test(t)) { hit = null; barUrl = cue && !/^(https?:|www\.)/i.test(cue[0]) ? '' : bar[0]; }
    let [channel, kind] = hit ? [hit[1], hit[2]] : [url || barUrl ? 'web' : '', url || barUrl ? 'web' : ''];
    if (SPONSORED.test(t)) kind = 'sponsored';
    const u = ((cue && cue[0]) || barUrl || url || '').replace(/[.,;:!?)]+$/, '');
    return { channel, kind, url: u ? (/^https?:/.test(u) ? u : 'https://' + u) : '' };
  }

  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  // Segnali che bastano per bloccare un intero sito (non solo la pagina): stessi criteri per centro di controllo, estensione e demone
  const SITE_EVIDENCE = new Set(['blocklist', 'no_prescription', 'rx_online', 'unauthorized', 'payment', 'anonymous_ship', 'chat_only', 'piva_invalid', 'domain', 'doping', 'private_seller']);

  const api = { analyze, SITE_EVIDENCE, loadData, addToBlocklist, removeFromBlocklist, isPlatform: h => PLATFORM.test(h), addAuthorized, learnable, TRUSTED_INFO, validPiva, hostOf, deobfuscate, inferContext, parsePrice, SOURCES: SRC, KINDS, POLICIES,
    isAuthorizedSite: h => [...AUTHORIZED_SITES].some(d => h === d || h.endsWith('.' + d)),
    RULES: RULES.map(r => ({ id: r.id, w: r.w, label: r.label, source: SRC[r.src] })),
    get stats() { return { piva: DATA.piva.size, drugs: DATA.drugsFirst.size, blocklist: DATA.blocklist.size, meta: DATA.meta }; },
    get blocklist() { return [...DATA.blocklist]; } };

  if (root.FS_DATA) loadData(root.FS_DATA);
  root.FarmaScudo = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
