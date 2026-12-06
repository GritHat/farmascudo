// FarmaScudo – protezione del browser sugli smartphone (e su qualsiasi dispositivo della rete di casa).
// Proxy di filtro usato dai telefoni tramite la configurazione automatica del proxy (file PAC) nelle impostazioni Wi‑Fi:
//  - blocca i siti nella lista nera (condivisa con computer ed estensioni) e quelli vietati da chi amministra;
//  - controlla al volo i siti con nomi da farmacia: scarica la pagina, la analizza con il motore e, se vende
//    farmaci in modo illegale o prodotti non conformi, la blocca e la aggiunge alla lista nera del gruppo;
//  - per le pagine http mostra la schermata di blocco; per quelle https (cifrate) il telefono mostra un errore
//    di connessione e l'avviso arriva nell'app FarmaScudo.
// Il PAC termina con "DIRECT": fuori dalla rete di casa il telefono naviga normalmente.
import { createServer, request as httpRequest } from 'node:http';
import { connect, BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns/promises';
import { networkInterfaces } from 'node:os';
import { readFileSync } from 'node:fs';

// Prove di vendita illegale che giustificano il blocco di un intero sito
const SITE_EVIDENCE = new Set(['blocklist', 'no_prescription', 'rx_online', 'unauthorized', 'payment', 'anonymous_ship', 'chat_only', 'piva_invalid', 'domain', 'doping', 'private_seller']);
// Pagamento come prova per bloccare un sito intero: criptovalute e money transfer sempre; gift card e buoni solo se
// proposti come modo di pagare (una categoria "Gift Card" nel menu di una farmacia non è una prova)
const PAY_HARD = /bitcoin|criptovalut|\bcrypto(?:valut\w*|currenc\w*)?\b|usdt|western\s*union|moneygram|ricarica\s*postepay|paysafecard|pagamento\s+anticipato\s+(su|via)\s+(whatsapp|telegram)/i;
const GIFT = '(?:gift\\s*card|buon[oi]\\s+(?:amazon|regalo)|cart[ae]\\s+regalo|steam\\s*card|itunes\\s*card)', PAYW = '(?:\\bpag|\\bpay|accett|\\bcodic|\\bcode\\b|\\bmand|\\binvia|\\bsolo\\b|\\bonly\\b)';
const GIFT_PAY = new RegExp(`${PAYW}[^.!?\\n]{0,40}${GIFT}|${GIFT}[^.!?\\n]{0,40}${PAYW}`, 'i');
export const paymentProof = text => PAY_HARD.test(text) || GIFT_PAY.test(text);
export const PHARMA_HOST = /(farmac|pharm|pill|drug|meds?\b|\brx|rx[a-z]|viagra|cialis|kamagra|levitra|modafinil|afinil|tramadol|xanax|ozempic|semaglut|mounjaro|dimagr|slim|diet|integrator|supplement|sildenafil|tadalafil|erectil|erektil|steroid|anabol|testoster|sonnifer|ricetta|chemist|\d+mg)/i;
const PRIVATE = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[?::1\]?|.*\.local$)/i;

// Indirizzi interni (rete di casa, questo computer): il centro non li apre mai per conto di altri (SSRF)
const INTERNAL = new BlockList();
for (const [a, p] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 3]]) INTERNAL.addSubnet(a, p, 'ipv4');
for (const [a, p] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) INTERNAL.addSubnet(a, p, 'ipv6');
// ...e nemmeno gli indirizzi di questo computer (anche quelli pubblici o di reti virtuali), aggiornati ogni minuto
let own = { set: new Set(), at: 0 };
const ownIps = () => {
  if (Date.now() - own.at > 60e3) own = { set: new Set(Object.values(networkInterfaces()).flat().map(n => n?.address?.toLowerCase().replace(/%.*$/, '')).filter(Boolean)), at: Date.now() };
  return own.set;
};
function internalIp(ip) {
  const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (m) ip = m[1];
  return INTERNAL.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4') || ownIps().has(ip.toLowerCase());
}
const NOT_PUBLIC = 'indirizzo non consentito';
async function assertPublic(u) {
  if (!/^https?:$/.test(u.protocol) || PRIVATE.test(u.hostname)) throw new Error(NOT_PUBLIC);
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some(a => internalIp(a.address))) throw new Error(NOT_PUBLIC);
  return addrs[0].address;
}
/** Proxy: si collega solo a indirizzi pubblici, e proprio a quello controllato (niente cambi di DNS nel frattempo).
 *  Così nessuno dalla rete può usare il proxy per raggiungere il centro, il servizio di sistema o altri apparecchi di casa. */
const safeTarget = host => assertPublic(new URL(`http://${isIP(host) === 6 ? `[${host}]` : host}/`));

// Entità HTML più comuni (prezzi in &euro;, lettere accentate): il testo deve arrivare al motore come lo legge una persona
const ENT = Object.assign(Object.create(null), { euro: '€', egrave: 'è', eacute: 'é', agrave: 'à', aacute: 'á', ograve: 'ò', oacute: 'ó', ugrave: 'ù', uacute: 'ú', igrave: 'ì', iacute: 'í',
  Egrave: 'È', Eacute: 'É', Agrave: 'À', Ograve: 'Ò', Ugrave: 'Ù', Igrave: 'Ì', ccedil: 'ç', ntilde: 'ñ', uuml: 'ü', ouml: 'ö', auml: 'ä', szlig: 'ß',
  ndash: '–', mdash: '—', hellip: '…', quot: '"', lt: '<', gt: '>', apos: "'", nbsp: ' ', amp: '&', laquo: '«', raquo: '»', rsquo: '’', lsquo: '‘',
  rdquo: '”', ldquo: '“', bull: '•', middot: '·', deg: '°', reg: '®', trade: '™', copy: '©', times: '×', pound: '£', dollar: '$', percnt: '%', sup2: '²', micro: 'µ' });
const cp = n => (n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' ');
export const decodeEntities = s => s.replace(/&#x([0-9a-f]{1,6});?/gi, (_, h) => cp(parseInt(h, 16))).replace(/&#(\d{1,7});?/g, (_, d) => cp(+d))
  .replace(/&([a-z][a-z0-9]{1,7});/gi, (m, n) => ENT[n] ?? ENT[n.toLowerCase()] ?? m);
/** Testo visibile di una pagina: niente script, stili, menu e commenti; un ">" dentro un attributo non fa uscire il resto del tag. */
export const htmlText = html => decodeEntities(html.replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<nav[\s\S]*?<\/nav>|<header[\s\S]*?<\/header>/gi, ' ')
  .replace(/<\/?[a-z!](?:"[^"]*"|'[^']*'|[^'">])*>/gi, ' ')).replace(/\s+/g, ' ');

/** Scarica una pagina pubblica e ne estrae testo, segnali di negozio e link al Ministero (come l'estensione). */
export async function fetchPage(url, timeout = 6000) {
  let u = new URL(url), r;
  const signal = AbortSignal.timeout(timeout);
  for (let hop = 0; ; hop++) {
    await assertPublic(u);
    r = await fetch(u, { signal, redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) FarmaScudo', 'Accept-Language': 'it-IT,it;q=0.9' } });
    const loc = r.status >= 300 && r.status < 400 && r.headers.get('location');
    if (!loc) break;
    if (hop >= 5) throw new Error('troppi reindirizzamenti');
    r.body?.cancel().catch(() => {});
    u = new URL(loc, u);
  }
  url = u.href;
  if (!r.ok) { r.body?.cancel().catch(() => {}); throw new Error('HTTP ' + r.status); }
  const type = r.headers.get('content-type') || '';
  if (type && !/html|xml|text/i.test(type)) throw new Error('non è una pagina web');
  // lettura con un limite di dimensione (mai pagine enormi in memoria)
  const reader = r.body.getReader(); const parts = []; let n = 0;
  while (n < 5e6) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; }
  reader.cancel().catch(() => {});
  const full = new TextDecoder().decode(Buffer.concat(parts));
  // Il piè di pagina (logo del Ministero, P.IVA) è in fondo: nelle pagine enormi si tengono inizio e fine
  const html = full.length > 1000000 ? full.slice(0, 800000) + ' ' + full.slice(-200000) : full;
  const text = htmlText(html);
  const commerce = /aggiungi al carrello|add to cart|acquista ora|buy now|checkout|carrello|"@type"\s*:\s*"(Product|Offer)"/i.test(html) || (text.match(/(€|\$|EUR|USD)\s?\d+([.,]\d{2})?|\d+([.,]\d{2})?\s?(€|EUR)/g) || []).length >= 3;
  const links = (full.replace(/\\\//g, '/').match(/[^\s"'(<>]*salute\.gov\.it[^\s"')<>]*/gi) || []).join(' ');
  if (text.trim().length < 200) throw new Error('pagina vuota');
  const body = text.length > 20000 ? text.slice(0, 15000) + ' ' + text.slice(-5000) : text;
  const title = decodeEntities((html.match(/<title[^>]*>([^<]{1,120})/i) || [])[1] || '').trim() || new URL(url).hostname;
  return { url, title, text: body, commerce, html: links };
}

export function pacFile(proxyHost, proxyPort, hubHost) {
  return `function FindProxyForURL(url, host) {
  if (isPlainHostName(host) || host == "${hubHost}" || shExpMatch(host, "*.local") || shExpMatch(host, "127.*") || shExpMatch(host, "10.*") ||
      shExpMatch(host, "192.168.*") || shExpMatch(host, "172.1[6-9].*") || shExpMatch(host, "172.2?.*") || shExpMatch(host, "172.3[01].*")) return "DIRECT";
  return "PROXY ${proxyHost}:${proxyPort}; DIRECT";
}
`;
}

/** Decide se bloccare un sito: lista nera e regole del gruppo subito, controllo del contenuto per i nomi da farmacia.
 *  Usato dal proxy della rete di casa e dalla protezione VPN dell'app Android. */
export function createSiteChecker({ F, REPORT, lists }) {
  const cache = new Map(); // host -> { level, reasons, until }
  const pending = new Map();
  const matches = (host, list) => list.some(d => host === d || host.endsWith('.' + d));

  async function inspect(host) {
    const c = cache.get(host);
    if (c && c.until > Date.now()) return c;
    if (pending.has(host)) return pending.get(host);
    const p = (async () => {
      let res = { level: 'safe', reasons: [], until: Date.now() + 30 * 60e3 };
      try {
        // Un sito intero si blocca solo con prove di vendita illegale, non per indizi di stile o prodotti in un catalogo
        const p = await fetchPage(`https://${host}/`, 10000);
        const ad = { key: 'page', title: new URL(p.url).hostname, text: p.text, url: p.url, kind: 'web', commerce: p.commerce, html: p.html };
        const raw = F.analyze(ad, { policy: 'standard' });
        const hard = raw.signals.some(s => SITE_EVIDENCE.has(s.id) && (s.id !== 'payment' || paymentProof(p.text)));
        const rep = REPORT.build(ad, { policy: 'standard' });
        res = { ...rep, level: rep.level === 'danger' && !hard ? 'warning' : rep.level, until: Date.now() + 30 * 60e3 };
      } catch { /* sito non raggiungibile: lascia passare */ }
      cache.set(host, res); pending.delete(host);
      return res;
    })();
    pending.set(host, p);
    return p;
  }

  /** Decide se bloccare un sito: lista nera e regole del gruppo subito, controllo del contenuto per i nomi da farmacia.
   *  inspect: controlla il contenuto anche se il nome non sembra di una farmacia (una pagina intera è già risultata pericolosa). */
  async function decide(host, { inspect: force = false } = {}) {
    host = String(host || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/^www\./, '').replace(/\.$/, '');
    const { allow, block } = lists();
    if (!host || PRIVATE.test(host) || isIP(host) || matches(host, allow)) return { block: false };
    // Scelta di chi amministra (anche siti che non vendono farmaci, es. controllo parentale): non si accusa il sito
    if (matches(host, block)) return { block: true, host, reasons: ['Sito bloccato da chi amministra'], known: true, admin: true };
    if (matches(host, F.blocklist)) return { block: true, host, reasons: ['Sito in lista nera: vende farmaci in modo illegale o prodotti non conformi'], known: true };
    if ((!force && !PHARMA_HOST.test(host)) || !F.learnable(host)) return { block: false };
    const c = await inspect(host);
    return c.level === 'danger' ? { block: true, host, reasons: c.reasons, product: c.product, education: c.education } : { block: false };
  }
  return { decide, cache };
}

// Schermata di blocco per le pagine http: stesso aspetto e stesso foglio di stile dell'estensione (extension/content.css)
let blockCss;
const BLOCK_STYLE = () => (blockCss ??= (() => { try { return readFileSync(new URL('../extension/content.css', import.meta.url), 'utf8'); } catch { return ''; } })());
const escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  check: '<path d="m9 12 2 2 4-4"/>', cross: '<path d="m9.5 9.5 5 5m0-5-5 5"/>', x: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6m0-6 6 6"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4m0 4h.01"/>',
  back: '<path d="M19 12H5m7 7-7-7 7-7"/>', volume: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
};
const icon = (...names) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${names.map(n => ICON[n]).join('')}</svg>`;

/** Pagina mostrata al telefono al posto di un sito http bloccato (d: decisione del controllo dei siti). */
export function blockPage(d) {
  const admin = !!d.admin;
  const title = admin ? 'Questo sito non è consentito' : 'Questo sito vende farmaci in modo illegale';
  const lead = admin ? 'Chi gestisce FarmaScudo per la tua famiglia o organizzazione ha scelto di non aprire questo sito su questa rete.'
    : 'Abbiamo fermato la pagina prima che potessi comprare. I farmaci venduti qui possono essere falsi, avere la dose sbagliata o contenere sostanze pericolose.';
  const reasons = (d.reasons || []).slice(0, 4).map(r => `<li>${icon('x')}<span>${escHtml(r)}</span></li>`).join('');
  const steps = admin ? [['Pensi che sia un errore?', 'Chiedi a chi amministra FarmaScudo: può consentire il sito dal centro di controllo.']]
    : [['Chiedi al medico o al farmacista', 'Ti consigliano il farmaco giusto, anche un equivalente che costa meno.'],
      ['Online solo farmaci senza ricetta', 'I farmaci con ricetta si ritirano in farmacia: nessuno può venderli su internet, sui social o in chat.'],
      ['Cerca il logo comune europeo', 'Cliccandolo si apre la pagina del Ministero della Salute con il nome della farmacia. Se non si apre, non fidarti.']];
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escHtml(d.host)} bloccato – FarmaScudo</title>
<style>${BLOCK_STYLE()}</style></head>
<body style="margin:0"><div class="fs-overlay" role="alertdialog" aria-labelledby="h" aria-describedby="d">
<div class="fs-top"><span class="fs-brand">${icon('shield', 'check')} FarmaScudo</span><span class="fs-site"><span class="fs-dot"></span>Sito bloccato: <b>${escHtml(d.host)}</b></span></div>
<div class="fs-box">
<section class="fs-hero"><div class="fs-shield">${icon('shield', 'cross')}</div><span class="fs-pill">${admin ? 'Bloccato da chi amministra' : 'Ti abbiamo protetto'}</span>
<h1 id="h">${title}</h1><p class="fs-lead" id="d">${lead}</p>
<div class="fs-actions"><button class="fs-btn fs-primary" onclick="history.length > 1 ? history.back() : location.replace('about:blank')">${icon('back')} Torna indietro</button>
<button class="fs-btn" onclick="speechSynthesis.cancel();speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(document.getElementById('h').textContent+'. '+document.getElementById('d').textContent),{lang:'it-IT'}))">${icon('volume')} Ascolta</button></div></section>
${reasons ? `<section class="fs-section"><h2>${icon('alert')} Perché l'abbiamo bloccato</h2><ul class="fs-reasons">${reasons}</ul></section>` : ''}
<section class="fs-section fs-safe"><h2>${icon('shield', 'check')} ${admin ? 'Cosa puoi fare' : 'Cosa fare invece'}</h2><ol class="fs-steps">${steps.map(([t, x]) => `<li><b>${t}</b>${x}</li>`).join('')}</ol></section>
</div></div></body></html>`;
}

export function startProxy({ port, F, REPORT, EDU, lists, deviceByIp, onBlock, log = () => {} }) {
  const { decide, cache } = createSiteChecker({ F, REPORT, lists });

  function report(d, ip) {
    const dev = deviceByIp(ip);
    log(`[telefono ${dev?.name || ip}] BLOCCATO ${d.host}`);
    onBlock({ host: d.host, reasons: d.reasons, product: d.product, known: d.known, admin: d.admin, device: dev, ip });
  }

  const server = createServer(async (req, res) => {
    const ip = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
    let url;
    try { url = new URL(req.url); } catch { res.writeHead(400); return res.end(); }
    // Verifica dall'app sul telefono: risponde solo se il traffico passa davvero dal proxy
    if (url.hostname === 'farmascudo.check') {
      const dev = deviceByIp(ip);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ ok: true, device: dev?.name || null }));
    }
    const d = await decide(url.hostname);
    if (d.block) { report(d, ip); res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(blockPage(d)); }
    let addr;
    try { addr = await safeTarget(url.hostname.replace(/^\[|\]$/g, '')); } catch (e) { const no = e.message === NOT_PUBLIC; res.writeHead(no ? 403 : 502, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(no ? 'Indirizzo non consentito' : 'Sito non raggiungibile'); }
    const fwd = httpRequest({ host: addr, port: url.port || 80, path: url.pathname + url.search, method: req.method, headers: { ...req.headers, connection: 'close' } }, r => {
      res.writeHead(r.statusCode, r.headers); r.pipe(res);
    });
    fwd.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(fwd);
  });

  // Siti https: il proxy vede solo il nome del sito (il contenuto resta cifrato)
  server.on('connect', async (req, sock, head) => {
    const ip = (sock.remoteAddress || '').replace(/^::ffff:/, '');
    // "nome:porta" oppure "[indirizzo IPv6]:porta"
    const m = /^(?:\[([^\]]+)\]|([^:[\]]+))(?::(\d+))?$/.exec(String(req.url));
    const host = m?.[1] || m?.[2], port = +(m?.[3] || 443);
    sock.on('error', () => {});
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535) { sock.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
    if (PRIVATE.test(host)) { sock.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    const d = await decide(host);
    if (d.block) { report(d, ip); sock.end('HTTP/1.1 403 Forbidden\r\nX-FarmaScudo: bloccato\r\n\r\n'); return; }
    let addr;
    try { addr = await safeTarget(host); } catch (e) { sock.end(e.message === NOT_PUBLIC ? 'HTTP/1.1 403 Forbidden\r\n\r\n' : 'HTTP/1.1 502 Bad Gateway\r\n\r\n'); return; }
    let up;
    try { up = connect(port, addr, () => { sock.write('HTTP/1.1 200 Connection Established\r\n\r\n'); if (head?.length) up.write(head); up.pipe(sock); sock.pipe(up); });
    } catch { sock.destroy(); return; }
    up.on('error', () => sock.destroy());
    sock.on('close', () => up.destroy());
  });
  server.on('clientError', (e, s) => s.destroy());
  server.listen(port, '0.0.0.0');
  return { server, decide, cache };
}
