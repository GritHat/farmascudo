// Servizio di sistema (agent/agent.mjs) avviato davvero: API locale, protezione dell'origine, cartella degli screenshot,
// lista nera imparata, collegamento al centro di controllo.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { startAgent, startHub, api, setupGroup, waitFor, tempDir, ROOT } from '../helpers/processes.mjs';

const VERSION = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')).version;
const running = [];
after(async () => { for (const p of running) await p.stop(); });
const post = (base, path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const ILLEGAL_PAGE = { key: 'page', url: 'https://pillole-facili-24.top/ozempic', title: 'Ozempic senza ricetta', kind: 'web', commerce: true, page: true,
  text: 'Ozempic 1 mg penna senza ricetta. Spedizione discreta in 24 ore. Paga in bitcoin e risparmia il 20%. Aggiungi al carrello. Nessuna prescrizione richiesta.' };

test('--once: analisi da riga di comando', async () => {
  const home = await tempDir('agent-once');
  const { stdout } = await promisify(execFile)(process.execPath, [join(ROOT, 'agent/agent.mjs'), '--once', 'Vendo Xanax senza ricetta, pagamento bitcoin'],
    { env: { ...process.env, HOME: home, FARMASCUDO_HOME: join(home, 'conf') } });
  const r = JSON.parse(stdout);
  assert.equal(r.level, 'danger');
});

test('modalità autonoma: stato, analisi e protezione dell\'origine', async () => {
  const watch = join(await tempDir('agent-watch'), 'Screenshot');
  await mkdir(watch);
  const a = await startAgent({ args: ['--watch', watch] }); running.push(a);
  const status = await (await fetch(a.base + '/status')).json();
  assert.equal(status.app, 'farmascudo-agent');
  assert.equal(status.version, VERSION);
  assert.equal(status.mode, 'autonoma');
  assert.equal(status.hub, null);

  // Estensione e app sullo stesso computer: consentite (con CORS); un sito qualsiasi no
  const ok = await post(a.base, '/analyze', { text: 'Vendo Ozempic senza ricetta' }, { Origin: 'chrome-extension://abcdefghijklmnopabcdefghijklmnop' });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), 'chrome-extension://abcdefghijklmnopabcdefghijklmnop');
  assert.equal((await ok.json()).level, 'danger');
  assert.equal((await post(a.base, '/analyze', { text: 'x' }, { Origin: 'http://localhost:8080' })).status, 200);
  for (const o of ['https://sito-malevolo.example', 'http://192.168.1.50:8080', 'null']) {
    assert.equal((await post(a.base, '/report', { text: 'x' }, { Origin: o })).status, 403, o);
    assert.equal((await fetch(a.base + '/status', { headers: { Origin: o } })).status, 403, o);
  }
  assert.equal((await fetch(a.base + '/analyze', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' })).status, 415, 'serve JSON');
  assert.equal((await fetch(a.base + '/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{rotto' })).status, 400);
  assert.equal((await fetch(a.base + '/inesistente')).status, 404);

  // Cartella degli screenshot: i file di testo vengono controllati da soli
  await writeFile(join(watch, 'messaggio.txt'), 'Ciao! Ho ancora 5 penne di Mounjaro senza ricetta, pagamento con ricarica Postepay, spedizione discreta.');
  await waitFor(async () => (await (await fetch(a.base + '/status')).json()).stats.blocked >= 1, { what: 'controllo del file nella cartella' });
});

test('lista nera imparata solo da pagine intere, e tolta su richiesta', async () => {
  const a = await startAgent(); running.push(a);
  const host = 'pillole-facili-24.top';
  // Uno screenshot (contenuto parziale) non insegna nulla alla lista nera
  await post(a.base, '/report', { ...ILLEGAL_PAGE, partial: true });
  assert.ok(!(await (await fetch(a.base + '/status')).json()).blocklist.includes(host));
  const r = await (await post(a.base, '/report', ILLEGAL_PAGE)).json();
  assert.equal(r.level, 'danger');
  assert.ok((await (await fetch(a.base + '/status')).json()).blocklist.includes(host));
  // Salvataggio su disco asincrono: si attende che arrivi
  await waitFor(async () => JSON.parse(await readFile(join(a.home, 'conf', 'agent.json'), 'utf8')).blocklist?.includes(host), { what: 'lista nera salvata nella configurazione' });
  const un = await (await post(a.base, '/unlearn', { host: 'www.' + host })).json();
  assert.deepEqual(un.removed, [host]);
  assert.ok(!(await (await fetch(a.base + '/status')).json()).blocklist.includes(host));
});

test('collegamento al centro di controllo con un codice: regole ed eventi condivisi', async () => {
  const hub = await startHub(); running.push(hub);
  const admin = await setupGroup(hub.base);
  const a = await startAgent(); running.push(a);
  assert.equal((await post(a.base, '/pair', { hub: hub.base, code: '' })).status, 400, 'codice mancante');
  assert.equal((await post(a.base, '/pair', { hub: 'ftp://x', code: '123456' })).status, 400, 'indirizzo non valido');
  const bad = await post(a.base, '/pair', { hub: hub.base, code: '000000' });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).mode, 'autonoma', 'un codice sbagliato non cambia nulla');

  const { data: { code } } = await api(hub.base, '/api/pair', { token: admin, body: { member: 'admin' } });
  const ok = await post(a.base, '/pair', { hub: hub.base, code });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).mode, 'gestita');
  const status = await (await fetch(a.base + '/status')).json();
  assert.equal(status.hub, hub.base);
  const devices = (await api(hub.base, '/api/devices', { token: admin })).data;
  assert.ok(devices.some(d => d.type === 'agent'), 'il servizio compare tra i dispositivi');

  await post(a.base, '/report', { ...ILLEGAL_PAGE, url: 'https://altro-negozio.top/', page: false, kind: 'message', text: 'Vendo Xanax senza ricetta, pagamento bitcoin', source: 'Screenshot' });
  await waitFor(async () => (await api(hub.base, '/api/events', { token: admin })).data.some(e => e.result.level === 'danger'), { what: 'evento al centro' });
  // Collegato a un centro: è chi amministra a decidere cosa togliere dalla lista nera
  assert.equal((await post(a.base, '/unlearn', { host: 'qualsiasi.top' })).status, 403);
});
