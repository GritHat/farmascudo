// FarmaScudo – registra il materiale per README e YouTube dalla versione corrente del progetto.
//
//   node scripts/record-media.mjs shots   → docs/media/blocco-sito.png, blocco-inserzione.png, blocco-popup.png
//   node scripts/record-media.mjs gif     → docs/media/farmascudo.gif (blocco delle inserzioni su un sito lecito e di un sito illegale)
//   node scripts/record-media.mjs video   → dist/media/FarmaScudo-demo.mp4 (1920×1080, per YouTube), capitoli in dist/media/capitoli.txt
//                                           e una copia compressa in docs/media/farmascudo-demo.mp4
//   node scripts/record-media.mjs thumb   → dist/media/miniatura.png (miniatura per YouTube)
//   node scripts/record-media.mjs all
//
// Servono ffmpeg e il Chromium di Playwright (npx playwright install chromium). Usa la vera estensione, un centro di controllo
// e un servizio di sistema temporanei. Tutti i siti sono le pagine di prova fittizie di demo/, raggiunte con nomi sotto
// example.com (riservato da IANA) risolti sul computer: nessuna richiesta esce dalla macchina.
import { chromium } from '@playwright/test';
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, mkdir, rm, writeFile, stat } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const EXT = join(ROOT, 'extension');
const MEDIA = join(ROOT, 'docs', 'media');
const DIST = join(ROOT, 'dist', 'media');
const HOSTS = { news: 'cronachedivaldora.example.com', shop: 'pillolefacili24.example.com', social: 'socialino.example.com', market: 'mercatino.example.com',
  natura: 'naturapura.example.com', pharmacy: 'farmaciacentrale.example.com' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log('•', ...a);

/* --------------------------------------------------------------- processi */
const freePort = () => new Promise((res, rej) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }).on('error', rej); });
const portBusy = port => new Promise(res => { const s = createServer().once('error', () => res(true)).listen(port, '127.0.0.1', () => s.close(() => res(false))); });
async function waitHttp(url) {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(url)).ok) return; } catch { /* non ancora pronto */ } await sleep(100); }
  throw new Error('non risponde: ' + url);
}
async function startNode(script, args, env = {}) {
  const p = spawn(process.execPath, [join(ROOT, script), ...args], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, ...env } });
  return () => new Promise(r => { if (p.exitCode !== null) return r(); p.once('exit', r); p.kill(); });
}
async function services({ agent = false } = {}) {
  const tmp = await mkdtemp(join(tmpdir(), 'farmascudo-media-'));
  const port = await freePort();
  const stops = [await startNode('hub/server.mjs', [String(port), '--data', join(tmp, 'hub'), '--no-proxy'], { FS_RELEASE_URL: 'http://127.0.0.1:9/none' })];
  await waitHttp(`http://127.0.0.1:${port}/api/hello`);
  if (agent) {
    // Servizio di sistema sulla porta standard (l'app e l'estensione lo cercano lì), con configurazione temporanea
    if (await portBusy(7878)) throw new Error('La porta 7878 è occupata (servizio di sistema FarmaScudo già installato?): fermalo prima di registrare il video.');
    stops.push(await startNode('agent/agent.mjs', ['--no-notify', '--watch', join(tmp, 'screenshot')], { HOME: tmp, USERPROFILE: tmp, FARMASCUDO_HOME: join(tmp, 'agent') }));
    await waitHttp('http://127.0.0.1:7878/status');
  }
  return { port, stop: async () => { for (const s of stops.reverse()) await s(); await rm(tmp, { recursive: true, force: true }); } };
}

/* --------------------------------------------------------------- regia nel browser */
// Cursore visibile, effetto del clic e didascalie: solo per la registrazione, non fanno parte del prodotto.
function DIRECTOR() {
  if (window.top !== window) return;
  const CSS = `
    #__rec-cursor { position: fixed; left: 0; top: 0; width: 22px; height: 22px; margin: -3px 0 0 -3px; z-index: 2147483647; pointer-events: none; opacity: 0; transition: opacity .2s;
      background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M4 2l15 11-7 1-4 7z' fill='%23111' stroke='%23fff' stroke-width='1.6' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat; }
    .__rec-ripple { position: fixed; z-index: 2147483646; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; border: 3px solid rgba(14,93,87,.85); pointer-events: none; animation: __rec-r .55s ease-out forwards; }
    @keyframes __rec-r { from { transform: scale(.3); opacity: 1; } to { transform: scale(1.4); opacity: 0; } }
    #__rec-cap { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%); z-index: 2147483647; display: flex; align-items: center; gap: 14px; box-sizing: border-box; width: max-content; max-width: min(94vw, 980px);
      padding: 14px 22px 14px 14px; border-radius: 18px; background: rgba(13, 31, 30, .92); color: #fff; box-shadow: 0 18px 50px rgba(0,0,0,.35); pointer-events: none;
      font: 500 17px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif; transition: opacity .35s, transform .35s; backdrop-filter: blur(6px); }
    #__rec-cap.off { opacity: 0; transform: translate(-50%, 14px); }
    #__rec-cap .n { flex: none; min-width: 40px; height: 40px; padding: 0 8px; border-radius: 12px; display: grid; place-items: center; background: #14857b; font-weight: 800; font-size: 18px; }
    #__rec-cap b { display: block; font-size: 20px; font-weight: 800; letter-spacing: -.01em; }
    #__rec-cap span.s { color: #c9dbd9; }`;
  // Un solo contenitore, sempre ultimo nella pagina: cursore e didascalia restano sopra a tutto
  let root, cur, cap;
  const keepOnTop = () => { if (root.isConnected && root !== document.documentElement.lastElementChild) document.documentElement.appendChild(root); };
  const setup = () => {
    if (root) return;
    root = document.createElement('div'); root.id = '__rec';
    const st = document.createElement('style'); st.textContent = CSS;
    cur = document.createElement('div'); cur.id = '__rec-cursor';
    root.append(st, cur);
    document.documentElement.appendChild(root);
    new MutationObserver(keepOnTop).observe(document.documentElement, { childList: true });
  };
  if (document.documentElement) setup(); else document.addEventListener('DOMContentLoaded', setup);
  addEventListener('mousemove', e => { setup(); cur.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; cur.style.opacity = 1; }, true);
  addEventListener('mousedown', e => { const r = document.createElement('div'); r.className = '__rec-ripple'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; setup(); root.appendChild(r); setTimeout(() => r.remove(), 600); }, true);
  window.__rec = {
    caption(n, title, sub) {
      setup();
      if (!cap) { cap = document.createElement('div'); cap.id = '__rec-cap'; cap.className = 'off'; root.appendChild(cap); }
      cap.innerHTML = `${n ? `<span class="n">${n}</span>` : ''}<span><b></b>${sub ? '<span class="s"></span>' : ''}</span>`;
      cap.querySelector('b').textContent = title; if (sub) cap.querySelector('.s').textContent = sub;
      requestAnimationFrame(() => cap.classList.remove('off'));
    },
    hide() { cap?.classList.add('off'); },
  };
}

/* --------------------------------------------------------------- registrazione (CDP screencast) */
async function record(page, { width, height }) {
  const dir = await mkdtemp(join(tmpdir(), 'farmascudo-frames-'));
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  let on = true;
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    if (on) { const f = join(dir, `f${String(frames.length).padStart(6, '0')}.jpg`); writeFileSync(f, Buffer.from(data, 'base64')); frames.push({ f, t: metadata.timestamp }); }
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  const start = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: width, maxHeight: height, everyNthFrame: 1 });
  await start();
  page.on('framenavigated', fr => { if (fr === page.mainFrame()) start().catch(() => {}); });
  const t0 = Date.now() / 1000;
  return {
    dir, frames,
    /** Secondi dall'inizio della registrazione (per i capitoli). */
    now: () => Date.now() / 1000 - t0,
    /** Scarta quanto registrato finora (la scena vera inizia adesso). */
    reset() { frames.length = 0; },
    /** In pausa resta visibile l'ultimo fotogramma (per nascondere i caricamenti). */
    pause() { on = false; },
    resume() { on = true; },
    async stop(hold = 1) {
      await sleep(300); on = false; await cdp.send('Page.stopScreencast').catch(() => {});
      return { frames, hold, dir };
    },
  };
}
/** Fotogrammi a cadenza variabile → video a 30 fps costanti, sempre della stessa misura (le parti più strette vengono centrate). */
function encode({ frames, hold }, out, { width, height, crf = 18, scale } = {}) {
  if (!frames.length) throw new Error('nessun fotogramma registrato');
  const list = frames.map((fr, i) => `file '${fr.f}'\nduration ${Math.max(0.001, (i + 1 < frames.length ? frames[i + 1].t : fr.t + hold) - fr.t).toFixed(4)}`).join('\n') + `\nfile '${frames.at(-1).f}'\n`;
  const listFile = join(frames[0].f, '..', 'list.txt');
  writeFileSync(listFile, list);
  const vf = ['fps=30', `scale=${width}:${height}:force_original_aspect_ratio=decrease:flags=lanczos`, `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=0x0b2f2c`,
    ...(scale ? [`scale=${scale}:-2:flags=lanczos`] : []), 'format=yuv420p'].join(',');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-movflags', '+faststart', out], { stdio: 'inherit' });
}
function gifFrom(mp4, out, { width = 960, fps = 12 } = {}) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp4, '-vf',
    `fps=${fps},scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`, out], { stdio: 'inherit' });
}

/* --------------------------------------------------------------- browser e azioni */
async function openBrowser({ width, height, scale = 1 }) {
  const profile = await mkdtemp(join(tmpdir(), 'farmascudo-chrome-'));
  const ctx = await chromium.launchPersistentContext(profile, { channel: 'chromium', headless: true, viewport: { width, height }, deviceScaleFactor: scale, locale: 'it-IT', colorScheme: 'light',
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--host-resolver-rules=MAP *.example.com 127.0.0.1', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required'] });
  let [sw] = ctx.serviceWorkers();
  sw ||= await ctx.waitForEvent('serviceworker');
  await ctx.addInitScript(DIRECTOR);
  await ctx.grantPermissions(['notifications']);
  const page = ctx.pages()[0] || await ctx.newPage();
  return { ctx, page, extId: new URL(sw.url()).host, close: async () => { await ctx.close(); await rm(profile, { recursive: true, force: true }); } };
}

function actions(page, port) {
  let mouse = { x: 640, y: 420 };
  const a = {
    url: (host, path) => `http://${host}:${port}${path}`,
    go: async (host, path, wait = 'load') => { await page.goto(a.url(host, path), { waitUntil: wait }); },
    rec: null,
    /** Apre una sezione dell'app; con fresh ricarica la pagina (moduli vuoti). Il caricamento non viene registrato. */
    app: async (hash = '', { fresh = false } = {}) => {
      a.rec?.pause();
      try {
        await page.goto(`http://127.0.0.1:${port}/app/${hash}`);
        if (fresh) await page.reload();
        await page.locator('#main > *, .onb').first().waitFor({ timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(500);
      } finally { a.rec?.resume(); }
    },
    wait: ms => page.waitForTimeout(ms),
    caption: (n, title, sub) => page.evaluate(([n, t, s]) => window.__rec?.caption(n, t, s), [n, title, sub]).catch(() => {}),
    hide: () => page.evaluate(() => window.__rec?.hide()).catch(() => {}),
    /** Scorre con un'animazione morbida la pagina (o un contenitore) fino a y. */
    scroll: (y, ms = 1400, sel = null) => page.evaluate(([y, ms, sel]) => new Promise(r => {
      const el = sel ? document.querySelector(sel) : document.scrollingElement;
      if (!el) return r();
      const s = el.scrollTop, t0 = performance.now(), to = Math.max(0, Math.min(y, el.scrollHeight - el.clientHeight));
      const f = t => { const k = Math.min(1, (t - t0) / ms); const e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; el.scrollTop = s + (to - s) * e; k < 1 ? requestAnimationFrame(f) : r(); };
      requestAnimationFrame(f);
    }), [y, ms, sel]),
    /** Porta al centro dello schermo un elemento, scorrendo il contenitore giusto. */
    reveal: async (loc, ms = 1200) => {
      await loc.first().evaluate((el, ms) => new Promise(r => {
        let box = el.parentElement;
        while (box && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
        box ||= document.scrollingElement;
        const top = box === document.scrollingElement ? el.getBoundingClientRect().top : el.getBoundingClientRect().top - box.getBoundingClientRect().top;
        // Leggermente sopra il centro: la parte bassa è occupata dalle didascalie
        const to = Math.max(0, Math.min(box.scrollTop + top - box.clientHeight * 0.42 + el.getBoundingClientRect().height / 2, box.scrollHeight - box.clientHeight));
        const s = box.scrollTop, t0 = performance.now();
        const f = t => { const k = Math.min(1, (t - t0) / ms); const e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; box.scrollTop = s + (to - s) * e; k < 1 ? requestAnimationFrame(f) : r(); };
        requestAnimationFrame(f);
      }), ms);
      await page.waitForTimeout(150);
    },
    move: async (loc, steps = 22) => {
      const b = await loc.first().boundingBox();
      if (!b) return false;
      const x = b.x + b.width / 2, y = b.y + Math.min(b.height / 2, 24);
      await page.mouse.move(mouse.x, mouse.y);
      await page.mouse.move(x, y, { steps });
      mouse = { x, y };
      return true;
    },
    click: async (loc, { reveal = true, pause = 250 } = {}) => {
      if (reveal) await a.reveal(loc, 700);
      if (!(await a.move(loc))) return false;
      await page.waitForTimeout(pause);
      await page.mouse.down(); await page.mouse.up();
      return true;
    },
    type: async (loc, text, delay = 22) => { await a.click(loc); await loc.first().pressSequentially(text, { delay }); },
  };
  return a;
}

/** Cartello a tutto schermo (titoli e capitoli del video). */
async function card(page, port, { kicker = '', title, sub = '', points = [] }, ms = 3200) {
  await page.setContent(`<!doctype html><html lang="it"><head><meta charset="utf-8"><style>
    html, body { margin: 0; height: 100%; } body { display: grid; place-items: center; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; color: #fff;
      background: radial-gradient(90% 80% at 20% 10%, #1b8a7f 0%, rgba(27,138,127,0) 60%), linear-gradient(160deg, #0e5d57, #0a2f2c); }
    .c { max-width: 960px; padding: 40px; animation: in .6s ease-out both; } @keyframes in { from { opacity: 0; transform: translateY(14px); } }
    img { width: 84px; height: 84px; border-radius: 22px; box-shadow: 0 16px 40px rgba(0,0,0,.3); }
    .k { margin: 22px 0 8px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: #9fe0d6; font-size: 18px; }
    h1 { margin: 0; font-size: 58px; line-height: 1.05; letter-spacing: -.02em; } p { margin: 16px 0 0; font-size: 24px; line-height: 1.4; color: #d8ecea; }
    ul { margin: 26px 0 0; padding: 0; list-style: none; display: grid; gap: 12px; } li { font-size: 22px; padding: 12px 18px; border-radius: 14px; background: rgba(255,255,255,.09); }
    li b { color: #9fe0d6; }</style></head><body><div class="c">
    <img src="http://127.0.0.1:${port}/app/icons/icon-192.png" alt="">
    ${kicker ? `<div class="k">${kicker}</div>` : ''}<h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}${points.length ? `<ul>${points.map(p => `<li>${p}</li>`).join('')}</ul>` : ''}</div></body></html>`);
  await page.waitForTimeout(ms);
}

/* --------------------------------------------------------------- scene condivise */
async function newsScene(a, page, { n = 1, short = false, rec } = {}) {
  await a.go(HOSTS.news, '/demo/notizie.html');
  await page.locator('.fs-veil').first().waitFor({ timeout: 10000 });
  rec?.reset();
  await a.caption(n, 'Un sito di notizie lecito', 'FarmaScudo non blocca il giornale: oscura solo le inserzioni di farmaci illegali, anche nei riquadri pubblicitari');
  await a.wait(short ? 2400 : 3200);
  await a.reveal(page.locator('.story .fs-card'), 1500);
  await a.wait(short ? 1000 : 1600);
  await page.locator('.fs-toast').waitFor({ timeout: 8000 }).catch(() => {});
  await a.caption(n, 'Popup bloccato', 'Il sito ha provato ad aprire una finestra pubblicitaria senza un clic: FarmaScudo l\'ha fermata e lo dice');
  await a.wait(short ? 2200 : 2800);
  await a.caption(n, 'Ogni blocco spiega il perché', 'Cosa è stato bloccato, i motivi principali e, se vuoi, i rischi per la salute');
  await a.click(page.locator('.story .fs-veil-more summary'), { reveal: false });
  await a.wait(700);
  await a.scroll(1000, 1400, '.story .fs-veil');
  await a.wait(short ? 2400 : 3200);
  if (!short) {
    await a.reveal(page.locator('.feed .fs-card'), 1500);
    await a.caption(n, 'Anche nei contenuti sponsorizzati', 'Le altre inserzioni restano visibili e cliccabili');
    await a.wait(3000);
  }
}
async function shopScene(a, page, { n = 2, short = false } = {}) {
  await a.go(HOSTS.shop, '/demo/farmacia-illegale.html');
  await page.locator('.fs-overlay').waitFor({ timeout: 10000 });
  await a.wait(400);
  await a.caption(n, 'Una farmacia online illegale', 'Il sito intero viene bloccato: cosa è successo in due righe, «Torna indietro» subito a portata di mano');
  await a.wait(short ? 2800 : 3600);
  await a.reveal(page.locator('.fs-overlay .fs-reasons'), 1400);
  await a.caption(n, 'I motivi, il prodotto e cosa fare invece', 'Farmaco con ricetta venduto online, P.IVA falsa, pagamento non tracciabile…');
  await a.wait(short ? 2200 : 3000);
  if (!short) {
    await a.reveal(page.locator('.fs-overlay .fs-safe'), 1600);
    await a.wait(2800);
  }
}

/* --------------------------------------------------------------- immagini del README */
async function shots() {
  const svc = await services();
  const b = await openBrowser({ width: 1280, height: 800 });
  try {
    const a = actions(b.page, svc.port);
    await a.go(HOSTS.shop, '/demo/farmacia-illegale.html');
    await b.page.locator('.fs-overlay').waitFor();
    await a.wait(800);
    await b.page.screenshot({ path: join(MEDIA, 'blocco-sito.png') });
    await a.go(HOSTS.news, '/demo/notizie.html');
    await b.page.locator('.fs-toast').waitFor({ timeout: 8000 });
    await a.wait(500);
    await b.page.screenshot({ path: join(MEDIA, 'blocco-popup.png'), clip: { x: 560, y: 0, width: 720, height: 450 } });
    await b.page.evaluate(() => document.querySelector('.fs-toast')?.remove());
    const veil = b.page.locator('.story .fs-card');
    await veil.scrollIntoViewIfNeeded();
    await a.wait(300);
    const box = await veil.boundingBox();
    await b.page.screenshot({ path: join(MEDIA, 'blocco-inserzione.png'), clip: { x: box.x - 40, y: Math.max(0, box.y - 150), width: box.width + 80, height: box.height + 260 } });
    log('immagini in docs/media/');
  } finally { await b.close(); await svc.stop(); }
}

/* --------------------------------------------------------------- GIF del README */
async function gif() {
  const svc = await services();
  const size = { width: 1280, height: 800 };
  const b = await openBrowser(size);
  const tmp = await mkdtemp(join(tmpdir(), 'farmascudo-gif-'));
  try {
    const a = actions(b.page, svc.port);
    // Prima visita fuori registrazione: caricamento del motore nell'estensione
    await a.go(HOSTS.news, '/demo/index.html');
    const rec = await record(b.page, size);
    await newsScene(a, b.page, { n: 1, short: true, rec });
    await shopScene(a, b.page, { n: 2, short: true });
    await a.hide(); await a.wait(600);
    const r = await rec.stop(0.8);
    await mkdir(DIST, { recursive: true });
    const mp4 = join(DIST, 'farmascudo-gif.mp4');
    encode(r, mp4, size);
    gifFrom(mp4, join(MEDIA, 'farmascudo.gif'), { width: 960, fps: 12 });
    log(`GIF: docs/media/farmascudo.gif (${((await stat(join(MEDIA, 'farmascudo.gif'))).size / 1e6).toFixed(1)} MB)`);
    if (!process.env.REC_KEEP) await rm(r.dir, { recursive: true, force: true }); else log("fotogrammi in " + r.dir);
  } finally { await b.close(); await svc.stop(); await rm(tmp, { recursive: true, force: true }); }
}

/* --------------------------------------------------------------- video dimostrativo */
async function video() {
  const svc = await services({ agent: true });
  const size = { width: 1920, height: 1080 };
  const b = await openBrowser({ width: 1280, height: 720, scale: 1.5 });
  const chapters = [];
  try {
    const { page } = b;
    const a = actions(page, svc.port);
    await a.go(HOSTS.news, '/demo/index.html');
    const rec = await record(page, size);
    a.rec = rec;
    const chapter = async (title, fn) => {
      chapters.push([rec.now(), title]);
      log(title);
      try { await fn(); } catch (e) { console.warn(`  ⚠ ${title}: ${e.message.split('\n')[0]}`); }
    };

    await chapter('Introduzione', async () => {
      await card(page, svc.port, { kicker: 'Beautiful Hack 2026 · Codemotion Roma', title: 'FarmaScudo', sub: 'Protegge le persone dalla vendita illegale di farmaci online e dai prodotti non conformi.' }, 3800);
      await card(page, svc.port, { kicker: 'Il problema', title: '6 annunci illegali su 10 non vengono riconosciuti', sub: 'In Italia online si vendono solo farmaci senza ricetta, da farmacie autorizzate. Ma social, chat e siti «senza ricetta» offrono di tutto.',
        points: ['<b>Blocca</b> siti, inserzioni, messaggi e video pericolosi', '<b>Spiega</b> perché, con le fonti ufficiali', '<b>Indica</b> cos\'è davvero il prodotto e l\'alternativa lecita'] }, 6500);
    });

    await chapter('Configurazione in un clic', async () => {
      await a.app();
      await page.locator('[data-ob="personal"]').waitFor();
      await a.caption(1, 'Configurazione in un clic', 'Nessun account: il dispositivo si protegge da solo, i dati restano sul dispositivo');
      await a.wait(2600);
      await a.click(page.locator('[data-ob="personal"]'));
      await a.caption(1, 'Verifica reale della protezione', 'Estensione del browser, servizio di sistema e centro di controllo: ogni passo mostra lo stato vero');
      await page.locator('#onb-go').waitFor({ timeout: 20000 });
      await a.wait(2400);
      await a.click(page.locator('#onb-go'));
      await a.wait(2200);
    });

    await chapter('Sito lecito: inserzioni e popup', () => newsScene(a, page, { n: 2 }));
    await chapter('Social, video e chat', async () => {
      await a.go(HOSTS.social, '/demo/social.html');
      await page.locator('.fs-veil').first().waitFor({ timeout: 10000 });
      await a.caption(3, 'Social, video brevi e chat', 'Inserzioni, video e messaggi illegali oscurati uno per uno; il messaggio della mamma resta visibile');
      await a.wait(3200);
      await a.scroll(700, 2200);
      await a.wait(2200);
      await a.scroll(1500, 2200);
      await a.wait(2200);
    });
    await chapter('Siti di annunci', async () => {
      await a.go(HOSTS.market, '/demo/mercatino.html');
      await page.locator('.fs-veil').first().waitFor({ timeout: 10000 });
      await a.caption(4, 'Siti di annunci', 'Bici, divani e libri restano; gli annunci di Ozempic, Xanax, steroidi e Kamagra no');
      await a.wait(3800);
    });
    await chapter('Farmacia online illegale', () => shopScene(a, page, { n: 5 }));
    await chapter('Lista nera e blocco di rete', async () => {
      await a.go(HOSTS.shop, '/demo/mercatino.html', 'commit').catch(() => {});
      await page.waitForURL(/blocked\.html/, { timeout: 8000 });
      await page.locator('h1').waitFor();
      await a.caption(6, 'Riapri lo stesso sito: non viene nemmeno caricato', 'Il sito è entrato nella lista nera, condivisa con tutti i dispositivi del gruppo');
      await a.wait(4200);
      await a.reveal(page.locator('.fs-safe'), 1600);
      await a.wait(2400);
    });
    await chapter('Prodotti non conformi', async () => {
      await a.go(HOSTS.natura, '/demo/negozio-integratori.html');
      await page.locator('.fs-overlay').waitFor({ timeout: 10000 });
      await a.caption(7, 'Integratori spacciati per farmaci', 'Melatonina a dose da farmaco che promette di curare l\'insonnia: il prodotto non è quello che dichiara');
      await a.wait(3600);
      await a.reveal(page.locator('.fs-overlay .fs-prod'), 1500);
      await a.wait(3200);
    });
    await chapter('Farmacia autorizzata', async () => {
      await a.go(HOSTS.pharmacy, '/demo/farmacia-autorizzata.html');
      const more = page.locator('.fs-ok-more');
      await page.locator('.fs-ok').waitFor({ timeout: 10000 });
      await a.caption(8, 'Farmacia autorizzata: «Venditore verificato»', 'Logo UE e P.IVA negli elenchi del Ministero; per i farmaci da banco equivalenti AIFA e confronto prezzi');
      if (await more.count()) { await a.click(more, { reveal: false, pause: 100 }); await a.wait(1200); const sum = page.locator('.fs-ok .fs-prices summary'); if (await sum.count()) await a.click(sum, { reveal: false }); }
      await a.wait(4200);
    });

    await chapter('Controlla un messaggio', async () => {
      await a.app('#scan', { fresh: true });
      await a.caption(9, 'Controlla un messaggio, un link o uno screenshot', 'Tutto viene analizzato sul dispositivo');
      await a.type(page.locator('#ck-text'), 'Ciao! Ho ancora 3 penne di Mounjaro senza ricetta, 120 euro. Pagamento con ricarica Postepay, spedizione discreta.', 18);
      await a.click(page.locator('[data-act="analyze"]'));
      await page.locator('#ck-out').getByText('Bloccato').first().waitFor({ timeout: 10000 });
      await a.caption(9, '«È sicuro comprarlo?» e «Cos\'è davvero il prodotto?»', 'Motivi con le fonti, scheda del farmaco, rischi e cosa fare');
      await a.wait(2600);
      await a.reveal(page.locator('#ck-out'), 1500);
      await a.wait(2600);
      await a.scroll(1400, 2000);
      await a.wait(2000);
    });
    await chapter('Screenshot letti sul dispositivo', async () => {
      await a.app('#scan', { fresh: true });
      await a.click(page.locator('details.examples summary'));
      await a.caption(10, 'Screenshot e foto', 'Il testo viene letto sul dispositivo: le immagini non lo lasciano mai');
      await a.click(page.locator('[data-shot]').nth(1));
      await page.locator('#ck-out').getByText(/Bloccato|Sospetto|Sicuro/).first().waitFor({ timeout: 40000 });
      await a.wait(1200);
      await a.reveal(page.locator('#ck-out'), 1500);
      await a.wait(3600);
    });
    await chapter('Cos\'è davvero il prodotto', async () => {
      await a.app('#scan', { fresh: true });
      await a.caption(11, 'Cos\'è davvero il prodotto', 'Basta il nome: farmaco con ricetta, da banco o integratore, per cosa è approvato, effetti collaterali');
      await a.type(page.locator('#ck-text'), 'melatonina 5 mg', 45);
      await a.click(page.locator('[data-act="analyze"]'));
      await a.wait(1800);
      await a.reveal(page.locator('#ck-out'), 1500);
      await a.wait(4000);
    });

    await chapter('Famiglia e dispositivi', async () => {
      await a.app('#group');
      await a.caption(12, 'Proteggi tutta la famiglia', 'Regole adatte all\'età e avvisi a chi amministra: solo l\'esito, mai i messaggi privati');
      await a.wait(1800);
      await a.click(page.locator('[data-mode-set="family"]'));
      await a.wait(1400);
      await a.click(page.locator('[data-act="add-member"]'));
      await a.type(page.locator('#em-name'), 'Nonna Lina', 60);
      await a.click(page.locator('input[name=age][value="senior"]'));
      await a.wait(800);
      await a.click(page.locator('#em-form button[type=submit]'));
      // Il centro di questa registrazione è raggiungibile solo dal computer: per i telefoni servirebbe «npm run start:lan» (QR).
      // Si mostra il collegamento di un computer: installatore già configurato con indirizzo e codice.
      await page.locator('#pt-pc').waitFor({ timeout: 5000 });
      await a.wait(700); // fine dell'animazione di apertura
      await a.click(page.locator('#pt-pc'), { reveal: false });
      await page.locator('#pt-pc[aria-selected="true"]').waitFor({ timeout: 3000 });
      await a.caption(12, 'Collega i dispositivi con un codice', 'Codice di 6 cifre, valido 15 minuti e usabile una volta; i computer ricevono l\'installatore già configurato, i telefoni un QR');
      await a.wait(4600);
      await page.keyboard.press('Escape');
      await a.wait(600);
      await page.locator('[data-close]').first().click({ timeout: 1500 }).catch(() => {});
    });
    await chapter('Avvisi in tempo reale', async () => {
      await a.app('#activity');
      await a.caption(13, 'Attività e avvisi in tempo reale', 'Ogni blocco arriva subito a chi amministra, con il motivo');
      await a.wait(3600);
      await a.scroll(500, 1800);
      await a.wait(1800);
    });
    await chapter('Impara: «Occhio alla truffa»', async () => {
      await a.app('#learn');
      await a.caption(14, 'Impara a riconoscere le truffe', 'Il gioco «Occhio alla truffa», le regole d\'oro e le fonti ufficiali');
      await a.wait(2200);
      await a.click(page.locator('[data-act="game"]'));
      await a.wait(2400);
      const trap = page.locator('[data-g="trap"]');
      if (await trap.count()) { await a.click(trap, { reveal: false }); await a.wait(3200); }
      const next = page.locator('[data-g="next"]');
      if (await next.count()) { await a.click(next, { reveal: false }); await a.wait(2400); }
      await page.locator('[data-g="close"]').click({ timeout: 2000 }).catch(() => {});
      await a.wait(600);
    });
    await chapter('Accessibilità', async () => {
      await a.app('#settings');
      await a.caption(15, 'Per tutte le età', 'Testo più grande, contrasto elevato, linguaggio semplice, lettura ad alta voce');
      await a.wait(1800);
      await page.locator('#fs').evaluate(el => { el.value = 22; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }).catch(() => {});
      await a.wait(1400);
      await a.click(page.locator('[data-set="contrast"]'));
      await a.wait(1800);
      await a.click(page.locator('[data-set="simple"]'));
      await a.wait(2400);
      await a.click(page.locator('[data-set="contrast"]'));
      await page.locator('#fs').evaluate(el => { el.value = 17; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }).catch(() => {});
      await a.wait(800);
    });
    await chapter('Telefono', async () => {
      // Stessa app web dell'APK Android, vista con il browser di un telefono
      const cdp = await page.context().newCDPSession(page);
      const ua = await page.evaluate(() => navigator.userAgent);
      await cdp.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
      await page.setViewportSize({ width: 400, height: 720 });
      try {
        await a.app('#activity', { fresh: true });
        await a.caption(16, 'Anche sul telefono', 'App Android: protezione di tutte le app con una VPN locale sui soli nomi dei siti, e «Condividi → FarmaScudo»');
        await a.wait(3200);
        const item = page.locator('.feed-item.danger').first();
        if (await item.count()) {
          await a.click(item);
          const open = page.locator('[role=dialog] [data-block]').first();
          await open.waitFor({ timeout: 4000 });
          await a.click(open);
          await page.locator('.blockpage').waitFor({ timeout: 4000 });
          await a.caption(16, 'La stessa schermata di blocco', 'Quando la VPN ferma un sito, FarmaScudo la apre sopra il browser');
          await a.wait(3600);
          await a.scroll(700, 1800, '.blockpage');
          await a.wait(2400);
        }
      } finally {
        await cdp.send('Emulation.setUserAgentOverride', { userAgent: ua });
        await page.setViewportSize({ width: 1280, height: 720 });
      }
    });
    await chapter('Installazione', async () => {
      await card(page, svc.port, { kicker: 'Installazione', title: 'Un pulsante, su ogni sistema', sub: 'Installatore grafico per Windows, macOS e Linux, app Android, criteri per le aziende.',
        points: ['Il primo computer diventa il <b>centro di controllo</b> del gruppo', 'Gli altri dispositivi si collegano con un <b>QR</b> o un <b>codice</b>', 'Funziona anche <b>senza internet</b>: motore e dati ufficiali sono sul dispositivo'] }, 6500);
    });
    await chapter('Conclusione', async () => {
      await card(page, svc.port, { kicker: 'Open data AIFA e Ministero della Salute', title: 'FarmaScudo', sub: 'Blocca, spiega, indica l\'alternativa lecita.<br>github.com/GritHat/farmascudo' }, 5000);
    });

    const r = await rec.stop(1.5);
    await mkdir(DIST, { recursive: true });
    const out = join(DIST, 'FarmaScudo-demo.mp4');
    encode(r, out, { ...size, crf: 18 });
    encode(r, join(MEDIA, 'farmascudo-demo.mp4'), { ...size, crf: 30, scale: 1280 });
    const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const first = chapters[0][0];
    await writeFile(join(DIST, 'capitoli.txt'), chapters.map(([t, title]) => `${mmss(t - first)} ${title}`).join('\n') + '\n');
    log(`video: dist/media/FarmaScudo-demo.mp4 (${((await stat(out)).size / 1e6).toFixed(1)} MB), docs/media/farmascudo-demo.mp4 (${((await stat(join(MEDIA, 'farmascudo-demo.mp4'))).size / 1e6).toFixed(1)} MB)`);
    await rm(r.dir, { recursive: true, force: true });
  } finally { await b.close(); await svc.stop(); }
}

/* --------------------------------------------------------------- miniatura per YouTube */
async function thumb() {
  // Durata del video, se già registrato
  let minutes = 4;
  try { minutes = Math.max(1, Math.round(+execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(DIST, 'FarmaScudo-demo.mp4')]).toString() / 60)); } catch { /* non ancora registrato */ }
  const shot = join(MEDIA, 'blocco-sito.png');
  if (!(await stat(shot).catch(() => null))) await shots();
  const b64 = f => readFileSync(f).toString('base64');
  const browser = await chromium.launch({ channel: 'chromium', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.setContent(`<!doctype html><html lang="it"><head><meta charset="utf-8"><style>
      html, body { margin: 0; width: 1280px; height: 720px; overflow: hidden; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
      body { position: relative; color: #fff; background: radial-gradient(80% 90% at 0% 0%, #1b8a7f 0%, rgba(27,138,127,0) 60%), linear-gradient(150deg, #0e5d57, #0a2f2c); }
      .l { position: absolute; left: 64px; top: 70px; width: 600px; }
      .logo { display: flex; align-items: center; gap: 18px; font-weight: 800; font-size: 40px; letter-spacing: -.01em; }
      .logo img { width: 84px; height: 84px; border-radius: 20px; box-shadow: 0 12px 30px rgba(0,0,0,.3); }
      h1 { margin: 44px 0 0; font-size: 72px; line-height: 1.02; letter-spacing: -.03em; }
      h1 em { font-style: normal; color: #ffb4a8; }
      .tag { display: inline-block; margin-top: 34px; padding: 12px 22px; border-radius: 999px; background: #fff; color: #0e5d57; font-weight: 800; font-size: 26px; }
      .f { position: absolute; left: 64px; bottom: 54px; font-size: 24px; font-weight: 600; color: #9fe0d6; letter-spacing: .02em; }
      .shot { position: absolute; right: -60px; top: 92px; width: 700px; border-radius: 22px; transform: rotate(-4deg); box-shadow: 0 30px 80px rgba(0,0,0,.45); border: 6px solid #fff; }
    </style></head><body>
      <img class="shot" src="data:image/png;base64,${b64(shot)}" alt="">
      <div class="l"><div class="logo"><img src="data:image/png;base64,${b64(join(ROOT, 'app/icons/icon-192.png'))}" alt="">FarmaScudo</div>
      <h1>Farmaci illegali online? <em>Bloccati.</em></h1><div class="tag">Demo completa · ${minutes} min</div></div>
      <div class="f">Beautiful Hack 2026 · Codemotion Roma</div></body></html>`);
    await mkdir(DIST, { recursive: true });
    await page.screenshot({ path: join(DIST, 'miniatura.png') });
    log('miniatura: dist/media/miniatura.png');
  } finally { await browser.close(); }
}

/* --------------------------------------------------------------- avvio */
const what = process.argv[2] || 'all';
const JOBS = { shots, gif, video, thumb };
if (what !== 'all' && !JOBS[what]) { console.error('Uso: node scripts/record-media.mjs [shots|gif|video|thumb|all]'); process.exit(1); }
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.error('Serve ffmpeg nel PATH'); process.exit(1); }
await build({ quiet: true });
await mkdir(MEDIA, { recursive: true });
for (const [k, job] of Object.entries(JOBS)) if (what === 'all' || what === k) await job();
