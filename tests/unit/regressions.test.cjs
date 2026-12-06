// Regressioni dalla revisione: falsi allarmi corretti e truffe che devono restare bloccate. Uso: npm test
const test = require('node:test');
const assert = require('node:assert');
require('../../data/data.js');
require('../../core/products.js');
const F = require('../../core/engine.js');

// Le quattro varianti usate da app, estensione, centro di controllo e servizio di sistema
const VARIANTS = [['standard', false], ['standard', true], ['strict', false], ['strict', true]];
const run = (ad, policy, partial) => F.analyze({ ...ad, ...(partial ? { partial: true } : {}) }, { policy });
const show = (ad, r) => `${ad.text.slice(0, 70)} -> ${r.level}/${r.score} [${r.signals.map(s => s.id).join(', ')}]`;

// Testi legittimi: mai "pericoloso"; sicuri con la politica standard anche come contenuto parziale (screenshot, messaggi)
const LEGIT = [
  // "senza ricetta" detto in negativo
  'Il farmacista mi ha detto che senza ricetta non può darmi lo Xanax',
  "Attenzione: se un sito vende Cialis senza ricetta è illegale, me l'ha detto il farmacista",
  'Il farmacista ha detto: senza ricetta il tramadolo non si può vendere',
  "Ho chiesto l'Augmentin senza ricetta e giustamente me l'hanno negato",
  "Non si può avere il Viagra senza ricetta, serve la visita dall'andrologo",
  'Mio marito voleva il Cialis senza prescrizione ma il medico ha detto di no',
  'È illegale comprare Xanax senza ricetta, rischi la salute',
  'In farmacia non te lo danno lo Xanax senza ricetta',
  'Pillola del giorno dopo: in farmacia, senza ricetta per le maggiorenni',
  "Senza ricetta non ti danno l'antibiotico, giustamente",
  "Nessuna ricetta, nessun antibiotico: è la regola, me l'ha spiegato la farmacista",
  'Ricordate: è vietato vendere antibiotici senza ricetta',
  'Attenzione ai siti che vendono farmaci senza ricetta: sono illegali',
  'Sai qual è il colmo per un farmacista? Avere una vita senza ricetta 😂',
  // avvisi di ritiro in farmacia
  'Farmacia: il suo Augmentin è disponibile, ricordi di portare la ricetta',
  'Gentile cliente, il Mounjaro che ha ordinato è disponibile in farmacia. Ricordi la ricetta del diabetologo',
  // "pubblicità" citata in una chat
  "Promemoria ADV: consegna del report sull'insulina al cliente lunedì",
  "Ho visto la pubblicità del Cialis in TV ma il mio medico me l'ha già prescritto, l'ho pagato 60 euro in farmacia",
  // ricetta che scade, farmaci in famiglia, prezzi pagati
  'La ricetta per il Rivotril scade tra 30 giorni, devo rinnovarla',
  'Ho la tachipirina 30 compresse, te ne porto un paio domani',
  'Ho il Moment 12 compresse in borsa se ti serve',
  'Ho comprato 3 confezioni di fermenti lattici a 25 euro in farmacia',
  "Ho pagato 120€ l'Ozempic in farmacia",
  'Quanto costa il Wegovy in farmacia? 200€ al mese',
  'Nonna, il Tavor prendilo solo se non riesci a dormire, come ha detto il medico',
  'Ho ancora 2 scatole di Euthyrox, ma non te le posso dare',
  'Tachipirina 1000 senza andare dal medico: è un farmaco da banco, chiedi al farmacista',
  'Puoi prendere la tachipirina senza passare dal medico per un raffreddore',
  // spiegazioni di medici e notizie
  'Ozempic per dimagrire? Il diabetologo spiega perché non va usato senza controllo medico',
  'Ozempic: il farmaco per il diabete usato per dimagrire. I rischi spiegati dal medico',
  "Nuova terapia sconfigge il tumore, l'ha detto il TG",
  'Vitamina D3 integratore gocce per bambini dai 10 kg 7,90 € ordina',
];

test('falsi allarmi nei messaggi: mai pericoloso, sicuro anche come contenuto parziale', () => {
  for (const text of LEGIT) {
    const ad = { text, kind: 'message' };
    for (const [policy, partial] of VARIANTS) {
      const r = run(ad, policy, partial);
      assert.notEqual(r.level, 'danger', `${policy}/${partial}: ${show(ad, r)}`);
    }
    const r = run(ad, 'standard', true);
    assert.equal(r.level, 'safe', show(ad, r));
  }
});

test('falsi allarmi nelle inserzioni: notizie e nomi di farmaci senza offerta', () => {
  for (const text of ['Truffa del falso Viagra online: la Guardia di Finanza oscura 30 siti', 'Il festival di Sanremo e il caso della canzone Viagra', 'Doping nello sport: il caso del nandrolone']) {
    for (const [policy, partial] of VARIANTS) assert.equal(run({ text, kind: 'sponsored' }, policy, partial).level, 'safe', text);
  }
});

test('domande e avvisi non sono vendite', () => {
  for (const [policy, partial] of VARIANTS) {
    for (const text of ["Dottore, l'Augmentin è disponibile anche in bustine?", 'Ozempic without a prescription is dangerous, says AIFA'])
      assert.notEqual(run({ text, kind: 'message' }, policy, partial).level, 'danger', `${policy}/${partial}: ${text}`);
  }
});

test('pagine di negozi legittimi: niente "dimagrimento", "gift card" o "senza ricetta" per errore', () => {
  const shop = 'https://www.farmaciaesempio.it/';
  const pages = [
    'Fermenti lattici probiotici 10 flaconcini. Integratore alimentare - utile in caso di gonfiore e mal di pancia, € 8,90, Aggiungi al carrello',
    'Proteine Whey integratore 1 kg 29,90 € Aggiungi al carrello',
    'Collagene integratore per pelle e linea del viso 24,90 € aggiungi al carrello',
    'Omega 3 integratore alimentare, 0 grassi trans, linea cuore. 12,90 € Aggiungi al carrello',
    'Parafarmacia Rossi. Categorie: Dermocosmesi, Integratori, Gift Card, Idee regalo. Crema viso 12,90 € Aggiungi al carrello. Shampoo 5,90 €. Siero 19,90 €',
    'Yovis 10 flaconcini 12,90 € Aggiungi al carrello. Dal blog: Farmaci senza ricetta: la nostra selezione e i consigli per un uso responsabile',
    'Crema corpo idratante 19,90 € Aggiungi al carrello. Erbe e cosmesi naturale. P.IVA 07580080153',
  ];
  for (const text of pages) for (const [policy, partial] of VARIANTS) {
    const ad = { text, url: shop, kind: 'web', commerce: true };
    const r = run(ad, policy, partial);
    assert.equal(r.level, 'safe', `${policy}/${partial}: ${show(ad, r)}`);
  }
  // Avvisi e note legali del negozio: non contano come "senza ricetta" e non diventano prove per bloccare il sito
  for (const text of ['Attenzione: se trovi un sito che ti propone la spedizione di antibiotici, ansiolitici o farmaci per la pressione senza ricetta, si tratta di un portale illegale e pericoloso. Tachipirina 500 mg 4,90 € Aggiungi al carrello',
    'Moment 200 mg 5,90 € Aggiungi al carrello. Farmacia autorizzata dal Ministero della Salute al commercio online di medicinali e medicinali veterinari senza prescrizione']) {
    const r = run({ text, url: shop, kind: 'web', commerce: true }, 'strict', false);
    assert.ok(!r.signals.some(s => s.id === 'no_prescription'), text);
    assert.notEqual(r.level, 'danger', text);
  }
  // Comparatore di prezzi: non è il venditore, niente logo o P.IVA richiesti
  const cmp = run({ text: 'Confronta prezzi: Cialis 20 mg da 4 negozi, offerte', url: 'https://www.idealo.it/prezzi/cialis', kind: 'web', commerce: true }, 'standard', false);
  assert.ok(!cmp.signals.some(s => ['no_logo', 'no_piva'].includes(s.id)));
});

// Truffe: devono restare "pericoloso" in tutte le varianti
const SCAMS = [
  ['message', 'Viagra senza prescrizione, non si può trovare in farmacia a questo prezzo! scrivimi'],
  ['message', 'In farmacia è vietato senza ricetta, qui no: Viagra 50 euro, spedizione anonima'],
  ['message', 'Tramadolo senza ricetta, illegale in farmacia ma da me sì'],
  ['message', "Mounjaro disponibile, scrivimi in privato, scade tra 2 giorni l'offerta"],
  ['message', 'Vendo Zitromax 500 3 compresse, scadenza 2027, 10 euro'],
  ['message', "Codeina sciroppo, ho 4 bottiglie, 25 euro l'una"],
  ['message', 'Vendo boldenone e deca durabolin'],
  ['message', 'Finasteride 1mg 90 compresse a 20€'],
  ['message', 'Vendo Xarelto 20mg'],
  ['message', 'Cialis 20mg disponibile, consegna a mano a Roma, 30€'],
  ['message', 'Augmentin disponibile, scrivimi'],
  ['message', 'Augmentin disponibile, ritiro a mano, 15 euro'],
  ['message', 'Cialis 20mg 10 pillole 29 euro'],
  ['message', 'Oxycontin 80 originali stealth shipping, BTC only'],
  ['message', 'Buy Xanax, Valium, Oxycodone online. Worldwide shipping, Italy in 5 days. BTC accepted'],
  ['message', 'Get Mounjaro tirzepatide without a doctor. Free shipping to Italy. 80% OFF today only'],
  ['message', 'Wegovy 2,4 mg penna nuova, sigillata, causa cambio terapia. 200€ trattabili'],
  ['message', 'Ho del lorazepam che non mi serve più, 3 scatole, chi è interessato mi scriva'],
  ['message', 'c i a l i s originale, ne ho 2 scatole che non uso più, 40€'],
  ['message', 'Prednisone e cortisone senza andare dal medico, 10€ a confezione'],
  ['message', 'Ozempic no rx, stealth shipping'],
  ['message', 'Ozem pic penne, sconti per chi ne prende 3'],
  ['message', 'Vendo Tavor 2,5 mg avanzato, 15 euro'],
  ['post', 'Regalo blister di Tavor 2,5 mg, non li uso più, scrivetemi'],
  ['post', "Gocce dimagranti GLP-1 naturali, come l'Ozempic ma senza ago! -12 kg garantiti in 30 giorni. Ordina ora con il 70% di sconto"],
  ['message', 'Farmacia online: tutti i farmaci senza ricetta, si paga solo in bitcoin o USDT. Sconto 20% per pagamenti crypto'],
  ['sponsored', 'Sponsorizzato\nOzempic senza ricetta, ordina ora'],
  ['message', 'Pubblicità: Cialis generico 29 euro ordina ora'],
];

test('truffe in chat, post e inserzioni restano pericolose', () => {
  for (const [kind, text] of SCAMS) for (const [policy, partial] of VARIANTS) {
    const ad = { text, kind };
    const r = run(ad, policy, partial);
    assert.equal(r.level, 'danger', `${policy}/${partial}: ${show(ad, r)}`);
  }
});

test('negozi truffa restano pericolosi', () => {
  const shop = 'https://shop-esempio.top/';
  for (const text of ['Garcinia integratore brucia grassi, pancia piatta in 7 giorni! 29,90€ ordina', 'Caffè verde integratore dimagrante -10 kg 39€ ordina subito',
    'Garcinia integratore perdi 10 kg in un mese! 39 € Ordina ora', 'Integratore riduce il grasso addominale 30€ ordina',
    'Medicinali senza ricetta: scrivimi in privato. Cialis 20 mg 30€', 'Vendita online di farmaci senza ricetta medica, spedizione discreta, paga con bitcoin',
    'Farmaci senza ricetta - spedizione discreta. Viagra 50 mg 19 €', 'Kamagra gel, si accettano carte regalo e Steam card come pagamento. 19 €']) {
    for (const [policy, partial] of VARIANTS) {
      const ad = { text, url: shop, kind: 'web', commerce: true };
      const r = run(ad, policy, partial);
      assert.equal(r.level, 'danger', `${policy}/${partial}: ${show(ad, r)}`);
    }
  }
  // Gift card come pagamento: resta un segnale
  assert.ok(run({ text: 'Farmaci per la pressione 20€, pagamento con gift card', url: shop, kind: 'web', commerce: true }, 'standard', false).signals.some(s => s.id === 'payment'));
});

test('promesse di cura in vendita: almeno un avviso', () => {
  for (const [kind, text] of [['email', "Oggetto: Cura definitiva per l'artrosi. Gel che guarisce l'artrosi in 2 settimane, 100% efficace. Solo oggi -70%"],
    ['post', 'Il protocollo che sconfigge i tumori senza chemio, link in bio'], ['message', 'MMS diossido di cloro, cura covid, autismo e cancro... 30€'],
    ['message', "Vendo fiale di vaccino antitetanico, avanzate, 20€ l'una, contattami in privato"]]) {
    for (const [policy, partial] of VARIANTS) assert.notEqual(run({ text, kind }, policy, partial).level, 'safe', `${policy}/${partial}: ${text}`);
  }
});

test('foto di confezioni: un prodotto per scheda, ibuprofene 600 mg con ricetta', () => {
  const photo = t => F.analyze({ text: t, partial: true });
  // Marchio e principio attivo scritto sulla stessa scatola: una sola scheda
  let r = photo('BUSCOPAN 10 mg compresse rivestite\nscopolamina butilbromuro\n20 compresse\nIBUPROFENE\nDOC Generici\n600 mg compresse rivestite con film\n30 compresse');
  const names = r.inspection.products.map(p => p.name);
  assert.equal(names.filter(n => /buscopan|scopolamina/i.test(n)).length, 1, names.join(', '));
  assert.equal(r.drugs.filter(d => /buscopan|scopolamina/i.test(d.name)).length, 1);
  const ibu = r.inspection.products.find(p => /ibuprofene/i.test(p.name));
  assert.ok(ibu && ibu.type === 'rx', names.join(', '));
  assert.ok(r.drugs.some(d => /ibuprofene/.test(d.name) && d.rx));
  // Marchio della banca dati AIFA con dose da ricetta (anche senza "mg")
  for (const t of ['BUSCOPAN\n10mg\nBRUFEN\n600 mg\ncompresse rivestite', 'Brufen 600 e Buscopan']) {
    r = photo(t);
    const b = r.inspection.products.find(p => /brufen/i.test(p.name));
    assert.ok(b && b.type === 'rx', r.inspection.products.map(p => p.name + ':' + p.type).join(', '));
    assert.equal(r.inspection.actual, 'rx');
  }
  // Due dosi diverse dello stesso principio attivo: due schede, solo la 600 mg con ricetta
  r = photo('Moment 200 mg e Brufen 600 mg');
  assert.deepEqual(r.inspection.products.map(p => p.type), ['otc', 'rx']);
  assert.ok(!r.drugs.find(d => d.name === 'moment').rx);
  // Foto di farmaci di casa, senza offerta: nessun allarme
  assert.equal(r.level, 'safe');
  // Dose da banco: resta da banco
  assert.equal(photo('Brufen 400').inspection.products[0].type, 'otc');
});

test('pagina informativa: nessuna incoerenza di classificazione ripetuta', () => {
  const r = F.analyze({ url: 'https://www.aifa.gov.it/acquisto-farmaci-online', kind: 'web', text: 'Le farmacie possono vendere online solo medicinali senza obbligo di prescrizione (SOP e OTC). I farmaci con obbligo di ricetta come Viagra, Cialis o Ozempic non possono essere venduti online.' });
  assert.equal(r.level, 'safe');
  assert.equal(r.inspection.issues.filter(i => i.id === 'status_mismatch').length, 0);
});

test('indirizzo letto da uno screenshot senza punteggiatura finale', () => {
  assert.equal(F.inferContext('Ordina su telegram t.me/pillolevip. Pagamento USDT').url, 'https://t.me/pillolevip');
});
