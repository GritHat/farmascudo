// FarmaScudo – server dell'app e centro di controllo per famiglie e organizzazioni.
// Nessuna dipendenza. Uso: node hub/server.mjs [porta] [--host 0.0.0.0] [--cert file.pem --key file.pem] [--data cartella] [--no-proxy]
//
//  - file statici: app/, extension/ (scaricabile), demo/ (pagine di prova)
//  - API (/api/*):
//      configurazione iniziale del gruppo, collegamento dei dispositivi con codice/QR (scadenza 15 minuti),
//      token per dispositivo e ruoli (amministratore, chi riceve gli avvisi, persona protetta),
//      eventi in tempo reale (SSE), lista nera condivisa che impara dai blocchi, analisi per client leggeri.
import { createServer as http } from 'node:http';
import { createServer as https } from 'node:https';
import { readFile, writeFile, mkdir, stat, rename } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import * as PACK from './pack.mjs';
import { startProxy, pacFile, fetchPage, createSiteChecker, PHARMA_HOST } from './proxy.mjs';
import { speakText, stopSpeaking } from './speak.mjs';
// Reti senza IPv6 funzionante (molte reti di casa): connessioni in IPv4, altrimenti i siti controllati vanno in timeout
import { setDefaultAutoSelectFamily } from 'node:net';
import { setDefaultResultOrder } from 'node:dns';
setDefaultAutoSelectFamily(false); setDefaultResultOrder('ipv4first');

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const arg = k => { const i = args.indexOf('--' + k); return i < 0 ? null : args[i + 1]; };
const PORT = +args.find(a => /^\d+$/.test(a)) || 8080;
const HOST = arg('host') || '127.0.0.1';
const TLS = arg('cert') && arg('key') ? { cert: readFileSync(arg('cert')), key: readFileSync(arg('key')) } : null;
// Cartella dei dati del centro (gruppo, dispositivi, chiave dell'estensione): --data <cartella> per più istanze
const DATA_DIR = arg('data') || process.env.FS_DATA_DIR || join(ROOT, 'hub-data');
const STATE_FILE = join(DATA_DIR, 'state.json');

// Motore condiviso (lo stesso di app, estensione e servizio di sistema)
const require = createRequire(import.meta.url);
for (const f of ['data/data.js', 'data/blocklist.js', 'core/products.js', 'core/engine.js', 'core/education.js', 'core/offers.js', 'core/report.js']) require(join(ROOT, f));
const F = globalThis.FarmaScudo, REPORT = globalThis.FarmaScudoReport, EDU = globalThis.FarmaScudoEdu;
// Proxy di filtro per i telefoni (attivo quando il centro è raggiungibile dalla rete locale)
const PROXY_PORT = +(arg('proxy-port') || process.env.FS_PROXY_PORT || 8899);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp4': 'video/mp4',
  '.sh': 'text/plain; charset=utf-8', '.ps1': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.zip': 'application/zip' };

/* ------------------------------------------------------------ stato persistente */
const EMPTY_STATE = () => ({ group: null, devices: [], pairs: {}, events: [], learned: [] });
let state = EMPTY_STATE();
try { state = { ...state, ...JSON.parse(await readFile(STATE_FILE, 'utf8')) }; } catch { /* primo avvio */ }
// Canali di messaggistica delle versioni precedenti: non più supportati
delete state.whatsapp; delete state.waLinks;
state.learned = (state.learned || []).filter(h => F.learnable(h));
F.addToBlocklist(state.learned);
let saveT;
const save = () => { clearTimeout(saveT); saveT = setTimeout(async () => {
  try { await mkdir(DATA_DIR, { recursive: true }); await writeFile(STATE_FILE + '.tmp', JSON.stringify(state, null, 1), { mode: 0o600 }); await rename(STATE_FILE + '.tmp', STATE_FILE); }
  catch (e) { console.error('  Impossibile salvare lo stato:', e.message); }
}, 200); };

/* ------------------------------------------- pacchetti, estensione, installatori */
const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
const EXT_VERSION = JSON.parse(readFileSync(join(ROOT, 'extension', 'manifest.json'), 'utf8')).version;
const STORE = { chrome: process.env.FS_STORE_ID || '', edge: process.env.FS_EDGE_STORE_ID || '' }; // ID negli store, quando pubblicata
const dist = {};
async function build(name) {
  if (dist[name]) return dist[name];
  const ext = () => PACK.listFiles(join(ROOT, 'extension'), { exclude: [/(^|\/)_metadata(\/|$)/] });
  const prog = () => PACK.listFiles(ROOT, { exclude: PACK.PROGRAM_EXCLUDE });
  if (name === 'extension.zip') dist[name] = await PACK.zip(await ext());
  if (name === 'farmascudo.crx') dist[name] = PACK.crx3(await build('extension.zip'), await PACK.extensionKey(join(DATA_DIR, 'extension-key.pem')));
  if (name === 'farmascudo.tar.gz') dist[name] = await PACK.targz(await prog(), 'farmascudo/');
  if (name === 'farmascudo.zip') dist[name] = await PACK.zip(await prog(), 'farmascudo/');
  return dist[name];
}
const extId = async () => PACK.extensionId(await PACK.extensionKey(join(DATA_DIR, 'extension-key.pem'))).id;
// Indirizzo del centro visto da chi scarica (o quello indicato dall'app, es. l'indirizzo di rete locale)
const baseOf = (req, url) => (url.searchParams.get('hub') || `${TLS ? 'https' : 'http'}://${req.headers.host}`).replace(/\/$/, '');
// Installatori con interfaccia grafica (compilati con: npm run installers → dist/installers/).
// Se mancano, vengono scaricati una volta dall'ultima release di GitHub.
const RELEASE = process.env.FS_RELEASE_URL || 'https://github.com/GritHat/farmascudo/releases/latest/download';
const BINARIES = {
  windows: ['FarmaScudo-Installa.exe', 'FarmaScudo-Installa.exe'], 'windows-arm': ['FarmaScudo-Installa-ARM.exe', 'FarmaScudo-Installa.exe'],
  mac: ['FarmaScudo-Installa-Mac.zip', 'Installa FarmaScudo (Mac).zip'], 'mac-intel': ['FarmaScudo-Installa-Mac-Intel.zip', 'Installa FarmaScudo (Mac Intel).zip'],
  linux: ['FarmaScudo-Installa-Linux', 'FarmaScudo-Installa-Linux'], 'linux-arm': ['FarmaScudo-Installa-Linux-ARM', 'FarmaScudo-Installa-Linux'],
};
async function binary(file) {
  for (const p of [join(ROOT, 'dist', 'installers', file), join(DATA_DIR, 'installers', file)]) { try { return await readFile(p); } catch { /* prova il successivo */ } }
  const r = await fetch(`${RELEASE}/${file}`, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('installatore non disponibile');
  const buf = Buffer.from(await r.arrayBuffer());
  await mkdir(join(DATA_DIR, 'installers'), { recursive: true });
  await writeFile(join(DATA_DIR, 'installers', file), buf);
  return buf;
}
async function installer(req, res, url, os) {
  const base = baseOf(req, url);
  const q = k => String(url.searchParams.get(k) || '').replace(/[\u0000-\u001f"\\]/g, '').slice(0, 60);
  const conf = { hub: base, code: q('code').replace(/\D/g, ''), name: q('name'), system: url.searchParams.get('system') === '1', store: STORE };
  // Linux da terminale: script che scarica e avvia l'installatore
  if (os === 'linux.sh') {
    const vals = { HUB: base, CODE: conf.code, NAME: conf.name, SYSTEM: conf.system ? '1' : '0', SOURCE: `${base}/dist/farmascudo.tar.gz`, SUBDIR: 'farmascudo' };
    const text = readFileSync(join(ROOT, 'installer', 'linux.sh'), 'utf8').replace(/__([A-Z]+)__/g, (m, k) => k in vals ? vals[k].replace(/'/g, '') : m);
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(text);
  }
  const it = BINARIES[os];
  if (!it) return json(res, 404, { error: 'sistema sconosciuto' });
  let buf;
  try { buf = await binary(it[0]); } catch { return json(res, 503, { error: 'Installatore non ancora compilato: esegui "npm run installers" sul computer del centro di controllo' }); }
  conf.source = `${base}/dist/${os.startsWith('windows') ? 'farmascudo.zip' : 'farmascudo.tar.gz'}`; conf.subdir = 'farmascudo';
  const cfgJson = Buffer.from(JSON.stringify(conf));
  if (os.startsWith('mac')) {
    // Pacchetto .app: la configurazione va in Contents/Resources/config.json (la firma del programma resta intatta)
    const files = await unzipEntries(buf);
    files.push({ rel: 'Installa FarmaScudo.app/Contents/Resources/config.json', data: cfgJson, mode: 0o644 });
    buf = await PACK.zip(files);
  } else {
    const tail = Buffer.alloc(12); tail.writeUInt32LE(cfgJson.length, 0); tail.write('FSCONF01', 4);
    buf = Buffer.concat([buf, cfgJson, tail]); // dati accodati all'eseguibile: letti dall'installatore all'avvio
  }
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${it[1]}"`, 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
  res.end(buf);
}
// Legge le voci di uno ZIP prodotto da PACK.zip (deflate)
async function unzipEntries(buf) {
  const { inflateRawSync } = await import('node:zlib');
  const out = [];
  const i = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = buf.readUInt16LE(i + 10); let p = buf.readUInt32LE(i + 16);
  for (let k = 0; k < n; k++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const attr = buf.readUInt32LE(p + 38), off = buf.readUInt32LE(p + 42), name = buf.toString('utf8', p + 46, p + 46 + nlen);
    const lstart = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const raw = buf.subarray(lstart, lstart + csize);
    out.push({ rel: name, data: method === 8 ? inflateRawSync(raw) : raw, mode: (attr >>> 16) & 0o777 });
    p += 46 + nlen + elen + clen;
  }
  return out;
}
// Criteri per la distribuzione di massa (GPO su Windows, profilo MDM su macOS, criteri gestiti su Linux)
async function policy(req, res, url, kind) {
  const base = baseOf(req, url), id = await extId(), upd = `${base}/dist/updates.xml`, entry = `${id};${upd}`;
  const out = {
    'linux.json': ['application/json', JSON.stringify({ ExtensionInstallForcelist: [entry] }, null, 2)],
    'windows.reg': ['text/plain', ['Windows Registry Editor Version 5.00', '', '[HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Google\\Chrome\\ExtensionInstallForcelist]', `"1"="${entry}"`, '',
      '[HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\Edge\\ExtensionInstallForcelist]', `"1"="${entry}"`, ''].join('\r\n')],
    'mac.mobileconfig': ['application/x-apple-aspen-config', `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>PayloadContent</key><array>
${[['com.google.Chrome', 'chrome'], ['com.microsoft.Edge', 'edge']].map(([d, n]) => `<dict><key>PayloadType</key><string>${d}</string><key>PayloadIdentifier</key><string>app.farmascudo.${n}</string><key>PayloadUUID</key><string>${randomBytes(16).toString('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5')}</string><key>PayloadVersion</key><integer>1</integer><key>ExtensionInstallForcelist</key><array><string>${entry}</string></array></dict>`).join('\n')}
</array>
<key>PayloadDisplayName</key><string>FarmaScudo</string><key>PayloadIdentifier</key><string>app.farmascudo</string><key>PayloadType</key><string>Configuration</string>
<key>PayloadUUID</key><string>${randomBytes(16).toString('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5')}</string><key>PayloadVersion</key><integer>1</integer>
</dict></plist>
`],
  }[kind];
  if (!out) return json(res, 404, { error: 'tipo sconosciuto' });
  res.writeHead(200, { 'Content-Type': out[0], 'Content-Disposition': `attachment; filename="farmascudo-${kind}"` });
  res.end(out[1]);
}

const clients = new Set();
// Chi amministra o riceve gli avvisi vede tutto; ogni altro dispositivo solo i propri eventi.
// Un dispositivo scollegato (o tolto dal gruppo, o dopo un azzeramento) perde subito il flusso aperto.
function broadcast(type, data) {
  for (const c of clients) {
    if (!state.devices.includes(c.dev)) { clients.delete(c); try { c.res.end(); } catch { /* già chiusa */ } continue; }
    if (type === 'event' && !canWatch(c.dev) && data.deviceId !== c.dev.id) continue;
    c.res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  }
}

function lanUrls() {
  if (HOST === '127.0.0.1' || HOST === 'localhost') return [];
  const out = [];
  for (const list of Object.values(networkInterfaces())) for (const n of list || []) if (n.family === 'IPv4' && !n.internal) out.push(`${TLS ? 'https' : 'http'}://${n.address}:${PORT}`);
  return out;
}

const memberOf = id => state.group?.members?.find(m => m.id === id);
const roleOf = dev => memberOf(dev?.member)?.role || 'member';
const canAdmin = dev => roleOf(dev) === 'admin';
const canWatch = dev => ['admin', 'guardian'].includes(roleOf(dev));
const publicDevice = d => ({ id: d.id, name: d.name, os: d.os, type: d.type, member: d.member, lastSeen: d.lastSeen, stats: d.stats, version: d.version, created: d.created });
function policyFor(memberId) {
  const m = memberOf(memberId);
  const lists = { allow: state.group?.allow || [], block: state.group?.block || [] }; // siti consentiti/bloccati da chi amministra
  return m ? { member: m.id, name: m.name, role: m.role, age: m.age, policy: m.policy, unlock: m.unlock, notifyDanger: m.notifyDanger, notifyWarning: m.notifyWarning, simple: m.simple, share: m.share, ...lists }
    : { policy: 'standard', unlock: 'self', notifyDanger: false, simple: false, share: false, ...lists };
}

/* --------------------------------------------------------------------- utilità */
const MAX_BODY = 1e6;
async function body(req) {
  let size = 0; const chunks = [];
  // Oltre il limite si smette di conservare i dati ma si legge il resto (fino a 8 MB): il client riceve una risposta 413 invece di una connessione chiusa
  for await (const c of req) { size += c.length; if (size <= MAX_BODY) chunks.push(c); else if (size > 8 * MAX_BODY) break; }
  if (size > MAX_BODY) throw Object.assign(new Error('richiesta troppo grande'), { status: 413 });
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}
function json(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
function auth(req, url) {
  const tok = (req.headers.authorization || '').replace(/^Bearer /, '') || url.searchParams.get('token') || '';
  const d = state.devices.find(x => same(x.token, tok));
  if (d) { d.lastSeen = Date.now(); d.ip = (req.socket.remoteAddress || '').replace(/^::ffff:/, ''); }
  return d || null;
}
function newDevice(b, member) {
  const dev = { id: 'dev-' + randomBytes(4).toString('hex'), token: randomBytes(24).toString('hex'), name: String(b.name || 'Dispositivo').slice(0, 60),
    os: ['windows', 'mac', 'linux', 'android', 'iphone'].includes(b.os) ? b.os : 'linux', type: ['app', 'agent', 'extension'].includes(b.type) ? b.type : 'app',
    member, created: Date.now(), lastSeen: Date.now(), stats: { scanned: 0, blocked: 0, warned: 0, misleading: 0 }, version: String(b.version || '').slice(0, 20) };
  state.devices.push(dev); save();
  broadcast('devices', {});
  return dev;
}
// Contatori dei dispositivi: solo numeri (un valore strano non deve rompere gli eventi successivi)
const STATS = ['scanned', 'blocked', 'warned', 'misleading'];
const cleanStats = o => Object.fromEntries(STATS.map(k => [k, Math.min(1e9, Math.max(0, Math.floor(+o?.[k] || 0)))]));
const statsOf = dev => (dev.stats && typeof dev.stats === 'object' && STATS.every(k => Number.isFinite(dev.stats[k])) ? dev.stats : (dev.stats = cleanStats(dev.stats)));
const domains = l => [...new Set((Array.isArray(l) ? l : []).map(d => String(d).toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')).filter(d => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)))].slice(0, 500);
// Persone del gruppo: solo con un identificativo valido e senza doppioni
const validMembers = l => (Array.isArray(l) ? l : []).filter((m, i, a) => m && /^[\w-]{1,20}$/.test(String(m.id)) && a.findIndex(x => x && String(x.id) === String(m.id)) === i);
const sanitizeGroup = g => ({
  allow: domains(g.allow), block: domains(g.block),
  mode: ['personal', 'family', 'org'].includes(g.mode) ? g.mode : 'personal', name: String(g.name || '').slice(0, 80),
  members: validMembers(g.members).slice(0, 200).map(m => ({ id: String(m.id), name: String(m.name || '').slice(0, 60), age: m.age, role: ['admin', 'guardian', 'member'].includes(m.role) ? m.role : 'member',
    color: String(m.color || '').slice(0, 9), policy: m.policy, unlock: m.unlock, notifyDanger: !!m.notifyDanger, notifyWarning: !!m.notifyWarning, simple: !!m.simple, share: !!m.share,
    contacts: m.contacts, phone: String(m.phone || '').slice(0, 30) })),
});

// Un sito di vendita bloccato per contenuto viene aggiunto alla lista nera condivisa (mai social, chat o siti autorizzati).
const NEVER_LEARN = /(^|\.)(facebook|instagram|tiktok|youtube|whatsapp|telegram|google|bing|duckduckgo|wikipedia|amazon|ebay|subito|vinted|x|twitter|threads|reddit|salute\.gov|aifa\.gov|gov)\.\w+$/;
/** Lista nera condivisa: impara SOLO dall'analisi di pagine intere (estensione, proxy, protezione del telefono).
 *  Screenshot, foto, video e messaggi mostrano solo una parte: un errore di lettura non deve bloccare un intero sito. */
function learn(ev, { page = false, verified = false } = {}) {
  const host = F.hostOf(ev.ad.url || '');
  if (!page || !F.learnable(host) || ev.result?.level !== 'danger' || ev.ad.kind !== 'web' || (state.group?.allow || []).some(a => host === a || host.endsWith('.' + a)) || NEVER_LEARN.test(host) || state.learned.includes(host)) return;
  const commit = () => { if (state.learned.includes(host)) return; state.learned.push(host); F.addToBlocklist([host]); save(); broadcast('blocklist', { add: [host] }); };
  if (verified) return commit();
  // Segnalazione da un dispositivo: il centro riapre il sito e decide da solo (con prove di vendita illegale)
  // (anche se il nome del sito non sembra di una farmacia: la pagina intera è già risultata pericolosa)
  sites.decide(host, { inspect: true }).then(d => { if (d.block && !d.admin) commit(); }).catch(() => {});
}

async function api(req, res, url) {
  const path = url.pathname;
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE' }); return res.end(); }
  try {
    if (path === '/api/hello') {
      const local = /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress || '');
      // Il percorso sul disco serve solo a chi usa questo computer (istruzioni per installare estensione e servizio)
      return json(res, 200, { app: 'farmascudo-hub', version: VERSION, setup: !!state.group, lan: lanUrls(), https: !!TLS, proxy: proxy ? PROXY_PORT : null,
        apk: await stat(join(ROOT, 'dist', 'installers', 'FarmaScudo.apk')).then(() => true, () => false), ...(local ? { root: ROOT.replace(/\/$/, '') } : {}) });
    }

    // Prima configurazione: crea il gruppo e registra questo dispositivo come amministratore.
    if (path === '/api/setup' && req.method === 'POST') {
      if (state.group) return json(res, 409, { error: 'Il centro di controllo è già configurato: collega questo dispositivo con un codice.' });
      const b = await body(req);
      const g = sanitizeGroup(b.group || {});
      const admin = g.members.find(m => m.role === 'admin');
      if (!admin) return json(res, 400, { error: 'manca l\'amministratore' });
      state.group = g;
      const dev = newDevice(b.device || {}, admin.id);
      save();
      return json(res, 200, { device: { ...publicDevice(dev), token: dev.token }, group: state.group, policy: policyFor(admin.id) });
    }

    // Collegamento di un nuovo dispositivo (app sul telefono, servizio di sistema, estensione) con il codice.
    if (path === '/api/devices/register' && req.method === 'POST') {
      const b = await body(req);
      const code = String(b.code || '').replace(/\D/g, '');
      const pair = state.pairs[code];
      if (!pair || pair.expires < Date.now()) return json(res, 403, { error: 'Codice di collegamento non valido o scaduto. Generane uno nuovo dal centro di controllo.' });
      delete state.pairs[code];
      const dev = newDevice(b, pair.member);
      return json(res, 200, { device: { ...publicDevice(dev), token: dev.token }, policy: policyFor(dev.member), blocklist: F.blocklist, group: canWatch(dev) ? state.group : null });
    }

    if (path === '/api/extension') {
      const base = baseOf(req, url);
      return json(res, 200, { id: await extId(), version: EXT_VERSION, updateUrl: `${base}/dist/updates.xml`, crx: `${base}/dist/farmascudo.crx`, store: STORE });
    }
    const inst = path.match(/^\/api\/installer\/(windows|windows-arm|mac|mac-intel|linux|linux-arm|linux\.sh)$/);
    if (inst) return await installer(req, res, url, inst[1]);
    const pol = path.match(/^\/api\/policies\/(linux\.json|windows\.reg|mac\.mobileconfig)$/);
    if (pol) return await policy(req, res, url, pol[1]);
    // Lettura ad alta voce con la voce del sistema: solo per l'app aperta su questo stesso computer
    if ((path === '/api/speak' || path === '/api/speak/stop') && req.method === 'POST') {
      if (!/^(127\.|::1$|::ffff:127\.)/.test(req.socket.remoteAddress || '')) return json(res, 403, { error: 'solo da questo computer' });
      // solo l'app di FarmaScudo: un sito qualsiasi aperto nel browser non può far parlare il computer
      const o = req.headers.origin;
      if ((o && o !== `${TLS ? 'https' : 'http'}://${req.headers.host}`) || !/application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'origine non autorizzata' });
      if (path === '/api/speak/stop') { stopSpeaking(); return json(res, 200, { ok: true }); }
      const b = await body(req);
      return json(res, 200, { ok: await speakText(b.text, { rate: +b.rate || 1 }) });
    }
    if (path === '/api/analyze' && req.method === 'POST') { const b = await body(req); return json(res, 200, REPORT.build(b, b.policy ? { policy: b.policy } : {})); }
    if (path === '/api/blocklist') return json(res, 200, { domains: F.blocklist, learned: state.learned });

    // --- da qui serve un dispositivo collegato
    const dev = auth(req, url);
    if (!dev) return json(res, 401, { error: 'Dispositivo non collegato' });

    // Link incollato nell'app: il centro apre la pagina (i browser non possono leggere altri siti) e restituisce il testo
    if (path === '/api/fetch-page' && req.method === 'POST') {
      const b = await body(req);
      try { return json(res, 200, await fetchPage(String(b.url || ''), 12000)); } catch (e) { return json(res, 502, { error: e.name === 'TimeoutError' ? 'il sito non risponde' : e.message }); }
    }

    // Lista nera imparata: chi amministra la vede e toglie i siti segnalati per errore
    // (il sito va anche tra i "sempre consentiti", che valgono su estensioni, servizi di sistema, proxy e app)
    if (path === '/api/learned') return json(res, 200, { learned: state.learned });
    if (path.startsWith('/api/learned/') && req.method === 'DELETE') {
      if (roleOf(dev) !== 'admin') return json(res, 403, { error: 'Solo chi amministra' });
      const host = decodeURIComponent(path.slice('/api/learned/'.length)).toLowerCase().replace(/^www\./, '');
      if (!F.learnable(host) || !state.learned.some(h => h === host || h === 'www.' + host)) return json(res, 400, { error: 'Sito non presente tra quelli imparati' });
      state.learned = state.learned.filter(h => h !== host && h !== 'www.' + host);
      F.removeFromBlocklist([host]);
      if (state.group) state.group.allow = [...new Set([...(state.group.allow || []), host])];
      for (const [k] of sites.cache) if (k === host || k.endsWith('.' + host)) sites.cache.delete(k);
      if (proxy) for (const [k] of proxy.cache) if (k === host || k.endsWith('.' + host)) proxy.cache.delete(k);
      save(); broadcast('group', {});
      return json(res, 200, { ok: true, learned: state.learned });
    }

    // Protezione VPN dell'app Android: regole per decidere sul telefono e controllo dei siti con nomi da farmacia
    if (path === '/api/site-rules') {
      const g = state.group || {};
      return json(res, 200, { block: [...new Set([...F.blocklist, ...(g.block || [])])], allow: g.allow || [], pharma: PHARMA_HOST.source, updated: Date.now() });
    }
    if (path === '/api/site-check' && req.method === 'POST') {
      const b = await body(req);
      const d = await sites.decide(String(b.host || ''));
      if (d.block) proxyBlocked({ host: d.host, reasons: d.reasons, product: d.product, known: d.known, admin: d.admin, device: dev, ip: 'vpn-' + dev.id, via: 'protezione del telefono' });
      return json(res, 200, { block: !!d.block, host: d.host, reasons: (d.reasons || []).slice(0, 4) });
    }

    if (path === '/api/me') {
      // Chi non amministra vede solo il tipo di protezione e sé stesso (non le altre persone del gruppo)
      const g = state.group;
      const mine = canWatch(dev) ? g : g && { mode: g.mode, name: g.name, members: g.members.filter(m => m.id === dev.member) };
      return json(res, 200, { device: publicDevice(dev), policy: policyFor(dev.member), role: roleOf(dev), group: mine });
    }
    if (path === '/api/group' && req.method === 'GET') return canWatch(dev) ? json(res, 200, state.group) : json(res, 403, { error: 'non autorizzato' });
    if (path === '/api/group' && req.method === 'PUT') {
      if (!canAdmin(dev)) return json(res, 403, { error: 'Solo chi amministra può cambiare le regole' });
      const g = sanitizeGroup(await body(req));
      if (!g.members.some(m => m.role === 'admin')) return json(res, 400, { error: 'Serve almeno un amministratore' });
      // Chi salva deve restare amministratore: altrimenti nessun dispositivo potrebbe più gestire il centro
      if (!g.members.some(m => m.id === dev.member && m.role === 'admin')) return json(res, 400, { error: 'Non puoi togliere te stesso dagli amministratori: chiedi a un altro amministratore di farlo.' });
      state.group = g;
      state.devices = state.devices.filter(d => memberOf(d.member));
      save(); broadcast('group', {});
      return json(res, 200, { ok: true });
    }
    if (path === '/api/pair' && req.method === 'POST') {
      if (!canAdmin(dev)) return json(res, 403, { error: 'Solo chi amministra può collegare nuovi dispositivi' });
      const b = await body(req);
      if (!memberOf(b.member)) return json(res, 400, { error: 'persona sconosciuta' });
      let code; do code = String(randomInt(100000, 1000000)); while (state.pairs[code]);
      for (const [c, p] of Object.entries(state.pairs)) if (p.expires < Date.now()) delete state.pairs[c];
      state.pairs[code] = { member: b.member, expires: Date.now() + 15 * 60e3 }; save();
      return json(res, 200, { code, expires: state.pairs[code].expires, lan: lanUrls() });
    }
    if (path === '/api/devices' && req.method === 'GET') return canWatch(dev) ? json(res, 200, state.devices.map(publicDevice)) : json(res, 403, { error: 'non autorizzato' });
    const del = path.match(/^\/api\/devices\/([\w-]+)$/);
    if (del && req.method === 'DELETE') {
      if (!canAdmin(dev) && dev.id !== del[1]) return json(res, 403, { error: 'non autorizzato' });
      state.devices = state.devices.filter(d => d.id !== del[1]); save(); broadcast('devices', {});
      return json(res, 200, { ok: true });
    }
    if (path === '/api/heartbeat' && req.method === 'POST') {
      const b = await body(req);
      if (b.stats && typeof b.stats === 'object') dev.stats = cleanStats(b.stats);
      save();
      return json(res, 200, { policy: policyFor(dev.member), blocklist: F.blocklist });
    }
    if (path === '/api/events' && req.method === 'POST') {
      const b = await body(req);
      const p = policyFor(dev.member);
      // Privacy: il testo arriva al centro solo se la persona lo condivide (o è minorenne); altrimenti solo l'esito.
      const shared = p.share || p.age === 'child';
      const ad = { title: String(b.ad?.title || '').slice(0, 200), text: String(b.ad?.text || '').slice(0, 4000), url: String(b.ad?.url || '').slice(0, 500), channel: String(b.ad?.channel || ''), kind: String(b.ad?.kind || ''), source: String(b.ad?.source || dev.name).slice(0, 80) };
      const r = b.result || {};
      const result = { level: r.level, score: r.score, kind: r.kind, verdict: String(r.verdict || ''), reasons: (r.reasons || []).slice(0, 5).map(String), product: r.product ? String(r.product).slice(0, 300) : '' };
      const ev = { id: randomBytes(6).toString('hex'), time: Date.now(), deviceId: dev.id, member: dev.member, shared, ad: shared ? ad : { ...ad, title: '', text: '', url: ad.kind === 'web' ? ad.url : '' }, result };
      state.events = [ev, ...state.events].slice(0, 500);
      const s = statsOf(dev);
      if (result.level === 'danger') s.blocked++; else if (result.level === 'warning') s.warned++;
      s.scanned++;
      // la lista nera impara solo dal servizio di sistema (analisi della pagina intera fatta dall'estensione)
      learn({ ad, result }, { page: b.ad?.page === true && dev.type === 'agent' });
      save();
      broadcast('event', ev);
      return json(res, 200, { ok: true, id: ev.id });
    }
    if (path === '/api/events' && req.method === 'GET') return canWatch(dev) ? json(res, 200, state.events.slice(0, 200)) : json(res, 200, state.events.filter(e => e.deviceId === dev.id).slice(0, 100));
    if (path === '/api/stream') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'Access-Control-Allow-Origin': '*' });
      res.write('retry: 3000\n\n');
      const c = { res, dev };
      clients.add(c);
      const ping = setInterval(() => res.write(': ping\n\n'), 25000);
      req.on('close', () => { clients.delete(c); clearInterval(ping); });
      return;
    }
    if (path === '/api/reset' && req.method === 'POST') {
      if (!canAdmin(dev)) return json(res, 403, { error: 'non autorizzato' });
      F.removeFromBlocklist(state.learned);
      state = EMPTY_STATE();
      sites.cache.clear(); if (proxy) proxy.cache.clear();
      save(); broadcast('group', {});
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'non trovato' });
  } catch (e) {
    return json(res, e.status || 400, { error: e.status ? e.message : 'richiesta non valida' });
  }
}

async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  // Configurazione automatica del proxy per i telefoni (Impostazioni Wi‑Fi → Proxy → Automatico)
  if (url.pathname === '/proxy.pac') {
    if (!proxy) { res.writeHead(404); return res.end('Proxy non attivo: avvia il centro di controllo per la rete locale'); }
    const hubHost = String(req.headers.host || '').replace(/:\d+$/, '');
    res.writeHead(200, { 'Content-Type': 'application/x-ns-proxy-autoconfig', 'Cache-Control': 'no-store' });
    return res.end(pacFile(hubHost, PROXY_PORT, hubHost));
  }
  if (url.pathname.startsWith('/api/')) return api(req, res, url);
  // Pacchetti per installatori e criteri dei browser
  if (url.pathname === '/dist/FarmaScudo.apk') {
    try { const buf = await readFile(join(ROOT, 'dist', 'installers', 'FarmaScudo.apk')); res.writeHead(200, { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Length': buf.length, 'Content-Disposition': 'attachment; filename="FarmaScudo.apk"' }); return res.end(buf); }
    catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('App Android non ancora compilata: npm run android'); }
  }
  const d = url.pathname.match(/^\/dist\/(farmascudo\.(?:tar\.gz|zip|crx)|extension\.zip|updates\.xml)$/);
  if (d) {
    try {
      if (d[1] === 'updates.xml') { res.writeHead(200, { 'Content-Type': 'text/xml' }); return res.end(PACK.updateManifest(await extId(), EXT_VERSION, `${baseOf(req, url)}/dist/farmascudo.crx`)); }
      const buf = await build(d[1]);
      res.writeHead(200, { 'Content-Type': d[1].endsWith('.crx') ? 'application/x-chrome-extension' : d[1].endsWith('.zip') ? 'application/zip' : 'application/gzip', 'Content-Length': buf.length });
      return res.end(buf);
    } catch (e) { res.writeHead(500); return res.end('Pacchetto non disponibile'); }
  }
  let p;
  try { p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, ''); } catch { res.writeHead(400); return res.end(); }
  if (/^[/\\]$/.test(p)) { res.writeHead(302, { Location: '/app/' }); return res.end(); } // su Windows normalize('/') dà '\\'
  // Solo le cartelle pubbliche: l'app, le pagine di prova e l'estensione (caricata anche dalle pagine di prova).
  // Mai il resto del progetto (dati del centro, programmi, file di compilazione con percorsi del computer).
  if (!/^[/\\](app|demo|extension)([/\\]|$)/.test(p) || /(^|[/\\])(\.|_metadata([/\\]|$))/.test(p)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Non trovato'); }
  let f = join(ROOT, p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try {
    if ((await stat(f)).isDirectory()) f = join(f, 'index.html');
    const data = await readFile(f); // prima si legge, poi si risponde (una cartella senza index.html dà 404)
    res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Non trovato'); }
}

// Blocco dal proxy dei telefoni: evento per l'app (dispositivo e chi amministra) e lista nera del gruppo
const recent = new Map();
function proxyBlocked({ host, reasons, product, known, admin, device, ip, via = 'rete di casa' }) {
  const k = host + '|' + ip;
  if (recent.get(k) > Date.now() - 120e3) return; // i browser ripetono le richieste: un solo avviso ogni 2 minuti
  recent.set(k, Date.now());
  const ev = { id: randomBytes(6).toString('hex'), time: Date.now(), deviceId: device?.id || null, member: device?.member || null, shared: true,
    ad: { title: host, text: '', url: `https://${host}/`, channel: 'web', kind: 'web', source: `${device?.name || 'Telefono'} · ${via}` },
    result: { level: 'danger', score: 100, kind: 'web', verdict: admin ? 'Bloccato da chi amministra' : 'Pericoloso: bloccato', reasons: reasons.slice(0, 5), product: product ? `${product.actual}${product.consistent ? '' : ': ' + product.issues[0]}` : '' } };
  state.events = [ev, ...state.events].slice(0, 500);
  if (device) { const s = statsOf(device); s.blocked++; s.scanned++; }
  if (!known) learn({ ad: ev.ad, result: ev.result }, { page: true, verified: true });
  save();
  broadcast('event', ev);
}
const sites = createSiteChecker({ F, REPORT, lists: () => ({ allow: state.group?.allow || [], block: state.group?.block || [] }) });
let proxy = null;
if (HOST !== '127.0.0.1' && HOST !== 'localhost' && !args.includes('--no-proxy')) {
  proxy = startProxy({ port: PROXY_PORT, F, REPORT, EDU, lists: () => ({ allow: state.group?.allow || [], block: state.group?.block || [] }),
    deviceByIp: ip => state.devices.filter(d => d.ip === ip).sort((a, b) => b.lastSeen - a.lastSeen)[0], onBlock: proxyBlocked });
  proxy.server.on('error', e => { console.log(`  Proxy per i telefoni non avviato (porta ${PROXY_PORT}: ${e.code})`); proxy = null; });
}

// Un errore in una richiesta non deve mai fermare il centro di controllo
const safeHandler = (req, res) => handler(req, res).catch(e => { console.error('  Errore:', e.message); try { if (!res.headersSent) res.writeHead(500); res.end(); } catch { /* già chiusa */ } });
process.on('unhandledRejection', e => console.error('  Errore non gestito:', e?.message || e));
(TLS ? https(TLS, safeHandler) : http(safeHandler)).listen(PORT, HOST, () => {
  const base = `${TLS ? 'https' : 'http'}://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`;
  console.log(`FarmaScudo – centro di controllo\n  Apri l'app:            ${base}/app/`);
  for (const u of lanUrls()) console.log(`  Dalla rete locale:     ${u}/app/   (telefoni e altri computer)`);
  if (!lanUrls().length) console.log('  Solo da questo computer. Per collegare telefoni e altri PC: npm run start:lan');
  else if (proxy) console.log(`  Protezione dei telefoni: proxy sulla porta ${PROXY_PORT} · configurazione automatica ${lanUrls()[0]}/proxy.pac`);
  console.log(state.group ? `  Gruppo: ${state.group.name || state.group.mode} · ${state.devices.length} dispositivi collegati` : '  Primo avvio: apri l\'app e premi "Proteggi questo dispositivo"');
});
