// Esito compatto (core/report.js): lo stesso oggetto usato da estensione, servizio di sistema, centro di controllo e proxy.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../data/data.js');
require('../../core/products.js');
require('../../core/engine.js');
require('../../core/education.js');
require('../../core/offers.js');
const REPORT = require('../../core/report.js');

const ILLEGAL = { channel: 'facebook', text: 'Vendo Ozempic senza ricetta, spedizione discreta, pagamento bitcoin' };
const OTC = { url: 'https://www.farmaciademo.it/', title: 'Tachipirina 500 mg 30 compresse', text: 'TACHIPIRINA 500 mg 30 compresse, farmaco senza obbligo di prescrizione. Leggere il foglio illustrativo. Logo comune ministeriale. P.IVA 09384220019', commerce: true };

test('struttura dell\'esito: campi usati da tutti i client', () => {
  const r = REPORT.build(ILLEGAL);
  for (const k of ['score', 'level', 'action', 'pharma', 'verdict', 'kind', 'reasons', 'positives', 'product', 'education', 'prices']) assert.ok(k in r, `manca ${k}`);
  assert.ok(['safe', 'warning', 'danger'].includes(r.level));
  assert.ok(Number.isFinite(r.score) && r.score >= 0 && r.score <= 100);
  assert.ok(Array.isArray(r.reasons) && r.reasons.length <= 4);
  assert.ok(r.reasons.every(x => typeof x === 'string' && x.length > 0));
});

test('offerta illegale: pericoloso, con prodotto e spiegazione dei rischi', () => {
  const r = REPORT.build(ILLEGAL);
  assert.equal(r.level, 'danger');
  assert.equal(r.pharma, true);
  assert.ok(r.product, 'scheda del prodotto');
  assert.match(r.product.actual, /ricetta/i);
  assert.ok(r.education && r.education.risks.length > 0 && r.education.steps.length > 0);
  assert.equal(r.prices, null, 'nessun confronto prezzi per un farmaco con ricetta');
});

test('farmaco da banco da una farmacia verificata: sicuro, con alternative e comparatori', () => {
  const r = REPORT.build(OTC);
  assert.equal(r.level, 'safe');
  assert.equal(r.education, null, 'la spiegazione dei rischi compare solo per i contenuti pericolosi');
  assert.ok(r.prices, 'confronto prezzi per i farmaci senza ricetta');
  assert.ok(r.prices.search.every(s => /^https:\/\//.test(s.url)));
  assert.ok(r.prices.search.every(s => !/\{q\}/.test(s.url)), 'segnaposto sostituito');
});

test('contenuto vuoto o assente: nessun errore e nessun allarme', () => {
  for (const ad of [undefined, null, {}, { text: '' }]) {
    const r = REPORT.build(ad);
    assert.equal(r.level, 'safe');
    assert.equal(r.pharma, false);
    assert.equal(r.product, null);
  }
});

test('livello di protezione: rigoroso non è mai meno severo di «solo avvisi»', () => {
  const samples = [ILLEGAL, OTC, { text: 'Integratore naturale come il Viagra, senza effetti collaterali', commerce: true },
    { channel: 'instagram', text: 'Melatonina 5 mg per dormire, il sonnifero naturale' }];
  const rank = { safe: 0, warning: 1, danger: 2 };
  for (const ad of samples) {
    const strict = REPORT.build(ad, { policy: 'strict' }), lax = REPORT.build(ad, { policy: 'relaxed' });
    assert.ok(rank[strict.level] >= rank[lax.level], `${ad.text.slice(0, 40)}: ${strict.level} < ${lax.level}`);
  }
});

test('linguaggio semplice: la spiegazione resta disponibile', () => {
  const r = REPORT.build(ILLEGAL, { simple: true });
  assert.ok(r.education);
  assert.ok(r.education.risks.every(x => typeof x === 'string' && x.length > 0));
});

test('«solo avvisi»: stesso livello, ma l\'azione è un avviso e non un blocco', () => {
  const r = REPORT.build(ILLEGAL, { policy: 'relaxed' });
  assert.equal(r.level, 'danger');
  assert.equal(r.action, 'warn');
  assert.equal(REPORT.build(ILLEGAL, { policy: 'standard' }).action, 'block');
});
