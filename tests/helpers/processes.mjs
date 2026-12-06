// Avvio di centro di controllo e servizio di sistema per i test di integrazione ed end-to-end.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));

export const freePort = () => new Promise((res, rej) => {
  const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }).on('error', rej);
});
// Le cartelle temporanee create dai test vengono cancellate all'uscita del processo
const temps = new Set();
process.once('exit', () => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
export const tempDir = async prefix => { const d = await mkdtemp(join(tmpdir(), `farmascudo-${prefix}-`)); temps.add(d); return d; };
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function waitFor(fn, { timeout = 15000, interval = 100, what = 'condizione' } = {}) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try { const v = await fn(); if (v) return v; } catch (e) { last = e; }
    await sleep(interval);
  }
  throw new Error(`Tempo scaduto in attesa di: ${what}${last ? ` (${last.message})` : ''}`);
}

function start(script, args, { env = {}, ready }) {
  const child = spawn(process.execPath, [join(ROOT, script), ...args], { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', d => { output += d; });
  child.stderr.on('data', d => { output += d; });
  const exited = new Promise(res => child.on('exit', code => res(code)));
  const stop = async () => { if (child.exitCode === null) { child.kill('SIGTERM'); await Promise.race([exited, sleep(3000)]); if (child.exitCode === null) child.kill('SIGKILL'); } };
  return { child, stop, exited, output: () => output, ready: waitFor(ready, { what: `avvio di ${script}` }).catch(e => { throw new Error(`${e.message}\n${output}`); }) };
}

/** Centro di controllo su una porta libera, con una cartella dei dati temporanea. */
export async function startHub({ dataDir, args = [], env = {} } = {}) {
  const port = await freePort();
  const own = !dataDir;
  dataDir ||= await tempDir('hub');
  const base = `http://127.0.0.1:${port}`;
  // Installatori mai scaricati da GitHub durante i test
  const p = start('hub/server.mjs', [String(port), '--data', dataDir, ...args], { env: { FS_RELEASE_URL: 'http://127.0.0.1:9/none', ...env },
    ready: async () => (await fetch(base + '/api/hello')).ok });
  await p.ready;
  return { ...p, port, base, dataDir, stop: async () => { await p.stop(); if (own) await rm(dataDir, { recursive: true, force: true }); } };
}

/** Servizio di sistema su una porta libera, con configurazione e cartella home temporanee. */
export async function startAgent({ args = [], home } = {}) {
  const port = await freePort();
  home ||= await tempDir('agent');
  const base = `http://127.0.0.1:${port}`;
  const p = start('agent/agent.mjs', ['--port', String(port), '--no-notify', ...args], { env: { HOME: home, USERPROFILE: home, FARMASCUDO_HOME: join(home, 'conf') },
    ready: async () => (await fetch(base + '/status')).ok });
  await p.ready;
  return { ...p, port, base, home };
}

/** Richiesta JSON al centro di controllo. */
export async function api(base, path, { token, method, body, headers = {} } = {}) {
  const r = await fetch(base + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data, headers: r.headers };
}

/** Gruppo con un amministratore e un dispositivo: restituisce il token dell'amministratore. */
export async function setupGroup(base, { mode = 'family', members = [] } = {}) {
  const r = await api(base, '/api/setup', { body: { group: { mode, name: 'Famiglia di prova', members: [{ id: 'admin', name: 'Anna', role: 'admin', age: 'adult' }, ...members] },
    device: { name: 'PC di Anna', os: 'linux', type: 'app' } } });
  if (r.status !== 200) throw new Error(`setup: ${r.status} ${JSON.stringify(r.data)}`);
  return r.data.device.token;
}

/** Collega un nuovo dispositivo a una persona del gruppo con un codice. */
export async function pairDevice(base, adminToken, member, device = {}) {
  const { data: { code } } = await api(base, '/api/pair', { token: adminToken, body: { member } });
  const r = await api(base, '/api/devices/register', { body: { code, name: 'Telefono', os: 'android', type: 'app', ...device } });
  if (r.status !== 200) throw new Error(`register: ${r.status}`);
  return r.data.device;
}
