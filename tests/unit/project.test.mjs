// Coerenza del progetto: versione unica, file referenziati esistenti, build, script, documentazione.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { build, SHARED, TARGETS } from '../../scripts/build.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = p => readFileSync(join(ROOT, p), 'utf8');
const json = p => JSON.parse(read(p));
const VERSION = json('package.json').version;
const LIB = new Set(SHARED.map(([, name]) => name));
/** Un file referenziato esiste, oppure è prodotto dalla build (lib/, icone dell'estensione). */
const exists = (base, ref) => {
  const rel = relative(ROOT, join(ROOT, base, ref)).split('\\').join('/');
  if (/^(app|extension)\/lib\//.test(rel)) return LIB.has(rel.split('/').pop());
  if (rel.startsWith('extension/icons/')) return existsSync(join(ROOT, 'app/icons', rel.slice('extension/icons/'.length)));
  return existsSync(join(ROOT, rel));
};

test('versione unica in tutti i componenti', () => {
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(json('extension/manifest.json').version, VERSION, 'estensione');
  assert.match(read('installer/gui/main.go'), new RegExp(`var version = "${VERSION.replace(/\./g, '\\.')}"`), 'installatore');
  const res = json('installer/gui/winres/winres.json');
  assert.equal(res.RT_VERSION['#1']['0000'].info['0410'].ProductVersion, VERSION, 'risorse Windows');
  assert.equal(res.RT_VERSION['#1']['0000'].fixed.file_version, VERSION + '.0');
  assert.match(read('android/app/build.gradle.kts'), /package\.json/, 'Android legge la versione da package.json');
  for (const f of ['hub/server.mjs', 'agent/agent.mjs', 'scripts/build-installers.mjs']) assert.match(read(f), /package\.json/, f);
});

test('build: copia motore, dati e icone in app ed estensione', async () => {
  await build({ quiet: true });
  for (const target of TARGETS) {
    assert.deepEqual(readdirSync(join(ROOT, target)).sort(), [...LIB].sort(), target);
    for (const [src, name] of SHARED) assert.ok(readFileSync(join(ROOT, src)).equals(readFileSync(join(ROOT, target, name))), `${target}/${name}`);
  }
  assert.deepEqual(readdirSync(join(ROOT, 'extension/icons')).sort(), readdirSync(join(ROOT, 'app/icons')).sort());
});

test('build: ogni file di core/ e data/ viene distribuito', () => {
  const shared = new Set(SHARED.map(([src]) => src));
  for (const dir of ['core', 'data']) for (const f of readdirSync(join(ROOT, dir))) assert.ok(shared.has(`${dir}/${f}`), `${dir}/${f} manca in scripts/build.mjs`);
});

test('estensione: manifest valido e file esistenti', () => {
  const m = json('extension/manifest.json');
  assert.equal(m.manifest_version, 3);
  const refs = [m.background.service_worker, m.action.default_popup, ...Object.values(m.icons), ...Object.values(m.action.default_icon),
    ...m.content_scripts.flatMap(c => [...(c.js || []), ...(c.css || [])]), ...m.declarative_net_request.rule_resources.map(r => r.path),
    ...m.web_accessible_resources.flatMap(w => w.resources).filter(r => !r.includes('*'))];
  for (const r of refs) assert.ok(exists('extension', r), r);
  const imports = [...read('extension/background.js').matchAll(/importScripts\(([^)]*)\)/g)].flatMap(x => [...x[1].matchAll(/'([^']+)'/g)].map(y => y[1]));
  assert.ok(imports.length > 0);
  for (const r of imports) assert.ok(exists('extension', r), r);
});

test('estensione: regole di blocco della pubblicità valide', () => {
  const rules = json('extension/rules/ads.json');
  const ids = new Set();
  for (const r of rules) {
    assert.ok(Number.isInteger(r.id) && r.id > 0 && !ids.has(r.id), `id ${r.id}`); ids.add(r.id);
    assert.equal(r.action.type, 'block');
    assert.ok(r.condition.urlFilter || r.condition.requestDomains, `regola ${r.id}`);
  }
});

test('app e pagine: script, fogli di stile e risorse esistono', () => {
  for (const [page, base] of [['app/index.html', 'app'], ['extension/popup.html', 'extension'], ['extension/blocked.html', 'extension'], ...readdirSync(join(ROOT, 'demo')).filter(f => f.endsWith('.html')).map(f => [`demo/${f}`, 'demo'])]) {
    for (const [, ref] of read(page).matchAll(/(?:src|href)="([^"#:]+)"/g)) if (!ref.startsWith('//')) assert.ok(exists(base, ref), `${page}: ${ref}`);
  }
  const assets = read('app/sw.js').match(/const ASSETS = \[([^\]]*)\]/)[1].match(/'([^']+)'/g).map(s => s.slice(1, -1)).filter(a => a !== './');
  for (const a of assets) assert.ok(exists('app', a), `sw.js: ${a}`);
  for (const [, ref] of read('demo/protect.js').matchAll(/'(\.\.\/[^']+)'/g)) assert.ok(exists('demo', ref), `protect.js: ${ref}`);
  const wm = json('app/manifest.webmanifest');
  for (const i of wm.icons) assert.ok(exists('app', i.src), i.src);
});

test('script npm: i file richiamati esistono', () => {
  for (const [name, cmd] of Object.entries(json('package.json').scripts)) {
    for (const [, f] of cmd.matchAll(/(?:node|sh)\s+([\w./-]+\.(?:mjs|js|sh))/g)) assert.ok(existsSync(join(ROOT, f)), `${name}: ${f}`);
  }
});

test('script di installazione: sintassi della shell valida e percorsi del programma esistenti', () => {
  if (process.platform !== 'win32') for (const f of ['installer/install.sh', 'installer/uninstall.sh', 'installer/linux.sh']) execFileSync('sh', ['-n', join(ROOT, f)]);
  const install = read('installer/install.sh');
  for (const p of ['scripts/build.mjs', 'hub/server.mjs', 'agent/agent.mjs']) { assert.ok(install.includes('$DIR/' + p), p); assert.ok(existsSync(join(ROOT, p)), p); }
  for (const p of ['hub/server.mjs', 'agent/agent.mjs']) assert.ok(read('installer/gui/windows.go').includes(p.split('/').map(x => `"${x}"`).join(', ')), `windows.go: ${p}`);
  assert.ok(read('installer/linux.sh').includes('$DEST/installer/install.sh'));
  assert.match(read('installer/gui/main.go'), /const githubSubdir = "farmascudo-main"/);
});

test('canali di messaggistica rimossi: nessun riferimento residuo', () => {
  const files = ['hub/server.mjs', 'app/app.js', 'app/styles.css', 'agent/agent.mjs', 'README.md'];
  for (const f of files) {
    const s = read(f);
    for (const x of ['/api/whatsapp', 'FS_TG_TOKEN', 'FS_WA_', 'telegram.mjs', 'whatsapp.mjs', 'BotFather', 'wa-chat']) assert.ok(!s.includes(x), `${f}: ${x}`);
  }
  assert.ok(!existsSync(join(ROOT, 'hub/telegram.mjs')) && !existsSync(join(ROOT, 'hub/whatsapp.mjs')));
});

test('documentazione: i link relativi puntano a file esistenti', () => {
  const docs = ['README.md', ...readdirSync(join(ROOT, 'docs')).filter(f => f.endsWith('.md')).map(f => `docs/${f}`)];
  for (const doc of docs) {
    for (const [, link] of read(doc).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|mailto:|#)/.test(link)) continue;
      const target = join(ROOT, dirname(doc), decodeURIComponent(link.split('#')[0]));
      assert.ok(existsSync(target), `${doc}: ${link}`);
    }
  }
});

test('nessun file pesante o generato finito per errore nel repository', () => {
  const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  for (const f of tracked) {
    assert.ok(!/^(app|extension)\/lib\/|^extension\/icons\/|^dist\/|^hub-data\/|node_modules\//.test(f), `${f} è generato`);
    if (!existsSync(join(ROOT, f))) continue; // cancellato ma non ancora registrato
    const size = statSync(join(ROOT, f)).size;
    assert.ok(size < 25e6, `${f}: ${(size / 1e6).toFixed(1)} MB`);
  }
});
