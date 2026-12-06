// Proxy di filtro per i telefoni (hub/proxy.mjs) avviato davvero: blocco di siti http e https, protezione della rete di casa.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { request } from 'node:http';
import { connect } from 'node:net';
import { startProxy } from '../../hub/proxy.mjs';

const require = createRequire(import.meta.url);
require('../../data/data.js');
require('../../core/products.js');
const F = require('../../core/engine.js');
const EDU = require('../../core/education.js');
require('../../core/offers.js');
const REPORT = require('../../core/report.js');

let proxy, port;
const blocks = [];
before(async () => {
  F.addToBlocklist(['pillole-express24.top']);
  proxy = startProxy({ port: 0, F, REPORT, EDU, lists: () => ({ allow: [], block: ['vietato-dai-genitori.com'] }), deviceByIp: () => ({ id: 'dev-1', name: 'Telefono di prova' }), onBlock: b => blocks.push(b) });
  await new Promise(r => proxy.server.listening ? r() : proxy.server.once('listening', r));
  port = proxy.server.address().port;
});
after(() => new Promise(r => proxy.server.close(r)));

const viaProxy = url => new Promise((res, rej) => {
  const req = request({ host: '127.0.0.1', port, path: url, headers: { Host: new URL(url).host } }, r => { let b = ''; r.on('data', d => { b += d; }); r.on('end', () => res({ status: r.statusCode, body: b })); });
  req.on('error', rej); req.end();
});
const tunnel = target => new Promise((res, rej) => {
  const s = connect(port, '127.0.0.1', () => s.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`));
  let b = ''; s.on('data', d => { b += d; if (b.includes('\r\n\r\n')) { s.destroy(); res(b.split('\r\n')[0]); } });
  s.on('error', rej); s.on('close', () => res(b.split('\r\n')[0]));
});

test('verifica dall\'app del telefono: risponde solo attraverso il proxy', async () => {
  const r = await viaProxy('http://farmascudo.check/');
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.body), { ok: true, device: 'Telefono di prova' });
});

test('sito http in lista nera: pagina di blocco comprensibile e avviso all\'app', async () => {
  const r = await viaProxy('http://shop.pillole-express24.top/offerta');
  assert.equal(r.status, 403);
  assert.match(r.body, /<html lang="it"/);
  assert.match(r.body, /pillole-express24\.top/);
  assert.match(r.body, /Torna indietro/);
  assert.ok(blocks.some(b => b.host === 'shop.pillole-express24.top' && b.known && b.device?.id === 'dev-1'), 'evento per l\'app');
});

test('sito bloccato da chi amministra: messaggio diverso, senza accusare il sito', async () => {
  const r = await viaProxy('http://vietato-dai-genitori.com/');
  assert.equal(r.status, 403);
  assert.match(r.body, /chi amministra/i);
  assert.doesNotMatch(r.body, /farmaci in modo illegale/);
});

test('siti https: il tunnel verso un sito in lista nera viene rifiutato', async () => {
  assert.match(await tunnel('pillole-express24.top:443'), /403/);
});

test('rete di casa protetta: il proxy non apre mai indirizzi interni (SSRF)', async () => {
  for (const t of ['127.0.0.1:22', 'localhost:8080', '192.168.1.1:80', '[::1]:443', 'stampante.local:631']) assert.match(await tunnel(t), /403/, t);
  for (const u of ['http://127.0.0.1:8080/api/hello', 'http://10.0.0.1/', 'http://169.254.169.254/latest/meta-data/']) assert.equal((await viaProxy(u)).status, 403, u);
  assert.match(await tunnel('host-senza-porta-valida:99999'), /400/);
});
