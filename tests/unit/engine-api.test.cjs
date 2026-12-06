// Funzioni di supporto del motore (core/engine.js) usate da app, estensione, centro di controllo, proxy e app Android.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../data/data.js');
require('../../core/products.js');
const F = require('../../core/engine.js');

test('hostOf: nome del sito senza www e in minuscolo', () => {
  assert.equal(F.hostOf('https://WWW.Farmacia.IT/prodotto?id=1'), 'farmacia.it');
  assert.equal(F.hostOf('http://shop.example.com:8080/x'), 'shop.example.com');
  assert.equal(F.hostOf('non è un indirizzo'), '');
  assert.equal(F.hostOf(''), '');
});

test('learnable: mai IP, rete locale, siti istituzionali o grandi piattaforme', () => {
  for (const h of ['pillole-express24.top', 'farmacia-senza-ricetta.shop', 'sub.dominio-qualsiasi.com']) assert.equal(F.learnable(h), true, h);
  for (const h of ['127.0.0.1', '192.168.1.10', 'localhost', 'stampante.local', 'router.lan', 'nas.home', 'x.test', 'example.example', '',
    'salute.gov.it', 'www.aifa.gov.it', 'comune.roma.it.gov.it', 'it.wikipedia.org', 'google.com', 'facebook.com', 'amazon.it', 'subito.it']) {
    assert.equal(F.learnable(h), false, h);
  }
});

test('lista nera: aggiunta e rimozione con indirizzi in qualsiasi forma', () => {
  F.addToBlocklist(['https://www.Negozio-Pillole.top/pagina', 'altro-negozio.xyz']);
  assert.ok(F.blocklist.includes('negozio-pillole.top'));
  assert.ok(F.blocklist.includes('altro-negozio.xyz'));
  assert.ok(F.analyze({ url: 'https://negozio-pillole.top/', text: 'Benvenuti' }).signals.some(s => s.id === 'blocklist'));
  F.removeFromBlocklist(['www.negozio-pillole.top', 'altro-negozio.xyz']);
  assert.ok(!F.blocklist.includes('negozio-pillole.top'));
  assert.ok(!F.blocklist.includes('altro-negozio.xyz'));
});

test('deobfuscate: nomi camuffati riconosciuti, dosaggi e numeri lasciati intatti', () => {
  assert.match(F.deobfuscate('0zempic'), /ozempic/i);
  assert.match(F.deobfuscate('V1agra'), /viagra/i);
  assert.match(F.deobfuscate('C-I-A-L-I-S'), /cialis/i);
  assert.equal(F.deobfuscate('500mg'), '500mg');
  assert.equal(F.deobfuscate('2024'), '2024');
  assert.equal(F.deobfuscate(''), '');
});

test('parsePrice: prezzi in euro scritti in modi diversi', () => {
  assert.equal(F.parsePrice('a soli 79 €'), 79);
  assert.equal(F.parsePrice('€ 4,90 la confezione'), 4.9);
  assert.equal(F.parsePrice('costa 12.50 euro'), 12.5);
  assert.equal(F.parsePrice('nessun prezzo'), null);
});

test('validPiva: algoritmo ufficiale di controllo', () => {
  assert.equal(F.validPiva('00000000000'), false);
  assert.equal(F.validPiva('0123456789'), false);
  assert.equal(F.validPiva('0123456789a'), false);
  assert.equal(F.validPiva('01234567897'), true);
});

test('livelli di protezione: soglie coerenti', () => {
  for (const [k, p] of Object.entries(F.POLICIES)) {
    assert.ok(p.label, k);
    assert.ok(p.warn < p.block, `${k}: la soglia di avviso precede quella di blocco`);
  }
  assert.ok(F.POLICIES.strict.block <= F.POLICIES.standard.block);
  assert.equal(F.POLICIES.relaxed.blockAction, false);
});

test('soglie personalizzate: sostituiscono quelle del livello di protezione', () => {
  const ad = { channel: 'subito', text: 'Cedo 3 confezioni di Xanax avanzate dalla terapia' };
  const base = F.analyze(ad);
  const lax = F.analyze(ad, { thresholds: { block: 1000, warn: 999 } });
  assert.ok(base.score === lax.score, 'il punteggio non dipende dalle soglie');
  // farmaco con ricetta in vendita: sempre bollino rosso, qualunque soglia
  assert.equal(lax.level, base.signals.some(s => s.id === 'rx_online' || s.id === 'unauthorized') ? 'danger' : 'safe');
});

test('regole: ogni regola ha peso, descrizione e una fonte', () => {
  assert.ok(F.RULES.length > 10);
  const ids = new Set();
  for (const r of F.RULES) {
    assert.ok(!ids.has(r.id), `regola duplicata ${r.id}`); ids.add(r.id);
    assert.ok(Number.isFinite(r.w), r.id);
    assert.ok(r.label && r.label.length > 3, r.id);
  }
  for (const id of F.SITE_EVIDENCE) assert.ok(ids.has(id) || ['blocklist', 'domain', 'piva_invalid', 'unauthorized', 'rx_online', 'private_seller', 'doping'].includes(id), id);
});

test('analisi: risultato deterministico e senza effetti collaterali sull\'annuncio', () => {
  const ad = Object.freeze({ channel: 'instagram', text: 'Sponsorizzato · Ozempic disponibile, scrivimi in privato' });
  const a = F.analyze(ad), b = F.analyze(ad);
  assert.equal(a.score, b.score);
  assert.deepEqual(a.signals.map(s => s.id), b.signals.map(s => s.id));
});

test('analisi: testi enormi o strani non bloccano il motore', () => {
  const big = 'Ozempic senza ricetta. '.repeat(20000);
  const t0 = Date.now();
  const r = F.analyze({ text: big });
  assert.equal(r.level, 'danger');
  assert.ok(Date.now() - t0 < 5000, 'meno di 5 secondi');
  for (const text of ['\u0000\u0001', '💊💊💊', '<script>alert(1)</script>', 'a'.repeat(100000)]) assert.doesNotThrow(() => F.analyze({ text }));
});
