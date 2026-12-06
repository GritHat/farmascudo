// Test del motore di analisi. Uso: npm test
const test = require('node:test');
const assert = require('node:assert');
require('../../data/data.js');
const F = require('../../core/engine.js');
require('../../core/samples.js');

const level = ad => F.analyze(ad).level;

test('dati ufficiali caricati', () => {
  assert.ok(F.stats.piva > 20000, 'elenco P.IVA farmacie/parafarmacie');
  assert.ok(F.stats.drugs > 3000, 'indice medicinali AIFA');
});

test('farmaco con ricetta venduto sui social -> bloccato', () => {
  assert.equal(level({ channel: 'facebook', text: 'Vendo Ozempic senza ricetta, pagamento bitcoin' }), 'danger');
});

test('vendita tra privati -> bloccato', () => {
  assert.equal(level({ channel: 'subito', text: 'Cedo 3 confezioni di Xanax avanzate dalla terapia' }), 'danger');
});

test('dominio in lista nera -> bloccato', () => {
  F.addToBlocklist(['pillole-express24.top']);
  const r = F.analyze({ url: 'https://pillole-express24.top/x', text: 'Offerte farmaci' });
  assert.ok(r.signals.some(s => s.id === 'blocklist'));
});

test('farmacia autorizzata con logo e P.IVA registrata -> sicuro', () => {
  const r = F.analyze({ url: 'https://www.farmaciademo.it/', text: 'TACHIPIRINA 500 mg, farmaco senza obbligo di prescrizione. Leggere il foglio illustrativo. Logo comune ministeriale. P.IVA 09384220019' });
  assert.equal(r.level, 'safe');
  assert.ok(r.positives.some(p => p.id === 'piva_ok'));
});

test('P.IVA valida ma non negli elenchi ministeriali -> sospetto', () => {
  const r = F.analyze({ url: 'https://www.parafarmacia-x.it/', text: 'Voltaren emulgel. P.IVA 01234567897', commerce: true });
  assert.ok(r.signals.some(s => s.id === 'piva_unregistered'));
  assert.equal(r.level, 'warning');
});

test('controllo formale P.IVA', () => {
  assert.equal(F.validPiva('01234567897'), true);
  assert.equal(F.validPiva('12345678901'), false);
});

test('contenuti non farmaceutici -> nessun allarme', () => {
  const r = F.analyze({ channel: 'subito', text: 'Misuratore di pressione, non è un farmaco. Usato poco.' });
  assert.equal(r.level, 'safe');
  assert.equal(r.pharma, false);
});

test('marchio non autorizzato in Italia (Kamagra)', () => {
  const r = F.analyze({ url: 'https://example.com', text: 'Kamagra oral jelly 100mg' });
  assert.ok(r.drugs.some(d => d.authorized === false));
});
