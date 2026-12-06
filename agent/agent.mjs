#!/usr/bin/env node
/*
 * FarmaScudo – servizio di sistema (demone) per Windows, macOS e Linux.
 *
 * Sempre attivo in background (systemd / launchd / Utilità di pianificazione):
 *  - API locale su 127.0.0.1 per l'estensione del browser e l'app: analisi, segnalazioni, regole;
 *  - blocco di sistema dei siti in lista nera tramite il file hosts (opzione --hosts, richiede privilegi):
 *    funziona con qualsiasi browser e app, non solo con l'estensione;
 *  - controllo automatico della cartella degli screenshot (OCR con "tesseract" se installato) e dei testi;
 *  - notifiche di sistema con la spiegazione dei rischi;
 *  - modalità AUTONOMA (nessun account) oppure GESTITA: collegato al centro di controllo con un codice,
 *    riceve regole e lista nera condivisa e invia gli esiti (solo l'esito, salvo consenso della persona).
 *
 * Uso:
 *   node agent/agent.mjs                                   # autonomo
 *   node agent/agent.mjs --hub http://192.168.1.10:8080 --code 123456 --name "PC di Anna"
 *   opzioni: --watch <cartella> --port 7878 --hosts --no-notify --once "<testo>" --unpair
 */
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { watch, existsSync, readFileSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import { homedir, platform, hostname } from 'node:os';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { speakText, stopSpeaking } from '../hub/speak.mjs';
import { fileURLToPath } from 'node:url';
// Reti senza IPv6 funzionante (molte reti di casa): connessioni in IPv4, altrimenti il centro e i siti vanno in timeout
import { setDefaultAutoSelectFamily } from 'node:net';
import { setDefaultResultOrder } from 'node:dns';
setDefaultAutoSelectFamily(false); setDefaultResultOrder('ipv4first');

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
for (const f of ['data/data.js', 'data/blocklist.js', 'core/products.js', 'core/engine.js', 'core/education.js', 'core/offers.js', 'core/report.js']) require(join(ROOT, f));
const F = globalThis.FarmaScudo, REPORT = globalThis.FarmaScudoReport;
const VERSION = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version; } catch { return '0.0.0'; } })();
// Grandi piattaforme e siti istituzionali: mai imparati in lista nera (come nel centro di controllo), anche con un motore meno recente
const NEVER_LEARN = /(^|\.)(facebook|instagram|tiktok|youtube|whatsapp|telegram|google|bing|duckduckgo|wikipedia|amazon|ebay|subito|vinted|x|twitter|threads|reddit|salute\.gov|aifa\.gov|gov)\.\w+$/;
const canLearn = h => F.learnable(h) && !NEVER_LEARN.test(h);

/* ------------------------------------------------------------------ opzioni */
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
const OS = { win32: 'windows', darwin: 'mac', linux: 'linux' }[platform()] || 'linux';
const CONF_DIR = process.env.FARMASCUDO_HOME || (OS === 'windows' ? join(process.env.APPDATA || homedir(), 'FarmaScudo') : OS === 'mac' ? join(homedir(), 'Library', 'Application Support', 'FarmaScudo') : join(homedir(), '.config', 'farmascudo'));
const CONF_FILE = join(CONF_DIR, 'agent.json');
const PORT = +opt('port', 7878);
const NOTIFY = !argv.includes('--no-notify');
const HOSTS_FILE = OS === 'windows' ? 'C:\\Windows\\System32\\drivers\\etc\\hosts' : '/etc/hosts';
const defaultWatch = [join(homedir(), 'Pictures', 'Screenshots'), join(homedir(), 'Immagini', 'Schermate'), join(homedir(), 'Immagini', 'Screenshot')].find(existsSync);

let conf = { hub: '', id: '', token: '', name: '', policy: { policy: 'standard', unlock: 'self' }, blocklist: [], stats: { scanned: 0, blocked: 0, warned: 0, misleading: 0 } };
try { conf = { ...conf, ...JSON.parse(await readFile(CONF_FILE, 'utf8')) }; } catch { /* primo avvio */ }
if (argv.includes('--unpair')) Object.assign(conf, { hub: '', id: '', token: '', policy: { policy: 'standard', unlock: 'self' } });
if (opt('hub')) conf.hub = String(opt('hub')).replace(/\/$/, '');
if (opt('name')) conf.name = String(opt('name')).replace(/_/g, ' ');
conf.name ||= hostname();
conf.blocklist = conf.blocklist.filter(canLearn);
F.addToBlocklist(conf.blocklist);
const saveConf = async () => { await mkdir(CONF_DIR, { recursive: true }); await writeFile(CONF_FILE, JSON.stringify(conf, null, 2), { mode: 0o600 }); };

const log = (...a) => console.log(new Date().toLocaleTimeString('it-IT'), ...a);

/* ---------------------------------------------------------------- analisi */
// Prove di vendita illegale (le stesse del centro di controllo): solo con queste un intero sito entra in lista nera
const SITE_EVIDENCE = F.SITE_EVIDENCE || new Set(['blocklist', 'no_prescription', 'rx_online', 'unauthorized', 'payment', 'anonymous_ship', 'chat_only', 'piva_invalid', 'domain', 'doping', 'private_seller']);
const allowed = host => (conf.policy.allow || []).some(d => host === d || host.endsWith('.' + d));
const analyze = ad => {
  const r = REPORT.build(ad, { policy: conf.policy.policy, simple: conf.policy.simple, audience: conf.policy.age });
  const host = F.hostOf(ad.url || '');
  if (host && allowed(host)) Object.assign(r, { level: 'safe', action: 'allow', verdict: 'Sito consentito da chi amministra' });
  return r;
};

async function handle(ad, origin) {
  const res = analyze(ad);
  conf.stats.scanned++;
  if (res.level === 'danger') conf.stats.blocked++;
  if (res.level === 'warning') conf.stats.warned++;
  if (res.product && !res.product.consistent) conf.stats.misleading++;
  if (res.pharma) log(`[${origin}] ${res.level === 'danger' ? 'BLOCCATO' : res.level === 'warning' ? 'SOSPETTO' : 'ok'} ${res.score}/100 · ${res.kindLabel || ''} · ${(ad.url || ad.title || ad.text || '').slice(0, 70).replace(/\s+/g, ' ')}${res.product ? ` · prodotto: ${res.product.actual}${res.product.consistent ? '' : ' (non conforme)'}` : ''}`);
  if (!ad.notified) {
    if (res.level === 'danger') notify('FarmaScudo ha bloccato un\'offerta pericolosa', `${res.reasons[0] || ''}. ${res.education?.risks[0] || ''}`);
    else if (res.product && !res.product.consistent) notify('FarmaScudo: prodotto non conforme', res.product.issues[0]);
    else if (res.level === 'warning') notify('FarmaScudo: attenzione', `${res.reasons.slice(0, 2).join('. ')}. Chiedi al farmacista prima di comprare.`);
  }
  // Un negozio online bloccato per contenuto entra nella lista nera di questo dispositivo.
  // Solo dall'analisi della pagina intera (estensione): mai da screenshot, foto o pezzi di pagina, mai grandi piattaforme
  // (F.learnable), e solo con prove di vendita illegale come nel centro di controllo. Se il computer è collegato
  // a un centro di controllo decide il centro (riapre il sito e lo distribuisce a tutti i dispositivi).
  const host = F.hostOf(ad.url || '');
  if (!(conf.hub && conf.token) && origin !== 'screenshot' && ad.page === true && !ad.partial && res.level === 'danger' && ad.kind === 'web' && canLearn(host) && !allowed(host) && host !== hubHost() && !conf.blocklist.includes(host)) {
    const raw = F.analyze(ad, { policy: 'standard' });
    if (raw.level === 'danger' && raw.signals.some(s => SITE_EVIDENCE.has(s.id))) { conf.blocklist.push(host); F.addToBlocklist([host]); log(`Aggiunto alla lista nera: ${host}`); syncHosts(); saveConf().catch(e => log('Salvataggio non riuscito:', e.message)); }
  }
  if (conf.hub && conf.token && res.pharma && (res.level !== 'safe' || (res.product && !res.product.consistent))) {
    hub('/api/events', { ad: { title: ad.title, text: ad.text, url: ad.url, channel: ad.channel, kind: ad.kind, source: ad.source || origin, page: ad.page === true && !ad.partial },
      result: { level: res.level, score: res.score, kind: res.kind, verdict: res.verdict, reasons: res.reasons, product: res.product ? `${res.product.actual}${res.product.consistent ? '' : ': ' + res.product.issues[0]}` : '' } }).catch(() => {});
  }
  return res;
}

const hubHost = () => { try { return new URL(conf.hub).hostname; } catch { return ''; } };

/* ------------------------------------------------- notifiche di sistema */
function notify(title, body) {
  if (!NOTIFY) return;
  const b = String(body).slice(0, 220);
  const cb = () => {};
  if (OS === 'linux') execFile('notify-send', ['-a', 'FarmaScudo', '-u', 'critical', title, b], cb);
  else if (OS === 'mac') execFile('osascript', ['-e', `display notification ${JSON.stringify(b)} with title ${JSON.stringify(title)}`], cb);
  else if (OS === 'windows') {
    const ps = `[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null;
$t = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02);
$x = $t.GetElementsByTagName('text'); $x.Item(0).AppendChild($t.CreateTextNode(${JSON.stringify(title)})) > $null; $x.Item(1).AppendChild($t.CreateTextNode(${JSON.stringify(b)})) > $null;
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('FarmaScudo').Show([Windows.UI.Notifications.ToastNotification]::new($t))`;
    execFile('powershell', ['-NoProfile', '-Command', ps], cb);
  }
}

/* --------------------------------------- blocco di sistema tramite file hosts */
const MARK_A = '# >>> FarmaScudo (non modificare: gestito automaticamente)', MARK_B = '# <<< FarmaScudo';
let hostsOk = null;
async function syncHosts() {
  if (!argv.includes('--hosts')) return;
  try {
    const cur = await readFile(HOSTS_FILE, 'utf8');
    const reEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const clean = cur.replace(new RegExp(`\\n?${reEsc(MARK_A)}[\\s\\S]*?${reEsc(MARK_B)}\\n?`, 'g'), '\n').replace(/\n+$/, '\n');
    const lines = [...new Set(F.blocklist)].filter(d => !allowed(d)).flatMap(d => [`0.0.0.0 ${d}`, `0.0.0.0 www.${d}`]);
    const next = `${clean}${MARK_A}\n${lines.join('\n')}\n${MARK_B}\n`;
    if (next !== cur) await writeFile(HOSTS_FILE, next);
    if (hostsOk !== true) log(`Blocco di sistema attivo: ${F.blocklist.length} siti bloccati per tutti i browser e le app (${HOSTS_FILE})`);
    hostsOk = true;
  } catch (e) {
    if (hostsOk !== false) log(`Blocco di sistema non attivo: servono i privilegi di amministratore per modificare ${HOSTS_FILE} (installa con --system).`);
    hostsOk = false;
  }
}

/* ------------------------------------------------------- centro di controllo */
async function hub(path, data, method = 'POST') {
  const r = await fetch(conf.hub + path, { method, headers: { 'Content-Type': 'application/json', ...(conf.token ? { Authorization: 'Bearer ' + conf.token } : {}) },
    body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(6000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || r.status), { status: r.status });
  return j;
}
async function register(code = opt('code')) {
  if (!conf.hub) return log('Modalità autonoma: protezione attiva su questo dispositivo, senza centro di controllo.');
  if (conf.token && !code) return log(`Collegato al centro di controllo ${conf.hub} come "${conf.name}"`);
  if (!code) return log(`In attesa di collegamento a ${conf.hub}: l'app lo collega da sola quando premi "Proteggi questo dispositivo".`);
  try {
    const r = await hub('/api/devices/register', { code: String(code), name: conf.name, os: OS, type: 'agent', version: VERSION });
    Object.assign(conf, { id: r.device.id, token: r.device.token, policy: r.policy });
    const rb = (r.blocklist || []).filter(d => F.learnable(d) && !allowed(d));
    conf.blocklist = [...new Set([...conf.blocklist, ...rb])];
    F.addToBlocklist(rb);
    await saveConf();
    log(`Collegato al centro di controllo ${conf.hub}${r.policy.name ? ' · protegge ' + r.policy.name : ''} · protezione ${F.POLICIES[r.policy.policy]?.label.toLowerCase() || 'standard'}`);
    return true;
  } catch (e) { log('Collegamento non riuscito:', e.message); return false; }
}
async function heartbeat() {
  if (!conf.hub || !conf.token) return;
  try {
    const r = await hub('/api/heartbeat', { stats: conf.stats });
    if (JSON.stringify(r.policy) !== JSON.stringify(conf.policy)) { conf.policy = r.policy; log('Regole aggiornate dal centro di controllo:', F.POLICIES[r.policy.policy]?.label || r.policy.policy); }
    // Siti consentiti da chi amministra (anche quelli tolti dalla lista nera per errore): via dalla lista di questo computer
    const rm = conf.blocklist.filter(allowed);
    if (rm.length) { conf.blocklist = conf.blocklist.filter(h => !allowed(h)); F.removeFromBlocklist(rm); log(`Tolti dalla lista nera: ${rm.join(', ')}`); syncHosts(); }
    // "Siti sempre bloccati" del gruppo: lista a parte, sostituita a ogni aggiornamento (un sito tolto torna navigabile)
    const gb = r.policy.block || [], old = conf.groupBlock || [];
    const gone = old.filter(d => !gb.includes(d) && !conf.blocklist.includes(d));
    if (gone.length) F.removeFromBlocklist(gone);
    F.addToBlocklist(gb);
    if (gone.length || gb.some(d => !old.includes(d))) { conf.groupBlock = gb; syncHosts(); }
    const add = r.blocklist.filter(d => F.learnable(d) && !allowed(d) && !conf.blocklist.includes(d));
    if (add.length) { conf.blocklist.push(...add); F.addToBlocklist(add); log(`Lista nera condivisa: +${add.length} siti`); syncHosts(); }
    await saveConf();
  } catch (e) {
    if (e.status === 401) { log('Questo dispositivo è stato scollegato dal centro di controllo: torno in modalità autonoma.'); Object.assign(conf, { token: '', id: '' }); await saveConf(); }
  }
}

/* ------------------------------------------- cartella screenshot e testi */
const ocrAvailable = await new Promise(res => execFile('tesseract', ['--version'], e => res(!e)));
const ocr = file => new Promise((res, rej) => execFile('tesseract', [file, '-', '-l', 'ita+eng'], { timeout: 60000 }, (e, out) => e ? rej(e) : res(out)));
async function inspectFile(file) {
  const ext = extname(file).toLowerCase();
  let text;
  if (['.txt', '.eml', '.md'].includes(ext)) text = (await readFile(file, 'utf8')).slice(0, 20000);
  else if (['.png', '.jpg', '.jpeg', '.webp', '.bmp'].includes(ext)) { if (!ocrAvailable) return; try { text = await ocr(file); } catch { return; } }
  else return;
  if (!text.trim()) return;
  const ctx = F.inferContext(text);
  await handle({ text, title: text.split('\n').find(l => l.trim().length > 8)?.trim().slice(0, 80) || basename(file), url: ctx.url, channel: ctx.channel, kind: ctx.kind || 'message', partial: true, source: 'Screenshot ' + basename(file) }, 'screenshot');
}
function watchDir(dir) {
  if (!dir || !existsSync(dir)) return log('Cartella degli screenshot non trovata: usa --watch <cartella> per controllarli in automatico.');
  const seen = new Map();
  watch(dir, async (ev, name) => {
    if (!name) return;
    const f = join(dir, name);
    try { const s = await stat(f); if (!s.isFile() || seen.get(f) === s.mtimeMs) return; seen.set(f, s.mtimeMs); } catch { return; }
    setTimeout(() => inspectFile(f).catch(() => {}), 700);
  });
  log(`Controllo automatico di ${dir}${ocrAvailable ? ' (screenshot e testi)' : ' (solo testi: installa "tesseract" per leggere gli screenshot)'}`);
}

/* --------------------------------------------------------------- API locale */
// Accetta richieste solo dall'estensione FarmaScudo e dall'app (stesso computer o centro di controllo):
// un sito qualsiasi non può inviare segnalazioni false né leggere lo stato.
function originAllowed(o) {
  if (!o) return true; // processi locali (curl, app desktop)
  if (/^(chrome|moz)-extension:\/\//.test(o)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)) return true;
  try { return !!conf.hub && new URL(conf.hub).origin === o; } catch { return false; }
}
function api() {
  createServer((req, res) => apiHandler(req, res).catch(e => { log('API:', e.message); try { res.writeHead(500); res.end('{}'); } catch { /* già chiusa */ } }))
    .listen(PORT, '127.0.0.1', () => log(`API locale su http://127.0.0.1:${PORT} (estensione del browser e app)`))
    .on('error', e => log('API locale non avviata:', e.code === 'EADDRINUSE' ? `porta ${PORT} già in uso (è già attivo un altro FarmaScudo?)` : e.message));
  async function apiHandler(req, res) {
    const origin = req.headers.origin;
    // Access-Control-Allow-Private-Network: permette all'app aperta dall'indirizzo di rete locale di raggiungere il servizio.
    const head = { 'Content-Type': 'application/json', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Private-Network': 'true', ...(origin && originAllowed(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}) };
    const json = (code, d) => { res.writeHead(code, head); res.end(JSON.stringify(d)); };
    if (!originAllowed(origin)) return json(403, { error: 'origine non autorizzata' });
    if (req.method === 'OPTIONS') return json(204, {});
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/status') return json(200, { app: 'farmascudo-agent', version: VERSION, os: OS, name: conf.name, mode: conf.token ? 'gestita' : 'autonoma', hub: conf.token ? conf.hub : null,
      policy: conf.policy, stats: conf.stats, ocr: ocrAvailable, systemBlock: hostsOk === true, blocklist: F.blocklist });
    // Collegamento automatico dall'app (solo dallo stesso computer o dal centro di controllo configurato)
    if (u.pathname === '/pair' && req.method === 'POST') {
      if (!/application\/json/.test(req.headers['content-type'] || '')) return json(415, { error: 'serve JSON' });
      let b = ''; for await (const c of req) { b += c; if (b.length > 4096) return json(413, {}); }
      let h, c;
      try { const j = JSON.parse(b); h = j.hub; c = String(j.code || '').replace(/\D/g, ''); } catch { return json(400, { error: 'richiesta non valida' }); }
      const mode = () => (conf.token ? 'gestita' : 'autonoma');
      // Prima si controlla tutto: un codice sbagliato o un indirizzo non valido non scollega il computer
      if (!c) return json(400, { ok: false, error: 'codice mancante', mode: mode() });
      let nh = conf.hub;
      if (h) { try { const x = new URL(String(h)); if (!/^https?:$/.test(x.protocol)) throw 0; nh = x.origin + x.pathname.replace(/\/+$/, ''); } catch { return json(400, { ok: false, error: 'indirizzo non valido', mode: mode() }); } }
      if (!nh) return json(400, { ok: false, error: 'indirizzo del centro di controllo mancante', mode: mode() });
      const prev = { hub: conf.hub, token: conf.token, id: conf.id };
      conf.hub = nh; conf.token = ''; conf.id = '';
      const ok = await register(c);
      if (!ok) { Object.assign(conf, prev); log(prev.token ? `Collegamento non riuscito: resto collegato a ${prev.hub}` : 'Collegamento non riuscito: resto in modalità autonoma'); }
      await saveConf();
      return json(ok ? 200 : 400, { ok: !!ok, mode: mode() });
    }
    // Sito bloccato per errore (dall'estensione): si toglie dalla lista imparata, solo in modalità autonoma
    // e se le regole permettono di sbloccare. Collegato a un centro di controllo: decide chi amministra.
    if (u.pathname === '/unlearn' && req.method === 'POST') {
      if (!/application\/json/.test(req.headers['content-type'] || '')) return json(415, { error: 'serve JSON' });
      let b = ''; for await (const c of req) { b += c; if (b.length > 4096) return json(413, {}); }
      let host;
      try { host = String(JSON.parse(b).host || '').toLowerCase().replace(/^www\./, ''); } catch { return json(400, { error: 'richiesta non valida' }); }
      if (conf.token || (conf.policy.unlock || 'self') !== 'self') return json(403, { ok: false, error: 'Solo chi amministra la protezione può togliere un sito dalla lista nera' });
      const drop = conf.blocklist.filter(d => d === host || host.endsWith('.' + d));
      if (!drop.length) return json(200, { ok: true, removed: [] });
      const builtin = new Set((globalThis.FS_BLOCKLIST || []).map(d => String(d.domain || d).toLowerCase()));
      conf.blocklist = conf.blocklist.filter(d => !drop.includes(d));
      F.removeFromBlocklist(drop.filter(d => !builtin.has(d) && !(conf.groupBlock || []).includes(d)));
      log(`Tolto dalla lista nera su richiesta: ${drop.join(', ')}`);
      await saveConf(); syncHosts();
      return json(200, { ok: true, removed: drop });
    }
    if ((u.pathname === '/speak' || u.pathname === '/speak/stop') && req.method === 'POST') {
      if (u.pathname === '/speak/stop') { stopSpeaking(); return json(200, { ok: true }); }
      let b = ''; for await (const c of req) { b += c; if (b.length > 20000) break; }
      try { const j = JSON.parse(b); return json(200, { ok: await speakText(j.text, { rate: +j.rate || 1 }) }); } catch { return json(400, { error: 'richiesta non valida' }); }
    }
    if ((u.pathname === '/analyze' || u.pathname === '/report') && req.method === 'POST') {
      if (!/application\/json/.test(req.headers['content-type'] || '')) return json(415, { error: 'serve JSON' });
      let b = '';
      for await (const c of req) { b += c; if (b.length > 2e5) return json(413, {}); }
      try { const ad = JSON.parse(b); return json(200, u.pathname === '/report' ? await handle(ad, ad.source || 'browser') : analyze(ad)); }
      catch { return json(400, { error: 'richiesta non valida' }); }
    }
    json(404, {});
  }
}

/* --------------------------------------------------------------------- avvio */
if (opt('once')) { console.log(JSON.stringify(analyze({ text: String(opt('once')) }), null, 2)); process.exit(0); }
log(`FarmaScudo ${VERSION} · servizio di sistema su ${OS} · "${conf.name}"`);
await register();
await saveConf();
api();
watchDir(opt('watch') && opt('watch') !== true ? opt('watch') : defaultWatch);
syncHosts();
setInterval(heartbeat, 30000); heartbeat();
setInterval(() => saveConf().catch(e => log('Salvataggio non riuscito:', e.message)), 60000);
const stop = async () => { await saveConf(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
