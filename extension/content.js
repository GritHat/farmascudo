/* FarmaScudo – content script.
 * Trova nella pagina messaggi (WhatsApp Web, Telegram Web, Messenger), video, inserzioni sponsorizzate,
 * post, annunci e riquadri pubblicitari; chiede l'analisi al motore; blocca la pagina se è un negozio che vende
 * farmaci in modo illegale o prodotti non conformi; oscura i singoli contenuti pericolosi; mostra la verifica
 * del prodotto e le alternative lecite; nasconde pubblicità e popup se la persona lo ha scelto. */
(() => {
  const hasExt = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id;
  // App FarmaScudo: segnala che l'estensione è attiva e non analizzare la pagina.
  if (document.querySelector('meta[name="farmascudo"]')) { if (hasExt) document.documentElement.dataset.farmascudoExt = chrome.runtime.getManifest().version; return; }
  if (document.documentElement.dataset.farmascudo) return;
  document.documentElement.dataset.farmascudo = '1';
  const inFrame = window.top !== window;

  const PHARMA = /farmac|medicin|compress|pastigl|capsul|ricetta|prescription|pharmacy|integrator|\bmg\b|viagra|v1agra|cialis|ozempic|0zempic|sildenafil|tadalafil|kamagra|xanax|x@nax|tramad|steroid|testosteron|mounjaro|m0unjaro|semaglut|pillol|pills?\b|melatonin|berberin|dimagr|modafinil|alprazolam/i;
  const CARD_SEL = [
    'article', '[role="article"]', '[class*="annuncio"]', '[class*="listing"]', '[class*="item-card"]', '[data-testid*="listing"]',
    '[data-e2e="recommend-list-item-container"]', 'ytd-reel-video-renderer', 'ytd-rich-item-renderer', '[class*="message-in"]', '[class*="message-out"]', '.message', '[role="row"]',
    '[data-fs-card]',
  ].join(', ');
  const host = location.hostname.replace(/^www\./, '');
  const SOCIAL = { 'facebook.com': 'facebook', 'instagram.com': 'instagram', 'web.telegram.org': 'telegram', 'web.whatsapp.com': 'whatsapp', 'messenger.com': 'messenger',
    'subito.it': 'subito', 'ebay.it': 'ebay', 'vinted.it': 'vinted', 'tiktok.com': 'tiktok', 'youtube.com': 'youtube', 'x.com': 'x', 'threads.net': 'threads' };
  const siteChannel = Object.entries(SOCIAL).find(([d]) => host.endsWith(d))?.[1];
  const done = new WeakSet();
  let pageChecked = false, unlockMode = 'self', frameScans = 0;

  /* --------------------------------------------- pubblicità e popup (facoltativo) */
  const AD_SEL = 'ins.adsbygoogle, [id^="google_ads"], [id^="div-gpt-ad"], iframe[src*="doubleclick"], iframe[src*="googlesyndication"], iframe[id^="google_ads_iframe"], [class*="taboola"], [id*="taboola"], [class*="outbrain"], [data-ad-slot], [class~="ad-banner"], [class~="adsbox"], [class*="sponsored-ad"], [id^="ad-"][id*="banner"], .ad-container, .advertisement';
  async function adblock() {
    if (inFrame) return;
    // Pagine di prova senza estensione: il blocco dei popup lo attiva protect.js
    const on = hasExt ? (await chrome.storage.local.get('adblock')).adblock !== false : document.documentElement.dataset.fsPopupGuard === '1';
    if (!on) return;
    window.addEventListener('message', e => { if (e.source === window && e.data?.__farmascudo === 'popup-blocked') { if (hasExt) chrome.runtime.sendMessage({ type: 'popup-blocked' }); popupBlocked(); } });
    if (!hasExt) return;
    document.documentElement.dataset.fsPopupGuard = '1';
    const st = document.createElement('style');
    st.textContent = `${AD_SEL} { display: none !important; }`;
    (document.head || document.documentElement).appendChild(st);
    const n = document.querySelectorAll(AD_SEL).length;
    if (n) chrome.runtime.sendMessage({ type: 'ads-hidden', n });
  }

  /* ---------------------------------------------------------------- analisi */
  function kindOf(el) {
    const t = el.innerText || '';
    if (el.dataset.fsKind) return el.dataset.fsKind;
    if (inFrame) return 'sponsored';
    if (/\b(sponsorizzat[oa]|sponsored|promoted|pubblicit[àa])\b/i.test(t.slice(0, 300))) return 'sponsored';
    if (el.querySelector('video') || /^(ytd-reel|ytd-rich)/i.test(el.tagName) || el.matches('[data-e2e="recommend-list-item-container"]')) return 'video';
    if (['whatsapp', 'telegram', 'messenger'].includes(siteChannel) || el.matches('[class*="message"], [role="row"]')) return 'message';
    if (['facebook', 'instagram', 'x', 'threads'].includes(siteChannel)) return 'post';
    return 'listing';
  }
  // È un negozio? Pulsanti di acquisto, carrello, prezzi, dati strutturati di prodotto.
  function isCommerce() {
    const buy = /aggiungi al carrello|aggiungi alla borsa|add to cart|add to basket|acquista ora|compra ora|compra subito|buy now|order now|ordina ora|checkout|procedi all'acquisto|carrello|shopping cart|\bcart\b/i;
    const controls = [...document.querySelectorAll('button, a, input[type=submit], [role=button]')].slice(0, 400).map(e => e.innerText || e.value || e.getAttribute('aria-label') || '').join(' ');
    const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent).join(' ');
    const prices = (document.body.innerText.match(/(€|\$|£|EUR|USD)\s?\d+([.,]\d{2})?|\d+([.,]\d{2})?\s?(€|EUR|USD)/g) || []).length;
    return buy.test(controls) || /"@type"\s*:\s*"(Product|Offer)"/.test(ld) || document.querySelector('meta[property="og:type"][content="product"]') !== null || prices >= 3;
  }
  function cards() {
    return [...document.querySelectorAll(CARD_SEL)].filter(el => {
      if (done.has(el) || el.closest('.fs-overlay')) return false;
      const t = (el.innerText || '') + ' ' + (el.querySelector('video')?.getAttribute('aria-label') || '');
      return t.length > 30 && t.length < 4000 && PHARMA.test(t) && !el.querySelector(CARD_SEL);
    });
  }
  function send(items, channel) {
    const links = [...document.querySelectorAll('a[href*="salute.gov.it"]')].map(a => a.href).join(' ');
    if (!hasExt && window.FarmaScudoReport) {
      // Pagine di prova senza estensione: stesso motore eseguito nella pagina.
      // Come nell'estensione: un singolo post su social e marketplace si valuta come contenuto, non come pagina della piattaforma
      const R = window.FarmaScudoReport, FS = window.FarmaScudo;
      return Promise.resolve(items.map(it => {
        const ad = { key: it.key, text: it.text, title: it.title, url: it.url ? (/^https?:/.test(it.url) ? it.url : 'https://' + it.url) : location.href, channel: it.channel || channel, kind: it.kind, commerce: it.commerce, html: links };
        const r = R.build(ad);
        if (it.key === 'page' || r.level !== 'warning' || !FS?.isPlatform(FS.hostOf(ad.url))) return r;
        const p = R.build({ ...ad, partial: true });
        return p.level === 'danger' ? p : r;
      }));
    }
    if (!hasExt) return Promise.resolve([]);
    return new Promise(res => chrome.runtime.sendMessage({ type: 'analyze', page: { url: location.href, channel, links }, items }, r => { unlockMode = r?.unlock || 'self'; res(r?.results || []); }));
  }
  const linkOf = el => [...el.querySelectorAll('a[href^="http"]')].map(a => a.href).find(h => !h.includes(location.hostname))
    || ((el.innerText || '').match(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:it|com|eu|shop|store|top|xyz|ru|cc|site|online|net|org)\b(?:\/[^\s]*)?/i) || [''])[0];

  async function scanCards() {
    const list = cards();
    if (!list.length) return false;
    list.forEach((el, i) => { done.add(el); el.dataset.fsKey = Date.now() + '-' + i; });
    const results = await send(list.map(el => ({ key: el.dataset.fsKey, kind: kindOf(el), channel: el.dataset.fsChannel, url: linkOf(el),
      title: (el.querySelector('h1,h2,h3,h4,strong,b')?.innerText || '').slice(0, 120), text: (el.innerText + ' ' + (el.querySelector('video')?.getAttribute('aria-label') || '')).slice(0, 3000) })), siteChannel || 'annunci');
    for (const r of results) { const el = document.querySelector(`[data-fs-key="${r.key}"]`); if (el && r.pharma) mark(el, r); }
    return true;
  }

  /* --------------------------------------------------------------- interfaccia */
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Icone vettoriali: uguali su ogni sistema (le emoji cambiano aspetto o mancano)
  const SHIELD = '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>';
  const ICONS = {
    shieldX: SHIELD + '<path d="m9.5 9.5 5 5m0-5-5 5"/>',
    shieldCheck: SHIELD + '<path d="m9 12 2 2 4-4"/>',
    x: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6m0-6 6 6"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4m0 4h.01"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4m0-4h.01"/>',
    pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7z"/><path d="m8.5 8.5 7 7"/>',
    arrowLeft: '<path d="M19 12H5m7 7-7-7 7-7"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    popup: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 8h20m-12 4 4 4m0-4-4 4"/>',
  };
  const svg = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
  // Che cosa è stato bloccato, detto in modo semplice
  const KIND_TITLE = { sponsored: 'Inserzione bloccata', video: 'Video bloccato', message: 'Messaggio bloccato', post: 'Post bloccato', listing: 'Annuncio bloccato' };
  // Motivi senza doppioni ("Promette di curare una malattia" è già detto da "... una malattia grave")
  const reasonsOf = r => r.reasons.filter((x, i, all) => !all.some((y, j) => j !== i && y !== x && y.startsWith(x)) && all.indexOf(x) === i);
  const notConforming = r => r.product && !r.product.consistent && !r.reasons.some(x => /ricetta|non autorizzat/i.test(x));
  const SAFE_FIRST = { t: 'Chiedi al medico o al farmacista', d: 'Ti consigliano il farmaco giusto, anche un equivalente che costa meno.' };
  const SAFE_STEPS = [SAFE_FIRST,
    { t: 'Online solo farmaci senza ricetta', d: 'I farmaci con ricetta si ritirano in farmacia: nessuno può venderli su internet, sui social o in chat.' },
    { t: 'Cerca il logo comune europeo', d: 'Cliccandolo si apre la pagina del Ministero della Salute con il nome della farmacia. Se non si apre, non fidarti.' }];
  const safeSteps = e => (e?.steps?.length ? [SAFE_FIRST, ...e.steps.filter(s => !/già comprato/i.test(s.t)).slice(0, 2)] : SAFE_STEPS);

  function productHtml(p) {
    if (!p) return '';
    return `<div class="fs-prod ${p.consistent ? '' : 'fs-prod-ko'}"><b>${p.consistent ? 'Cosa stai comprando' : 'Prodotto non conforme'}</b>
      <span>${esc(p.name)} · <b>${esc(p.actual)}</b>${p.consistent || !p.declared || p.declared === 'Non indicato' ? '' : ` (presentato come: ${esc(p.declared.toLowerCase())})`}</span>
      ${p.issues.length ? `<span>${esc(p.issues[0])}</span>` : ''}${p.what ? `<span>${esc(p.what)}</span>` : ''}
      ${p.side.length ? `<span>Effetti collaterali: ${esc(p.side.join('; '))}</span>` : ''}</div>`;
  }
  function pricesHtml(pr) {
    if (!pr) return '';
    return `<details class="fs-prices"><summary>Confronta e risparmia</summary>
      ${pr.equivalents.length ? `<p>Equivalenti AIFA con lo stesso principio attivo (${esc(pr.active)}): ${esc(pr.equivalents.join(', '))}</p>` : ''}
      <p>${pr.search.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)} ↗</a>`).join(' · ')}</p>
      <small>Compra solo da farmacie con il logo comune UE che rimanda al Ministero della Salute.</small></details>`;
  }

  // Avviso breve in alto a destra (popup bloccati): un solo avviso che si aggiorna, chiudibile, sparisce da solo
  let toastEl = null, toastTimer = 0, popups = 0;
  function toast(title, text) {
    if (!toastEl || !toastEl.isConnected) {
      toastEl = document.createElement('div');
      toastEl.className = 'fs-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.innerHTML = `<span class="fs-toast-ic">${svg('popup')}</span><span class="fs-toast-txt"><b></b><span></span></span><button class="fs-toast-close" aria-label="Chiudi l'avviso">×</button>`;
      toastEl.querySelector('button').onclick = () => toastEl.remove();
      toastEl.addEventListener('mouseenter', () => clearTimeout(toastTimer));
      toastEl.addEventListener('mouseleave', () => arm(2000));
      document.documentElement.appendChild(toastEl);
    }
    toastEl.classList.remove('fs-toast-out');
    toastEl.querySelector('b').textContent = title;
    toastEl.querySelector('.fs-toast-txt span').textContent = text;
    const el = toastEl;
    function arm(ms) { clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.classList.add('fs-toast-out'); setTimeout(() => el.remove(), 350); }, ms); }
    arm(6000);
  }
  function popupBlocked() {
    popups++;
    toast(popups > 1 ? `${popups} popup bloccati` : 'Popup bloccato', 'Questo sito ha provato ad aprire una finestra pubblicitaria senza il tuo clic. FarmaScudo l\'ha fermata.');
  }

  function mark(el, r) {
    if (inFrame && r.level === 'danger') {
      // Pubblicità dentro un riquadro: il riquadro intero diventa il messaggio
      document.body.setAttribute('style', 'margin:0;padding:0;background:#fff6f4;display:block;height:100vh;overflow:hidden');
      document.body.innerHTML = `<div class="fs-frame-veil" role="img" aria-label="Pubblicità di farmaci illegale bloccata da FarmaScudo"><span class="fs-veil-badge">${svg('shieldX')}</span>
        <span><b>Pubblicità bloccata</b><br><small>${notConforming(r) ? 'Prodotto non conforme' : 'Vendita illegale di farmaci'} · FarmaScudo</small></span></div>`;
      return;
    }
    el.classList.add('fs-card', 'fs-' + r.level);
    if (r.level !== 'danger') {
      const tag = document.createElement('div');
      tag.className = 'fs-tag fs-tag-' + r.level;
      tag.setAttribute('role', 'status');
      const label = r.level === 'warning' ? `Attenzione: contenuto sospetto · ${r.kindLabel || 'Annuncio'}` : `Verificato su dati ufficiali · ${r.kindLabel || 'Annuncio'}`;
      tag.innerHTML = `<span class="fs-tag-ic">${svg(r.level === 'warning' ? 'alert' : 'check')}</span><span class="fs-tag-txt"><b>${esc(label)}</b><span>${esc((r.level === 'safe' ? r.positives : r.reasons).slice(0, 2).join(' · '))}</span>${productHtml(r.product)}${pricesHtml(r.prices)}</span>`;
      el.prepend(tag);
      return;
    }
    // Contenuto pericoloso: coperto da un velo che dice cosa è stato bloccato e perché, senza ripetere tutto
    const title = KIND_TITLE[r.kind] || 'Contenuto bloccato';
    const why = notConforming(r) ? 'Promuove un prodotto che non è quello che dichiara.' : 'Vende farmaci in modo illegale: potrebbero essere falsi e pericolosi.';
    const more = [r.product && !r.product.consistent ? r.product.issues[0] : '', r.education?.risks[0] || ''].filter(Boolean);
    const veil = document.createElement('div');
    veil.className = 'fs-veil';
    veil.setAttribute('role', 'group');
    veil.setAttribute('aria-label', `${title} da FarmaScudo. ${why}`);
    veil.innerHTML = `<div class="fs-veil-box">
      <span class="fs-veil-badge">${svg('shieldX')}</span>
      <span class="fs-veil-body">
        <span class="fs-veil-kicker">${svg('shieldCheck')} Protetto da FarmaScudo</span>
        <b class="fs-veil-title">${title}</b>
        <span class="fs-veil-why">${why}</span>
        <ul class="fs-veil-chips">${reasonsOf(r).slice(0, 2).map(x => `<li>${svg('x')}<span>${esc(x)}</span></li>`).join('')}</ul>
        ${more.length ? `<details class="fs-veil-more"><summary>Perché è pericoloso</summary>${more.map(x => `<span class="fs-veil-risk">${esc(x)}</span>`).join('')}</details>` : ''}
      </span></div>`;
    el.querySelectorAll('video, audio').forEach(v => { v.pause(); v.muted = true; });
    // Il contenuto sotto il velo non si può più cliccare né raggiungere con la tastiera
    [...el.children].forEach(c => c.setAttribute('inert', ''));
    el.querySelectorAll('a, button').forEach(a => { a.setAttribute('tabindex', '-1'); a.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); }, true); });
    el.appendChild(veil);
  }

  async function scanPage() {
    if (pageChecked) return;
    pageChecked = true;
    // Inizio e fine della pagina: nel piè di pagina ci sono P.IVA e logo del Ministero
    const all = document.body.innerText;
    const text = all.length > 20000 ? all.slice(0, 15000) + '\n' + all.slice(-5000) : all;
    if (!PHARMA.test(text + ' ' + document.title)) return;
    const [r] = await send([{ key: 'page', title: document.title, text, kind: inFrame ? 'sponsored' : 'web', commerce: isCommerce() }], siteChannel);
    if (!r || !r.pharma) return;
    if (inFrame) { if (r.level === 'danger') mark(document.body, r); return; }
    if (r.level === 'danger') blockPage(r);
    else if (r.level === 'warning') banner(r);
    else if (r.product || r.positives.length) banner(r, true);
  }

  function blockPage(r) {
    const odd = notConforming(r), e = r.education;
    const o = document.createElement('div');
    o.className = 'fs-overlay';
    o.setAttribute('role', 'alertdialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 'fs-h'); o.setAttribute('aria-describedby', 'fs-d');
    o.innerHTML = `<div class="fs-top"><span class="fs-brand">${svg('shieldCheck')} FarmaScudo</span><span class="fs-site"><span class="fs-dot"></span>Sito bloccato: <b>${esc(host)}</b></span></div>
    <div class="fs-box">
      <section class="fs-hero">
        <div class="fs-shield">${svg('shieldX')}</div>
        <span class="fs-pill">Ti abbiamo protetto</span>
        <h1 id="fs-h" tabindex="-1">${odd ? 'Questo prodotto non è quello che promette' : 'Questo sito vende farmaci in modo illegale'}</h1>
        <p class="fs-lead" id="fs-d">${odd ? 'Il prodotto in vendita qui non corrisponde a come viene presentato. Prima di comprarlo o di prenderlo, chiedi al farmacista.'
          : 'Abbiamo fermato la pagina prima che potessi comprare. I farmaci venduti qui possono essere falsi, avere la dose sbagliata o contenere sostanze pericolose.'}</p>
        <div class="fs-actions"><button class="fs-btn fs-primary" id="fs-back">${svg('arrowLeft')} Torna indietro</button><button class="fs-btn" id="fs-listen">${svg('volume')} Ascolta</button></div>
      </section>
      <section class="fs-section" aria-labelledby="fs-why"><h2 id="fs-why">${svg('alert')} Perché l'abbiamo bloccato</h2>
        <ul class="fs-reasons">${reasonsOf(r).slice(0, 4).map(x => `<li>${svg('x')}<span>${esc(x)}</span></li>`).join('')}</ul></section>
      ${r.product ? `<section class="fs-section"><h2>${svg('pill')} Il prodotto</h2>${productHtml(r.product)}</section>` : ''}
      ${e ? `<section class="fs-section"><h2>${svg('info')} Cosa rischi</h2><p style="margin:0 0 8px;font-weight:700">${esc(e.title)}</p>
        <ul class="fs-risks">${e.risks.slice(0, 3).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        ${e.fact ? `<p class="fs-fact"><b>${esc(e.fact.n)}</b><span>${esc(e.fact.t)}</span></p>` : ''}
        ${e.source ? `<span class="fs-src">Fonte: <a href="${esc(e.source.url)}" target="_blank" rel="noopener">${esc(e.source.label)}</a></span>` : ''}</section>` : ''}
      <section class="fs-section fs-safe"><h2>${svg('shieldCheck')} Cosa fare invece</h2>
        <ol class="fs-steps">${safeSteps(e).map(s => `<li><b>${esc(s.t)}</b>${esc(s.d || '')}</li>`).join('')}</ol></section>
      <div class="fs-unlock" id="fs-unlock-box">${!hasExt ? '' : unlockMode === 'self' ? '<button class="fs-link" id="fs-unlock">Ho capito i rischi: mostra comunque la pagina</button>'
        : '<p class="fs-note">Questo sito può essere consentito solo da chi amministra la protezione.</p>'}</div>
    </div>`;
    document.documentElement.appendChild(o);
    document.body.style.overflow = 'hidden';
    document.querySelectorAll('video, audio').forEach(v => v.pause());
    o.querySelector('#fs-h').focus();
    o.querySelector('#fs-back').onclick = () => (history.length > 1 ? history.back() : location.replace('about:blank'));
    o.querySelector('#fs-listen').onclick = ev => {
      const btn = ev.currentTarget;
      fsSay([o.querySelector('h1').textContent, o.querySelector('.fs-lead').textContent, 'Perché l\'abbiamo bloccato', ...[...o.querySelectorAll('.fs-reasons li')].map(l => l.textContent)].join('. '),
        () => { btn.textContent = 'Lettura non disponibile su questo computer'; });
    };
    o.querySelector('#fs-unlock')?.addEventListener('click', () => {
      o.querySelector('#fs-unlock-box').innerHTML = `<label class="fs-confirm"><input type="checkbox" id="fs-ok"> Ho letto i rischi e non comprerò farmaci da questo sito</label><button class="fs-btn" id="fs-show">Mostra la pagina</button>`;
      o.querySelector('#fs-ok').focus();
      o.querySelector('#fs-show').onclick = () => {
        if (!o.querySelector('#fs-ok').checked) return o.querySelector('#fs-ok').focus();
        chrome.runtime.sendMessage({ type: 'unlock', host }, res => { if (res?.ok) { o.remove(); document.body.style.overflow = ''; } });
      };
    });
  }

  function banner(r, ok) {
    if (ok) return okBadge(r);
    const b = document.createElement('div');
    b.className = 'fs-banner fs-banner-warn';
    b.setAttribute('role', 'status');
    b.innerHTML = `<span class="fs-banner-ic">${svg('alert')}</span><span class="fs-banner-txt"><b>Attenzione: questa pagina ha elementi sospetti</b>`
      + `<span>${esc(r.reasons.join(' · '))}. Prima di comprare, chiedi al tuo farmacista.</span></span>`
      + `<button aria-label="Chiudi l'avviso">×</button><div class="fs-banner-more">${productHtml(r.product)}${pricesHtml(r.prices)}</div>`;
    b.querySelector('button').onclick = () => b.remove();
    document.documentElement.appendChild(b);
  }

  // Esito positivo: piccolo avviso nell'angolo che sparisce da solo (resta se ci passi sopra o lo apri)
  function okBadge(r) {
    const b = document.createElement('div');
    b.className = 'fs-ok';
    b.setAttribute('role', 'status');
    b.innerHTML = `<span class="fs-ok-ic">${svg('check')}</span><span>${r.positives.length ? 'Venditore verificato' : 'Nessun problema'}</span>${r.product || r.prices ? '<button class="fs-ok-more" aria-expanded="false">Dettagli</button>' : ''}<div class="fs-ok-body" hidden>${esc(r.positives.join(' · '))}${productHtml(r.product)}${pricesHtml(r.prices)}</div>`;
    document.documentElement.appendChild(b);
    let keep = false, t;
    const hide = () => { if (!keep) { b.classList.add('fs-ok-out'); setTimeout(() => b.remove(), 400); } };
    const arm = ms => { clearTimeout(t); t = setTimeout(hide, ms); };
    b.addEventListener('mouseenter', () => clearTimeout(t));
    b.addEventListener('mouseleave', () => arm(1000));
    b.addEventListener('focusin', () => clearTimeout(t));
    b.querySelector('.fs-ok-more')?.addEventListener('click', e => { keep = true; clearTimeout(t); const body = b.querySelector('.fs-ok-body'); body.hidden = !body.hidden; e.target.setAttribute('aria-expanded', String(!body.hidden)); if (body.hidden) { keep = false; arm(1000); } });
    arm(1500);
  }

  async function run() {
    const hadCards = inFrame ? false : await scanCards();
    if (!hadCards) await scanPage();
  }
  if (hasExt) chrome.runtime.onMessage.addListener(m => { if (m.type === 'rescan') { pageChecked = false; run(); } });
  adblock();
  run().then(() => {
    // Pagine dinamiche (social, video, chat, scorrimento infinito): ricontrolla i nuovi contenuti.
    let t;
    new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { if (inFrame) { if (frameScans++ < 3) { pageChecked = false; scanPage(); } } else scanCards(); }, 900); }).observe(document.body, { childList: true, subtree: true });
  });
})();

/* Lettura ad alta voce: voce del browser se disponibile, altrimenti voce del sistema (servizio di sistema). */
function fsSay(text, onFail) {
  const go = voices => {
    if (voices.length) {
      speechSynthesis.cancel();
      const it = voices.find(v => /^it/i.test(v.lang));
      (String(text).match(/[^.!?;\n]+[.!?;\n]*/g) || [text]).forEach(p => { const u = new SpeechSynthesisUtterance(p.trim()); u.lang = 'it-IT'; if (it) u.voice = it; speechSynthesis.speak(u); });
      return;
    }
    chrome.runtime.sendMessage({ type: 'speak', text }, r => { if (!r || !r.ok) onFail && onFail(); });
  };
  if (!('speechSynthesis' in window)) return go([]);
  const v = speechSynthesis.getVoices();
  if (v.length) return go(v);
  let done = false;
  const fin = () => { if (!done) { done = true; go(speechSynthesis.getVoices()); } };
  speechSynthesis.addEventListener('voiceschanged', fin, { once: true });
  setTimeout(fin, 900);
}
