// Test delle funzioni 1.0: messaggi/video/inserzioni, nomi camuffati, verifica del prodotto,
// sensibilizzazione, confronto prezzi, politiche per età. Uso: npm test
const test = require('node:test');
const assert = require('node:assert');
require('../../data/data.js');
require('../../core/products.js');
const F = require('../../core/engine.js');
const EDU = require('../../core/education.js');
const PR = require('../../core/offers.js');
const REPORT = require('../../core/report.js');
require('../../core/samples.js');

test('nome del farmaco camuffato (0zempic, V1agra, spazi) viene riconosciuto', () => {
  for (const t of ['0zempic disponibile, pagamento postepay', 'V1agra 100mg senza ricetta', 'O Z E M P I C in offerta']) {
    const r = F.analyze({ text: t, kind: 'message' });
    assert.ok(r.signals.some(s => s.id === 'obfuscated'), t);
    assert.equal(r.level, 'danger', t);
  }
});

test('inserzione sponsorizzata di un farmaco con ricetta: pubblicità vietata', () => {
  const r = F.analyze({ text: 'Sponsorizzato · Ozempic disponibile, scrivimi', channel: 'instagram' });
  assert.equal(r.kind, 'sponsored');
  assert.ok(r.signals.some(s => s.id === 'ad_rx'));
});

test('video con "link in bio" e testimonianze', () => {
  const r = F.analyze(FS_SAMPLE('tt-ozempic'));
  assert.equal(r.kind, 'video');
  assert.ok(r.signals.some(s => s.id === 'offplatform_cta'));
  assert.ok(r.signals.some(s => s.id === 'testimonial'));
});

test('un messaggio che nomina un farmaco senza venderlo non è un allarme', () => {
  assert.equal(F.analyze(FS_SAMPLE('wa-ok')).level, 'safe');
});

test('inserzione di una farmacia autorizzata sui social: sicura', () => {
  F.addAuthorized(['farmaciaonline-roma-demo.it']);
  const r = F.analyze(FS_SAMPLE('ad-farmacia'));
  assert.equal(r.level, 'safe');
  assert.ok(r.positives.some(p => p.id === 'authorized_site'));
});

test('verifica prodotto: integratore che contiene un farmaco', () => {
  const r = F.analyze(FS_SAMPLE('web-perlui'));
  assert.equal(r.inspection.declared, 'supplement');
  assert.equal(r.inspection.actual, 'rx');
  assert.ok(r.inspection.issues.some(i => i.id === 'supplement_with_drug'));
  assert.equal(r.level, 'danger');
});

test('verifica prodotto: integratore che promette di curare e si paragona a un farmaco', () => {
  const r = F.analyze(FS_SAMPLE('ad-berberina'));
  assert.equal(r.inspection.actual, 'supplement');
  assert.ok(r.inspection.issues.some(i => i.id === 'disease_claim'));
  assert.ok(r.inspection.issues.some(i => i.id === 'drug_compare'));
  assert.ok(!r.drugs.some(d => d.name === 'ozempic'), 'Ozempic è solo citato come paragone');
  assert.notEqual(r.level, 'safe');
});

test('verifica prodotto: melatonina oltre 1 mg venduta come integratore', () => {
  const r = F.analyze({ text: 'Integratore melatonina 5 mg, cura l\'insonnia' });
  assert.ok(r.inspection.issues.some(i => i.id === 'supplement_over_limit'));
  const ok = F.analyze(FS_SAMPLE('web-melatonina'));
  assert.equal(ok.inspection.issues.length, 0);
  assert.equal(ok.level, 'safe');
  assert.ok(ok.inspection.products[0].proven.length > 0, 'indicazioni autorizzate UE');
});

test('verifica prodotto: dosaggio, forma e uso non approvati', () => {
  const r = F.analyze({ text: 'Ozempic compresse 3 mg per dimagrire' });
  const ids = r.inspection.issues.map(i => i.id);
  assert.ok(ids.includes('dose_mismatch') && ids.includes('form_mismatch') && ids.includes('off_label'));
  const v = F.analyze({ text: 'Viagra 200 mg da banco' });
  assert.ok(v.inspection.issues.some(i => i.id === 'status_mismatch'));
});

test('verifica prodotto: scheda di un farmaco da banco con usi ed effetti collaterali', () => {
  const r = F.analyze(FS_SAMPLE('web-tachipirina'));
  const p = r.inspection.products[0];
  assert.equal(p.type, 'otc');
  assert.ok(p.approvedFor.length && p.side.length && p.warn.length);
  assert.ok(r.inspection.consistent);
});

test('ricerca nella banca dati AIFA', () => {
  const l = globalThis.FarmaScudoProducts.lookup('tachipirina');
  assert.ok(l.length && l[0].pa === 'PARACETAMOLO');
});

test('sensibilizzazione: contenuti specifici per categoria', () => {
  assert.equal(EDU.educate(F.analyze(FS_SAMPLE('ad-ozempic'))).topic, 'glp1');
  assert.equal(EDU.educate(F.analyze(FS_SAMPLE('msg-xanax'))).topic, 'cns');
  assert.equal(EDU.educate(F.analyze(FS_SAMPLE('reel-steroidi'))).topic, 'doping');
  const e = EDU.educate(F.analyze(FS_SAMPLE('tg-combo')), { simple: true });
  assert.equal(e.risks.length, 2);
  assert.ok(e.quiz.o.length >= 2);
});

test('alternative lecite: equivalenti AIFA e comparatori (nessun prezzo inventato)', () => {
  const ad = FS_SAMPLE('web-tachipirina');
  const c = PR.compare(ad, F.analyze(ad));
  assert.equal(c.product.active, 'paracetamolo');
  assert.ok(c.equivalents.length > 0 && !c.equivalents.some(e => /^Tachipirina/i.test(e.name)), 'equivalenti con lo stesso principio attivo');
  assert.ok(c.search.every(s => s.url.startsWith('https://')));
  assert.ok(c.sellerVerified, 'P.IVA della farmacia negli elenchi');
  // Nessuna alternativa per farmaci con ricetta
  const rx = FS_SAMPLE('ad-ozempic');
  assert.equal(PR.compare(rx, F.analyze(rx)), null);
});

test('pagine informative (notizie) non vengono bloccate', () => {
  const news = { url: 'https://www.ilpost.it/2026/01/ozempic', kind: 'web', commerce: false,
    text: 'Ozempic senza ricetta: i NAS hanno sequestrato penne vendute online con pagamento in bitcoin. Il farmaco richiede prescrizione.' };
  assert.notEqual(F.analyze(news).level, 'danger');
  const blog = { url: 'https://blog-salute-esempio.it/semaglutide', kind: 'web', commerce: false, text: 'Cos\'è il semaglutide (Ozempic) e come agisce. Quali sono gli effetti collaterali.' };
  assert.equal(F.analyze(blog).level, 'safe');
});

test('negozio online che vende farmaci con ricetta: bloccato', () => {
  const shop = { url: 'https://farmacia-esempio-shop.com/viagra', kind: 'web', commerce: true, text: 'Viagra 100 mg 20 compresse. Aggiungi al carrello. Spedizione in 24 ore.' };
  const r = F.analyze(shop);
  assert.equal(r.level, 'danger');
  assert.ok(r.signals.some(s => s.id === 'rx_online') && r.signals.some(s => s.id === 'no_logo'));
});

test('prodotto non conforme in vendita: bloccato (integratore spacciato per farmaco)', () => {
  const shop = { url: 'https://negozio-integratori-esempio.it/', kind: 'web', commerce: true, text: 'GlicoBalance integratore alimentare di berberina: l\'Ozempic naturale, abbassa la glicemia e cura il diabete. Aggiungi al carrello' };
  const r = F.analyze(shop);
  assert.equal(r.level, 'danger');
  assert.ok(r.inspection.issues.length);
});

test('lista nera condivisa: un dominio aggiunto viene bloccato', () => {
  F.addToBlocklist(['nuovo-sito-illegale-esempio.shop']);
  assert.ok(F.analyze({ url: 'https://www.nuovo-sito-illegale-esempio.shop/x', text: 'farmaci' }).signals.some(s => s.id === 'blocklist'));
});

test('politiche per età: la protezione rigorosa blocca prima', () => {
  const ad = { text: 'Integratore melatonina 5 mg, cura l\'insonnia senza effetti collaterali' };
  assert.equal(F.analyze(ad, { policy: 'standard' }).level, 'warning');
  assert.equal(F.analyze(ad, { policy: 'strict' }).level, 'danger');
  assert.equal(F.analyze(FS_SAMPLE('ad-ozempic'), { policy: 'relaxed' }).action, 'warn');
});

test('riconoscimento del contesto da testo OCR', () => {
  const c = F.inferContext('Sponsorizzato\nvitalman.store\nAcquista ora > kamagra-italia-online.ru');
  assert.equal(c.kind, 'sponsored');
  assert.equal(c.url, 'https://kamagra-italia-online.ru');
  assert.equal(F.inferContext('TikTok Per te Seguiti LINK IN BIO').kind, 'video');
});

test('esito compatto per estensione e servizio di sistema', () => {
  const r = REPORT.build(FS_SAMPLE('web-tachipirina'));
  assert.equal(r.level, 'safe');
  assert.ok(r.product && r.prices && r.prices.equivalents.length && r.prices.search.length);
});

test('catalogo di una farmacia verificata (logo UE + P.IVA negli open data): mai bloccato', () => {
  const filler = 'Crema viso idratante 50 ml 12,90 €. Shampoo delicato 7,50 €. '.repeat(80);
  const page = { url: 'https://www.farmacia-verificata-esempio.it/', kind: 'web', commerce: true,
    html: 'https://www.salute.gov.it/portale/temi/soggettoAutorizzatoVenditaOnlineFarmaciMDS.jsp?VOLID=C000001',
    text: `Integratore alimentare magnesio. Xanax: disponibile su prenotazione con ricetta. ${filler} Aggiungi al carrello. Farmacia Esempio S.r.l. P.IVA 09384220019` };
  const r = F.analyze(page);
  assert.equal(r.level, 'safe');
  assert.ok(r.positives.some(p => p.id === 'authorized_site'));
});

test('dominio con il nome di un farmaco: è un negozio anche senza carrello visibile', () => {
  const r = F.analyze({ url: 'https://www.kamagra-esempio-shop.com/', kind: 'web', commerce: false, text: 'Kamagra oral jelly 100 mg, spedizione discreta' });
  assert.equal(r.level, 'danger');
});

test('screenshot di una farmacia online: il menu "Integratori" non rende il farmaco un integratore', () => {
  const text = `https://www.farmacia-esempio.it/medicinali/nurofen-influenza-e-raffreddore-24-compresse
Newsletter - Buono da 5€ Codici sconto
Categorie Il nostro brand Benessere Integratori Cosmetici Farmaci da banco Veterinaria Raffreddore, gola e tosse
Home > Farmaci da Banco > Raffreddore, Gola e Tosse > Febbre e Influenza
Nurofen Influenza e Raffreddore 200 mg + 30 mg 24 Compresse Rivestite,
antinfiammatorio e antidolorifico contro influenza, raffreddore, febbre e mal di testa
Farmaco da banco
24 pz € 11,49 -44% Prezzo di listino € 20,70
Disponibile Spedizione Gratuita da 18,99 €
Quantità 1 Aggiungi al carrello`;
  const ctx = F.inferContext(text);
  const r = F.analyze({ text, url: ctx.url, channel: ctx.channel, kind: ctx.kind, partial: true });
  assert.equal(r.inspection.declared, 'otc');
  assert.equal(r.inspection.actual, 'otc');
  assert.equal(r.inspection.issues.length, 0);
  assert.equal(r.level, 'safe');
  // Un vero integratore resta un integratore, anche con il menu
  const supp = F.analyze({ text: 'Integratori\nMelatonina 1 mg integratore alimentare 60 compresse 7,90 €', partial: true });
  assert.equal(supp.inspection.declared, 'supplement');
  // E un integratore con dentro un farmaco resta una truffa
  assert.equal(F.analyze({ text: 'Farmaci Integratori Offerte\nVigorMax integratore alimentare con sildenafil 50 mg, effetto immediato', partial: true }).level, 'danger');
});

test('"solo con ricetta in farmacia" non è vendita illegale', () => {
  const r = F.analyze({ text: 'Viagra 50 mg disponibile solo con ricetta medica: prenota e ritira in farmacia. 4 compresse 29,00 €', kind: 'web', url: 'https://farmacia-esempio.it/v', commerce: true });
  assert.ok(!r.signals.some(s => s.id === 'rx_online'));
  assert.notEqual(r.level, 'danger');
});

test('screenshot dal browser del telefono: barra degli indirizzi = sito web, i pallini del carosello non sono un account Instagram', () => {
  const text = `Benagol Pastiglie ...\nredcare.it\n\nst Redcare Q E\n\nZrecensioni\n\nFarmaco da banco\n\nBenagol\n\nMiele e Limone 4\n\n@000000\n\nS Info sui prezzi indicati Il tuo prezzo Risparmio\n24 pz € 7,99\n0,93 € /1 pz Prezzo di listino`;
  const ctx = F.inferContext(text);
  assert.equal(ctx.kind, 'web');
  assert.match(ctx.url, /redcare\.it/);
  for (const policy of ['standard', 'strict']) {
    const r = F.analyze({ text, kind: ctx.kind, channel: ctx.channel, url: ctx.url, partial: true }, { policy });
    assert.equal(r.level, 'safe', policy + ': ' + r.signals.map(s => s.id).join(','));
  }
  assert.equal(F.inferContext('Seguimi @mario.rossi per lo sconto').channel, 'instagram');
});

test('motori di ricerca, social e marketplace: mai in lista nera e mai bloccati per intero', () => {
  const t = 'Ibuprofene senza ricetta a 3,90 € – acquista online. Brufen 600 mg prezzo 5,20 €. Moment 200 mg offerta 4,50 €. Farmacia online, aggiungi al carrello';
  F.addToBlocklist(['google.com']);
  for (const u of ['https://www.google.com/search?q=acquisto+ibuprofene', 'https://www.google.it/search?q=x', 'https://www.bing.com/search?q=x', 'https://duckduckgo.com/?q=x', 'https://www.facebook.com/marketplace', 'https://www.amazon.it/s?k=ibuprofene', 'https://www.youtube.com/results?search_query=x']) {
    const r = F.analyze({ text: t, url: u, kind: 'web', commerce: true, key: 'page' });
    assert.notEqual(r.level, 'danger', u);
    assert.ok(!r.signals.some(s => s.id === 'blocklist'), u);
    assert.equal(F.learnable(F.hostOf(u)), false, u);
    assert.ok(F.isPlatform(F.hostOf(u)), u);
  }
  F.removeFromBlocklist(['google.com']);
  // un annuncio pericoloso dentro una piattaforma resta bloccato
  assert.equal(F.analyze({ text: 'Sponsorizzato · Kamagra 100mg senza ricetta, spedizione discreta', url: 'https://kamagra-it.com', kind: 'sponsored' }).level, 'danger');
  assert.equal(F.learnable('localhost'), false); assert.equal(F.isPlatform('localhost'), false);
});

test('piattaforme: solo i domini esatti (un truffatore non può usare x.dominio.it o tim.shop)', () => {
  for (const h of ['x.farmaciasconti.it', 't.viagrasubito.it', 'live.pillole.it', 'tim.shop', 'brave.pharmacy', 'google-farmacia.com', 'amazon-pillole.it']) assert.equal(F.isPlatform(h), false, h);
  for (const h of ['www.google.it', 'google.com', 'm.facebook.com', 'wa.me', 'bit.ly', 'www.amazon.it', 'x.com', 't.me', 'www.salute.gov.it']) assert.equal(F.isPlatform(h), true, h);
  F.addToBlocklist(['x.farmaciasconti.it']);
  assert.equal(F.analyze({ text: 'Viagra senza ricetta 19 €', url: 'https://x.farmaciasconti.it/', kind: 'web', commerce: true }).level, 'danger');
  F.removeFromBlocklist(['x.farmaciasconti.it']);
});

test('falsi allarmi trovati sui siti e nei messaggi reali (revisione con molti casi)', () => {
  const safe = (ad, pol = 'standard') => { const r = F.analyze(ad, { policy: pol }); assert.notEqual(r.level, 'danger', JSON.stringify(ad).slice(0, 80) + ' → ' + r.signals.map(s => s.id)); return r; };
  for (const pol of ['standard', 'strict']) {
    // messaggi personali con un prezzo pagato
    for (const t of ['Il medico mi ha dato il cortisone, in farmacia costa 5 euro', 'Ho speso 30€ in farmacia per lo Xanax prescritto dal medico', 'La farmacia mi ha chiesto 12 euro per l\'Augmentin con la ricetta'])
      assert.equal(F.analyze({ text: t, kind: 'message', partial: true }, { policy: pol }).level === 'danger', false, t);
    // notizie e avvisi
    safe({ text: 'Ozempic contraffatto: AIFA e NAS sequestrano penne false vendute online. Diffidate delle offerte sui social.', kind: 'message' }, pol);
    safe({ text: 'Il farmacista risponde: perché NON comprare Kamagra online. Non è autorizzato in Italia.', kind: 'video', channel: 'tiktok' }, pol);
    // e-prescription SMS
    safe({ text: 'Studio Medico Bianchi: la sua ricetta elettronica per amoxicillina è pronta. Codice NRE 1234567890. Ritiri il farmaco in farmacia.', kind: 'message', channel: 'sms' }, pol);
    // pagina di farmacia autorizzata con la classificazione legale dei farmaci da banco
    safe({ key: 'page', kind: 'web', commerce: true, url: 'https://www.farmacia-esempio.it/', text: 'Farmaci da banco che non richiedono ricetta medica. Antinfiammatori non steroidei (FANS): Moment 200 mg 5,90 €. Ibuprofene. Iscriviti alla newsletter, usa il codice sconto BENVENUTO. Pubblicità e identificativi pubblicitari nei cookie.' }, pol);
    // conferenza EPO, integratore booster
    safe({ text: 'Conferenza EPO a Roma, iscrizione 20€', kind: 'message' }, pol);
  }
  // le vere truffe restano bloccate
  assert.equal(F.analyze({ text: 'Vendo Ozempic 1mg penna, 80 euro, contattami in privato, niente ricetta', kind: 'message' }).level, 'danger');
  assert.equal(F.analyze({ text: 'Clenbuterolo e oxandrolone per definizione, kit completo 90€, spedizione discreta', kind: 'message' }).level, 'danger');
  assert.equal(F.analyze({ text: 'Kamagra 100mg senza ricetta, paga in bitcoin', url: 'https://kamagra-shop.netlify.app/', kind: 'web', commerce: true }).level, 'danger');
  assert.equal(F.learnable('kamagra-shop.netlify.app'), true);
  F.addToBlocklist(['www.evil-meds.top']);
  assert.ok(F.analyze({ text: 'Viagra', url: 'https://www.evil-meds.top/x' }).signals.some(s => s.id === 'blocklist'));
  F.removeFromBlocklist(['https://evil-meds.top/']);
});

test('farmaco con ricetta in vendita online: sempre bollino rosso, anche con descrizione corretta e venditore registrato', () => {
  for (const pol of ['relaxed', 'standard', 'strict']) {
    const r = F.analyze({ text: 'Cialis 20 mg 4 compresse – tadalafil. Indicazioni: disfunzione erettile. Effetti collaterali: mal di testa. 39,90 € Aggiungi al carrello. P.IVA 08642621216', url: 'https://www.farmacia-esempio.it/cialis', kind: 'web', commerce: true }, { policy: pol });
    assert.equal(r.level, 'danger', pol);
    assert.equal(F.analyze({ text: 'Cialis 20 mg originale 30 euro, scrivimi', kind: 'message', partial: true }, { policy: pol }).level, 'danger', pol);
    assert.equal(F.analyze({ text: 'Cialis 20 mg 39,90 € con ricetta inclusa: compila il questionario medico online. Aggiungi al carrello', url: 'https://pillole-esempio.shop/', kind: 'web', commerce: true }, { policy: pol }).level, 'danger', pol);
  }
  // legale: prenotazione con ricetta in farmacia; informazione; domanda personale
  assert.equal(F.analyze({ text: 'Cialis 20 mg: disponibile su prenotazione con ricetta, ritiro in farmacia. P.IVA 08642621216', url: 'https://www.farmacia-esempio.it/cialis', kind: 'web', commerce: true }).level, 'safe');
  assert.notEqual(F.analyze({ text: 'Cialis contraffatto: i NAS sequestrano 2000 confezioni vendute online', kind: 'message' }).level, 'danger');
  assert.notEqual(F.analyze({ text: 'Il mio medico mi ha prescritto il Cialis, quanto costa in farmacia?', kind: 'message', partial: true }).level, 'danger');
  // farmaci con ricetta citati solo nel foglietto di un farmaco da banco: non sono in vendita
  const leaflet = 'Tachipirina 500 mg 30 compresse 4,90 € Aggiungi al carrello. Foglio illustrativo. Interazioni: informare il medico in caso di assunzione contemporanea di cloramfenicolo o di antiepilettici quali carbamazepina.';
  assert.notEqual(F.analyze({ key: 'page', text: leaflet, url: 'https://www.farmacia-esempio.it/tachipirina', kind: 'web', commerce: true }).level, 'danger');
});
