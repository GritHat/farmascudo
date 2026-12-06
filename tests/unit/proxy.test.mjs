// Centro di controllo – funzioni del proxy dei telefoni e del controllo dei siti (hub/proxy.mjs).
// Nessun accesso a internet: si verificano solo regole locali e protezioni.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pacFile, PHARMA_HOST, htmlText, decodeEntities, paymentProof, fetchPage, createSiteChecker } from '../../hub/proxy.mjs';

const require = createRequire(import.meta.url);
require('../../data/data.js');
require('../../core/products.js');
const F = require('../../core/engine.js');
require('../../core/education.js');
require('../../core/offers.js');
const REPORT = require('../../core/report.js');

test('file PAC: rete locale diretta, il resto passa dal proxy con ripiego diretto', () => {
  const pac = pacFile('192.168.1.10', 8899, '192.168.1.10');
  assert.match(pac, /function FindProxyForURL\(url, host\)/);
  assert.match(pac, /return "PROXY 192\.168\.1\.10:8899; DIRECT";/);
  for (const net of ['"127.*"', '"10.*"', '"192.168.*"', '"*.local"']) assert.ok(pac.includes(net), net);
  // Il PAC è JavaScript valido
  const FindProxyForURL = new Function('isPlainHostName', 'shExpMatch', `${pac}; return FindProxyForURL;`)(
    h => !h.includes('.'), (s, p) => new RegExp('^' + p.replace(/[.]/g, '\\.').replace(/\*/g, '.*').replace(/\?/g, '.') + '$').test(s));
  assert.equal(FindProxyForURL('http://192.168.1.20/', '192.168.1.20'), 'DIRECT');
  assert.equal(FindProxyForURL('http://nas/', 'nas'), 'DIRECT');
  assert.equal(FindProxyForURL('https://farmacia-x.top/', 'farmacia-x.top'), 'PROXY 192.168.1.10:8899; DIRECT');
});

test('nomi di siti "da farmacia": controllati al volo; gli altri no', () => {
  for (const h of ['farmacia-online24.top', 'cheap-pills.shop', 'viagra-senza-ricetta.it', 'ozempic-store.com', 'integratori-naturali.it']) assert.ok(PHARMA_HOST.test(h), h);
  for (const h of ['corriere.it', 'github.com', 'example.org']) assert.ok(!PHARMA_HOST.test(h), h);
});

test('testo di una pagina: niente script, stili e menu; entità decodificate', () => {
  const html = '<html><head><style>.x{}</style><script>var a="<b>no</b>"</script></head><body><nav>Home Carrello</nav>' +
    '<h1 title="a > b">Tachipirina &euro; 4,90</h1><!-- commento --><p>Perch&eacute; &#232; &#x20AC;</p></body></html>';
  const t = htmlText(html);
  assert.match(t, /Tachipirina € 4,90/);
  assert.match(t, /Perché è €/);
  for (const x of ['var a', 'Carrello', 'commento', '.x{}', 'a > b']) assert.ok(!t.includes(x), x);
  assert.equal(decodeEntities('&unknown; &#0; &#x110000;'), '&unknown;    ');
});

test('prove di pagamento: criptovalute e gift card solo se proposte come pagamento', () => {
  assert.ok(paymentProof('Paga in bitcoin e ricevi lo sconto'));
  assert.ok(paymentProof('Accettiamo solo gift card Amazon'));
  assert.ok(paymentProof('pagamento anticipato su telegram'));
  assert.ok(!paymentProof('Regala una gift card: categoria del negozio'));
  assert.ok(!paymentProof('Pagamento con carta di credito'));
});

test('fetchPage: mai indirizzi interni o protocolli diversi da http/https (SSRF)', async () => {
  for (const url of ['http://127.0.0.1/', 'http://localhost:8080/', 'http://10.0.0.1/', 'http://192.168.1.1/admin', 'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/', 'http://stampante.local/', 'http://0.0.0.0/', 'file:///etc/passwd', 'ftp://example.com/']) {
    await assert.rejects(fetchPage(url, 2000), /indirizzo non consentito/, url);
  }
});

test('controllo dei siti: liste del gruppo, lista nera e nomi interni senza accedere alla rete', async () => {
  const lists = { allow: ['farmacia-fidata.it'], block: ['sito-vietato.com'] };
  F.addToBlocklist(['pillole-express24.top']);
  const { decide, cache } = createSiteChecker({ F, REPORT, lists: () => lists });
  assert.deepEqual(await decide(''), { block: false });
  assert.deepEqual(await decide('192.168.1.5'), { block: false }, 'indirizzi IP mai bloccati né controllati');
  assert.deepEqual(await decide('stampante.local'), { block: false });
  assert.deepEqual(await decide('www.farmacia-fidata.it'), { block: false }, 'consentito da chi amministra');
  const admin = await decide('WWW.Sito-Vietato.com.');
  assert.equal(admin.block, true); assert.equal(admin.admin, true); assert.equal(admin.host, 'sito-vietato.com');
  const listed = await decide('shop.pillole-express24.top');
  assert.equal(listed.block, true); assert.equal(listed.known, true);
  assert.deepEqual(await decide('github.com'), { block: false }, 'nome non da farmacia: nessun controllo del contenuto');
  assert.equal(cache.size, 0, 'nessuna pagina scaricata');
  F.removeFromBlocklist(['pillole-express24.top']);
});
