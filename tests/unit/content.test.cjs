// Contenuti e dati: sensibilizzazione (core/education.js), schede prodotto e banca dati AIFA (core/products.js),
// alternative lecite (core/offers.js), open data (data/data.js), lista nera iniziale (data/blocklist.js).
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../data/data.js');
require('../../data/blocklist.js');
const PRD = require('../../core/products.js');
const F = require('../../core/engine.js');
const EDU = require('../../core/education.js');
const PR = require('../../core/offers.js');

const httpsUrl = u => { const x = new URL(u); return x.protocol === 'https:'; };

test('open data: struttura e fonti di data/data.js', () => {
  const D = globalThis.FS_DATA;
  assert.ok(!Number.isNaN(Date.parse(D.meta.updated)), 'data di aggiornamento');
  assert.deepEqual(D.meta.sources.map(s => s.id).sort(), ['aifa-confezioni', 'farmacie', 'parafarmacie']);
  for (const s of D.meta.sources) { assert.ok(httpsUrl(s.url), s.url); assert.ok(s.records > 0); }
  assert.ok(D.piva.length > 20000);
  assert.ok(D.piva.every(p => /^\d{11}$/.test(p)), 'P.IVA di 11 cifre');
  assert.equal(new Set(D.piva).size, D.piva.length, 'nessun doppione');
  const drugs = Object.entries(D.drugs);
  assert.ok(drugs.length > 10000);
  for (const [name, v] of drugs.slice(0, 2000)) {
    assert.ok(name === name.toUpperCase() && name.length > 0, name);
    assert.ok(Array.isArray(v) && v.length === 3 && typeof v[0] === 'string' && typeof v[1] === 'string' && (v[2] === 0 || v[2] === 1), name);
  }
});

test('open data: quasi tutte le P.IVA superano il controllo formale', () => {
  // Gli elenchi ufficiali contengono qualche P.IVA con la cifra di controllo errata: il motore le cerca comunque negli elenchi
  const D = globalThis.FS_DATA;
  const ok = D.piva.filter(F.validPiva).length;
  assert.ok(ok / D.piva.length > 0.98, `${ok}/${D.piva.length}`);
});

test('lista nera iniziale: solo nomi di dominio validi, mai piattaforme o siti istituzionali', () => {
  assert.ok(Array.isArray(globalThis.FS_BLOCKLIST));
  const list = globalThis.FS_BLOCKLIST.map(d => String(d.domain || d));
  for (const d of list) {
    assert.match(d, /^[a-z0-9.-]+\.[a-z]{2,}$/, d);
    assert.ok(F.learnable(d), `${d} non dovrebbe poter entrare in lista nera`);
  }
});

test('sensibilizzazione: ogni argomento ha titolo, rischi e fonte https', () => {
  for (const [key, t] of Object.entries(EDU.TOPICS)) {
    assert.ok(t.title && t.risks.length >= 2, key);
    assert.ok(EDU.SOURCES[t.src], `${key}: fonte ${t.src}`);
  }
  for (const s of Object.values(EDU.SOURCES)) assert.ok(httpsUrl(s.url), s.url);
  for (const f of EDU.FACTS) assert.ok(EDU.SOURCES[f.src], f.n);
});

test('sensibilizzazione: quiz con risposta corretta valida e spiegazione', () => {
  for (const q of EDU.QUIZ) {
    assert.ok(q.o.length >= 2);
    assert.ok(Number.isInteger(q.c) && q.c >= 0 && q.c < q.o.length, q.q);
    assert.ok(q.e.length > 20);
  }
});

test('sensibilizzazione: linguaggio semplice e note per età', () => {
  const r = F.analyze({ channel: 'tiktok', kind: 'video', text: 'Ozempic senza ricetta, link in bio, spedizione discreta' });
  const full = EDU.educate(r), simple = EDU.educate(r, { simple: true });
  assert.equal(full.topic, 'glp1');
  assert.ok(simple.risks.length <= 2 && simple.steps.length <= 3);
  assert.ok(full.risks.length > simple.risks.length);
  assert.equal(full.quiz, EDU.QUIZ[3], 'per un video il quiz parla di video');
  assert.match(EDU.educate(r, { audience: 'teen' }).audienceNote, /adulto/);
  assert.match(EDU.educate(r, { audience: 'senior' }).audienceNote, /farmacista/);
  assert.equal(EDU.educate(r, { audience: 'adult' }).audienceNote, '');
});

test('banca dati AIFA: ricerca per nome e principio attivo', () => {
  assert.deepEqual(PRD.lookup('ab'), [], 'almeno 3 caratteri');
  const byName = PRD.lookup('tachipirina');
  assert.ok(byName.length > 0 && byName.every(x => x.name.startsWith('TACHIPIRINA')));
  assert.ok(byName.every(x => x.rx === false), 'da banco');
  const byActive = PRD.lookup('paracetamolo', 50);
  assert.ok(byActive.length > 1 && byActive.every(x => x.pa.startsWith('PARACETAMOLO') || x.name.includes('PARACETAMOLO')));
  assert.ok(PRD.lookup('xyzxyzxyz').length === 0);
  assert.match(PRD.atcLabel('N02BE01'), /ATC N02BE01/);
  assert.equal(PRD.atcLabel(''), '');
});

test('schede prodotto: tipi coerenti e fonti citate', () => {
  for (const [name, m] of Object.entries(PRD.MONO)) {
    assert.ok(PRD.TYPES[m.type], `${name}: tipo ${m.type}`);
    assert.ok(Array.isArray(m.side), `${name}: effetti collaterali`);
  }
  for (const s of Object.values(PRD.SOURCES)) assert.ok(httpsUrl(s.url || s), JSON.stringify(s));
});

test('menu di un negozio: le righe di sole categorie non sono la descrizione del prodotto', () => {
  const text = 'Farmaci Integratori Cosmetici Offerte Carrello\nTachipirina 500 mg 30 compresse\nFarmaco da banco';
  const out = PRD.stripNav(text);
  assert.ok(!/Integratori Cosmetici/.test(out));
  assert.match(out, /Tachipirina 500 mg/);
});

test('alternative lecite: equivalenti senza ricetta con lo stesso principio attivo', () => {
  const eq = PR.equivalents('PARACETAMOLO', 'Tachipirina', 5);
  assert.ok(eq.length > 0 && eq.length <= 5);
  assert.ok(eq.every(e => !e.name.toLowerCase().startsWith('tachipirina')), 'escluso il prodotto di partenza');
  assert.deepEqual(PR.equivalents('', 'x'), []);
  assert.equal(PR.compare({ text: 'x' }, null), null);
  const rx = F.analyze({ url: 'https://shop.example', text: 'Xanax 1 mg 30 compresse, aggiungi al carrello', commerce: true });
  assert.equal(PR.compare({ text: 'Xanax' }, rx), null, 'mai alternative per un farmaco con ricetta');
});
