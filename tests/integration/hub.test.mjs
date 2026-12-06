// Centro di controllo (hub/server.mjs) avviato davvero: API, permessi, privacy, sicurezza dei file, persistenza.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { startHub, api, setupGroup, pairDevice, tempDir, waitFor, ROOT } from '../helpers/processes.mjs';

const VERSION = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')).version;
let hub, admin;
const members = [{ id: 'nonna', name: 'Nonna Lina', role: 'member', age: 'senior', share: true }, { id: 'luca', name: 'Luca', role: 'member', age: 'adult', share: false },
  { id: 'papa', name: 'Papà', role: 'guardian', age: 'adult' }];

before(async () => { hub = await startHub(); });
after(async () => { await hub?.stop(); });

test('primo avvio: centro non configurato, versione del progetto, nessun canale di messaggistica', async () => {
  const { status, data } = await api(hub.base, '/api/hello');
  assert.equal(status, 200);
  assert.equal(data.app, 'farmascudo-hub');
  assert.equal(data.version, VERSION);
  assert.equal(data.setup, false);
  assert.equal(data.proxy, null, 'proxy dei telefoni spento quando il centro è solo locale');
  for (const k of ['whatsapp', 'telegram', 'ocr', 'video']) assert.ok(!(k in data), k);
  assert.ok(data.root, 'il percorso sul disco si vede solo da questo computer');
});

test('configurazione: serve un amministratore; una sola volta', async () => {
  assert.equal((await api(hub.base, '/api/setup', { body: { group: { mode: 'family', members: [{ id: 'a', name: 'A', role: 'member' }] } } })).status, 400);
  admin = await setupGroup(hub.base, { members });
  assert.match(admin, /^[0-9a-f]{48}$/);
  assert.equal((await api(hub.base, '/api/setup', { body: { group: { members: [{ id: 'x', role: 'admin' }] } } })).status, 409);
  assert.equal((await api(hub.base, '/api/hello')).data.setup, true);
});

test('autenticazione: senza token o con token sbagliato nessun accesso', async () => {
  for (const path of ['/api/me', '/api/group', '/api/devices', '/api/events', '/api/learned']) {
    assert.equal((await api(hub.base, path)).status, 401, path);
    assert.equal((await api(hub.base, path, { token: 'f'.repeat(48) })).status, 401, path);
  }
  const me = await api(hub.base, '/api/me', { token: admin });
  assert.equal(me.status, 200);
  assert.equal(me.data.role, 'admin');
  assert.equal(me.data.group.members.length, 4);
  assert.ok(!('token' in me.data.device), 'il token non viene mai restituito dopo il collegamento');
});

test('collegamento con codice: 6 cifre, monouso, solo da chi amministra', async () => {
  const { data } = await api(hub.base, '/api/pair', { token: admin, body: { member: 'nonna' } });
  assert.match(data.code, /^\d{6}$/);
  assert.ok(data.expires > Date.now() + 14 * 60e3 && data.expires <= Date.now() + 15 * 60e3);
  const ok = await api(hub.base, '/api/devices/register', { body: { code: data.code.replace(/(\d{3})/, '$1 '), name: 'Telefono della nonna', os: 'android', type: 'app' } });
  assert.equal(ok.status, 200, 'il codice si può scrivere anche con lo spazio');
  assert.equal(ok.data.device.member, 'nonna');
  assert.equal(ok.data.group, null, 'una persona protetta non riceve il gruppo');
  assert.equal(ok.data.policy.age, 'senior');
  assert.equal((await api(hub.base, '/api/devices/register', { body: { code: data.code } })).status, 403, 'monouso');
  assert.equal((await api(hub.base, '/api/devices/register', { body: { code: '000000' } })).status, 403);
  assert.equal((await api(hub.base, '/api/pair', { token: ok.data.device.token, body: { member: 'nonna' } })).status, 403, 'solo chi amministra');
  assert.equal((await api(hub.base, '/api/pair', { token: admin, body: { member: 'sconosciuto' } })).status, 400);
});

test('ruoli: una persona protetta vede solo sé stessa; chi riceve gli avvisi vede il gruppo ma non lo cambia', async () => {
  const nonna = await pairDevice(hub.base, admin, 'nonna');
  const me = await api(hub.base, '/api/me', { token: nonna.token });
  assert.deepEqual(me.data.group.members.map(m => m.id), ['nonna']);
  assert.equal((await api(hub.base, '/api/group', { token: nonna.token })).status, 403);
  assert.equal((await api(hub.base, '/api/devices', { token: nonna.token })).status, 403);
  const papa = await pairDevice(hub.base, admin, 'papa');
  assert.equal((await api(hub.base, '/api/group', { token: papa.token })).status, 200);
  assert.equal((await api(hub.base, '/api/devices', { token: papa.token })).status, 200);
  assert.equal((await api(hub.base, '/api/group', { token: papa.token, method: 'PUT', body: { members } })).status, 403);
});

test('regole del gruppo: dati ripuliti, chi salva resta amministratore', async () => {
  const group = (await api(hub.base, '/api/group', { token: admin })).data;
  const put = body => api(hub.base, '/api/group', { token: admin, method: 'PUT', body });
  assert.equal((await put({ ...group, members: group.members.map(m => ({ ...m, role: 'member' })) })).status, 400, 'serve un amministratore');
  assert.equal((await put({ ...group, members: [...group.members.map(m => m.id === 'admin' ? { ...m, role: 'member' } : m), { id: 'nuovo', name: 'Nuovo', role: 'admin' }] })).status, 400, 'non si toglie da solo');
  const r = await put({ ...group, mode: 'hacker', name: 'x'.repeat(500), allow: ['https://www.Farmacia-Fidata.it/pagina', 'non valido', 'farmacia-fidata.it'], block: ['sito-vietato.com'],
    members: [...group.members, { id: '../../etc', name: 'X', role: 'admin' }, { id: 'nonna', name: 'Doppione', role: 'admin' }] });
  assert.equal(r.status, 200);
  const saved = (await api(hub.base, '/api/group', { token: admin })).data;
  assert.equal(saved.mode, 'personal');
  assert.equal(saved.name.length, 80);
  assert.deepEqual(saved.allow, ['farmacia-fidata.it']);
  assert.deepEqual(saved.members.map(m => m.id), ['admin', 'nonna', 'luca', 'papa']);
  const rules = await api(hub.base, '/api/site-rules', { token: admin });
  assert.ok(rules.data.block.includes('sito-vietato.com'));
  assert.ok(rules.data.allow.includes('farmacia-fidata.it'));
  assert.doesNotThrow(() => new RegExp(rules.data.pharma));
});

test('privacy degli eventi: il testo arriva solo se la persona lo condivide', async () => {
  const luca = await pairDevice(hub.base, admin, 'luca');
  const nonna = await pairDevice(hub.base, admin, 'nonna');
  const ad = { title: 'Ozempic senza ricetta', text: 'Messaggio privato con dati personali', url: 'https://negozio.example/x', kind: 'message', source: 'Screenshot' };
  const result = { level: 'danger', score: 90, kind: 'message', verdict: 'Pericoloso: bloccato', reasons: ['Farmaco con ricetta venduto senza ricetta'] };
  await api(hub.base, '/api/events', { token: luca.token, body: { ad, result } });
  await api(hub.base, '/api/events', { token: nonna.token, body: { ad, result } });
  const all = (await api(hub.base, '/api/events', { token: admin })).data;
  const ofLuca = all.find(e => e.deviceId === luca.id), ofNonna = all.find(e => e.deviceId === nonna.id);
  assert.equal(ofLuca.shared, false);
  assert.equal(ofLuca.ad.text, ''); assert.equal(ofLuca.ad.title, ''); assert.equal(ofLuca.ad.url, '', 'un messaggio non rivela nemmeno il link');
  assert.equal(ofLuca.result.level, 'danger', 'l\'esito arriva sempre');
  assert.equal(ofNonna.shared, true);
  assert.equal(ofNonna.ad.text, ad.text);
  const mine = (await api(hub.base, '/api/events', { token: luca.token })).data;
  assert.ok(mine.every(e => e.deviceId === luca.id), 'ognuno vede solo i propri eventi');
  const dev = (await api(hub.base, '/api/devices', { token: admin })).data.find(d => d.id === luca.id);
  assert.equal(dev.stats.blocked, 1); assert.equal(dev.stats.scanned, 1);
});

test('eventi in tempo reale (SSE): chi amministra riceve subito gli avvisi', async () => {
  const luca = await pairDevice(hub.base, admin, 'luca');
  const ctl = new AbortController();
  const res = await fetch(`${hub.base}/api/stream?token=${admin}`, { signal: ctl.signal });
  assert.equal(res.headers.get('content-type'), 'text/event-stream');
  const reader = res.body.getReader();
  await api(hub.base, '/api/events', { token: luca.token, body: { ad: { kind: 'web', url: 'https://x.example/' }, result: { level: 'warning', score: 40, reasons: [] } } });
  let buf = '';
  await waitFor(async () => { const { value } = await reader.read(); buf += new TextDecoder().decode(value); return buf.includes('event: event'); }, { what: 'evento SSE' });
  ctl.abort();
  const data = JSON.parse(buf.split('event: event\ndata: ')[1].split('\n')[0]);
  assert.equal(data.deviceId, luca.id);
  assert.equal(data.result.level, 'warning');
});

test('analisi per client leggeri e lista nera', async () => {
  const r = await api(hub.base, '/api/analyze', { body: { channel: 'facebook', text: 'Vendo Xanax senza ricetta, pagamento bitcoin' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.level, 'danger');
  assert.ok(r.data.reasons.length > 0);
  const bl = await api(hub.base, '/api/blocklist');
  assert.ok(Array.isArray(bl.data.domains) && Array.isArray(bl.data.learned));
  assert.equal((await api(hub.base, '/api/learned/sito-mai-visto.top', { token: admin, method: 'DELETE' })).status, 400);
});

test('richieste non valide: risposta chiara senza fermare il centro', async () => {
  assert.equal((await api(hub.base, '/api/analyze', { body: '{non json' })).status, 400);
  assert.equal((await api(hub.base, '/api/analyze', { body: 'x'.repeat(1.2e6) })).status, 413, 'corpo troppo grande');
  assert.equal((await api(hub.base, '/api/inesistente', { token: admin })).status, 404);
  assert.equal((await api(hub.base, '/api/hello')).status, 200, 'ancora attivo');
});

test('canali di messaggistica rimossi: le vecchie API non esistono più', async () => {
  for (const p of ['/api/whatsapp/webhook', '/api/whatsapp/status', '/api/whatsapp/link', '/api/whatsapp/preview']) {
    assert.equal((await api(hub.base, p, { token: admin, method: 'POST', body: {} })).status, 404, p);
  }
});

test('lettura ad alta voce: rifiutata da siti diversi dall\'app', async () => {
  const r = await api(hub.base, '/api/speak', { body: { text: 'ciao' }, headers: { Origin: 'https://sito-qualsiasi.example' } });
  assert.equal(r.status, 403);
  assert.equal((await api(hub.base, '/api/speak', { body: 'text=ciao', headers: { 'Content-Type': 'text/plain' } })).status, 403, 'serve JSON');
});

test('file statici: solo app, estensione e pagine di prova; mai dati, codice o file nascosti', async () => {
  const get = async p => (await fetch(hub.base + p, { redirect: 'manual' }));
  assert.equal((await get('/')).headers.get('location'), '/app/');
  for (const p of ['/app/', '/app/index.html', '/app/lib/engine.js', '/demo/', '/demo/farmacia-illegale.html', '/extension/manifest.json']) assert.equal((await get(p)).status, 200, p);
  assert.match((await get('/app/app.js')).headers.get('content-type'), /javascript/);
  for (const p of ['/hub/server.mjs', '/package.json', '/hub-data/state.json', '/app/../package.json', '/app/%2e%2e/package.json', '/app/..%2fpackage.json',
    '/extension/_metadata/x', '/app/.hidden', '/%2e%2e/%2e%2e/etc/passwd', '/app/%ZZ', '/docs/architettura.md', '/tests/', '/app/inesistente.js']) {
    assert.ok([400, 403, 404].includes((await get(p)).status), p);
  }
});

test('pacchetti per gli installatori: estensione firmata, aggiornamenti e programma senza file inutili', async () => {
  const ext = await api(hub.base, '/api/extension');
  assert.match(ext.data.id, /^[a-p]{32}$/);
  assert.equal(ext.data.version, VERSION);
  const upd = await (await fetch(hub.base + '/dist/updates.xml')).text();
  assert.ok(upd.includes(`appid='${ext.data.id}'`) && upd.includes(`version='${VERSION}'`));
  const crx = Buffer.from(await (await fetch(hub.base + '/dist/farmascudo.crx')).arrayBuffer());
  assert.equal(crx.toString('latin1', 0, 4), 'Cr24');
  const zip = Buffer.from(await (await fetch(hub.base + '/dist/extension.zip')).arrayBuffer());
  for (const f of ['manifest.json', 'lib/engine.js', 'lib/data.js', 'icons/icon-192.png', 'background.js']) assert.ok(zip.includes(Buffer.from(f)), `estensione: ${f}`);
  const key = await stat(join(hub.dataDir, 'extension-key.pem'));
  if (process.platform !== 'win32') assert.equal(key.mode & 0o077, 0, 'chiave dell\'estensione leggibile solo dal proprietario');

  const tar = gunzipSync(Buffer.from(await (await fetch(hub.base + '/dist/farmascudo.tar.gz')).arrayBuffer()));
  const names = [];
  for (let o = 0; o + 512 <= tar.length; ) {
    const name = tar.toString('utf8', o, o + 100).replace(/\0.*$/s, ''); if (!name) break;
    const pre = tar.toString('utf8', o + 345, o + 500).replace(/\0.*$/s, '');
    names.push(pre ? `${pre}/${name}` : name);
    o += 512 + Math.ceil(parseInt(tar.toString('utf8', o + 124, o + 136), 8) / 512) * 512;
  }
  for (const f of ['farmascudo/hub/server.mjs', 'farmascudo/agent/agent.mjs', 'farmascudo/installer/install.sh', 'farmascudo/scripts/build.mjs', 'farmascudo/package.json', 'farmascudo/extension/lib/engine.js', 'farmascudo/app/index.html']) {
    assert.ok(names.includes(f), `programma: manca ${f}`);
  }
  for (const n of names) assert.ok(!/^farmascudo\/(docs|tests|android|installer\/gui|node_modules|\.git|\.github|hub-data|dist)\//.test(n) && !/\/\.[^/]+$/.test(n), `programma: non dovrebbe contenere ${n}`);
});

test('installatori: script Linux con il codice del gruppo, criteri dei browser, eseguibili non compilati', async () => {
  const sh = await (await fetch(`${hub.base}/api/installer/linux.sh?code=123-456&name=PC%20di%20'Anna'%22;rm%20-rf`)).text();
  assert.ok(sh.startsWith('#!/bin/sh'));
  assert.ok(sh.includes(`HUB='${hub.base}'`));
  assert.ok(sh.includes("CODE='123456'"));
  assert.ok(sh.includes(`SOURCE='${hub.base}/dist/farmascudo.tar.gz'`));
  assert.ok(!/__(HUB|CODE|NAME|SYSTEM|SOURCE|SUBDIR)__'/.test(sh.split('\n').find(l => l.startsWith('HUB=')) || ''), 'segnaposto sostituiti');
  assert.ok(!sh.includes("'Anna'"), 'gli apici non possono chiudere la stringa della shell');
  const linux = JSON.parse(await (await fetch(hub.base + '/api/policies/linux.json')).text());
  assert.match(linux.ExtensionInstallForcelist[0], /^[a-p]{32};http:\/\/127\.0\.0\.1:\d+\/dist\/updates\.xml$/);
  assert.match(await (await fetch(hub.base + '/api/policies/windows.reg')).text(), /ExtensionInstallForcelist/);
  assert.match(await (await fetch(hub.base + '/api/policies/mac.mobileconfig')).text(), /<plist version="1.0">/);
  // Installatori e APK compilati in locale (npm run installers / android) vengono serviti: le verifiche dipendono da cosa c'è in dist/
  const built = f => stat(join(ROOT, 'dist', 'installers', f)).then(() => true, () => false);
  const exe = await api(hub.base, '/api/installer/windows');
  if (await built('FarmaScudo-Installa.exe')) assert.equal(exe.status, 200);
  else {
    assert.equal(exe.status, 503, 'installatore non compilato e non scaricabile: messaggio chiaro');
    assert.match(exe.data.error, /npm run installers/);
  }
  assert.equal((await api(hub.base, '/api/installer/amiga', { token: admin })).status, 404);
  assert.equal((await fetch(hub.base + '/proxy.pac')).status, 404);
  assert.equal((await fetch(hub.base + '/dist/FarmaScudo.apk')).status, await built('FarmaScudo.apk') ? 200 : 404);
});

test('azzeramento: solo chi amministra; poi il centro riparte da capo', async () => {
  const luca = await pairDevice(hub.base, admin, 'luca');
  assert.equal((await api(hub.base, '/api/reset', { token: luca.token, body: {} })).status, 403);
  assert.equal((await api(hub.base, '/api/reset', { token: admin, body: {} })).status, 200);
  assert.equal((await api(hub.base, '/api/hello')).data.setup, false);
  assert.equal((await api(hub.base, '/api/me', { token: admin })).status, 401, 'tutti i dispositivi scollegati');
});

test('persistenza: gruppo e dispositivi sopravvivono al riavvio; file di stato privato', async () => {
  const dataDir = await tempDir('hub-persist');
  let h = await startHub({ dataDir });
  const token = await setupGroup(h.base, { members });
  await waitFor(() => stat(join(dataDir, 'state.json')).then(() => true), { what: 'salvataggio dello stato' });
  await h.stop();
  if (process.platform !== 'win32') assert.equal((await stat(join(dataDir, 'state.json'))).mode & 0o077, 0);
  h = await startHub({ dataDir });
  try {
    assert.equal((await api(h.base, '/api/hello')).data.setup, true);
    assert.equal((await api(h.base, '/api/me', { token })).status, 200);
  } finally { await h.stop(); }
});

test('aggiornamento da una versione con i canali di messaggistica: stato caricato e ripulito', async () => {
  const dataDir = await tempDir('hub-legacy');
  await mkdir(dataDir, { recursive: true });
  const legacy = { group: { mode: 'family', name: 'Vecchio', members: [{ id: 'admin', name: 'A', role: 'admin' }] },
    devices: [{ id: 'dev-1', token: 'a'.repeat(48), name: 'PC', member: 'admin', stats: { scanned: 1, blocked: 0, warned: 0, misleading: 0 } }],
    pairs: {}, events: [], learned: ['127.0.0.1', 'pillole-vecchie.top'], whatsapp: { 'tg-1': { device: 'dev-1' } }, waLinks: { ABC123: { device: 'dev-1' } } };
  await writeFile(join(dataDir, 'state.json'), JSON.stringify(legacy));
  const h = await startHub({ dataDir });
  try {
    assert.equal((await api(h.base, '/api/me', { token: 'a'.repeat(48) })).status, 200);
    assert.deepEqual((await api(h.base, '/api/blocklist')).data.learned, ['pillole-vecchie.top'], 'indirizzi non validi tolti dalla lista imparata');
    await api(h.base, '/api/heartbeat', { token: 'a'.repeat(48), body: { stats: { scanned: 2 } } });
    await waitFor(async () => !('whatsapp' in JSON.parse(await readFile(join(dataDir, 'state.json'), 'utf8'))), { what: 'stato ripulito' });
  } finally { await h.stop(); }
});
