/* FarmaScudo – app (PWA installabile su Windows, macOS, Linux, Android, iOS).
 * Funzionamento reale: configurazione del centro di controllo, collegamento dei dispositivi con QR/codice,
 * stato effettivo di estensione e servizio di sistema, eventi reali, notifiche. Nessun contenuto simulato. */
(() => {
  'use strict';
  const F = window.FarmaScudo, EDU = window.FarmaScudoEdu, PR = window.FarmaScudoPrices, PRD = window.FarmaScudoProducts, SH = window.FS_SHOTS;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = n => n.toLocaleString('it-IT');
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  const sleep = ms => new Promise(r => setTimeout(r, reduced() ? Math.min(ms, 60) : ms));
  const uid = () => Math.random().toString(36).slice(2, 9);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('fs3.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('fs3.' + k, JSON.stringify(v)); } catch { /* storage non disponibile */ } },
  };

  /* ------------------------------------------------------------------ icone */
  const P = {
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    shieldCheck: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    shieldX: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m14.5 9.5-5 5M9.5 9.5l5 5"/>',
    home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    video: '<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4z"/>',
    megaphone: '<path d="m3 11 15-6v14L3 13z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M8 10h.01M16 10h.01M12 10h.01M8 14h.01M16 14h.01M12 14h.01"/>',
    devices: '<rect x="2" y="4" width="14" height="10" rx="2"/><path d="M6 18h6"/><rect x="17" y="8" width="5" height="12" rx="1.5"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    grad: '<path d="m22 10-10-5-10 5 10 5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    alert: '<path d="m10.3 3.9-8.2 14A2 2 0 0 0 3.8 21h16.4a2 2 0 0 0 1.7-3.1l-8.2-14a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
    pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7z"/><path d="m8.5 8.5 7 7"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
    call: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    laptop: '<rect x="4" y="4" width="16" height="11" rx="2"/><path d="M2 19h20"/>',
    terminal: '<rect x="2" y="3" width="20" height="18" rx="2"/><path d="m6 9 4 3-4 3M12 15h6"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
    scale: '<path d="M12 3v18M7 21h10M3 7h18M6 7l-3 7a4 4 0 0 0 6 0zM18 7l-3 7a4 4 0 0 0 6 0z"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/>',
    arrowLeft: '<path d="m12 19-7-7 7-7M19 12H5"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    play: '<path d="m6 3 14 9-14 9z"/>',
    pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>',
    external: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    text: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    euro: '<path d="M18 7a7 7 0 1 0 0 10M4 10h10M4 14h10"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  };
  const ic = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[n] || ''}</svg>`;
  P.link = '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>';
  P.puzzle = '<path d="M19.4 14.6a2 2 0 1 0 0-3.2V7a1 1 0 0 0-1-1h-4.4a2 2 0 1 0-3.2 0H6.4a1 1 0 0 0-1 1v4.4a2 2 0 1 1 0 3.2V19a1 1 0 0 0 1 1h4.4a2 2 0 1 1 3.2 0h4.4a1 1 0 0 0 1-1z"/>';
  P.copy = '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>';
  P.trash = '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>';

  /* ------------------------------------------------------------- metadati */
  const CH = {
    facebook: { label: 'Facebook', icon: 'users', color: '#3b5bdb' }, instagram: { label: 'Instagram', icon: 'image', color: '#c2255c' },
    tiktok: { label: 'TikTok', icon: 'video', color: '#212529' }, youtube: { label: 'YouTube', icon: 'video', color: '#c92a2a' },
    telegram: { label: 'Telegram', icon: 'send', color: '#1c7ed6' }, whatsapp: { label: 'WhatsApp', icon: 'chat', color: '#2b8a3e' },
    messenger: { label: 'Messenger', icon: 'chat', color: '#5f3dc4' }, subito: { label: 'Annunci', icon: 'tag', color: '#d9480f' },
    ebay: { label: 'Marketplace', icon: 'tag', color: '#5f3dc4' }, web: { label: 'Sito web', icon: 'globe', color: '#37474f' },
    sms: { label: 'SMS', icon: 'phone', color: '#0b7285' }, email: { label: 'Email', icon: 'mail', color: '#862e9c' },
  };
  const KIND = {
    message: { label: 'Messaggi', one: 'Messaggio', icon: 'chat', hint: 'WhatsApp Web, Telegram Web, Messenger, SMS' },
    video: { label: 'Video', one: 'Video', icon: 'video', hint: 'TikTok, Reels, YouTube Shorts' },
    sponsored: { label: 'Inserzioni', one: 'Inserzione', icon: 'megaphone', hint: 'Post sponsorizzati e pubblicità' },
    post: { label: 'Post social', one: 'Post', icon: 'users', hint: 'Facebook, Instagram, Threads, X' },
    listing: { label: 'Annunci', one: 'Annuncio', icon: 'tag', hint: 'Siti di annunci e marketplace' },
    web: { label: 'Siti web', one: 'Sito', icon: 'globe', hint: 'Negozi e farmacie online' },
    email: { label: 'Email', one: 'Email', icon: 'mail', hint: 'Posta' },
  };
  const KIND_ORDER = ['web', 'sponsored', 'message', 'video', 'listing', 'post', 'email'];
  const OS = {
    windows: { label: 'Windows', icon: 'monitor' }, mac: { label: 'macOS', icon: 'laptop' }, linux: { label: 'Linux', icon: 'terminal' },
    android: { label: 'Android', icon: 'phone' }, iphone: { label: 'iPhone / iPad', icon: 'phone' },
  };
  const DEVTYPE = { app: 'App', agent: 'Servizio di sistema', extension: 'Estensione' };
  const LV = {
    danger: { label: 'Bloccato', badge: 'b-danger', icon: 'shieldX', color: 'var(--danger)' },
    warning: { label: 'Sospetto', badge: 'b-warning', icon: 'alert', color: 'var(--warn)' },
    safe: { label: 'Sicuro', badge: 'b-safe', icon: 'shieldCheck', color: 'var(--safe)' },
  };
  const AGES = {
    child: { label: 'Bambino/a (fino a 13 anni)', short: 'Bambino/a', policy: 'strict', unlock: 'admin', notifyDanger: true, notifyWarning: true, simple: true, share: true },
    teen: { label: 'Ragazzo/a (14–17 anni)', short: 'Ragazzo/a', policy: 'strict', unlock: 'admin', notifyDanger: true, notifyWarning: false, simple: false, share: false },
    adult: { label: 'Adulto', short: 'Adulto', policy: 'standard', unlock: 'self', notifyDanger: false, notifyWarning: false, simple: false, share: false },
    senior: { label: 'Over 65', short: 'Over 65', policy: 'standard', unlock: 'admin', notifyDanger: true, notifyWarning: false, simple: true, share: true },
  };
  const ROLES = { admin: 'Amministratore', guardian: 'Riceve gli avvisi', member: 'Persona protetta' };
  const UNLOCK = { self: 'Da sola, dopo aver letto i rischi', admin: 'Solo chi amministra (aggiungendo il sito ai consentiti)', never: 'Mai' };
  const MODES = {
    personal: { label: 'Solo per me', icon: 'user', title: 'I miei dispositivi' },
    family: { label: 'Famiglia', icon: 'users', title: 'Famiglia' },
    org: { label: 'Organizzazione', icon: 'building', title: 'Persone e dispositivi' },
  };
  const COLORS = ['#14857b', '#c2255c', '#5f3dc4', '#d9480f', '#1c7ed6', '#2b8a3e', '#862e9c', '#0b7285'];
  const AGENT = 'http://127.0.0.1:7878';

  function member(name, age, role = 'member') {
    const a = AGES[age] || AGES.adult;
    return { id: uid(), name, age, role, color: COLORS[Math.floor(Math.random() * COLORS.length)], policy: a.policy, unlock: a.unlock,
      notifyDanger: a.notifyDanger, notifyWarning: a.notifyWarning, simple: a.simple, share: a.share, contacts: { app: true }, phone: '' };
  }
  function detectOS() {
    const ua = navigator.userAgent;
    return /android/i.test(ua) ? 'android' : /iphone|ipad|ipod/i.test(ua) || (/mac/i.test(ua) && navigator.maxTouchPoints > 1) ? 'iphone' : /mac/i.test(ua) ? 'mac' : /win/i.test(ua) ? 'windows' : 'linux';
  }
  const mobile = () => ['android', 'iphone'].includes(detectOS());
  const deviceName = () => ({ android: 'Telefono Android', iphone: 'iPhone / iPad', mac: 'Mac', windows: 'PC Windows', linux: 'Computer Linux' })[detectOS()];

  /* ------------------------------------------------------------------ stato */
  /** App Android (guscio nativo): voce, notifiche, protezione VPN del telefono, condivisione. */
  const NATIVE = window.FSAndroid || null;
  const routeOf = () => (location.hash.slice(1).split('?')[0] || (NATIVE ? 'scan' : 'home'));
  const st = {
    route: routeOf(),
    dev: store.get('device', null),            // questo dispositivo collegato al centro: { id, token, member }
    group: null, policy: null, role: 'member', devices: [],
    hub: { ok: false, setup: false, lan: [], root: '' },
    agent: null, ext: null,                    // stato reale di servizio di sistema ed estensione su questo computer
    feed: [], filter: 'all',
    settings: store.get('settings', { fs: 17, contrast: false, theme: 'auto', motion: 'auto', simple: false, speak: false }),
    adv: store.get('adv', { channels: Object.fromEntries(KIND_ORDER.map(k => [k, true])), allow: '', block: '', custom: false, block_t: 60, warn_t: 25 }),
  };
  let seq = 0;
  const reduced = () => st.settings.motion === 'reduce' || (st.settings.motion === 'auto' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const G = () => st.group;
  const meId = () => st.policy?.member || st.dev?.member;
  // «di Maria» / «tuo»: evita «di Tu» quando la persona è chi sta usando l'app
  const ofWhom = (m, mine = 'tuo') => m?.id === meId() ? mine : 'di ' + esc(m?.name || 'questa persona');
  const me = () => G()?.members.find(m => m.id === meId()) || (st.policy ? { id: st.policy.member, name: st.policy.name || 'Tu', age: st.policy.age || 'adult', role: st.role, ...st.policy } : { name: 'Tu', age: 'adult', role: 'admin', policy: 'standard', unlock: 'self' });
  const memberOf = id => G()?.members.find(m => m.id === id);
  const devOf = id => st.devices.find(d => d.id === id);
  const canAdmin = () => st.role === 'admin';
  const canWatch = () => ['admin', 'guardian'].includes(st.role);
  const managed = () => G() && G().mode !== 'personal';

  function applyCustom() { F.addToBlocklist(st.adv.block.split(/[\s,]+/).filter(Boolean)); }
  function analyzeFor(ad, m) {
    const opts = { policy: m?.policy || 'standard' };
    if (st.adv.custom) opts.thresholds = { block: st.adv.block_t, warn: st.adv.warn_t };
    const host = F.hostOf(ad.url || '');
    const allow = [...st.adv.allow.split(/[\s,]+/), ...(G()?.allow || st.policy?.allow || [])].filter(Boolean);
    const r = F.analyze(ad, opts);
    if (host && allow.some(a => host === a || host.endsWith('.' + a))) {
      const byGroup = (G()?.allow || st.policy?.allow || []).some(a => host === a || host.endsWith('.' + a));
      r.level = 'safe'; r.action = 'allow'; r.verdict = byGroup ? 'Sito consentito da chi amministra' : 'Sito consentito da te';
    }
    return r;
  }

  /** Aggiunge un contenuto analizzato al registro (controllo manuale o evento reale da un dispositivo). */
  function addItem(ad, r, opts = {}) {
    const item = { id: ++seq, ad, r, member: opts.member || meId(), time: opts.time || new Date(), device: opts.device || st.dev?.id, remote: !!opts.remote, fresh: !!opts.fresh };
    st.feed.unshift(item);
    st.feed = st.feed.slice(0, 300);
    return item;
  }
  function checkManual(ad) {
    const r = analyzeFor(ad, me());
    const item = addItem(ad, r);
    // Il controllo fatto a mano entra nel registro del gruppo (con le regole di privacy della persona)
    if (st.dev && r.pharma) hubFetch('/api/events', { method: 'POST', body: JSON.stringify({ ad: { title: ad.title, text: ad.text, url: ad.url, channel: ad.channel, kind: r.kind, source: 'Controllo manuale · ' + (ad.source || '') },
      result: { level: r.level, score: r.score, kind: r.kind, verdict: r.verdict, reasons: r.signals.slice(0, 5).map(s => s.label), product: r.inspection?.summary || '' } }) }).then(j => { if (j?.id) item.evId = j.id; }).catch(() => {});
    return item;
  }
  function itemFromEvent(e) {
    if (st.feed.some(f => f.evId === e.id)) return null;
    // Il proprio controllo manuale rimandato dal centro: c'è già nel registro
    if (e.deviceId === st.dev?.id && /^Controllo manuale/.test(e.ad?.source || '')) {
      const mine = st.feed.find(f => !f.remote && !f.evId && (f.ad.text || '') === (e.ad.text || '') && (f.ad.url || '') === (e.ad.url || ''));
      if (mine) { mine.evId = e.id; return null; }
    }
    let item;
    if (e.ad.text || e.ad.url) {
      const r = analyzeFor({ ...e.ad }, memberOf(e.member));
      // L'esito del dispositivo che ha visto il contenuto prevale (le regole di quella persona, il testo completo)
      if (e.result?.level) Object.assign(r, { level: e.result.level, score: e.result.score ?? r.score, verdict: e.result.verdict || r.verdict, action: e.result.level === 'danger' ? 'block' : e.result.level === 'warning' ? 'warn' : 'allow' });
      item = addItem(e.ad, r, { member: e.member, device: e.deviceId, time: new Date(e.time), remote: true });
      if (!e.ad.text) item.r.signals = (e.result.reasons || []).map(l => ({ id: 'remote', label: l, detail: '', w: 0, source: { label: 'FarmaScudo', url: '#' } }));
    } else {
      const x = e.result || {};
      const r = { level: x.level || 'safe', score: x.score || 0, kind: x.kind || '', kindLabel: F.KINDS[x.kind] || '', verdict: x.verdict || '', pharma: true, host: '', drugs: [], piva: [], positives: [], inspection: null,
        productSummary: x.product, signals: (x.reasons || []).map(l => ({ id: 'remote', label: l, detail: 'Rilevato da FarmaScudo sul dispositivo.', w: 0, source: { label: 'FarmaScudo', url: '#' } })) };
      item = addItem({ ...e.ad, title: e.ad.title || (KIND[r.kind]?.one || 'Contenuto') }, r, { member: e.member, device: e.deviceId, time: new Date(e.time), remote: true });
    }
    item.evId = e.id;
    return item;
  }

  // Privacy: chi amministra vede il contenuto solo se la persona lo condivide (default: no per adulti e ragazzi).
  const canSee = item => !item.remote || item.member === meId() || item.ad.text;
  const titleOf = item => canSee(item) && item.ad.title ? item.ad.title : item.ad.url ? F.hostOf(item.ad.url) : `${KIND[item.r.kind]?.one || 'Contenuto'} con offerta di farmaci (dettagli privati)`;

  /* ------------------------------------------------------------- helpers UI */
  const hhmm = d => d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const ago = d => { const m = Math.round((Date.now() - d) / 60000); return m < 1 ? 'adesso' : m < 60 ? `${m} min fa` : m < 1440 ? `${Math.round(m / 60)} h fa` : new Date(d).toLocaleDateString('it-IT'); };
  const devLabel = id => devOf(id)?.name || (id === st.dev?.id ? 'Questo dispositivo' : 'Dispositivo');
  const devIcon = id => OS[devOf(id)?.os]?.icon || 'devices';
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const sw = (on, attrs, label) => `<button class="toggle ${on ? 'on' : ''}" role="switch" aria-checked="${on}" ${attrs} aria-label="${esc(label)}"><span class="sr-only">${on ? 'Attivo' : 'Disattivo'}</span></button>`;
  const avatar = (m, cls = 'avatar') => `<span class="${cls}" style="background:${m.color || '#14857b'}" aria-hidden="true">${esc((m.name || '?')[0])}</span>`;

  function thumb(item) {
    const c = CH[item.ad.channel] || CH.web;
    const k = KIND[item.r.kind] || KIND.web;
    return `<span class="thumb t-${item.r.pharma ? item.r.level : 'none'}" aria-hidden="true">${ic(k.icon)}<span class="src" style="color:${c.color}">${ic(c.icon)}</span></span>`;
  }
  function gauge(score, level) {
    const len = Math.PI * 70, col = LV[level].color;
    return `<div class="gauge" role="img" aria-label="Rischio ${score} su 100"><svg viewBox="0 0 168 100" aria-hidden="true"><path d="M14 90a70 70 0 0 1 140 0" stroke="var(--bg-2)" stroke-width="14" fill="none" stroke-linecap="round"/>
      <path d="M14 90a70 70 0 0 1 140 0" stroke="${col}" stroke-width="14" fill="none" stroke-linecap="round" stroke-dasharray="${len}" stroke-dashoffset="${len * (1 - score / 100)}" style="transition:stroke-dashoffset 1s"/></svg>
      <div class="val" style="color:${col}">${score}<small>rischio su 100</small></div></div>`;
  }

  /* ------------------------------------------------- librerie locali (con riserva su CDN) */
  function loadScript(local, cdn) {
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = local;
      s.onload = () => res('local');
      s.onerror = () => { s.remove(); const c = document.createElement('script'); c.src = cdn; c.onload = () => res('cdn'); c.onerror = rej; document.head.appendChild(c); };
      document.head.appendChild(s);
    });
  }
  let qrP = null;
  const loadQr = () => (qrP ||= window.qrcode ? Promise.resolve() : loadScript('vendor/qrcode.js', 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'));
  async function qrSvg(text) {
    try {
      await loadQr();
      const q = window.qrcode(0, 'M'); q.addData(text); q.make();
      const n = q.getModuleCount(), m = 4; let d = '';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + m} ${y + m}h1v1h-1z`;
      return `<svg class="qr" viewBox="0 0 ${n + m * 2} ${n + m * 2}" role="img" aria-label="Codice QR per collegare il dispositivo" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
    } catch { return `<p class="notice warn">${ic('alert')}<span>Codice QR non disponibile senza connessione: apri il link qui sotto sul telefono.</span></p>`; }
  }

  /* ---------------------------------------------------- lettura ad alta voce */
  // 1) voce del browser (voce italiana, testo diviso in frasi: Chrome interrompe le letture lunghe);
  // 2) se il browser non ha voci (Linux: Chrome/Chromium/Thorium senza --enable-speech-dispatcher)
  //    legge la voce del sistema tramite il servizio di sistema o il centro di controllo su questo computer.
  const hasTTS = 'speechSynthesis' in window;
  function browserVoices(ms = 900) {
    if (!hasTTS) return Promise.resolve([]);
    const v = speechSynthesis.getVoices();
    if (v.length) return Promise.resolve(v);
    return new Promise(res => {
      const t = setTimeout(() => res(speechSynthesis.getVoices()), ms);
      speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(t); res(speechSynthesis.getVoices()); }, { once: true });
    });
  }
  const sentences = text => (String(text).match(/[^.!?;\n]+[.!?;\n]*/g) || [String(text)]).map(x => x.trim()).filter(Boolean)
    .reduce((a, x) => { if (a.length && (a[a.length - 1] + ' ' + x).length < 200) a[a.length - 1] += ' ' + x; else a.push(x); return a; }, []);
  async function systemVoice(text, stop = false) {
    const targets = [...(st.agent ? [AGENT + '/speak'] : []), ...(/^(localhost|127\.)/.test(location.hostname) ? ['/api/speak'] : [])];
    if (stop) { targets.forEach(u => fetch(u + '/stop', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {})); return true; }
    for (const u of targets) {
      try {
        const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, rate: st.settings.simple ? .92 : 1 }), signal: AbortSignal.timeout(4000) });
        if ((await r.json()).ok) return true;
      } catch { /* prova il successivo */ }
    }
    return false;
  }
  let speakMode = null, speakTimer = null, speakGen = 0;
  function speakState(btn, on) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.dataset.label || btn.innerHTML; btn.innerHTML = `${ic('x')} Ferma`; btn.classList.add('speaking'); }
    else if (btn.dataset.label) { btn.innerHTML = btn.dataset.label; btn.classList.remove('speaking'); }
  }
  function stopSpeak() {
    clearTimeout(speakTimer); speakGen++;
    if (hasTTS && !NATIVE) speechSynthesis.cancel();
    if (speakMode === 'native') NATIVE.stopSpeak();
    if (speakMode === 'sys' || speakMode === 'wait') systemVoice('', true);
    speakMode = null;
    $$('.speaking').forEach(b => speakState(b, false));
  }
  async function speak(text, btn = null) {
    stopSpeak();
    if (!String(text || '').trim()) return;
    speakState(btn, true);
    const gen = speakGen;
    if (NATIVE) { speakMode = 'native'; NATIVE.speak(String(text), st.settings.simple ? .92 : 1); window.FSNative.onSpeakEnd = why => { speakMode = null; speakState(btn, false); if (why === 'unavailable') notice('La lettura ad alta voce non è disponibile: installa o attiva la sintesi vocale del telefono (Impostazioni → Accessibilità → Sintesi vocale).'); }; return; }
    speakMode = 'wait';
    const voices = await browserVoices();
    if (gen !== speakGen) return;
    if (voices.length) {
      const it = voices.find(v => /^it/i.test(v.lang) && v.localService) || voices.find(v => /^it/i.test(v.lang));
      const parts = sentences(text);
      speakMode = 'web';
      parts.forEach((p, i) => {
        const u = new SpeechSynthesisUtterance(p); u.lang = 'it-IT'; if (it) u.voice = it; u.rate = st.settings.simple ? .92 : 1;
        if (i === parts.length - 1) u.onend = u.onerror = () => { speakMode = null; speakState(btn, false); };
        speechSynthesis.speak(u);
      });
      speechSynthesis.resume();
      return;
    }
    const sysOk = await systemVoice(text);
    if (gen !== speakGen) { if (sysOk) systemVoice('', true); return; }
    speakMode = null;
    if (sysOk) { speakMode = 'sys'; speakTimer = setTimeout(() => { speakMode = null; speakState(btn, false); }, 1500 + String(text).length * 75); return; }
    speakState(btn, false);
    notice(mobile() ? 'La lettura ad alta voce non è disponibile: attiva la sintesi vocale nelle impostazioni di accessibilità del telefono.'
      : 'Il browser non ha voci per leggere. Installa la protezione (servizio di sistema) su questo computer, oppure avvia il browser con l\'opzione --enable-speech-dispatcher.');
  }
  /** Avviso visibile breve (non bloccante), letto anche dai lettori di schermo. */
  function notice(msg) {
    const el = document.createElement('div');
    el.className = 'toast info'; el.setAttribute('role', 'alert');
    el.innerHTML = `<span class="ti" aria-hidden="true">${ic('info')}</span><p class="small" style="flex:1">${esc(msg)}</p><button class="tx" aria-label="Chiudi avviso">${ic('x')}</button>`;
    el.querySelector('.tx').onclick = () => el.remove();
    $('#toasts').prepend(el);
    const drop = () => { if (el.contains(document.activeElement)) $('#main h1')?.focus(); el.remove(); };
    el.querySelector('.tx').onclick = drop;
    let tm = setTimeout(drop, 12000);
    el.onmouseenter = el.onfocusin = () => clearTimeout(tm);
    el.onmouseleave = () => { tm = setTimeout(drop, 6000); };
  }
  window.FSSpeak = { speak, stop: stopSpeak };
  const speakBtn = (text, label = 'Ascolta') => `<button class="btn sm" data-speak="${esc(text)}">${ic('volume')} ${label}</button>`;
  function announce(msg, urgent = false) { const el = $(urgent ? '#sr-alert' : '#sr-status'); el.textContent = ''; setTimeout(() => { el.textContent = msg; }, 50); }

  /* ------------------------------------------------------------ navigazione */
  const NAV = [['home', 'Scudo', 'shieldCheck'], ['scan', 'Controlla', 'scan'], ['activity', 'Attività', 'activity'],
    ['group', null, 'users'], ['learn', 'Impara', 'grad'], ['settings', 'Impostazioni', 'settings']];
  /** Vecchi indirizzi: "Prodotto" e "Fonti" sono ora dentro "Controlla" e "Impara"; il vecchio canale di messaggistica porta a "Controlla". */
  const ALIAS = { product: 'scan', sources: 'learn', whatsapp: 'scan' };
  const navLabel = l => l || (G()?.mode === 'family' ? 'Famiglia' : G()?.mode === 'org' ? 'Persone e dispositivi' : 'Dispositivi');
  const visibleNav = () => NAV.filter(([id]) => id !== 'group' || canWatch());
  const TABS = () => [['home', 'Scudo', 'shieldCheck'], ['scan', 'Controlla', 'scan'], ['activity', 'Attività', 'activity'], ...(canWatch() ? [['group', null, 'users']] : []), ['more', 'Altro', 'menu']];
  const protectionOk = () => !!(st.ext || st.agent || st.proxy || st.vpn === 'on');

  function renderNav() {
    const blocked = st.feed.filter(f => f.r.level === 'danger').length;
    $('#side').innerHTML = `
      <div class="logo"><div class="logo-mark" aria-hidden="true">${ic('shieldCheck')}</div><div><b>FarmaScudo</b><span>Farmaci sicuri online</span></div></div>
      <nav aria-label="Sezioni" class="stack" style="gap:4px">
      ${visibleNav().map(([id, l, i]) => `<button class="nav-item ${st.route === id ? 'active' : ''}" data-go="${id}" ${st.route === id ? 'aria-current="page"' : ''}>${ic(i)} ${navLabel(l)}
        ${id === 'activity' && blocked ? `<span class="badge b-danger"><span class="sr-only">contenuti bloccati:</span> ${blocked}</span>` : ''}</button>`).join('')}
      </nav>
      <div class="side-foot stack">
        <div class="row"><span class="dot ${protectionOk() ? 'pulse' : ''}" style="color:${protectionOk() ? 'var(--safe)' : 'var(--warn)'}" aria-hidden="true"></span><b class="small">${protectionOk() ? 'Protezione attiva' : 'Protezione da completare'}</b></div>
        <span class="tiny">${[st.ext ? 'browser' : '', st.agent ? 'sistema' : '', st.hub.ok && st.dev ? 'centro di controllo' : ''].filter(Boolean).join(' · ') || 'solo controlli manuali'}</span>
      </div>`;
    const tabs = TABS();
    $('#tabbar').style.gridTemplateColumns = `repeat(${tabs.length}, 1fr)`;
    $('#tabbar').innerHTML = tabs.map(([id, l, i]) => {
      const on = st.route === id || (id === 'more' && ['learn', 'settings', 'more'].includes(st.route));
      return `<button class="${on ? 'active' : ''}" data-go="${id}" ${on ? 'aria-current="page"' : ''}>${ic(i)}<span>${navLabel(l).split(' ')[0]}</span></button>`;
    }).join('');
  }
  function go(r, focus = true) {
    if ($('#layer').innerHTML && !$('.onb')) layer('');
    st.route = ALIAS[r] || r;
    r = st.route;
    if (routeOf() !== r) history.replaceState(null, '', '#' + r);
    render(); window.scrollTo({ top: 0 });
    if (focus) $('#main h1')?.focus();
  }
  const topbar = (title, sub, extra = '') => `<div class="topbar"><div><p class="hello">${sub}</p><h1 tabindex="-1">${title}</h1></div><div class="row wrap">${extra}</div></div>`;

  /* ---------------------------------------------------------------- viste */
  const V = {};
  const REGION = {};

  V.home = () => {
    const m = me();
    const ok = protectionOk();
    const canDo = NATIVE || !mobile() || st.hub.proxy;
    return `${topbar(`Ciao${m.name && m.name !== 'Tu' ? ' ' + esc(m.name) : ''}!`, new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }))}
    <section class="hero ${ok || !canDo ? '' : 'todo'}" aria-labelledby="hero-t">
      <div class="shield-wrap" aria-hidden="true"><span class="ring"></span><span class="ring"></span><span class="ring"></span><div class="core">${ic(ok ? 'shieldCheck' : 'shield')}</div></div>
      <div>
        <h2 id="hero-t" class="hero-t">${ok ? 'Sei protetto' : canDo ? 'Completa la protezione' : 'Controlla prima di comprare'}</h2>
        <p>${ok ? 'FarmaScudo blocca siti, inserzioni, messaggi e video che vendono farmaci in modo illegale e ti spiega perché.'
          : mobile() ? 'Da questo telefono puoi controllare screenshot, foto e video, anche con «Condividi → FarmaScudo» da qualsiasi app.'
            : 'Installa la protezione per bloccare davvero i siti pericolosi: basta un clic.'}</p>
        <div class="row wrap" style="margin-top:18px">
          ${!ok && !mobile() ? `<button class="btn light big" data-act="install">${ic('download')} Installa la protezione</button>` : ''}
          <button class="btn ${ok || mobile() ? 'light big' : 'ghost light-ghost'}" data-go="scan">${ic('scan')} Controlla qualcosa</button>
        </div>
      </div>
    </section>
    <div class="grid g-3" style="margin-top:18px" data-region="layers">${REGION.layers()}</div>
    <div class="grid g-home" style="margin-top:18px">
      <section class="card" aria-labelledby="live-t">
        <div class="row between wrap" style="margin-bottom:12px"><h2 id="live-t">Ultimi controlli</h2><button class="btn ghost sm" data-go="activity">Vedi tutto →</button></div>
        <div class="feed" data-region="homefeed">${REGION.homefeed()}</div>
      </section>
      <section class="card" aria-labelledby="sum-t"><h2 id="sum-t" style="margin-bottom:8px">Riepilogo</h2><ul class="stat-list" data-region="stats">${REGION.stats()}</ul></section>
    </div>`;
  };

  REGION.layers = () => {
    const L = [
      NATIVE ? ['shield', 'Protezione del telefono', st.vpn === 'on' ? 'Attiva: blocca i siti pericolosi in tutte le app, anche fuori casa' : 'Da attivare con un tocco', st.vpn === 'on' ? 'ok' : 'todo']
      : mobile() ? ['puzzle', 'Protezione del browser', st.proxy ? 'Attiva sulla rete di casa, in tutti i browser e le app' : st.hub.proxy ? 'Da attivare: un\'impostazione del Wi‑Fi' : 'Non disponibile: avvia il centro per la rete locale', st.proxy ? 'ok' : st.hub.proxy ? 'todo' : 'na']
        : ['puzzle', 'Estensione del browser', st.ext ? `Attiva · versione ${esc(st.ext)}` : 'Non rilevata in questo browser. Se l\'hai appena installata, ricarica la pagina.', st.ext ? 'ok' : 'todo'],
      mobile() ? ['scan', 'Controllo di screenshot, foto e video', NATIVE ? 'Da qualsiasi app: Condividi → FarmaScudo' : 'Nella sezione Controlla: le immagini vengono lette sul telefono', 'ok']
        : ['terminal', 'Servizio di sistema', st.agent ? `Attivo · ${st.agent.ocr ? 'legge gli screenshot' : 'avvisi e notifiche'}` : 'Non installato', st.agent ? 'ok' : 'todo'],
      ['link', 'Centro di controllo', st.dev && st.hub.ok ? `${MODES[G()?.mode || 'personal']?.label || ''} · ${plural(st.devices.length || 1, 'dispositivo', 'dispositivi')}` : st.dev ? 'Non raggiungibile in questo momento' : 'Non collegato', st.dev && st.hub.ok ? 'ok' : st.dev ? 'todo' : 'na'],
    ];
    return L.map(([i, t, d, s]) => `<div class="card layer-card ${s}"><span class="lc-ic" aria-hidden="true">${ic(i)}</span><div><b>${t}</b><p class="small muted">${d}</p></div>
      ${s === 'ok' ? `<span class="badge b-safe">${ic('check')} Attivo</span>` : i === 'shield' && s === 'todo' ? `<button class="btn sm primary" data-act="vpn">${ic('shieldCheck')} Proteggi</button>` : s === 'todo' && i !== 'link' ? `<button class="btn sm" data-act="install">${ic('download')} Attiva</button>` : `<span class="badge ${s === 'todo' ? 'b-warning' : 'b-info'}">${s === 'todo' ? 'Da controllare' : 'Non disponibile'}</span>`}</div>`).join('');
  };
  REGION.stats = () => {
    const devScanned = st.devices.reduce((a, d) => a + (d.stats?.scanned || 0), 0);
    const n = lv => st.feed.filter(f => f.r.level === lv).length;
    const misleading = st.feed.filter(f => f.r.inspection?.issues.length).length;
    return [['Contenuti controllati', Math.max(devScanned, st.feed.length) + (st.agent?.stats?.scanned || 0), 'eye', 'var(--info)', 'var(--info-soft)', 'all'],
      ['Offerte illegali bloccate', n('danger'), 'shieldX', 'var(--danger)', 'var(--danger-soft)', 'danger'],
      ['Contenuti sospetti', n('warning'), 'alert', 'var(--warn)', 'var(--warn-soft)', 'warning'],
      ['Prodotti non conformi', misleading, 'pill', 'var(--brand)', 'var(--brand-soft)', '']]
      .map(([l, v, i, c, bg]) => `<li><span class="ic" style="color:${c};background:${bg}" aria-hidden="true">${ic(i)}</span><span>${l}</span><b>${nf(v)}</b></li>`).join('');
  };
  REGION.homefeed = () => {
    const list = st.feed.filter(f => f.r.pharma).slice(0, 5);
    return list.map(feedItem).join('') || `<div class="empty">${ic('shieldCheck', 'i big-ic')}<p style="margin-top:10px"><b>Ancora nessuna offerta di farmaci.</b><br><span class="small">Qui compariranno siti, inserzioni, messaggi e video controllati su ${managed() ? 'tutti i dispositivi del gruppo' : 'questo dispositivo'}.</span></p></div>`;
  };

  function feedItem(f) {
    const L = LV[f.r.level];
    const m = memberOf(f.member);
    const pi = f.r.inspection;
    return `<button class="feed-item ${f.r.pharma ? f.r.level : ''} ${f.fresh ? 'new' : ''}" data-open="${f.id}">
      ${thumb(f)}
      <span class="fi-body"><span class="t">${esc(titleOf(f))}</span>
        <span class="meta">${KIND[f.r.kind] && KIND[f.r.kind].one !== titleOf(f) ? `<span class="kindtag">${KIND[f.r.kind].one}</span>` : ''}${pi?.issues.length || (f.r.productSummary?.includes(':') && !/descritto correttamente/i.test(f.r.productSummary)) ? `<span class="badge b-warning">${ic('pill')} Prodotto non conforme</span>` : pi?.products.length ? `<span class="badge b-info">${esc(pi.actualLabel)}</span>` : ''}${managed() && m ? `<span>· ${esc(m.name)}</span>` : ''}<span>· ${ic(devIcon(f.device))} ${esc(devLabel(f.device))}</span><span>· ${ago(f.time)}</span></span></span>
      <span class="badge ${f.r.pharma ? L.badge : 'b-info'}">${ic(f.r.pharma ? L.icon : 'check')} ${f.r.pharma ? L.label : 'Nessun farmaco'}${f.r.pharma && !st.settings.simple && f.r.score ? ' · ' + f.r.score : ''}</span>
    </button>`;
  }

  V.activity = () => `${topbar('Attività', canWatch() && managed() ? 'Tutto quello che FarmaScudo ha controllato sui dispositivi del gruppo' : 'Tutto quello che FarmaScudo ha controllato')}
      <div class="row wrap" style="margin-bottom:16px" role="group" aria-label="Filtri">
        ${[['all', 'Tutto'], ['danger', 'Bloccati'], ['warning', 'Sospetti'], ['safe', 'Sicuri']].map(([k, l]) => `<button class="chip ${st.filter === k ? 'on' : ''}" data-filter="${k}" aria-pressed="${st.filter === k}">${l}</button>`).join('')}
        <span class="vsep" aria-hidden="true"></span>
        ${KIND_ORDER.map(k => `<button class="chip ${st.filter === 'k:' + k ? 'on' : ''}" data-filter="k:${k}" aria-pressed="${st.filter === 'k:' + k}">${ic(KIND[k].icon)} ${KIND[k].label}</button>`).join('')}
        ${managed() && canWatch() ? `<span class="vsep" aria-hidden="true"></span>${G().members.map(m => `<button class="chip ${st.filter === 'm:' + m.id ? 'on' : ''}" data-filter="m:${m.id}" aria-pressed="${st.filter === 'm:' + m.id}">${esc(m.name)}</button>`).join('')}` : ''}
      </div>
      <div class="feed" data-region="feed">${REGION.feed()}</div>`;
  REGION.feed = () => {
    const f = st.filter;
    const list = st.feed.filter(x => f === 'all' || (f.startsWith('k:') ? x.r.kind === f.slice(2) : f.startsWith('m:') ? x.member === f.slice(2) : x.r.level === f));
    return list.map(feedItem).join('') || `<p class="empty">Ancora niente da mostrare.<br><span class="small">Naviga con l'estensione attiva o controlla un contenuto a mano.</span></p>`;
  };

  /* ------------------------------------------------------- scansione manuale */
  const examples = (inner) => `<details class="examples"><summary class="small">Non hai niente a portata di mano? Prova con un esempio</summary>${inner}</details>`;
  const WHERE = [['auto', 'Non so'], ['message:whatsapp', 'In una chat (WhatsApp, Telegram…)'], ['message:sms', 'In un SMS'], ['video:tiktok', 'In un video (TikTok, Reels, YouTube)'], ['sponsored:instagram', 'In un\'inserzione sponsorizzata'], ['post:facebook', 'In un post sui social'], ['listing:subito', 'Su un sito di annunci'], ['web:web', 'Su un sito web'], ['email:email', 'In una email']];
  V.scan = () => `${topbar('Controlla', 'Messaggio, inserzione, video, sito o confezione: scopri se è sicuro comprarlo e cos\'è davvero il prodotto')}
    <section class="card check-in" aria-labelledby="in-t">
      <h2 id="in-t" class="sr-only">Cosa vuoi controllare</h2>
      <div class="check-grid">
        <label class="drop" for="ck-file" id="drop">${ic('upload', 'i big-ic')}<b>Carica uno screenshot, una foto o un video</b>
          <span class="small muted">${mobile() || NATIVE ? 'Oppure usa «Condividi → FarmaScudo» da qualsiasi app' : 'Oppure trascinalo qui o incollalo con Ctrl+V'}</span></label>
        <input id="ck-file" class="sr-only" type="file" accept="image/*,video/*">
        <div class="stack" style="gap:10px">
          <div><label class="lbl" for="ck-text">Oppure scrivi un testo, un link o il nome del prodotto</label>
            <textarea id="ck-text" rows="3" placeholder="Es. «Vendo Ozempic senza ricetta…», un indirizzo web, oppure «melatonina 5 mg»"></textarea></div>
          <div id="ck-sugg" class="row wrap" aria-live="polite"></div>
          <div class="row wrap between" style="gap:12px">
            <div class="ck-where"><label class="small" for="ck-kind">Dove l'hai visto?</label>
              <select id="ck-kind">${WHERE.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
            <button class="btn primary big" data-act="analyze">${ic('shieldCheck')} Controlla</button>
          </div>
        </div>
      </div>
      ${examples(`<div class="samples">${SH.SHOTS.map(x => `<button class="sample" data-shot="${x.id}"><canvas data-thumb="${x.id}" width="120" height="160" aria-hidden="true"></canvas><span>${x.label}</span></button>`).join('')}
        ${SH.PRODUCTS.map(x => `<button class="sample" data-prod="${x.id}"><canvas data-pthumb="${x.id}" width="120" height="167" aria-hidden="true"></canvas><span>${x.label}</span></button>`).join('')}
        ${SH.VIDEOS.map(v => `<button class="sample" data-vid="${v.id}"><canvas data-vthumb="${v.id}" width="120" height="160" aria-hidden="true"></canvas><span>${v.label}</span></button>`).join('')}</div>
        <div class="row wrap" style="margin-top:10px">${['msg-xanax', 'tt-ozempic', 'ad-hcq', 'web-tachipirina'].map(id => { const a = FS_SAMPLE(id); return `<button class="chip" data-sample="${id}">${ic('text')} ${esc(a.title.slice(0, 28))}${a.title.length > 28 ? '…' : ''}</button>`; }).join('')}</div>`)}
      <p class="tiny" style="margin-top:8px">${ic('lock')} Testi, immagini e video vengono letti su questo dispositivo. La stessa verifica avviene in automatico su siti, inserzioni e messaggi.</p>
    </section>
    <div id="ck-out" role="region" aria-label="Risultato del controllo">${emptySplit()}</div>`;

  const PANES = { safe: ['shieldCheck', 'È sicuro comprarlo?'], prod: ['pill', 'Cos\'è davvero il prodotto?'] };
  const paneHead = (k, id) => `<h2 class="pane-t" tabindex="-1" id="${k}-${id}">${ic(PANES[k][0])} ${PANES[k][1]}</h2>`;
  function emptySplit() {
    return `<div class="split">
      <section class="card pane empty-pane" aria-labelledby="safe-e">${paneHead('safe', 'e')}<p class="small muted">Livello di rischio, venditore, canale di vendita e cosa fare.</p></section>
      <section class="card pane empty-pane" aria-labelledby="prod-e">${paneHead('prod', 'e')}<p class="small muted">Farmaco con ricetta, da banco o integratore; per cosa è approvato, effetti collaterali e se l'annuncio dice il vero.</p></section>
    </div>`;
  }
  /** Risultato unico: a sinistra la sicurezza dell'acquisto, a destra la scheda del prodotto. */
  function splitResult(item, compact = true) {
    return `<div class="split">
      <section class="card pane" aria-labelledby="safe-${item.id}">${paneHead('safe', item.id)}${safetyPane(item, compact)}</section>
      <section class="card pane" aria-labelledby="prod-${item.id}">${paneHead('prod', item.id)}${productPane(item)}</section>
    </div>`;
  }
  function productPane(item) {
    const r = item.r, ins = r.inspection;
    const cmp = PR.compare(item.ad, r);
    if (!ins || !ins.products.length) return `${r.productSummary ? `<p class="notice">${ic('pill')}<span>${esc(r.productSummary)}</span></p>` : `<div class="notice">${ic('info')}<div><b>Nessun farmaco o integratore riconosciuto</b><p class="small">Scrivi il nome commerciale o il principio attivo, oppure fotografa il lato della confezione con la composizione.</p></div></div>`}${cmp ? priceBlock(cmp, item) : ''}`;
    return `<div class="row wrap" style="margin-bottom:10px">${speakBtn(spokenProduct(ins), 'Ascolta la scheda')}</div>${productBlock(ins, item, true, true)}${cmp ? priceBlock(cmp, item) : ''}`;
  }
  function drawThumbs() {
    $$('canvas[data-thumb]').forEach(c => { const s = SH.SHOTS.find(x => x.id === c.dataset.thumb); c.getContext('2d').drawImage(SH.draw(s.spec, .3), 0, 0, 120, 160); });
    $$('canvas[data-pthumb]').forEach(c => { const s = SH.PRODUCTS.find(x => x.id === c.dataset.pthumb); c.getContext('2d').drawImage(SH.draw(s.spec, .3), 0, 0, 120, 167); });
    $$('canvas[data-vthumb]').forEach(c => { const v = SH.VIDEOS.find(x => x.id === c.dataset.vthumb); c.getContext('2d').drawImage(SH.videoFrame(v, 1, .3), 0, 0, 120, 213); });
  }

  /* ---------------------------------------------- OCR sul dispositivo (Tesseract) */
  let tessP = null, worker = null, ocrProgress = null, tessLocal = false;
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    tessP = tessP || loadScript('vendor/tesseract/tesseract.min.js', 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js')
      .then(src => { tessLocal = src === 'local'; return window.Tesseract; }).catch(e => { tessP = null; throw e; });
    return tessP;
  }
  async function ocr(source) {
    const T = await Promise.race([loadTesseract(), sleep(15000).then(() => { throw new Error('timeout'); })]);
    if (!worker) {
      const base = new URL('vendor/tesseract/', location.href).href;
      // Nell'app Android la copia interna contiene i dati della lingua già decompressi
      const bundled = location.host === 'appassets.androidplatform.net';
      const paths = tessLocal ? { workerPath: base + 'worker.min.js', corePath: base + 'core/', langPath: base + 'lang/', ...(bundled ? { gzip: false } : {}) } : {};
      worker = await T.createWorker('ita+eng', 1, { ...paths, logger: m => { if (m.status === 'recognizing text' && ocrProgress) ocrProgress(m.progress); } })
        .catch(() => T.createWorker('ita+eng', 1, { logger: m => { if (m.status === 'recognizing text' && ocrProgress) ocrProgress(m.progress); } }));
    }
    const { data } = await worker.recognize(source);
    return { text: data.text, conf: data.confidence };
  }
  function toCanvas(img) {
    const w0 = img.naturalWidth || img.videoWidth || img.width, h0 = img.naturalHeight || img.videoHeight || img.height;
    const scale = Math.min(2, Math.max(1, 1400 / w0));
    const c = document.createElement('canvas'); c.width = Math.round(w0 * scale); c.height = Math.round(h0 * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  function forOcr(src) {
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const x = c.getContext('2d'); x.filter = 'grayscale(1) contrast(1.35)'; x.drawImage(src, 0, 0);
    return c;
  }
  const once = (el, ev) => new Promise((res, rej) => { el.addEventListener(ev, res, { once: true }); el.addEventListener('error', rej, { once: true }); });

  let OUT = '#ck-out';
  function progressUI(title, previewHtml) {
    $(OUT).innerHTML = `<div class="card"><h2 style="margin-bottom:12px">${title}</h2>${previewHtml || ''}
      <div class="steps">${['Leggo il testo nell\'immagine (sul dispositivo)', 'Riconosco piattaforma e tipo di contenuto', 'Confronto con banca dati AIFA ed elenchi del Ministero', 'Verifico il prodotto e cerco i segnali delle truffe'].map(s => `<div class="step"><span class="st" aria-hidden="true"></span>${s}</div>`).join('')}</div>
      <div class="pbar" role="progressbar" aria-label="Lettura del testo" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i style="width:0%"></i></div></div>`;
    $(OUT)?.scrollIntoView({ block: 'nearest' });
    const els = $$(OUT + ' .step');
    const bar = $(OUT + ' .pbar');
    ocrProgress = p => { bar.setAttribute('aria-valuenow', Math.round(p * 100)); bar.firstElementChild.style.width = Math.round(p * 100) + '%'; };
    return async i => { els.forEach((e, k) => { if (k < i) { e.className = 'step done'; e.querySelector('.st').innerHTML = ic('check'); } else if (k === i) e.className = 'step run'; }); };
  }
  async function scanImage(source, { known, label = 'Screenshot', kindHint } = {}) {
    const canvas = source instanceof HTMLCanvasElement ? source : toCanvas(source);
    const preview = `<img class="shot-prev" src="${canvas.toDataURL('image/jpeg', .7)}" alt="${esc(label)} caricato">`;
    const step = progressUI('Sto leggendo l\'immagine…', preview);
    announce('Analisi in corso');
    await step(0);
    let text = '', fromOcr = true;
    try { text = (await ocr(forOcr(canvas))).text; } catch { fromOcr = false; }
    if (!text.trim() && known) { text = known; fromOcr = false; }
    if (!text.trim()) return manualFallback(preview);
    for (let i = 1; i <= 3; i++) { await step(i); await sleep(200); }
    finishMedia(text, { label, kindHint, fromOcr, preview });
  }
  async function scanVideo(frames, { known, caption = '', label = 'Video' } = {}) {
    const preview = `<div class="frames">${frames.map((c, i) => `<img src="${c.toDataURL('image/jpeg', .6)}" alt="Fotogramma ${i + 1}">`).join('')}</div>`;
    const step = progressUI(`Sto leggendo ${frames.length} fotogrammi del video…`, preview);
    announce('Analisi del video in corso');
    await step(0);
    const lines = new Set(); let fromOcr = true;
    try {
      for (let i = 0; i < frames.length; i++) {
        ocrProgress = p => { const v = Math.round(((i + p) / frames.length) * 100); const bar = $(OUT + ' .pbar'); bar?.setAttribute('aria-valuenow', v); if (bar) bar.firstElementChild.style.width = v + '%'; };
        (await frameText(frames[i])).split('\n').map(s => s.trim()).filter(s => s.length > 2).forEach(s => lines.add(s));
      }
    } catch { fromOcr = false; }
    let text = [...lines].join('\n');
    if (!text.trim() && known) text = known;
    if (caption) text += '\n' + caption;
    if (!text.trim()) return manualFallback(preview);
    for (let i = 1; i <= 3; i++) { await step(i); await sleep(200); }
    finishMedia(text, { label, kindHint: 'video', fromOcr, preview });
  }
  // Fotogrammi distribuiti su tutto il video (anche lungo), con tempi massimi: un video che non si apre non blocca l'app
  const within = (p, ms) => Promise.race([p, sleep(ms).then(() => { throw new Error('timeout'); })]);
  async function videoFrames(file, n = 12) {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    try {
      await within(once(v, 'loadeddata'), 15000);
      const dur = isFinite(v.duration) && v.duration > 0 ? v.duration : 1;
      const count = Math.max(1, Math.min(n, Math.ceil(dur / 1.2)));
      const out = [];
      for (let i = 0; i < count; i++) {
        v.currentTime = Math.min(dur - 0.05, (dur * (i + 0.5)) / count);
        try { await within(once(v, 'seeked'), 5000); } catch { continue; }
        out.push(toCanvas(v));
      }
      if (!out.length) throw new Error('nessun fotogramma');
      return out;
    } finally { URL.revokeObjectURL(url); }
  }
  /** Testo di un fotogramma: se si legge poco, riprova con i colori invertiti (scritte chiare su sfondo scuro o colorato). */
  async function frameText(c) {
    let t = (await ocr(forOcr(c))).text;
    if ((t.match(/[a-zà-ü]/gi) || []).length < 12) {
      const inv = document.createElement('canvas'); inv.width = c.width; inv.height = c.height;
      const x = inv.getContext('2d'); x.filter = 'grayscale(1) invert(1) contrast(1.5)'; x.drawImage(c, 0, 0);
      t += '\n' + (await ocr(inv)).text;
    }
    return t;
  }
  function manualFallback(preview, msg = '') {
    $(OUT).innerHTML = `<div class="card">${preview}<div class="notice warn" role="alert">${ic('alert')}<div><b>Non riesco a leggere il testo</b><p class="small">${msg ? esc(msg) + ' ' : ''}La lettura delle immagini non è disponibile (manca la connessione e i file locali non sono installati). Scrivi qui sotto le parole che vedi e controllo io.</p></div></div>
      <label class="lbl" for="ck-manual" style="margin-top:12px">Testo che vedi</label><textarea id="ck-manual"></textarea>
      <button class="btn primary" data-act="manual" style="margin-top:10px">${ic('shieldCheck')} Controlla</button></div>`;
    $('#ck-manual').focus();
  }
  function ocrBox(text, fromOcr, kind, channel, ctx, label = 'Screenshot') {
    return `<details class="ocr"><summary>${ic('text')} Testo letto ${fromOcr ? 'dall\'immagine' : '(esempio)'}${ctx.channel || kind ? ` · ${[CH[channel]?.label, KIND[kind]?.one].filter(Boolean).join(' · ')}` : ''}</summary>
        <label class="sr-only" for="ocr-text">Testo letto, modificabile</label><textarea id="ocr-text" rows="4">${esc(text.trim())}</textarea>
        <button class="btn sm" data-act="reanalyze" data-kind="${kind}" data-channel="${channel}" data-label="${esc(label)}">${ic('refresh')} Ricontrolla con il testo corretto</button></details>`;
  }
  function finishMedia(text, { label, kindHint, fromOcr, preview }) {
    const ctx = F.inferContext(text);
    const kind = kindHint === 'video' ? 'video' : ctx.kind || kindHint || '';
    const channel = ctx.channel || (kind === 'video' ? 'tiktok' : '');
    const ad = { text, url: ctx.url, channel, kind, partial: true, source: `${label}${channel && CH[channel] ? ' · ' + CH[channel].label : ''}`, title: text.split('\n').map(s => s.trim()).find(s => s.length > 8)?.slice(0, 70) || label };
    const item = checkManual(ad);
    $(OUT).innerHTML = `<div class="card src-strip">${preview}${ocrBox(text, fromOcr, kind, channel, ctx, label)}</div>${splitResult(item)}`;
    afterResult(item);
  }
  function afterResult(item) {
    renderNav(); refresh();
    const ex = $('#main details.examples'); if (ex) ex.open = false;
    $('#ck-out')?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    const a = document.activeElement;
    if (!a || !a.closest('#ck-out')) $('#ck-out h2')?.focus({ preventScroll: true });
    announce(`${item.r.verdict}. ${item.r.level === 'danger' ? 'Non comprare e non inviare soldi.' : ''}`, item.r.level === 'danger');
    if (st.settings.speak) speak(spokenSummary(item));
  }
  const URL_RE = /\bhttps?:\/\/[^\s<>"]+|\b(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:it|com|net|org|eu|shop|store|online|info|biz|co|io|me)(?:\/[^\s<>"]*)?/i;
  async function runCheck() {
    const el = $('#ck-text'), raw = el.value.trim();
    if (!raw) { el.setAttribute('aria-invalid', 'true'); announce('Scrivi un testo, un link o il nome di un prodotto'); el.focus(); return; }
    el.removeAttribute('aria-invalid'); $('#ck-sugg').innerHTML = '';
    const sel = $('#ck-kind').value;
    const m = raw.match(URL_RE);
    const url = m ? (/^https?:/i.test(m[0]) ? m[0] : 'https://' + m[0]) : '';
    const onlyLink = url && raw.replace(m[0], '').trim().length < 15;
    $('#ck-out').innerHTML = `<div class="card"><h2 style="margin-bottom:14px">Sto controllando…</h2><div class="steps">${[onlyLink ? 'Apro la pagina e leggo cosa vende' : 'Riconosco farmaci e integratori, anche se camuffati', 'Confronto con la banca dati AIFA', 'Verifico il venditore negli elenchi del Ministero della Salute', 'Verifico il prodotto e cerco i segnali delle truffe'].map(x => `<div class="step"><span class="st" aria-hidden="true"></span>${x}</div>`).join('')}</div></div>`;
    const steps = $$('#ck-out .step');
    const tick = async i => { steps[i].classList.add('run'); await sleep(200); steps[i].classList.replace('run', 'done'); steps[i].querySelector('.st').innerHTML = ic('check'); };
    let ad, note = '';
    const sample = FS_SAMPLES.find(x => x.text === raw);
    if (sample) ad = { ...sample };
    else if (onlyLink) {
      steps[0].classList.add('run');
      try {
        if (!st.dev || !st.hub.ok) throw new Error('centro di controllo non raggiungibile');
        const p = await hubFetch('/api/fetch-page', { method: 'POST', body: JSON.stringify({ url }), timeout: 15000 });
        ad = { text: p.text, url: p.url, kind: 'web', channel: 'web', commerce: p.commerce, html: p.html, title: p.title || F.hostOf(p.url), source: 'Sito web' };
      } catch (e) { note = `Non sono riuscito ad aprire la pagina (${e.message}): ho controllato solo l'indirizzo.`; }
    }
    if (!ad) {
      const ctx = F.inferContext(raw);
      const [kind, channel] = sel === 'auto' ? [ctx.kind || (url ? 'web' : ''), ctx.channel || (url ? 'web' : '')] : sel.split(':');
      ad = { text: raw, url, kind, channel, source: CH[channel]?.label || 'Controllo manuale', title: raw.split('\n')[0].slice(0, 70) };
    }
    for (let i = 0; i < steps.length; i++) await tick(i);
    const item = checkManual(ad);
    $('#ck-out').innerHTML = `${note ? `<p class="notice warn" style="margin-bottom:14px">${ic('alert')}<span>${esc(note)}</span></p>` : ''}${splitResult(item)}`;
    afterResult(item);
  }
  function spokenSummary(item) {
    const r = item.r, reasons = r.signals.slice(0, 3).map(s => s.label).join('. ');
    return r.level === 'danger' ? `Attenzione. ${r.verdict}. ${reasons}. Non comprare e non inviare soldi.` : r.level === 'warning' ? `${r.verdict}. ${reasons}. Prima di comprare chiedi al tuo farmacista.` : `${r.verdict}.`;
  }

  /* ------------------------------------------------------- vista analisi */
  function checksFor(r, ad) {
    const out = [], d = r.drugs;
    if (!d.length) out.push(['neutral', 'Farmaco', 'Nessun medicinale riconosciuto nel testo']);
    else if (d.some(x => x.authorized === false)) out.push(['danger', 'Farmaco (AIFA)', `${d.filter(x => x.authorized === false).map(x => cap(x.name)).join(', ')}: non autorizzato in Italia`]);
    else if (d.some(x => x.rx)) out.push([r.sale ? 'danger' : 'neutral', 'Farmaco (AIFA)', `${d.filter(x => x.rx).map(x => cap(x.name)).join(', ')}: richiede ricetta${r.sale ? ', vietata la vendita online' : ''}`]);
    else out.push(['safe', 'Farmaco (AIFA)', `${d.map(x => x.aifaName || cap(x.name)).slice(0, 2).join(', ')} · autorizzato, senza ricetta${d[0].atc ? ' · ATC ' + d[0].atc : ''}`]);
    const p = r.piva[0];
    if (r.positives.some(x => x.id === 'authorized_site')) out.push(['safe', 'Venditore', `${r.host} è tra i venditori autorizzati`]);
    else if (!p) out.push([r.signals.some(s => s.id === 'no_piva') ? 'warning' : 'neutral', 'Venditore (Ministero)', 'Nessuna Partita IVA indicata']);
    else if (!p.valid) out.push(['danger', 'Venditore (Ministero)', `P.IVA ${p.value} inventata (controllo formale fallito)`]);
    else if (!p.registered) out.push(['danger', 'Venditore (Ministero)', `P.IVA ${p.value} non presente tra farmacie e parafarmacie attive`]);
    else out.push(['safe', 'Venditore (Ministero)', `P.IVA ${p.value} presente negli elenchi ufficiali`]);
    const sig = id => r.signals.some(s => s.id === id);
    if (sig('blocklist')) out.push(['danger', 'Lista nera', `${r.host} è già stato segnalato`]);
    else if (sig('ad_rx')) out.push(['danger', 'Pubblicità', 'Inserzione di un farmaco con ricetta: vietata']);
    else if (sig('channel')) out.push(['danger', 'Canale di vendita', `${KIND[r.kind]?.one || ad.source}: i farmaci non si vendono qui`]);
    else if (sig('domain')) out.push(['warning', 'Indirizzo web', `${r.host} ha un aspetto sospetto`]);
    else out.push(['neutral', 'Canale di vendita', r.host || ad.source || '—']);
    const ins = r.inspection;
    if (ins && ins.products.length) out.push(ins.issues.length ? ['danger', 'Prodotto', `Descritto come "${ins.declaredLabel.toLowerCase()}", in realtà: ${ins.actualLabel.toLowerCase()}. ${ins.issues[0].label}`]
      : ins.actual === 'rx' || ins.actual === 'unauthorized' ? ['neutral', 'Prodotto', `${ins.actualLabel}: si compra solo in farmacia, con la prescrizione del medico`] : ['safe', 'Prodotto', `${ins.actualLabel}: descritto correttamente`]);
    if (sig('obfuscated')) out.push(['danger', 'Nome camuffato', 'Il nome del farmaco è storpiato per sfuggire ai controlli']);
    else if (r.positives.some(x => x.id === 'logo')) out.push(['safe', 'Logo UE / Ministero', 'Presente il logo comune per la vendita online']);
    else if (sig('no_logo')) out.push(['warning', 'Logo UE / Ministero', 'Logo obbligatorio assente']);
    return out;
  }
  function safetyPane(item, compact = true) {
    const { r, ad } = item;
    const L = LV[r.level];
    const simple = st.settings.simple || me().simple;
    const tone = { danger: ['var(--danger)', 'var(--danger-soft)', 'x', 'Problema'], warning: ['var(--warn)', 'var(--warn-soft)', 'alert', 'Attenzione'], safe: ['var(--safe)', 'var(--safe-soft)', 'check', 'Regolare'], neutral: ['var(--ink-2)', 'var(--bg-2)', 'info', 'Informazione'] };
    const explain = r.level === 'danger' ? 'Abbiamo bloccato questo contenuto. Non comprare e non inviare soldi.'
      : r.level === 'warning' ? (r.info ? 'Questa pagina parla di farmaci a rischio: non è un negozio, ma fai attenzione ai link.' : 'Ci sono alcuni elementi sospetti. Prima di comprare chiedi al tuo farmacista.')
        : r.pharma ? 'Il venditore e il prodotto risultano regolari secondo i dati ufficiali.' : 'Il contenuto non riguarda la vendita di farmaci.';
    return `
      <div class="verdict ${r.level}">${simple || item.remote ? `<span class="vicon" aria-hidden="true">${ic(L.icon)}</span>` : gauge(r.score, r.level)}<div><span class="badge ${L.badge}">${ic(L.icon)} ${L.label}</span>
        <h2 style="margin-top:8px">${esc(r.verdict)}</h2><p style="margin-top:6px">${explain}</p>
        <div class="row wrap" style="margin-top:10px">${speakBtn(spokenSummary(item))}${r.kindLabel ? `<span class="badge b-info">${ic(KIND[r.kind]?.icon || 'info')} ${r.kindLabel}</span>` : ''}</div></div></div>
      ${item.remote && !ad.text ? '' : `<div><h3 style="margin:18px 0 10px">Cosa abbiamo controllato</h3>
        <ul class="checks" style="grid-template-columns:1fr">${checksFor(r, ad).filter(c => c[1] !== 'Prodotto').map(([t, h, s]) => `<li class="check"><span class="ci" style="color:${tone[t][0]};background:${tone[t][1]}">${ic(tone[t][2])}<span class="sr-only">${tone[t][3]}:</span></span><div><b>${h}</b><span>${esc(s)}</span></div></li>`).join('')}</ul></div>`}
      ${(r.signals.length || r.positives.length) ? `<details class="why"><summary><h3>Tutti i motivi, con le fonti</h3></summary>
        ${r.signals.map(s => `<div class="signal"><b>${esc(s.label)}</b>${simple || !s.w ? '' : `<span class="w">+${s.w}</span>`}${s.detail ? `<span class="d">${esc(s.detail)}</span>` : ''}${s.source.url !== '#' ? `<span class="s">Fonte: <a href="${s.source.url}" target="_blank" rel="noopener">${s.source.label}<span class="sr-only"> (si apre in una nuova finestra)</span></a></span>` : ''}</div>`).join('')}
        ${r.positives.map(s => `<div class="signal"><b>${esc(s.label)}</b>${simple ? '' : `<span class="w pos">${s.w}</span>`}<span class="s tiny">Verifica su dati ufficiali</span></div>`).join('')}
      </details>` : ''}
      ${r.level === 'danger' ? eduBlock(item, true) : ''}
      ${compact && r.pharma && r.level === 'danger' ? `<div class="row wrap" style="margin-top:16px"><button class="btn sm danger" data-block="${item.id}">${ic('shieldX')} Vedi la schermata di blocco</button></div>` : ''}`;
  }

  /* --------------------------------------------- sensibilizzazione sul blocco */
  function eduBlock(item, compact) {
    const m = memberOf(item.member) || me();
    const e = EDU.educate(item.r, { simple: st.settings.simple || m?.simple, audience: m?.age });
    const qid = 'q' + item.id;
    return `<section class="edu" aria-labelledby="edu-${item.id}">
      <h3 id="edu-${item.id}">${ic('alert')} ${esc(e.title)}</h3>
      <ul class="risks">${e.risks.slice(0, compact ? 2 : 9).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      ${e.audienceNote ? `<p class="small note">${esc(e.audienceNote)}</p>` : ''}
      ${compact ? '' : `<div class="fact"><b>${e.fact.n}</b><span>${esc(e.fact.t)}</span></div>`}
      <details class="safe-steps"><summary>${compact ? 'Scopri di più e mettiti alla prova' : 'Come comprare farmaci in sicurezza'}</summary>
        ${compact && e.risks.length > 2 ? `<ul class="risks">${e.risks.slice(2).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${compact ? '<h4 style="margin:10px 0 4px">Come comprare farmaci in sicurezza</h4>' : ''}<ol>${e.steps.map(s => `<li><b>${esc(s.t)}</b> ${esc(s.d)}</li>`).join('')}</ol>
        ${compact ? quiz() : ''}</details>
      ${compact ? '' : quiz()}
      <p class="tiny">Fonte: <a href="${e.source.url}" target="_blank" rel="noopener">${e.source.label}</a></p>
    </section>`;
    function quiz() {
      return `<fieldset class="quiz" id="${qid}"><legend>Mettiti alla prova: ${esc(e.quiz.q)}</legend>
        ${e.quiz.o.map((o, i) => `<button class="qopt" data-quiz="${qid}" data-ok="${i === e.quiz.c}" data-explain="${esc(e.quiz.e)}">${esc(o)}</button>`).join('')}<p class="qres" aria-live="polite"></p></fieldset>`;
    }
  }

  /* -------------------------------------- alternative lecite e confronto prezzi */
  function priceBlock(c, item) {
    return `<section class="prices" aria-labelledby="pr-${item.id}">
      <h3 id="pr-${item.id}">${ic('euro')} ${item.r.level === 'safe' ? 'Confronta e risparmia' : 'Compralo in modo sicuro'}</h3>
      <p class="small muted">${esc(c.product.name)} · principio attivo: ${esc(c.product.active)} · farmaco senza ricetta (prezzo libero: varia da farmacia a farmacia)</p>
      ${c.equivalents.length ? `<p class="saving gen">${ic('pill')}<span><b>Equivalenti autorizzati da AIFA</b> con lo stesso principio attivo, spesso più economici: ${c.equivalents.slice(0, 6).map(e => esc(e.name)).join(', ')}. Chiedi conferma al farmacista.</span></p>` : ''}
      <p class="small" style="margin:10px 0 6px"><b>Confronta i prezzi</b> e acquista solo da farmacie e parafarmacie con il logo comune UE che rimanda al Ministero della Salute:</p>
      <div class="row wrap">${c.search.map(s => `<a class="btn sm" href="${s.url}" target="_blank" rel="noopener">${ic('external')} ${esc(s.name)}<span class="sr-only"> (si apre in una nuova finestra)</span></a>`).join('')}</div>
      ${c.sellerVerified ? `<p class="saving ok" style="margin-top:10px">${ic('check')}<span>Il venditore di questo annuncio risulta autorizzato (logo UE o P.IVA negli elenchi del Ministero).</span></p>` : ''}
    </section>`;
  }

  /* ----------------------------------------------- scheda del prodotto */
  function spokenProduct(ins) {
    const p = ins.products[0];
    return `${p.name}. ${p.typeLabel}. ${p.approvedFor.length ? 'Approvato per: ' + p.approvedFor.join('; ') + '.' : p.proven?.length ? 'Effetti dimostrati: ' + p.proven.join('; ') + '.' : p.notProven || ''} ${p.side.length ? 'Effetti collaterali: ' + p.side.join('; ') + '.' : ''} ${ins.issues.map(i => i.label + '. ' + i.detail).join(' ')}`;
  }
  function productBlock(ins, item, compact, bare = false) {
    const ok = !ins.issues.length;
    return `<div class="product ${ok ? (ins.declared ? 'ok' : '') : 'ko'} ${bare ? 'bare' : ''}">
      ${bare ? '' : `<h3>${ic('pill')} Cosa stai comprando</h3>`}
      <div class="classif" role="group" aria-label="Classificazione">
        <span class="cl"><span class="tiny">Secondo l'annuncio</span><b>${esc(ins.declared ? ins.declaredLabel : 'non indicato')}</b></span><span class="arrow" aria-hidden="true">→</span>
        <span class="cl real"><span class="tiny">In realtà</span><b>${esc(ins.actualLabel)}</b></span>
        ${!ok ? `<span class="badge b-danger">${ic('x')} Prodotto non conforme</span>`
          : !ins.declared ? `<span class="badge b-info">${ic('info')} L'annuncio non dice che tipo di prodotto è</span>`
          : `<span class="badge b-safe">${ic('check')} Descrizione corretta</span>`}
      </div>
      ${ins.issues.length ? `<ul class="issues">${ins.issues.map(i => `<li>${ic('alert')}<div><b>${esc(i.label)}</b><span>${esc(i.detail)}</span><span class="tiny">Fonte: <a href="${i.source.url}" target="_blank" rel="noopener">${esc(i.source.label)}</a></span></div></li>`).join('')}</ul>` : ''}
      ${ins.products.map(p => `<details class="pcard" ${compact && ins.products.length > 1 ? '' : 'open'}>
        <summary><span class="pname">${esc(p.name)}</span><span class="badge ${p.type === 'rx' || p.type === 'unauthorized' ? 'b-danger' : p.type === 'otc' ? 'b-safe' : 'b-brand'}">${esc(PRD.TYPES[p.type].short)}</span>${p.active && p.kind === 'drug' ? `<span class="tiny">${esc(p.active)}</span>` : ''}</summary>
        <dl class="facts">
          ${p.atcClass ? `<div><dt>Classe</dt><dd>${esc(p.atcClass)}</dd></div>` : ''}
          ${p.kind === 'drug' ? `<div><dt>Approvato per</dt><dd>${p.approvedFor.length ? `<ul>${p.approvedFor.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : 'Consulta il foglio illustrativo nella banca dati AIFA.'}</dd></div>`
            : `<div><dt>Cosa è dimostrato</dt><dd>${p.proven.length ? `<ul>${p.proven.map(x => `<li>${esc(x)}</li>`).join('')}</ul><span class="tiny">Indicazioni sulla salute autorizzate dall'Unione Europea</span>` : ''}${p.notProven ? `<p>${esc(p.notProven)}</p>` : ''}<p class="tiny">Un integratore è un alimento: non cura e non previene malattie.</p></dd></div>`}
          ${p.how ? `<div><dt>Come agisce</dt><dd>${esc(p.how)}</dd></div>` : ''}
          ${p.side.length ? `<div><dt>Effetti collaterali</dt><dd><ul>${p.side.map(x => `<li>${esc(x)}</li>`).join('')}</ul></dd></div>` : ''}
          ${p.warn.length ? `<div><dt>Attenzione</dt><dd><ul>${p.warn.map(x => `<li>${esc(x)}</li>`).join('')}</ul></dd></div>` : ''}
        </dl>
        <p class="tiny">Fonte: <a href="${p.source.url}" target="_blank" rel="noopener">${esc(p.source.label)}</a>${p.kind === 'drug' ? ' · foglio illustrativo completo nella banca dati AIFA' : ''}</p>
      </details>`).join('')}
      <p class="tiny">${esc(ins.disclaimer)}</p>
    </div>`;
  }

  function openDetail(id) {
    const item = st.feed.find(f => f.id === +id);
    if (!item) return;
    const r = item.r, m = memberOf(item.member);
    const c = CH[item.ad.channel] || CH.web;
    layer(`<div class="overlay" data-close><div class="drawer wide" role="dialog" aria-modal="true" aria-labelledby="dlg-t">
      <div class="dhead"><div class="row">${thumb(item)}<div><h2 id="dlg-t" class="h3">${esc(titleOf(item))}</h2><p class="tiny">${esc(item.ad.source || c.label)} · ${m ? esc(m.name) + ' · ' : ''}${esc(devLabel(item.device))} · ${hhmm(item.time)}</p></div></div>
        <button class="iconbtn" data-close aria-label="Chiudi">${ic('x')}</button></div>
      <div class="dbody">
        ${item.ad.url ? `<p class="url">${esc(item.ad.url)}</p>` : ''}
        ${canSee(item) && item.ad.text ? `<details><summary class="small">Testo analizzato</summary><p class="small muted" style="margin-top:8px;white-space:pre-wrap">${esc(item.ad.text.slice(0, 1500))}</p></details>` : item.remote ? '<p class="tiny">Il testo è visibile solo alla persona interessata (privacy).</p>' : ''}
        ${splitResult(item, false)}
        <div class="row wrap">
          ${r.level === 'danger' ? `<button class="btn danger" data-block="${item.id}">${ic('eye')} Schermata di blocco</button>` : ''}
          ${r.pharma && r.level !== 'safe' ? `<a class="btn" href="mailto:qualita.prodotti@pec.aifa.gov.it?subject=${encodeURIComponent('Segnalazione di vendita illegale di medicinali')}&body=${encodeURIComponent(`Segnalo il seguente contenuto (${KIND[r.kind]?.one || ''}):\n\n${titleOf(item)}\n${item.ad.url || item.ad.source || ''}\n\n${canSee(item) ? (item.ad.text || '').slice(0, 1500) : ''}\n\nRilevato da FarmaScudo: ${r.signals.slice(0, 4).map(s => s.label).join('; ')}.`)}">${ic('send')} Segnala ad AIFA</a>` : ''}
          ${item.ad.url && canAdmin() && r.level !== 'safe' ? `<button class="btn ghost" data-allow="${esc(F.hostOf(item.ad.url))}">${ic('check')} Consenti questo sito</button>` : ''}
        </div>
      </div></div></div>`);
  }
  /** Pagina di blocco per un sito fermato dalla protezione del telefono (app Android): come quella dell'estensione. */
  function openSiteBlock(b) {
    const reasons = (b.reasons || []).map(String).filter(Boolean);
    const item = { id: 'site' + Date.now(), member: meId(), ad: { url: 'https://' + b.host + '/', title: b.host, kind: 'web' },
      r: { kind: 'web', level: 'danger', verdict: 'Pericoloso: bloccato', drugs: [], inspection: null, signals: (reasons.length ? reasons : ['Vende farmaci in modo illegale o prodotti non conformi']).map(l => ({ id: 'remote', label: l, detail: '', w: 0, source: { label: 'FarmaScudo', url: '#' } })) } };
    const e = EDU.educate(item.r, { simple: st.settings.simple || me().simple, audience: me().age });
    blockScreen(item, e, { title: 'Questo sito vende farmaci in modo illegale', what: b.host, back: 'leave-block',
      lead: 'Abbiamo fermato la pagina prima che potessi comprare. I farmaci venduti qui possono essere falsi, avere la dose sbagliata o contenere sostanze pericolose.',
      speech: `Attenzione. FarmaScudo ha bloccato ${b.host}. ${item.r.signals.map(s => s.label).join('. ')}. ${e.risks.join(' ')}` });
  }
  // Schermata di blocco: stesso schema dell'estensione e delle pagine bloccate (cosa è successo e azioni subito, poi motivi e consigli)
  const BLOCK_WHAT = { message: 'Questo messaggio', video: 'Questo video', sponsored: 'Questa inserzione', post: 'Questo post', listing: 'Questo annuncio', email: 'Questa email', web: 'Questo sito' };
  function blockScreen(item, e, { title, lead, what, speech, back }) {
    layer(`<div class="blockpage" role="alertdialog" aria-modal="true" aria-labelledby="bp-t" aria-describedby="bp-d"><div class="box">
      <section class="bp-hero">
        <div class="bigshield" aria-hidden="true">${ic('shieldX')}</div>
        <span class="badge b-danger">Ti abbiamo protetto</span>
        <h1 id="bp-t" tabindex="-1">${esc(title)}</h1>
        ${what ? `<p class="bp-what">${ic('shieldX')} Bloccato da FarmaScudo: <b>${esc(what)}</b></p>` : ''}
        <p id="bp-d" class="lead">${esc(lead)}</p>
        <div class="row wrap bp-actions"><button class="btn primary big" ${back === 'close' ? 'data-close' : `data-act="${back}"`}>${ic('arrowLeft')} Torna indietro</button>${speakBtn(speech, 'Ascolta')}</div>
      </section>
      <section class="bp-sec" aria-labelledby="bp-why"><h2 id="bp-why">${ic('alert')} Perché l'abbiamo bloccato</h2>
        <ul class="reasons">${item.r.signals.slice(0, 4).map(s => `<li>${ic('x')}<span><b>${esc(s.label)}</b></span></li>`).join('')}</ul></section>
      <div class="bp-sec">${eduBlock(item, false)}</div>
      <p class="muted">Se ti serve un farmaco, chiedi al medico o al farmacista.</p>
    </div></div>`);
  }
  function openBlock(id) {
    const item = st.feed.find(f => f.id === +id);
    if (!item) return;
    const m = memberOf(item.member) || me();
    const e = EDU.educate(item.r, { simple: m.simple || st.settings.simple, audience: m.age });
    const odd = item.r.product && !item.r.product.consistent && !item.r.signals.some(s => /ricetta|non autorizzat/i.test(s.label));
    const subject = BLOCK_WHAT[item.r.kind] || 'Questo contenuto';
    blockScreen(item, e, { title: odd ? `${subject} promuove un prodotto non conforme` : `${subject} vende farmaci in modo illegale`, back: 'close',
      what: item.ad.url ? item.ad.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '').slice(0, 60) : '',
      lead: odd ? 'Il prodotto non corrisponde a come viene presentato. Prima di comprarlo o di prenderlo, chiedi al farmacista.'
        : 'I farmaci venduti così possono essere falsi, avere la dose sbagliata o contenere sostanze pericolose. Non comprare e non rispondere.',
      speech: spokenSummary(item) + ' ' + e.risks.join(' ') });
  }

  /* ------------------------------------------------------- gruppo / dispositivi */
  V.group = () => {
    const g = G();
    if (!g) return `${topbar('Dispositivi', 'Centro di controllo')}<div class="card empty">Centro di controllo non raggiungibile.</div>`;
    return `${topbar(MODES[g.mode].title, g.mode === 'personal' ? 'Ogni dispositivo si protegge da solo: qui vedi quelli collegati' : 'Chi amministra decide le regole per ogni persona e riceve gli avvisi')}
      ${canAdmin() ? `<section class="card" aria-labelledby="mode-t"><h2 id="mode-t">Tipo di protezione</h2>
        <div class="modes" role="radiogroup" aria-label="Tipo di protezione">
          ${[['personal', 'Solo per me', 'Proteggo i miei dispositivi. Nessun altro riceve avvisi.'], ['family', 'Famiglia', 'Nonni, figli, ragazzi: regole adatte all\'età e avvisi a chi amministra.'], ['org', 'Organizzazione', 'Personale e ospiti di aziende, scuole, RSA: gestione centralizzata.']].map(([k, t, d]) =>
            `<button class="mode ${g.mode === k ? 'on' : ''}" role="radio" aria-checked="${g.mode === k}" data-mode-set="${k}">${ic(MODES[k].icon)}<b>${t}</b><span class="small">${d}</span></button>`).join('')}</div></section>` : ''}

      <section class="card" style="margin-top:18px" aria-labelledby="ppl-t2">
        <div class="row between wrap" style="margin-bottom:6px"><h2 id="ppl-t2">Persone</h2>${canAdmin() ? `<button class="btn sm primary" data-act="add-member">${ic('plus')} Aggiungi persona</button>` : ''}</div>
        <ul class="plain">${g.members.map(m => {
          const devs = st.devices.filter(d => d.member === m.id);
          const n = st.feed.filter(f => f.member === m.id && f.r.level === 'danger').length;
          return `<li class="person">${avatar(m)}<div style="flex:1;min-width:0"><b>${esc(m.name)}${m.id === meId() ? ' (tu)' : ''}</b><div class="tiny">${AGES[m.age]?.short || ''} · ${ROLES[m.role]} · protezione ${(F.POLICIES[m.policy] || F.POLICIES.standard).label.toLowerCase()} · ${plural(devs.length, 'dispositivo', 'dispositivi')}${n ? ` · ${plural(n, 'blocco', 'blocchi')}` : ''}</div></div>
            ${canAdmin() ? `<button class="btn sm" data-pair="${m.id}" aria-label="Collega un dispositivo ${ofWhom(m)}">${ic('link')} Collega</button><button class="btn sm" data-edit="${m.id}" aria-label="Regole ${ofWhom(m, 'tue')}">${ic('sliders')} Regole</button>` : ''}</li>`;
        }).join('')}</ul></section>

      <div class="section-title"><h2>Dispositivi collegati</h2>${canAdmin() ? `<button class="btn sm primary" data-pair="${meId()}">${ic('plus')} Collega un dispositivo</button>` : ''}</div>
      <div class="grid g-3" data-region="devices">${REGION.devices()}</div>
      ${!st.hub.lan.length && /^(localhost|127\.)/.test(location.hostname) ? `<p class="notice warn" style="margin-top:14px">${ic('alert')}<span>Il centro di controllo è raggiungibile solo da questo computer. Per collegare telefoni e altri PC avvialo per la rete locale: <span class="kbd">npm run start:lan</span>.</span></p>` : ''}`;
  };
  REGION.devices = () => st.devices.map(d => {
    const m = memberOf(d.member);
    const online = Date.now() - d.lastSeen < 2 * 60000;
    return `<div class="card device">
      <div class="dh"><span class="dicon" aria-hidden="true">${ic(d.type === 'agent' ? 'terminal' : OS[d.os]?.icon || 'devices')}</span><div style="min-width:0"><h3>${esc(d.name)}</h3><p class="tiny">${DEVTYPE[d.type] || 'App'} · ${OS[d.os]?.label || d.os}${m ? ' · ' + esc(m.name) : ''}</p></div></div>
      <div class="row wrap"><span class="badge ${online ? 'b-safe' : 'b-info'}">${online ? `${ic('check')} Online` : 'Visto ' + ago(d.lastSeen)}</span>${d.id === st.dev?.id ? '<span class="badge b-brand">Questo dispositivo</span>' : ''}
        <span class="badge ${d.stats?.blocked ? 'b-danger' : 'b-info'}">${plural(d.stats?.blocked || 0, 'blocco', 'blocchi')}</span><span class="badge b-info">${nf(d.stats?.scanned || 0)} controllati</span></div>
      ${canAdmin() && d.id !== st.dev?.id ? `<button class="btn sm ghost" data-unpair="${d.id}">${ic('trash')} Scollega</button>` : ''}
    </div>`;
  }).join('') || '<p class="empty">Nessun dispositivo collegato.</p>';

  function editMember(id) {
    const m = memberOf(id);
    const isNew = !m;
    const x = m || member('', 'adult');
    layer(`<div class="overlay" data-close><div class="drawer narrow" role="dialog" aria-modal="true" aria-labelledby="em-t">
      <div class="dhead"><h2 id="em-t" class="h3">${isNew ? 'Aggiungi una persona' : 'Regole ' + ofWhom(x, 'tue')}</h2><button class="iconbtn" data-close aria-label="Chiudi">${ic('x')}</button></div>
      <form class="dbody" id="em-form" data-id="${isNew ? '' : x.id}">
        <div><label class="lbl" for="em-name">Nome</label><input id="em-name" type="text" required value="${esc(x.name)}" autocomplete="off"></div>
        <fieldset class="radios"><legend class="lbl">Età (imposta da sola le regole consigliate)</legend>${Object.entries(AGES).map(([k, a]) => `<label class="radio"><input type="radio" name="age" value="${k}" ${x.age === k ? 'checked' : ''}> ${a.label}</label>`).join('')}</fieldset>
        <details ${isNew ? '' : 'open'}><summary class="lbl">Regole personalizzate</summary><div class="stack" style="margin-top:10px">
          <div><label class="lbl" for="em-role">Ruolo</label><select id="em-role">${Object.entries(ROLES).map(([k, l]) => `<option value="${k}" ${x.role === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div><label class="lbl" for="em-policy">Livello di protezione</label><select id="em-policy">${Object.entries(F.POLICIES).map(([k, p]) => `<option value="${k}" ${x.policy === k ? 'selected' : ''}>${p.label}${k === 'strict' ? ' – blocca anche i casi dubbi' : k === 'relaxed' ? ' – avvisa ma non blocca' : ' – consigliato'}</option>`).join('')}</select></div>
          <div><label class="lbl" for="em-unlock">Chi può sbloccare un sito bloccato</label><select id="em-unlock">${Object.entries(UNLOCK).map(([k, l]) => `<option value="${k}" ${x.unlock === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          ${[['notifyDanger', 'Avvisa gli amministratori quando blocchiamo qualcosa'], ['notifyWarning', 'Avvisa anche per i contenuti sospetti'], ['share', 'Mostra agli amministratori il testo dei contenuti bloccati'], ['simple', 'Spiegazioni semplici (meno dettagli tecnici)']].map(([k, l]) =>
            `<label class="layer"><span style="flex:1" class="small">${l}</span><input type="checkbox" class="cb" name="${k}" ${x[k] ? 'checked' : ''}></label>`).join('')}
        </div></details>
        <div class="row wrap"><button class="btn primary" type="submit">${ic('check')} ${isNew ? 'Aggiungi e collega un dispositivo' : 'Salva'}</button>
          ${!isNew && x.id !== meId() ? `<button class="btn ghost" type="button" data-act="del-member" data-id="${x.id}">${ic('trash')} Rimuovi</button>` : ''}</div>
      </form></div></div>`);
  }
  async function saveMember(form) {
    const age = form.querySelector('input[name=age]:checked').value;
    let m = memberOf(form.dataset.id);
    const isNew = !m;
    if (isNew) { m = member('', age); G().members.push(m); }
    const ageChanged = !isNew && m.age !== age;
    m.name = $('#em-name').value.trim() || 'Senza nome';
    m.age = age;
    if (ageChanged) Object.assign(m, { policy: AGES[age].policy, unlock: AGES[age].unlock, notifyDanger: AGES[age].notifyDanger, notifyWarning: AGES[age].notifyWarning, simple: AGES[age].simple, share: AGES[age].share });
    else {
      m.role = $('#em-role').value; m.policy = $('#em-policy').value; m.unlock = $('#em-unlock').value;
      for (const k of ['notifyDanger', 'notifyWarning', 'share', 'simple']) m[k] = form.querySelector(`[name=${k}]`).checked;
    }
    if (!(await saveGroup())) return;
    if (isNew) pairDialog(m.id); else { layer(''); render(); announce('Regole salvate'); }
  }

  /** Collegamento reale: codice dal centro di controllo, QR con l'indirizzo di rete locale, scadenza 15 minuti. */
  async function pairDialog(memberId) {
    const m = memberOf(memberId);
    let r;
    try { r = await hubFetch('/api/pair', { method: 'POST', body: JSON.stringify({ member: memberId }) }); }
    catch (e) { return announce('Impossibile generare il codice: ' + e.message, true); }
    const onLan = !/^(localhost|127\.)/.test(location.hostname);
    const base = onLan ? location.origin : r.lan[0];
    const link = base ? `${base}/app/?pair=${r.code}` : '';
    const code = r.code.replace(/(\d{3})(\d{3})/, '$1 $2');
    layer(`<div class="overlay" data-close><div class="drawer narrow" role="dialog" aria-modal="true" aria-labelledby="pd-t">
      <div class="dhead"><h2 id="pd-t" class="h3">Collega un dispositivo ${ofWhom(m)}</h2><button class="iconbtn" data-close aria-label="Chiudi">${ic('x')}</button></div>
      <div class="dbody">
        <div class="seg" role="tablist" aria-label="Tipo di dispositivo">
          <button role="tab" class="on" aria-selected="true" data-ptype="phone" id="pt-phone">${ic('phone')} Telefono o tablet</button>
          <button role="tab" aria-selected="false" tabindex="-1" data-ptype="pc" id="pt-pc">${ic('monitor')} Computer</button>
        </div>
        <div id="pt-panel" class="stack" style="align-items:center;text-align:center">
          ${link ? `${await qrSvg(link)}<p>Inquadra il codice con la <b>fotocamera</b> del telefono e tocca <b>"Collega"</b>. Oppure apri sul telefono:</p><p class="url">${esc(link)}</p>`
            : `<p class="notice warn">${ic('alert')}<span>I telefoni non possono raggiungere questo centro di controllo: riavvialo con <span class="kbd">npm run start:lan</span> (o pubblicalo con HTTPS) e genera un nuovo codice.</span></p>`}
          <p class="small">Codice di collegamento</p><p class="code" aria-label="Codice ${r.code.split('').join(' ')}">${code}</p>
          <p class="tiny" id="pd-exp">Valido fino alle ${hhmm(new Date(r.expires))} · si può usare una sola volta</p>
        </div>
        <div id="pc-panel" class="stack" hidden>
          <p class="small">Sul computer da proteggere scarica ed esegui l'installatore: è già collegato ${m?.id === meId() ? 'a te' : 'a ' + esc(m?.name || 'questa persona')}.</p>
          <button class="btn primary" data-act="install-other" data-member="${memberId}">${ic('download')} Scarica l'installatore</button>
        </div>
        <button class="btn primary" data-close>${ic('check')} Fatto</button>
      </div></div></div>`);
    // Aggiorna l'elenco quando il dispositivo si collega
    const t0 = st.devices.length;
    const poll = setInterval(async () => {
      if (!$('#pd-t')) return clearInterval(poll);
      await loadDevices();
      if (st.devices.length > t0) { clearInterval(poll); $('#pd-exp').innerHTML = `<span class="badge b-safe">${ic('check')} Dispositivo collegato: ${esc(st.devices[st.devices.length - 1].name)}</span>`; announce('Dispositivo collegato'); }
    }, 2500);
  }

  /* ---------------------------------------------------------------- impara */
  V.learn = () => {
    const rules = window.FSGame ? FSGame.rules() : [];
    return `${topbar('Impara', 'Allenati con esempi simulati a riconoscere da solo le offerte pericolose')}
    <section class="learn-hero" aria-labelledby="lh-t">
      <div class="lh-ic" aria-hidden="true">🕵️</div>
      <div><h2 id="lh-t">Occhio alla truffa</h2>
        <p>4 esempi inventati ma realistici: messaggi, pubblicità e siti di vendita. Per ognuno decidi se ti fideresti. <b>Nessun tempo, nessun punteggio:</b> se sbagli, ne parliamo insieme e lo riproviamo.</p>
        <button class="btn primary big xl" data-act="game">${ic('play')} ${rules.length ? 'Fai un altro giro' : 'Inizia l\'allenamento'}</button></div>
    </section>
    ${rules.length ? `<section class="card" style="margin-top:18px" aria-labelledby="rules-t"><h2 id="rules-t">🏅 Le tue Regole d'Oro del Buon Senso</h2>
      <ol class="gold-rules">${rules.map(r => `<li>${esc(r)}</li>`).join('')}</ol>
      <div class="row wrap">${speakBtn(rules.join(' '), 'Ascolta le regole')}</div></section>` : ''}
    <div class="card flat tip" style="margin-top:18px"><div class="row wrap" style="gap:14px">${ic('call')}<div style="flex:1;min-width:220px"><b>Hai già comprato o preso un farmaco sospetto?</b><p class="small">Non usarlo e parlane con il medico o il farmacista. Puoi segnalarlo ad AIFA o ai Carabinieri NAS chiamando il 112.</p></div></div></div>
    <details class="card" style="margin-top:18px"><summary><h2 style="display:inline">Approfondisci: dati e rischi</h2></summary>
      <div class="grid g-3" style="margin-top:14px">${EDU.FACTS.map(f => `<div class="card flat stat"><p class="n" style="color:var(--danger)">${f.n}</p><p class="small">${esc(f.t)}</p><p class="tiny" style="margin-top:6px">Fonte: <a href="${EDU.SOURCES[f.src].url}" target="_blank" rel="noopener">${EDU.SOURCES[f.src].label}</a></p></div>`).join('')}</div>
      <h3 style="margin:18px 0 10px">Come comprare farmaci in sicurezza</h3>
      <ol class="grid g-2 steps-big">${EDU.SAFE_STEPS.map((x, i) => `<li class="card flat"><span class="num" aria-hidden="true">${i + 1}</span><h3>${esc(x.t)}</h3><p class="small muted" style="margin-top:6px">${esc(x.d)}</p></li>`).join('')}</ol>
      <h3 style="margin:18px 0 10px">I rischi, farmaco per farmaco</h3>
      <div class="grid g-2">${Object.values(EDU.TOPICS).map(t => `<details class="card flat topic"><summary><h3>${esc(t.title)}</h3></summary><ul class="risks">${t.risks.map(r => `<li>${esc(r)}</li>`).join('')}</ul></details>`).join('')}</div>
    </details>
    <details class="card" style="margin-top:18px" aria-labelledby="src-t"><summary><h2 style="display:inline">Fonti e dati ufficiali</h2></summary>${sourcesSection()}</details>`;
  };

  /* --------------------------------------------------------------- fonti */
  function sourcesSection() {
    const meta = F.stats.meta, src = id => meta?.sources.find(s => s.id === id);
    const dataset = (i, t, s, by, use) => `<div class="card stack"><div class="row"><span class="badge b-brand">${ic(i)}</span><span class="tiny">${by}</span></div><div class="stat" style="padding:0"><p class="n">${s ? nf(s.records) : '—'}</p><p class="l" style="margin:0">${t}</p></div><p class="small muted">${use}</p>${s ? `<a class="tiny" href="${s.url}" target="_blank" rel="noopener">${ic('external')} File sorgente</a>` : ''}</div>`;
    const ref = (i, t, by, url, pts) => `<a class="card click" href="${url}" target="_blank" rel="noopener" style="text-decoration:none;color:inherit;display:block"><span class="row" style="margin-bottom:10px"><span class="badge b-brand" style="white-space:normal;min-width:0">${ic(i)} ${by}</span><span style="margin-left:auto;color:var(--ink-3)">${ic('external')}<span class="sr-only">(si apre in una nuova finestra)</span></span></span><span class="h3">${t}</span><ul class="small muted" style="margin:10px 0 0;padding-left:18px">${pts.map(p => `<li style="margin:4px 0">${p}</li>`).join('')}</ul></a>`;
    return `<div class="section-title"><h2 id="src-t">Su cosa si basano i controlli</h2></div>
      <div class="grid g-3">
        ${dataset('building', 'Farmacie attive', src('farmacie'), 'Ministero della Salute – open data', 'Per verificare la Partita IVA di chi vende.')}
        ${dataset('building', 'Parafarmacie attive', src('parafarmacie'), 'Ministero della Salute – open data', 'Anche le parafarmacie possono vendere online farmaci senza ricetta.')}
        ${dataset('database', 'Medicinali autorizzati', src('aifa-confezioni'), 'AIFA – banca dati confezioni', 'Per sapere se un farmaco esiste in Italia e se richiede ricetta.')}
      </div>
      <p class="tiny" style="margin-top:10px">Dati del ${meta ? new Date(meta.updated).toLocaleDateString('it-IT') : '—'} (aggiornamento: <span class="kbd">npm run update-data</span>) · Lista nera: ${F.stats.blocklist} siti, ${st.hub.ok ? 'condivisa dal centro di controllo e aggiornata a ogni blocco' : 'locale'}.</p>
      <div class="section-title"><h2>Riferimenti normativi e studi</h2></div>
      <div class="grid g-2">
        ${ref('scale', 'D.Lgs. 19 febbraio 2014, n. 17', 'Gazzetta Ufficiale', 'https://www.gazzettaufficiale.it/eli/id/2014/03/07/14G00027/sg', ['Online si possono vendere solo farmaci senza obbligo di ricetta.', 'Solo farmacie e parafarmacie autorizzate, con il logo comune europeo.'])}
        ${ref('megaphone', 'D.Lgs. 24 aprile 2006, n. 219', 'Normattiva', F.SOURCES.dlgs219.url, ['Vietata la pubblicità al pubblico dei medicinali con obbligo di ricetta.'])}
        ${ref('pill', 'Integratori alimentari', 'D.Lgs. 169/2004 · Reg. UE 1169/2011 e 1924/2006', PRD.SOURCES.dlgs169.url, ['Gli integratori non possono dichiarare di curare o prevenire malattie.', 'Solo le indicazioni sulla salute autorizzate dall\'UE.'])}
        ${ref('building', 'Autorizzazione alla vendita online', 'Ministero della Salute', 'https://www.salute.gov.it/new/it/tema/farmacie/autorizzazione-alla-vendita-line/', ['Elenco ufficiale degli esercizi autorizzati alla vendita a distanza.', 'Privati, social e chat non sono canali di vendita ammessi.'])}
        ${ref('shield', 'Contrasto al crimine farmaceutico', 'AIFA', 'https://www.aifa.gov.it/it/web/guest/contrasto-al-crimine-farmaceutico', ['Oltre il 60% dei sequestri riguarda farmaci per la disfunzione erettile.'])}
        ${ref('users', 'Progetto CAPSULE', 'AIFA – Transcrime', 'https://www.aifa.gov.it/-/farmaci-contraffatti-sei-annunci-online-illeciti-su-dieci-non-vengono-riconosciuti', ['Solo il 43% degli annunci illeciti viene riconosciuto dai consumatori.'])}
      </div>`;
  }

  /* ---------------------------------------------------------- impostazioni */
  V.settings = () => {
    const s = st.settings, a = st.adv;
    return `${topbar('Impostazioni', 'È già tutto configurato. Qui puoi adattarlo alle tue esigenze.')}
      <div class="grid g-2" style="align-items:start">
        <section class="card stack" aria-labelledby="acc-t">
          <h2 id="acc-t">Accessibilità e leggibilità</h2>
          <div><label class="lbl" for="fs">${ic('text')} Grandezza del testo: <span id="fs-v">${Math.round(s.fs / 17 * 100)}%</span></label><input id="fs" type="range" min="15" max="26" value="${s.fs}" aria-valuetext="${Math.round(s.fs / 17 * 100)} per cento"></div>
          ${[['contrast', 'Contrasto elevato', 'Testi più scuri e bordi marcati'], ['simple', 'Linguaggio semplice', 'Meno numeri e dettagli tecnici'], ['speak', 'Leggi ad alta voce i risultati', 'Usa la sintesi vocale del dispositivo']].map(([k, t, d]) =>
            `<div class="layer"><div style="flex:1"><b class="small">${t}</b><div class="tiny">${d}</div></div>${sw(s[k], `data-set="${k}"`, t)}</div>`).join('')}
          <div class="layer"><div style="flex:1"><b class="small">Animazioni</b></div><div class="row" role="radiogroup" aria-label="Animazioni">${[['auto', 'Automatico'], ['reduce', 'Ridotte']].map(([k, l]) => `<button class="chip ${s.motion === k ? 'on' : ''}" role="radio" aria-checked="${s.motion === k}" data-motion="${k}">${l}</button>`).join('')}</div></div>
          <div class="layer"><div style="flex:1"><b class="small">Aspetto</b></div><div class="row" role="radiogroup" aria-label="Aspetto">${[['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']].map(([k, l]) => `<button class="chip ${s.theme === k ? 'on' : ''}" role="radio" aria-checked="${s.theme === k}" data-theme-set="${k}">${l}</button>`).join('')}</div></div>
        </section>
        <section class="card stack" aria-labelledby="prot-t">
          <h2 id="prot-t">Protezione su questo dispositivo</h2>
          <div data-region="layers2">${REGION.layers2()}</div>
          ${(() => { const [k, d] = notifState(); return `<div class="layer"><div style="flex:1"><b class="small">Notifiche</b><div class="tiny" id="notif-d" role="status">${esc(d)}</div></div>
            ${k === 'on' ? `<span class="badge b-safe">${ic('check')} Attive</span><button class="btn sm" data-act="notif-test">${ic('bell')} Prova</button>` : k === 'off' ? `<button class="btn sm" data-act="notif">${ic('bell')} Attiva</button>` : `<span class="badge b-warning">Non attive</span>${k === 'denied' && NATIVE ? `<button class="btn sm" data-act="notif">${ic('bell')} Apri impostazioni</button>` : ''}`}</div>`; })()}
          ${!NATIVE && !mobile() ? '<p class="tiny">Il blocco di pubblicità e popup si attiva dal pannello dell\'estensione (icona di FarmaScudo nel browser).</p>' : ''}
        </section>
        <section class="card stack" aria-labelledby="adv-t">
          <h2 id="adv-t">${ic('sliders')} Configurazione avanzata</h2>
          <p class="small muted">Per utenti esperti, amministratori e bisogni particolari.</p>
          <div class="layer"><div style="flex:1"><b class="small">Soglie personalizzate</b><div class="tiny">Sostituiscono il livello di protezione nei controlli di questa app</div></div>${sw(a.custom, 'data-adv="custom"', 'Soglie personalizzate')}</div>
          <div ${a.custom ? '' : 'hidden'} class="stack">
            <div><label class="lbl" for="t-block">Blocca da punteggio: <span id="t-block-v">${a.block_t}</span></label><input id="t-block" type="range" min="20" max="100" value="${a.block_t}"></div>
            <div><label class="lbl" for="t-warn">Avvisa da punteggio: <span id="t-warn-v">${a.warn_t}</span></label><input id="t-warn" type="range" min="5" max="80" value="${a.warn_t}"></div>
          </div>
          <div><label class="lbl" for="allow">Siti sempre consentiti (uno per riga)</label><textarea id="allow" rows="3" style="min-height:80px" placeholder="es. farmaciadifiducia.it">${esc(canAdmin() && G() ? (G().allow || []).join('\n') : a.allow)}</textarea></div>
          <div><label class="lbl" for="block">Siti sempre bloccati (uno per riga)</label><textarea id="block" rows="3" style="min-height:80px">${esc(canAdmin() && G() ? (G().block || []).join('\n') : a.block)}</textarea></div>
          ${canAdmin() && G() ? `<p class="tiny">Valgono per tutto il gruppo: estensioni, servizi di sistema e telefoni.</p>
          <div><b class="small">Siti imparati dalla lista nera</b><p class="tiny">FarmaScudo li ha bloccati analizzando le loro pagine. Se uno è lecito, toglilo: verrà anche consentito.</p><div id="learned" class="stack" style="gap:6px;margin-top:6px" aria-live="polite"><span class="tiny">Caricamento…</span></div></div>` : ''}
          <div class="row wrap"><button class="btn sm" data-act="save-adv">${ic('check')} Salva</button>${!NATIVE || NATIVE.saveText ? `<button class="btn sm" data-act="export">${ic('download')} Esporta configurazione</button>` : ''}</div>
        </section>
        <section class="card stack" aria-labelledby="pri-t">
          <h2 id="pri-t">Privacy e account</h2>
          ${[['lock', 'Analisi sul dispositivo', 'Testi, screenshot e video non lasciano mai il dispositivo.'], ['database', 'Solo dati pubblici', 'Scarichiamo soltanto open data di Ministero della Salute e AIFA.'], ['bell', 'Avvisi essenziali', 'Agli amministratori arriva solo l\'esito, non la tua navigazione.']]
            .map(([i, t, d]) => `<div class="layer" style="align-items:flex-start">${ic(i)}<div><b class="small">${t}</b><div class="tiny">${d}</div></div></div>`).join('')}
          ${st.dev ? `<p class="small">Collegato come <b>${esc(devLabel(st.dev.id))}</b> · ${ROLES[st.role]}</p>
            <div class="row wrap"><button class="btn sm" data-act="leave">${ic('link')} Scollega questo dispositivo</button>${canAdmin() ? `<button class="btn sm danger" data-act="reset">${ic('trash')} Azzera il centro di controllo</button>` : ''}</div>` : ''}
          <p class="tiny">FarmaScudo 1.1</p>
        </section>
      </div>`;
  };
  REGION.layers2 = () => {
    const row = (t, d, ok, action = '') => `<div class="layer"><div style="flex:1"><b class="small">${t}</b><div class="tiny">${d}</div></div>${ok ? `<span class="badge b-safe">${ic('check')} Attivo</span>` : action}</div>`;
    if (NATIVE) return row('Protezione del telefono', st.vpn === 'on' ? 'Attiva: controlla i siti visitati da tutte le app (VPN locale: il traffico non lascia il telefono)' : 'Non attiva', st.vpn === 'on', `<button class="btn sm primary" data-act="vpn">${ic('shieldCheck')} Proteggi</button>`)
      + (st.vpn === 'on' && NATIVE.overlayState ? (() => { const o = NATIVE.overlayState(); return `<div class="layer"><div style="flex:1"><b class="small">Pagina di blocco sopra il browser</b><div class="tiny">${o === 'on' ? 'Attiva: quando un sito viene bloccato si apre la spiegazione, come sul computer' : o === 'off' ? 'Disattivata: resta la notifica' : 'Serve il permesso «Mostra sopra altre app». Senza, il sito risulta solo «non raggiungibile» e arriva una notifica.'}</div></div>${o === 'on' ? `<span class="badge b-safe">${ic('check')} Attiva</span><button class="btn sm ghost" data-act="overlay-off">Disattiva</button>` : `<button class="btn sm primary" data-act="overlay">${ic('shieldCheck')} Attiva</button>`}</div>`; })() : '')
      + (st.vpn === 'on' ? `<div class="layer"><div style="flex:1"><b class="small">Anche dopo il riavvio</b><div class="tiny">Impostazioni → VPN → FarmaScudo → «VPN sempre attiva»</div></div><button class="btn sm" data-act="vpn-always">${ic('settings')} Apri</button><button class="btn sm ghost" data-act="vpn-off">Disattiva</button></div>` : '')
      + `<div class="layer"><div style="flex:1"><b class="small">Centro di controllo</b><div class="tiny">${esc(NATIVE.hub() || 'Non collegato: solo controlli manuali')}</div></div><button class="btn sm" data-act="native-hub">${ic('link')} ${NATIVE.hub() ? 'Cambia' : 'Collega'}</button></div>`;
    if (mobile()) return row('Protezione del browser', st.proxy ? 'Attiva sulla rete di casa (proxy del centro di controllo)' : 'Da attivare nelle impostazioni Wi‑Fi', st.proxy, `<button class="btn sm" data-act="install">${ic('download')} Attiva</button>`);
    const a = st.agent;
    return row('Estensione del browser', st.ext ? `Versione ${esc(st.ext)}: blocca siti, inserzioni, messaggi e video` : 'Non rilevata in questo browser (se l\'hai appena installata, ricarica la pagina)', !!st.ext, `<button class="btn sm" data-act="install">${ic('download')} Installa</button>`)
      + row('Servizio di sistema', a ? `${a.mode === 'gestita' ? 'Collegato al centro di controllo' : 'Autonomo'} · ${a.ocr ? 'legge gli screenshot' : 'per leggere gli screenshot installa tesseract'}` : 'Non installato', !!a, `<button class="btn sm" data-act="install">${ic('download')} Installa</button>`)
      + (a ? `<div class="layer"><div style="flex:1"><b class="small">Blocco per tutte le app</b><div class="tiny">${a.systemBlock ? 'Attivo: i siti in lista nera sono bloccati anche fuori dal browser' : 'Non attivo (facoltativo): blocca i siti in lista nera anche fuori dal browser. Si attiva reinstallando con l\'opzione «Blocco per tutte le app», che chiede la password di amministratore.'}</div></div>${a.systemBlock ? `<span class="badge b-safe">${ic('check')} Attivo</span>` : `<span class="badge b-info">Facoltativo</span>`}</div>` : '');
  };
  /** Lista nera condivisa dal centro e siti vietati dal gruppo: valgono anche nei controlli fatti nell'app. */
  let sharedBL = [], groupBL = null;
  async function seedLists() {
    try { const b = await hubFetch('/api/blocklist'); sharedBL = (b.domains || []).filter(d => F.learnable(d)); F.addToBlocklist(sharedBL); } catch { /* offline */ }
    const nb = G()?.block || st.policy?.block || [];
    // Siti tolti da «sempre bloccati» del gruppo: si sbloccano, ma non se sono nella lista nera verificata, in quella condivisa o in quella personale
    if (groupBL) {
      const norm = d => String(d.domain || d).toLowerCase().replace(/^www\./, '');
      const keep = new Set([...nb, ...sharedBL, ...(window.FS_BLOCKLIST || []), ...st.adv.block.split(/[\s,]+/)].filter(Boolean).map(norm));
      F.removeFromBlocklist(groupBL.filter(d => !keep.has(norm(d))));
    }
    groupBL = [...nb];
    F.addToBlocklist(nb);
    const allow = G()?.allow || st.policy?.allow || [];
    if (allow.length) F.removeFromBlocklist(allow);
    if (NATIVE?.rulesChanged) NATIVE.rulesChanged();
  }
  async function loadLearned() {
    const box = $('#learned'); if (!box) return;
    try {
      const { learned } = await hubFetch('/api/learned');
      box.innerHTML = learned.length ? learned.map(h => `<div class="layer"><span class="small" style="flex:1;overflow-wrap:anywhere">${esc(h)}</span><button class="btn sm ghost" data-act="unlearn" data-host="${esc(h)}">${ic('check')} Consenti</button></div>`).join('') : '<span class="tiny">Nessun sito imparato.</span>';
    } catch { box.innerHTML = '<span class="tiny">Centro di controllo non raggiungibile.</span>'; }
  }
  /** Stato reale delle notifiche e cosa fare. */
  function notifState() {
    if (NATIVE) { const n = NATIVE.notifState(); return n === 'granted' ? ['on', 'Attive: ricevi un avviso quando viene bloccato qualcosa'] : n === 'denied' ? ['denied', 'Spente nelle impostazioni del telefono: tocca «Apri impostazioni» e attiva le notifiche di FarmaScudo'] : ['off', 'Non ancora attive']; }
    if (!('Notification' in window)) return ['na', 'Non supportate da questo browser'];
    if (!window.isSecureContext) return ['insecure', `Il browser permette le notifiche solo da indirizzi sicuri: apri l'app da ${location.port ? `http://localhost:${location.port}` : 'http://localhost'}/app/ su questo computer.`];
    if (Notification.permission === 'granted') return ['on', 'Attive: ricevi un avviso quando viene bloccato qualcosa'];
    if (Notification.permission === 'denied') return ['denied', 'Bloccate dal browser. Per attivarle: clicca il lucchetto (o l\'icona delle impostazioni) a sinistra dell\'indirizzo → Notifiche → Consenti, poi ricarica la pagina.'];
    return ['off', 'Non ancora attive'];
  }

  V.more = () => `${topbar('Altro', 'Tutte le funzioni')}
    <div class="stack">${visibleNav().filter(([id]) => !['home', 'scan', 'activity', 'group'].includes(id)).map(([id, l, i]) => `<button class="card click row" data-go="${id}" style="text-align:left;width:100%">${ic(i)} <b>${navLabel(l)}</b><span style="margin-left:auto" aria-hidden="true">→</span></button>`).join('')}</div>`;

  /* --------------------------------- protezione del browser sul telefono (proxy del centro) */
  function phoneGuide() {
    const pac = `${location.origin}/proxy.pac`;
    const ios = detectOS() === 'iphone';
    layer(`<div class="overlay" data-close><div class="drawer narrow" role="dialog" aria-modal="true" aria-labelledby="pg-t">
      <div class="dhead"><h2 id="pg-t" class="h3">Proteggi il browser del telefono</h2><button class="iconbtn" data-close aria-label="Chiudi">${ic('x')}</button></div>
      <div class="dbody">
        <p class="small">Con un'impostazione del Wi‑Fi, FarmaScudo blocca i siti pericolosi in <b>tutti i browser e le app</b> del telefono quando sei sulla rete di casa. Fuori casa il telefono naviga normalmente.</p>
        <p class="lbl">Indirizzo da inserire</p>
        <pre class="cmd" id="pac-url" tabindex="0">${esc(pac)}</pre>
        <button class="btn primary" data-copy-el="pac-url">${ic('copy')} Copia l'indirizzo</button>
        <ol class="small install-steps">${(ios ? ['Apri <b>Impostazioni → Wi‑Fi</b>', 'Tocca <b>ⓘ</b> accanto alla rete di casa', 'In fondo: <b>Configura proxy → Automatico</b>', 'Incolla l\'indirizzo nel campo <b>URL</b> e tocca <b>Salva</b>']
          : ['Apri <b>Impostazioni → Rete e Internet → Wi‑Fi</b>', 'Tocca la rete di casa, poi l\'icona della matita o <b>Modifica</b>', 'In <b>Opzioni avanzate → Proxy</b> scegli <b>Configurazione automatica</b>', 'Incolla l\'indirizzo nel campo <b>URL PAC</b> e salva']).map(x => `<li>${x}</li>`).join('')}</ol>
        <button class="btn" data-act="recheck">${ic('refresh')} Ho fatto: verifica</button>
        <p id="ig-res" class="small" role="status"></p>
        <p class="tiny">Sui siti cifrati (https) il telefono mostra un errore di connessione al posto della pagina pericolosa: l'avviso con la spiegazione arriva in questa app. Per controllare messaggi e video usa anche «Condividi → FarmaScudo».</p>
      </div></div></div>`);
  }

  /* --------------------------------- installazione con un clic (eseguibile con interfaccia) */
  const OSINST = {
    windows: { label: 'Windows', file: 'FarmaScudo-Installa.exe', key: 'windows' }, mac: { label: 'Mac (Apple Silicon)', key: 'mac' }, linux: { label: 'Linux', key: 'linux' },
  };
  const OTHER_OS = [['windows', 'Windows'], ['windows-arm', 'Windows ARM'], ['mac', 'Mac Apple Silicon'], ['mac-intel', 'Mac Intel'], ['linux', 'Linux'], ['linux-arm', 'Linux ARM']];
  function installerUrl(os, base, code, name, system) {
    const q = new URLSearchParams({ hub: base });
    if (code) q.set('code', code); if (name) q.set('name', name); if (system) q.set('system', '1');
    return `/api/installer/${os}?${q}`;
  }
  /** Guida: scarica l'installatore già configurato (indirizzo del centro + codice) e premi "Installa". */
  async function installGuide(memberId = meId(), forOther = false) {
    const os = forOther ? 'windows' : (detectOS() === 'iphone' || detectOS() === 'android' ? 'windows' : detectOS());
    const onLan = !/^(localhost|127\.)/.test(location.hostname);
    const base = forOther ? (onLan ? location.origin : st.hub.lan[0] || location.origin) : location.origin;
    let code = '';
    if (canAdmin() && st.hub.ok) { try { code = (await hubFetch('/api/pair', { method: 'POST', body: JSON.stringify({ member: memberId }) })).code; } catch { /* senza codice */ } }
    const m = memberOf(memberId);
    const links = () => {
      const name = $('#ig-name')?.value.trim() || '', sys = $('#ig-sys')?.checked;
      $$('[data-inst]').forEach(a => { a.href = installerUrl(a.dataset.inst, base, code, name, sys); });
      const sh = $('#ig-sh'); if (sh) sh.textContent = `curl -fsSL "${base}${installerUrl('linux.sh', base, code, name, sys)}" | sh`;
    };
    const main = os === 'mac' ? 'mac' : os === 'linux' ? 'linux' : 'windows';
    layer(`<div class="overlay" data-close><div class="drawer narrow" role="dialog" aria-modal="true" aria-labelledby="ig-t">
      <div class="dhead"><h2 id="ig-t" class="h3">${forOther ? `Proteggi un computer di ${esc(m?.name || '')}` : 'Installa la protezione su questo computer'}</h2><button class="iconbtn" data-close aria-label="Chiudi">${ic('x')}</button></div>
      <div class="dbody">
        <p class="small">${forOther ? 'Apri questo link sul computer da proteggere, oppure invia il file scaricato.' : 'Un solo programma installa tutto: servizio di sistema con avvio automatico ed estensione nei browser.'} ${code ? `Il collegamento al gruppo è già incluso (valido fino alle ${hhmm(new Date(Date.now() + 15 * 60e3))}).` : ''}</p>
        <a class="btn primary big xl" data-inst="${main}" download>${ic('download')} Scarica per ${OSINST[main].label}</a>
        <ol class="small install-steps">
          <li>Apri il file scaricato${main === 'mac' ? ' (si estrae da solo) e poi «Installa FarmaScudo»' : main === 'linux' ? ' (oppure usa il comando qui sotto)' : ''}</li>
          <li>Premi <b>Installa</b>: fa tutto da solo</li>
        </ol>
        <p class="tiny">${main === 'windows' ? 'Se Windows mostra «PC protetto da Windows»: <b>Ulteriori informazioni → Esegui comunque</b> (il programma non è ancora firmato digitalmente).'
          : main === 'mac' ? 'Se macOS non lo apre: <b>Impostazioni di Sistema → Privacy e sicurezza → Apri comunque</b> (il programma non è ancora firmato da Apple).'
            : 'Il file scaricato va reso eseguibile (proprietà → «Consenti l\'esecuzione») oppure usa il comando del terminale.'}</p>
        <details><summary class="small">Personalizza</summary><div class="stack" style="margin-top:10px">
          <div><label class="lbl" for="ig-name">Nome del computer</label><input id="ig-name" type="text" placeholder="es. PC della cucina" autocomplete="off"></div>
          <label class="layer"><span style="flex:1" class="small"><b>Blocco per tutte le app</b><br><span class="tiny">Blocca i siti pericolosi anche fuori dal browser (chiede la password di amministratore)</span></span><input id="ig-sys" type="checkbox" class="cb"></label>
          <p class="small"><b>Altri sistemi</b></p>
          <div class="row wrap">${OTHER_OS.map(([k, l]) => `<a class="btn sm" data-inst="${k}" download>${ic('download')} ${l}</a>`).join('')}</div>
          <p class="small"><b>Linux da terminale</b></p><pre class="cmd" id="ig-sh" tabindex="0"></pre>
          <button class="btn sm" data-copy-el="ig-sh">${ic('copy')} Copia il comando</button>
        </div></details>
        ${forOther ? '' : `<div class="row wrap"><button class="btn" data-act="recheck">${ic('refresh')} Ho installato: ricontrolla</button></div><p id="ig-res" class="small" role="status"></p>`}
      </div></div></div>`);
    links();
    $('#ig-name')?.addEventListener('input', links);
    $('#ig-sys')?.addEventListener('change', links);
  }

  /* ------------------------------------------------------- render & eventi */
  const TITLES = { home: 'Scudo', scan: 'Controlla', activity: 'Attività', group: 'Persone e dispositivi', learn: 'Impara', settings: 'Impostazioni', more: 'Altro' };
  function render() {
    st.route = ALIAS[st.route] || st.route;
    if (st.route === 'group' && !canWatch()) st.route = 'home';
    renderNav();
    $('#main').innerHTML = (V[st.route] || V.home)();
    document.title = `${TITLES[st.route] || 'Scudo'} – FarmaScudo`;
    if (st.route === 'scan') drawThumbs();
    if (st.route === 'settings') loadLearned();
    st.feed.forEach(f => { f.fresh = false; });
  }
  function refresh() {
    renderNav();
    $$('#main [data-region]').forEach(el => { const fn = REGION[el.dataset.region]; if (fn && !el.contains(document.activeElement)) el.innerHTML = fn(); });
    st.feed.forEach(f => { f.fresh = false; });
  }
  let lastFocus = null;
  function layer(html) {
    if (html && !$('#layer').innerHTML) lastFocus = document.activeElement;
    $('#layer').innerHTML = html;
    document.body.style.overflow = html ? 'hidden' : '';
    $('.shell').inert = !!html; $('#tabbar').inert = !!html;
    if (html) (($('#layer h1[tabindex]')) || $('#layer [autofocus]') || $('#layer input, #layer button, #layer a'))?.focus();
    else {
      const sel = lastFocus?.dataset?.open ? `[data-open="${lastFocus.dataset.open}"]` : lastFocus?.id ? '#' + CSS.escape(lastFocus.id) : null;
      refresh(); ((lastFocus?.isConnected && lastFocus) || (sel && $(sel)) || $('#main h1'))?.focus(); lastFocus = null; stopSpeak();
    }
  }
  let lastToast = 0;
  function toast(item) {
    if (st.route === 'scan' || Date.now() - lastToast < 8000) return announce(`Bloccato: ${KIND[item.r.kind]?.one || 'contenuto'}`);
    lastToast = Date.now();
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span class="ti" aria-hidden="true">${ic('shieldX')}</span><button class="tb" data-open="${item.id}"><b>Bloccato: ${esc(titleOf(item).slice(0, 44))}</b><span>${KIND[item.r.kind]?.one || ''}${memberOf(item.member) ? ' · ' + esc(memberOf(item.member).name) : ''} · ${esc(devLabel(item.device))}</span></button><button class="tx" aria-label="Chiudi avviso">${ic('x')}</button>`;
    el.querySelector('.tx').onclick = () => el.remove();
    el.querySelector('.tb').addEventListener('click', () => el.remove());
    $('#toasts').prepend(el);
    let t = setTimeout(() => el.remove(), 9000);
    el.onmouseenter = el.onfocusin = () => clearTimeout(t);
    el.onmouseleave = () => { t = setTimeout(() => el.remove(), 4000); };
    announce(`Bloccato: ${KIND[item.r.kind]?.one || 'contenuto'}`);
    while ($('#toasts').children.length > 3) $('#toasts').lastChild.remove();
  }
  function systemNotify(item) {
    const m = memberOf(item.member);
    if (NATIVE) return NATIVE.notify(`FarmaScudo: ${item.r.level === 'danger' ? 'bloccata un\'offerta pericolosa' : 'contenuto sospetto'}`, `${m && m.id !== meId() ? m.name + ' · ' : ''}${titleOf(item)} · ${item.r.signals[0]?.label || ''}`, 'activity');
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try { new Notification(`FarmaScudo: ${item.r.level === 'danger' ? 'bloccata un\'offerta pericolosa' : 'contenuto sospetto'}`, { body: `${m && m.id !== meId() ? m.name + ' · ' : ''}${titleOf(item)} · ${item.r.signals[0]?.label || ''}`, icon: 'icons/icon-192.png', tag: 'fs-' + item.id }); } catch { /* notifiche non disponibili */ }
  }
  function applySettings() {
    const s = st.settings, root = document.documentElement;
    root.style.setProperty('--fs', s.fs + 'px');
    if (s.contrast) root.dataset.contrast = 'high'; else delete root.dataset.contrast;
    if (s.theme === 'auto') delete root.dataset.theme; else root.dataset.theme = s.theme;
    if (reduced()) root.dataset.motion = 'reduce'; else delete root.dataset.motion;
    store.set('settings', s);
  }

  async function readFile(file) {
    if (!file) return;
    OUT = '#ck-out';
    const isVideo = file.type.startsWith('video/');
    if (!isVideo && !file.type.startsWith('image/')) return announce('Formato non supportato: scegli un\'immagine o un video');
    if (st.route !== 'scan') go('scan', false);
    if (isVideo) {
      progressUI('Preparo il video…');
      try { await scanVideo(await videoFrames(file), { label: 'Video' }); } catch { manualFallback('', 'Questo browser non riesce ad aprire il video: prova un altro formato, uno screenshot, oppure'); }
      return;
    }
    const img = new Image(); img.src = URL.createObjectURL(file);
    try { await once(img, 'load'); await scanImage(img, { label: 'Immagine' }); }
    catch { announce('Immagine non leggibile: prova con uno screenshot JPG o PNG', true); manualFallback('', 'Non riesco ad aprire questa immagine (formato non supportato, ad esempio HEIC): prova con uno screenshot JPG o PNG, oppure'); }
    finally { URL.revokeObjectURL(img.src); }
  }

  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-prod],[data-lookup],[data-go],[data-open],[data-block],[data-close],[data-act],[data-filter],[data-sample],[data-set],[data-theme-set],[data-motion],[data-shot],[data-vid],[data-quiz],[data-speak],[data-edit],[data-mode-set],[data-adv],[data-ob],[data-pair],[data-unpair],[data-copy],[data-copy-el],[data-ptype],[data-allow]');
    if (!t) return;
    const d = t.dataset;
    if ('close' in d) { if (t === e.target || t.closest('button,a')) layer(''); return; }
    if (d.go) { if ($('#layer').innerHTML && !$('.onb')) layer(''); return go(d.go); }
    if (d.open) { e.stopPropagation(); return openDetail(d.open); }
    if (d.block) return openBlock(d.block);
    if (d.filter) { st.filter = d.filter; return render(); }
    if (d.prod) { OUT = '#ck-out'; const s = SH.PRODUCTS.find(x => x.id === d.prod); return scanImage(SH.draw(s.spec, 2), { known: SH.shotText(s), label: 'Foto del prodotto' }); }
    if (d.lookup) { $('#ck-text').value = d.lookup + (d.pa ? ' ' + d.pa.toLowerCase() : ''); $('#ck-sugg').innerHTML = ''; return runCheck(); }
    if (d.shot) { OUT = '#ck-out'; const s = SH.SHOTS.find(x => x.id === d.shot); return scanImage(SH.draw(s.spec, 2), { known: SH.shotText(s), label: s.label, kindHint: s.kind }); }
    if (d.vid) { OUT = '#ck-out'; const v = SH.VIDEOS.find(x => x.id === d.vid); return scanVideo(v.frames.map((_, i) => SH.videoFrame(v, i, 1.5)), { known: SH.videoText(v), label: v.label }); }
    if (d.sample) { $('#ck-text').value = FS_SAMPLE(d.sample).text; return runCheck(); }
    if (d.quiz) {
      const box = t.closest('fieldset.quiz'); if (!box || box.dataset.done) return;
      box.dataset.done = 1;
      $$('.qopt', box).forEach(b => { b.disabled = true; if (b.dataset.ok === 'true') b.classList.add('ok'); });
      if (d.ok !== 'true') t.classList.add('ko');
      $('.qres', box).innerHTML = `${d.ok === 'true' ? '✅ <b>Esatto!</b>' : '❌ <b>Non proprio.</b>'} ${esc(d.explain)}`;
      return;
    }
    if (d.speak) return t.classList.contains('speaking') ? stopSpeak() : speak(d.speak, t);
    if (d.copyEl) { try { await navigator.clipboard.writeText($('#' + d.copyEl).textContent); t.innerHTML = `${ic('check')} Copiato`; } catch { announce('Copia non riuscita'); } return; }
    if (d.copy) { try { await navigator.clipboard.writeText(d.copy); t.innerHTML = `${ic('check')} Copiato`; announce('Copiato'); } catch { announce('Copia non riuscita: seleziona il testo a mano'); } return; }
    if (d.edit) return editMember(d.edit);
    if (d.pair) return pairDialog(d.pair);
    if (d.unpair) { if (!confirm('Scollegare questo dispositivo?')) return; await hubFetch('/api/devices/' + d.unpair, { method: 'DELETE' }).catch(() => {}); await loadDevices(); return render(); }
    if (d.allow) {
      st.adv.allow = [st.adv.allow, d.allow].filter(Boolean).join('\n'); store.set('adv', st.adv);
      if (canAdmin() && G()) { G().allow = [...new Set([...(G().allow || []), d.allow])]; await saveGroup(); await hubFetch('/api/learned/' + encodeURIComponent(d.allow), { method: 'DELETE' }).catch(() => {}); }
      F.removeFromBlocklist([d.allow]);
      t.outerHTML = `<span class="badge b-info" role="status">${ic('check')} ${esc(d.allow)} consentito ${canAdmin() && G() ? 'per tutto il gruppo' : 'su questa app'}</span>`; return;
    }
    if (d.ptype) {
      $$('[data-ptype]').forEach(b => { const on = b === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
      $('#pt-panel').hidden = d.ptype !== 'phone'; $('#pc-panel').hidden = d.ptype !== 'pc'; return;
    }
    if (d.modeSet) { if (G().mode === d.modeSet) return; G().mode = d.modeSet; G().name = MODES[d.modeSet].label; await saveGroup(); render(); announce('Tipo di protezione: ' + MODES[d.modeSet].label); return; }
    if (d.adv) { st.adv[d.adv] = !st.adv[d.adv]; store.set('adv', st.adv); return render(); }
    if (d.set) { st.settings[d.set] = !st.settings[d.set]; applySettings(); render(); $(`[data-set="${d.set}"]`)?.focus(); return; }
    if (d.themeSet) { st.settings.theme = d.themeSet; applySettings(); render(); $(`[data-theme-set="${d.themeSet}"]`)?.focus(); return; }
    if (d.motion) { st.settings.motion = d.motion; applySettings(); render(); $(`[data-motion="${d.motion}"]`)?.focus(); return; }
    if (d.ob) return onboardAction(d.ob, t);
    switch (d.act) {
      case 'analyze': return runCheck();
      case 'manual': { const text = $('#ck-manual').value.trim(); if (text) finishMedia(text, { label: 'Screenshot', fromOcr: false, preview: '' }); return; }
      case 'reanalyze': { const preview = $(`${OUT} .shot-prev, ${OUT} .frames`)?.outerHTML || ''; finishMedia($('#ocr-text').value, { label: d.label || 'Screenshot', kindHint: d.kind, fromOcr: true, preview }); return; }
      case 'unlearn': {
        if (!confirm(`Togliere ${d.host} dalla lista nera e consentirlo per tutto il gruppo?`)) return;
        try { await hubFetch('/api/learned/' + encodeURIComponent(d.host), { method: 'DELETE' }); F.removeFromBlocklist([d.host]); await loadMe(); announce(d.host + ' consentito'); loadLearned(); } catch (err) { announce(err.message, true); }
        return;
      }
      case 'native-forget': if (st.dev) await hubFetch('/api/devices/' + st.dev.id, { method: 'DELETE' }).catch(() => {}); store.set('device', null); NATIVE.setDevice(''); NATIVE.forget(); return;
      case 'add-member': return editMember(null);
      case 'del-member': { G().members = G().members.filter(m => m.id !== d.id); await saveGroup(); await loadDevices(); layer(''); return render(); }
      case 'game': return window.FSGame?.open(() => { if (st.route === 'learn') { render(); $('#main [data-act=game]')?.focus(); } });
      case 'install': return NATIVE ? protectPhone() : mobile() ? phoneGuide() : installGuide();
      case 'vpn': return protectPhone();
      case 'leave-block': layer(''); if (NATIVE?.leaveBlock) NATIVE.leaveBlock(); return;
      case 'overlay': NATIVE.requestOverlay(); setTimeout(() => { const l2 = $('[data-region="layers2"]'); if (l2) l2.innerHTML = REGION.layers2(); }, 1500); return;
      case 'overlay-off': NATIVE.setBlockScreen(false); { const l2 = $('[data-region="layers2"]'); if (l2) l2.innerHTML = REGION.layers2(); } return;
      case 'vpn-off': NATIVE.unprotect(); return;
      case 'vpn-always': NATIVE.alwaysOn(); return;
      case 'native-hub': return nativeConnect();
      case 'install-other': return installGuide(d.member, true);
      case 'recheck': { await detectLocal(); $('#ig-res').textContent = mobile() ? (st.proxy ? '✓ Protezione del browser attiva' : 'Non ancora attiva: controlla l\'indirizzo e che il telefono sia sulla rete di casa') : `Estensione: ${st.ext ? 'attiva' : 'non trovata'} · Servizio di sistema: ${st.agent ? 'attivo' : 'non trovato'}`; refresh(); return; }
      case 'notif': {
        if (NATIVE) {
          window.FSNative.onNotif = s => { announce(s === 'granted' ? 'Notifiche attive' : 'Notifiche non attivate: puoi attivarle da «Apri impostazioni»', s !== 'granted'); render(); };
          // Negate per sempre: Android non chiede più, si apre la pagina delle notifiche dell'app; al ritorno aggiorniamo lo stato
          if (NATIVE.notifState() === 'denied') { announce('Si apre la pagina delle notifiche di FarmaScudo: attiva «Mostra notifiche» e torna qui.'); const back = () => { if (document.visibilityState !== 'visible') return; document.removeEventListener('visibilitychange', back); if (!$('#layer').innerHTML) render(); }; document.addEventListener('visibilitychange', back); }
          NATIVE.requestNotif(); return;
        }
        let res = 'default';
        try { res = await Promise.race([Notification.requestPermission(), sleep(15000).then(() => 'timeout')]); } catch { /* non supportato */ }
        if (res === 'granted') { try { new Notification('FarmaScudo', { body: 'Notifiche attive: ti avviseremo quando blocchiamo qualcosa.', icon: 'icons/icon-192.png' }); } catch { /* ignora */ } announce('Notifiche attive'); }
        else announce(res === 'denied' ? 'Notifiche bloccate dal browser' : 'Nessuna risposta dal browser: controlla l\'icona delle notifiche accanto all\'indirizzo', true);
        render(); $('#notif-d')?.focus(); return;
      }
      case 'notif-test': { if (NATIVE) { NATIVE.notify('FarmaScudo – prova', 'Le notifiche funzionano.', 'settings'); announce('Notifica di prova inviata'); return; } try { new Notification('FarmaScudo – prova', { body: 'Le notifiche funzionano.', icon: 'icons/icon-192.png' }); announce('Notifica di prova inviata'); } catch { announce('Notifica non riuscita', true); } return; }
      case 'save-adv': {
        const prevBlock = st.adv.block.split(/[\s,]+/).filter(Boolean), nextBlock = $('#block').value.split(/[\s,]+/).filter(Boolean);
        F.removeFromBlocklist(prevBlock.filter(x => !nextBlock.includes(x)));
        st.adv.allow = $('#allow').value; st.adv.block = $('#block').value;
        if (canAdmin() && G()) { G().allow = st.adv.allow.split(/[\s,]+/).filter(Boolean); G().block = st.adv.block.split(/[\s,]+/).filter(Boolean); await saveGroup(); }
        if ($('#t-block')) { st.adv.block_t = +$('#t-block').value; st.adv.warn_t = +$('#t-warn').value; }
        store.set('adv', st.adv); applyCustom(); announce('Configurazione salvata'); t.innerHTML = `${ic('check')} Salvato`; return;
      }
      case 'export': {
        const json = JSON.stringify({ app: 'farmascudo', version: '1.2', group: st.group, settings: st.settings, advanced: st.adv }, null, 2);
        // Nell'app Android il browser interno non scarica file: lo salva o condivide l'app
        if (NATIVE) { if (NATIVE.saveText) NATIVE.saveText('farmascudo-configurazione.json', 'application/json', json); return; }
        const blob = new Blob([json], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'farmascudo-configurazione.json'; a.click(); URL.revokeObjectURL(a.href); return;
      }
      case 'leave': {
        if (!confirm('Scollegare questo dispositivo dal centro di controllo?')) return;
        await hubFetch('/api/devices/' + st.dev.id, { method: 'DELETE' }).catch(() => {});
        store.set('device', null); if (NATIVE) NATIVE.setDevice(''); location.reload(); return;
      }
      case 'reset': {
        if (!confirm('Azzerare il centro di controllo? Tutti i dispositivi verranno scollegati e le regole cancellate.')) return;
        await hubFetch('/api/reset', { method: 'POST' }).catch(() => {});
        store.set('device', null); location.reload(); return;
      }
    }
  });
  document.addEventListener('submit', e => {
    if (e.target.id === 'em-form') { e.preventDefault(); saveMember(e.target); }
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'ck-file') { const f = e.target.files[0]; e.target.value = ''; return readFile(f); }
    if (e.target.name === 'age' && e.target.form?.id === 'em-form' && $('#em-policy')) {
      const a = AGES[e.target.value];
      $('#em-policy').value = a.policy; $('#em-unlock').value = a.unlock;
      for (const k of ['notifyDanger', 'notifyWarning', 'share', 'simple']) e.target.form.querySelector(`[name=${k}]`).checked = a[k];
    }
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'fs') { st.settings.fs = +e.target.value; const p = Math.round(st.settings.fs / 17 * 100); $('#fs-v').textContent = p + '%'; e.target.setAttribute('aria-valuetext', p + ' per cento'); applySettings(); }
    if (e.target.id === 'ck-text') {
      const v = e.target.value.trim();
      const list = v.length >= 3 && v.length < 40 && !URL_RE.test(v) ? PRD.lookup(v, 6) : [];
      $('#ck-sugg').innerHTML = list.length ? `<p class="tiny">Nella banca dati AIFA:</p>${list.map(x => `<button class="chip" data-lookup="${esc(x.name)}" data-pa="${esc(x.pa)}">${ic('pill')} ${esc(x.name)} <span class="tiny">${esc(x.pa.toLowerCase())}</span></button>`).join('')}` : '';
    }
    if (e.target.id === 't-block' || e.target.id === 't-warn') $(`#${e.target.id}-v`).textContent = e.target.value;
  });
  document.addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/') || x.type.startsWith('video/')); if (f) { e.preventDefault(); readFile(f); } });
  document.addEventListener('dragover', e => { if (st.route === 'scan') { e.preventDefault(); $('#drop')?.classList.add('over'); } });
  document.addEventListener('dragleave', () => $('#drop')?.classList.remove('over'));
  document.addEventListener('drop', e => { if (st.route !== 'scan') return; e.preventDefault(); $('#drop')?.classList.remove('over'); readFile(e.dataTransfer.files[0]); });
  document.addEventListener('keydown', e => {
    if (e.target.id === 'ck-text' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runCheck(); return; }
    if (e.key === 'Escape' && $('#layer').innerHTML && !$('.onb')) layer('');
    if (e.key === 'Tab' && $('#layer').innerHTML) {
      const f = $$('#layer button:not([disabled]), #layer a[href], #layer input, #layer select, #layer textarea, #layer summary, #layer [tabindex="0"]').filter(x => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
    if (['ArrowLeft', 'ArrowRight'].includes(e.key) && e.target.getAttribute('role') === 'tab') {
      const tabs = $$('[role="tab"]', e.target.parentElement); const i = tabs.indexOf(e.target);
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      n.click(); n.focus(); e.preventDefault();
    }
  });
  window.addEventListener('hashchange', () => { const r = routeOf(); if (r && r !== st.route) go(r); });

  /* ------------------------------------------ centro di controllo (hub) */
  async function hubFetch(path, opts = {}) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), opts.timeout || 6000);
    try {
      const r = await fetch(path, { ...opts, signal: ctl.signal, headers: { 'Content-Type': 'application/json', ...(st.dev?.token ? { Authorization: 'Bearer ' + st.dev.token } : {}) } });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401 && st.dev) { store.set('device', null); st.dev = null; }
      if (!r.ok) throw new Error(j.error || 'errore ' + r.status);
      return j;
    } finally { clearTimeout(t); }
  }
  async function saveGroup() {
    try { await hubFetch('/api/group', { method: 'PUT', body: JSON.stringify(st.group) }); return true; }
    catch (e) { announce('Non salvato: ' + e.message, true); return false; }
  }
  async function loadDevices() { if (canWatch()) { try { st.devices = await hubFetch('/api/devices'); } catch { /* offline */ } } }
  async function loadMe() {
    const r = await hubFetch('/api/me');
    st.policy = r.policy; st.role = r.role; st.group = r.group || { mode: 'personal', members: [] };
    st.devices = [r.device];
    await loadDevices();
    try { (await hubFetch('/api/events')).reverse().forEach(itemFromEvent); } catch { /* nessun evento */ }
  }
  let es = null;
  function connectStream() {
    if (!st.dev || !('EventSource' in window)) return;
    es?.close();
    es = new EventSource('/api/stream?token=' + encodeURIComponent(st.dev.token));
    es.addEventListener('event', ev => {
      const item = itemFromEvent(JSON.parse(ev.data));
      if (!item) return;
      item.fresh = true;
      const notifyMe = item.member === meId() || (memberOf(item.member)?.notifyDanger && item.r.level === 'danger') || (memberOf(item.member)?.notifyWarning && item.r.level === 'warning');
      // Blocchi di questo dispositivo fatti dal proxy (telefono) o da altri dispositivi del gruppo
      const fromProxy = /rete di casa/.test(item.ad.source || '');
      if (item.r.level === 'danger' && (item.device !== st.dev.id || fromProxy)) toast(item);
      if ((notifyMe || fromProxy) && item.r.level !== 'safe' && (item.device !== st.dev.id || fromProxy)) systemNotify(item);
      if (!$('#layer').innerHTML) refresh();
    });
    es.addEventListener('devices', () => loadDevices().then(() => !$('#layer').innerHTML && refresh()));
    es.addEventListener('group', () => loadMe().then(() => { seedLists(); if (!$('#layer').innerHTML) render(); }).catch(() => {}));
    es.addEventListener('blocklist', ev => F.addToBlocklist(JSON.parse(ev.data).add));
  }

  /* ------------------------------ rilevamento reale di estensione e servizio */
  async function detectLocal() {
    st.ext = document.documentElement.dataset.farmascudoExt || null;
    if (NATIVE) { st.agent = null; st.vpn = NATIVE.protection(); return; }
    if (mobile()) {
      st.agent = null;
      // Protezione del browser del telefono: risponde solo se la navigazione passa dal proxy del centro di controllo
      if (location.protocol === 'http:') {
        try { const c = new AbortController(); setTimeout(() => c.abort(), 2500); st.proxy = (await (await fetch('http://farmascudo.check/', { signal: c.signal, cache: 'no-store' })).json()).ok === true; }
        catch { st.proxy = false; }
      }
      return;
    }
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 1200);
      st.agent = await (await fetch(AGENT + '/status', { signal: ctl.signal })).json();
    } catch { st.agent = null; }
  }

  /* -------------------------------------- configurazione in un clic (reale) */
  function onboarding(pairCode) {
    const configured = st.hub.setup;
    const a11y = `<div class="row wrap" style="justify-content:center" role="group" aria-label="Accessibilità rapida">
        <button class="chip" data-ob="bigtext" aria-pressed="${st.settings.fs > 18}">${ic('text')} Testo più grande</button>
        <button class="chip" data-ob="speak" aria-pressed="${st.settings.speak}">${ic('volume')} Leggi ad alta voce</button>
        <button class="chip" data-ob="simple" aria-pressed="${st.settings.simple}">${ic('info')} Linguaggio semplice</button></div>`;
    const head = `<div class="shield-wrap" aria-hidden="true"><span class="ring"></span><span class="ring"></span><span class="ring"></span><div class="core" id="onb-ic">${ic('shield')}</div></div>`;
    let body;
    if (pairCode || configured) {
      body = `<h1 id="onb-t" tabindex="-1">Collega questo ${mobile() ? 'telefono' : 'dispositivo'}</h1>
        <p>${configured ? 'La protezione è gestita da un centro di controllo. ' : ''}Inserisci il codice di 6 cifre che vedi nell'app di chi amministra (Persone → Collega).</p>${a11y}
        <form id="pair-form" class="pair-form"><label class="lbl" for="pair-code">Codice di 6 cifre</label>
          <input id="pair-code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" pattern="\\d{3} ?\\d{3}" value="${esc(pairCode || '')}" placeholder="123 456" required>
          <label class="lbl" for="pair-name">Nome di questo ${mobile() ? 'telefono' : 'dispositivo'} (puoi cambiarlo)</label><input id="pair-name" type="text" autocomplete="off" value="${esc(deviceName())}">
          <button class="btn primary big xl" type="submit">${ic('link')} Collega</button></form>
        <p id="pair-err" class="small" role="alert"></p>
        ${detectOS() === 'android' && !NATIVE && st.hub.apk ? `<p class="small">Hai l'app FarmaScudo? Protegge tutto il telefono, anche fuori casa.</p>
          <div class="row wrap" style="justify-content:center"><a class="btn light big" href="${esc(appLink(pairCode))}">${ic('phone')} Apri nell'app</a><a class="btn ghost light-ghost" href="/dist/FarmaScudo.apk" download>${ic('download')} Scarica l'app Android</a></div>` : ''}`;
    } else {
      body = `<h1 id="onb-t" tabindex="-1">Proteggiti dai farmaci falsi</h1>
        <p>FarmaScudo blocca i siti, le inserzioni, i messaggi e i video che vendono farmaci in modo illegale o prodotti non conformi. <b>Basta un clic.</b></p>${a11y}
        <button class="btn primary big xl" data-ob="personal">${ic('shieldCheck')} Proteggi questo dispositivo</button>
        <p class="small" style="margin-top:-6px">Impostazioni consigliate · nessun account · i dati restano sul dispositivo</p>
        <div class="ob-alt">
          <button class="ob-card" data-ob="family">${ic('users')}<b>Proteggi tutta la famiglia</b><span>Nonni, figli, ragazzi: regole adatte all'età e avvisi a chi amministra</span></button>
          <button class="ob-card" data-ob="org">${ic('building')}<b>Proteggi un'organizzazione</b><span>Personale e ospiti di aziende, scuole, RSA: gestione centralizzata</span></button>
        </div>
        <button class="btn ghost light-ghost" data-ob="advanced">${ic('sliders')} Configurazione personalizzata</button>`;
    }
    layer(`<div class="onb" role="dialog" aria-modal="true" aria-labelledby="onb-t"><div class="box">${head}${body}</div></div>`);
    $('#pair-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const r = await hubFetch('/api/devices/register', { method: 'POST', body: JSON.stringify({ code: $('#pair-code').value, name: $('#pair-name').value, os: detectOS(), type: 'app' }) });
        st.dev = { id: r.device.id, token: r.device.token, member: r.device.member }; store.set('device', st.dev); if (NATIVE) NATIVE.setDevice(JSON.stringify({ ...st.dev, hub: location.origin }));
        runSetup(null);
      } catch (err) { $('#pair-err').textContent = err.message; $('#pair-code').focus(); }
    });
  }
  /** Link che apre l'app Android già collegata a questo centro (se non è installata, scarica l'app). */
  function appLink(code) {
    const q = `hub=${encodeURIComponent(location.origin)}&code=${String(code || '').replace(/\D/g, '')}`;
    return `intent://pair?${q}#Intent;scheme=farmascudo;package=app.farmascudo;S.browser_fallback_url=${encodeURIComponent(location.origin + '/dist/FarmaScudo.apk')};end`;
  }
  /** App Android: protezione del telefono con la VPN locale (Android chiede conferma una sola volta). */
  function protectPhone() {
    window.FSNative.onProtection = s => { st.vpn = s; refresh(); if ($('[data-region="layers2"]')) $('[data-region="layers2"]').innerHTML = REGION.layers2(); announce(s === 'on' ? 'Protezione del telefono attiva' : 'Protezione del telefono non attiva', s !== 'on'); };
    NATIVE.protect();
  }
  /** App Android senza centro di controllo: indirizzo e codice (oppure solo controlli manuali). */
  function nativeConnect() {
    layer(`<div class="overlay" data-close><div class="drawer narrow" role="dialog" aria-modal="true" aria-labelledby="nc-t">
      <div class="dhead"><h2 id="nc-t" class="h3">Collega l'app al centro di controllo</h2><button class="iconbtn" data-close aria-label="Chiudi">${ic('x')}</button></div>
      <form class="dbody" id="nc-form">
        <p class="small">Il modo più semplice: sul computer apri FarmaScudo → <b>Dispositivi → Collega</b> e inquadra il codice QR con la fotocamera del telefono, poi tocca <b>Apri nell'app</b>.</p>
        <p class="small">Oppure inserisci qui l'indirizzo del centro e il codice di 6 cifre:</p>
        <div><label class="lbl" for="nc-hub">Indirizzo del centro di controllo</label><input id="nc-hub" type="text" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="192.168.1.10:8080" value="${esc(NATIVE.hub() || '')}" required></div>
        <div><label class="lbl" for="nc-code">Codice di collegamento</label><input id="nc-code" inputmode="numeric" maxlength="7" placeholder="123 456" required></div>
        <button class="btn primary big" type="submit">${ic('link')} Collega</button>
        ${NATIVE.hub() ? `<button class="btn ghost" type="button" data-act="native-forget">${ic('trash')} Scollega e usa solo i controlli manuali</button>` : `<button class="btn ghost" type="button" data-close>Usa solo i controlli manuali</button>`}
      </form></div></div>`);
    $('#nc-form').onsubmit = e => { e.preventDefault(); let h = $('#nc-hub').value.replace(/\s+/g, ''); if (!/^https?:\/\//.test(h)) h = 'http://' + h; NATIVE.connect(h.replace(/\/+$/, ''), $('#nc-code').value.replace(/\D/g, '')); };
  }
  async function onboardAction(k, btn) {
    if (k === 'bigtext') { st.settings.fs = st.settings.fs > 18 ? 17 : 21; applySettings(); btn.setAttribute('aria-pressed', st.settings.fs > 18); return; }
    if (k === 'speak') { st.settings.speak = !st.settings.speak; applySettings(); btn.setAttribute('aria-pressed', st.settings.speak); if (st.settings.speak) speak('Lettura ad alta voce attiva. Premi Proteggi questo dispositivo per iniziare.'); return; }
    if (k === 'simple') { st.settings.simple = !st.settings.simple; applySettings(); btn.setAttribute('aria-pressed', st.settings.simple); return; }
    if (k === 'advanced') {
      $('.onb .box').innerHTML = `<h1 id="onb-t" tabindex="-1">Configurazione personalizzata</h1>
        <form id="adv-onb" class="card adv-onb stack">
          <fieldset class="radios"><legend class="lbl">Chi vuoi proteggere?</legend>${Object.entries(MODES).map(([m, x], i) => `<label class="radio"><input type="radio" name="mode" value="${m}" ${i === 0 ? 'checked' : ''}> ${x.label}</label>`).join('')}</fieldset>
          <div><label class="lbl" for="ob-name">Il tuo nome (facoltativo)</label><input id="ob-name" type="text" autocomplete="given-name"></div>
          <fieldset class="radios"><legend class="lbl">La tua età</legend>${Object.entries(AGES).map(([a, x]) => `<label class="radio"><input type="radio" name="age" value="${a}" ${a === 'adult' ? 'checked' : ''}> ${x.label}</label>`).join('')}</fieldset>
          <div><label class="lbl" for="ob-policy">Livello di protezione</label><select id="ob-policy">${Object.entries(F.POLICIES).map(([p, x]) => `<option value="${p}">${x.label}</option>`).join('')}</select></div>
          <button class="btn primary big" type="submit">${ic('shieldCheck')} Attiva la protezione</button>
        </form>`;
      $('#onb-t').focus();
      $('#adv-onb').onsubmit = e => {
        e.preventDefault();
        const f = e.target, age = f.querySelector('[name=age]:checked').value;
        if (age === 'senior' || age === 'child') { st.settings.fs = Math.max(st.settings.fs, 20); st.settings.simple = true; applySettings(); }
        setup(f.querySelector('[name=mode]:checked').value, { name: $('#ob-name').value.trim(), age, policy: $('#ob-policy').value });
      };
      return;
    }
    setup(k, {});
  }
  async function setup(mode, o) {
    const admin = member(o.name || 'Tu', o.age || 'adult', 'admin');
    if (o.policy) admin.policy = o.policy;
    admin.color = '#14857b';
    try {
      const r = await hubFetch('/api/setup', { method: 'POST', body: JSON.stringify({ group: { mode, name: MODES[mode].label, members: [admin] }, device: { name: deviceName(), os: detectOS(), type: 'app' } }) });
      st.dev = { id: r.device.id, token: r.device.token, member: r.device.member }; store.set('device', st.dev); if (NATIVE) NATIVE.setDevice(JSON.stringify({ ...st.dev, hub: location.origin }));
    } catch (e) {
      $('.onb .box').insertAdjacentHTML('beforeend', `<p class="notice warn" role="alert">${ic('alert')}<span>${esc(e.message)}</span></p>`);
      return;
    }
    runSetup(mode);
  }
  /** Passi reali: ognuno mostra lo stato vero (fatto, da completare, non disponibile). */
  async function runSetup(mode) {
    const box = $('.onb .box');
    box.innerHTML = `<div class="shield-wrap" aria-hidden="true"><span class="ring"></span><span class="ring"></span><span class="ring"></span><div class="core" id="onb-ic">${ic('shield')}</div></div>
      <h1 id="onb-t" tabindex="-1">Verifico la protezione</h1><p id="onb-p" role="status">Controllo cosa è già attivo su questo dispositivo.</p><ol class="list" id="onb-list"></ol>`;
    $('#onb-t').focus();
    const list = $('#onb-list');
    const step = async (title, fn) => {
      list.insertAdjacentHTML('beforeend', `<li class="li run"><span class="st" aria-hidden="true"></span><div>${title}<small>…</small></div></li>`);
      const li = list.lastElementChild;
      await sleep(350);
      const [ok, msg] = await fn();
      li.className = 'li ' + (ok === true ? 'done' : 'todo');
      li.querySelector('.st').innerHTML = ic(ok === true ? 'check' : ok === null ? 'info' : 'alert');
      li.querySelector('small').textContent = msg;
    };
    await loadMe().catch(() => {});
    await detectLocal();
    const meta = F.stats.meta, n = id => nf(meta?.sources.find(s => s.id === id)?.records || 0);
    await step('Centro di controllo', async () => [true, `${MODES[G()?.mode || mode || 'personal'].label} · ${devLabel(st.dev.id)} collegato come ${ROLES[st.role].toLowerCase()}`]);
    await step('Dati ufficiali', async () => [!!meta, `${n('aifa-confezioni')} medicinali AIFA · ${n('farmacie')} farmacie e ${n('parafarmacie')} parafarmacie (dati del ${meta ? new Date(meta.updated).toLocaleDateString('it-IT') : '—'})`]);
    if (NATIVE) {
      await step('Controllo di screenshot, foto e video', async () => [true, 'Da qualsiasi app: Condividi → FarmaScudo']);
      await step('Protezione del telefono', async () => st.vpn === 'on' ? [true, 'Attiva in tutte le app, anche fuori casa'] : [false, 'Da attivare con un tocco qui sotto']);
    } else if (mobile()) {
      await step('Controllo di screenshot, foto e video', async () => [true, 'Da qualsiasi app: Condividi → FarmaScudo (installa l\'app dal menu del browser: "Aggiungi a schermata Home")']);
      await step('Protezione del browser', async () => st.proxy ? [true, 'Attiva sulla rete di casa'] : st.hub.proxy ? [false, 'Da attivare nelle impostazioni Wi‑Fi: ti guidiamo noi'] : [null, 'Disponibile quando il centro di controllo è avviato per la rete locale']);
    } else {
      await step('Protezione del browser', async () => st.ext ? [true, `Estensione attiva (v${st.ext})`] : [false, 'Da installare: ti guidiamo noi tra un attimo']);
      await step('Servizio di sistema', async () => {
        if (!st.agent) return [false, 'Da installare: un clic, ti guidiamo noi'];
        // Collegamento automatico del servizio di sistema a questo centro di controllo
        if (st.agent.mode !== 'gestita' && canAdmin()) {
          try {
            const { code } = await hubFetch('/api/pair', { method: 'POST', body: JSON.stringify({ member: meId() }) });
            await fetch(AGENT + '/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hub: location.origin, code }) });
            await detectLocal();
          } catch { /* resta autonomo */ }
        }
        return [true, `Attivo${st.agent.mode === 'gestita' ? ' e collegato' : ''} · ${st.agent.systemBlock ? 'blocco per tutti i browser e le app' : 'notifiche e screenshot'}`];
      });
    }
    await step('Notifiche', async () => {
      if (NATIVE) { if (NATIVE.notifState() === 'default') { await new Promise(res => { window.FSNative.onNotif = res; NATIVE.requestNotif(); setTimeout(res, 15000); }); } return NATIVE.notifState() === 'granted' ? [true, 'Riceverai un avviso quando blocchiamo qualcosa'] : [false, 'Non attive: puoi attivarle dalle Impostazioni']; }
      if (!('Notification' in window)) return [null, 'Non supportate da questo browser'];
      if (Notification.permission === 'default') { try { await Promise.race([Notification.requestPermission(), sleep(6000)]); } catch { /* ignora */ } }
      return Notification.permission === 'granted' ? [true, 'Riceverai un avviso quando blocchiamo qualcosa'] : [false, 'Non attive: puoi attivarle dalle Impostazioni'];
    });
    const done = protectionOk();
    $('#onb-ic').innerHTML = ic(done ? 'shieldCheck' : 'shield');
    $('#onb-t').textContent = done ? 'Fatto! Sei protetto' : 'Quasi fatto';
    $('#onb-p').textContent = done ? (mobile() ? 'Usa "Condividi → FarmaScudo" per controllare quello che ricevi.' : 'Da adesso blocchiamo le offerte illegali di farmaci.') : NATIVE ? 'Manca l\'ultimo passo: tocca «Proteggi questo telefono» e conferma la richiesta di Android.' : mobile() ? (st.hub.proxy ? 'Manca l\'ultimo passo: attiva la protezione del browser, ti guidiamo noi.' : 'Puoi già controllare screenshot, foto e messaggi con «Condividi → FarmaScudo».') : 'Manca l\'ultimo passo per bloccare davvero la navigazione: installa l\'estensione e il servizio di sistema.';
    box.insertAdjacentHTML('beforeend', `<div class="row wrap" style="justify-content:center">${!done && (NATIVE || !mobile() || st.hub.proxy) ? `<button class="btn primary big" id="onb-install">${ic(NATIVE ? 'shieldCheck' : 'download')} ${NATIVE ? 'Proteggi questo telefono' : mobile() ? 'Attiva la protezione del browser' : 'Installa la protezione'}</button>` : ''}<button class="btn ${done ? 'primary big xl' : 'ghost light-ghost'}" id="onb-go">${ic('check')} ${done ? 'Inizia' : 'Lo faccio dopo'}</button></div>`);
    (done ? $('#onb-go') : ($('#onb-install') || $('#onb-go')))?.focus();
    if (st.settings.speak) speak($('#onb-t').textContent + '. ' + $('#onb-p').textContent);
    const start = NATIVE ? 'scan' : 'home';
    const finish = () => { history.replaceState(null, '', location.pathname + '#' + start); st.route = start; layer(''); render(); connectStream(); st.booted = true; if (NATIVE) for (const m of window.FSNativeQueue.splice(0)) window.FSNativeReceive(m); if (pendingShare) sharedContent(true); };
    $('#onb-go').onclick = finish;
    $('#onb-install')?.addEventListener('click', () => { finish(); NATIVE ? protectPhone() : mobile() ? phoneGuide() : installGuide(); });
  }

  /* ----------------------------------------- contenuti condivisi da altre app */
  let pendingShare = false;
  async function sharedContent(force) {
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    if (!force && !q.has('shared')) return;
    pendingShare = false;
    try {
      const c = await caches.open('fs-share');
      const file = await c.match('/__fs_shared_file');
      const meta = await (await c.match('/__fs_shared_meta'))?.json();
      await c.delete('/__fs_shared_file'); await c.delete('/__fs_shared_meta');
      if (file) { const blob = await file.blob(); return readFile(new File([blob], meta?.name || 'condiviso', { type: blob.type })); }
      if (meta && (meta.text || meta.url)) { go('scan', false); $('#ck-text').value = [meta.title, meta.text, meta.url].filter(Boolean).join('\n'); runCheck(); }
    } catch { /* condivisione non disponibile */ }
  }

  /* ------------------------------------------------------------------ avvio */
  if (NATIVE) {
    window.FSNative = window.FSNative || {};
    // Contenuti condivisi da altre app (testo, foto, video) e tasto Indietro di Android
    // Contenuti condivisi mentre l'app si avvia: messi in coda e controllati appena l'app è pronta
    window.FSNativeQueue = [];
    window.FSNative.onProtection = sState => { st.vpn = sState; if (st.booted) { refresh(); const l2 = $('[data-region="layers2"]'); if (l2) l2.innerHTML = REGION.layers2(); } };
    window.FSNativeReceive = async m => {
      if (!st.booted || $('.onb')) { window.FSNativeQueue.push(m); return; }
      if (m.text) { go('scan', false); $('#ck-text').value = m.text; return runCheck(); }
      if (m.file) { try { const b = await (await fetch(m.file)).blob(); readFile(new File([b], m.name || 'condiviso', { type: m.mime || b.type })); } catch { announce('Contenuto condiviso non leggibile', true); } }
    };
    window.FSNativeBack = () => {
      if ($('#layer').innerHTML && !$('.onb')) { layer(''); return true; }
      if (st.route !== 'scan') { go('scan'); return true; }
      return false;
    };
    window.FSNative.onRoute = r => go(r);
    window.FSNative.onBlocked = b => openSiteBlock(b);
    document.documentElement.classList.add('native');
  }
  (async () => {
    applySettings(); applyCustom();
    const q = new URLSearchParams(location.search);
    pendingShare = new URLSearchParams(location.hash.split('?')[1] || '').has('shared');
    try { st.hub = { ...st.hub, ...(await hubFetch('/api/hello')), ok: true }; } catch { st.hub.ok = false; }
    if (st.dev && st.hub.ok) { try { await loadMe(); await seedLists(); } catch { /* token non più valido */ } }
    if (NATIVE && st.hub.ok) NATIVE.setDevice(st.dev ? JSON.stringify({ ...st.dev, hub: location.origin }) : '');
    await detectLocal();
    render();
    setTimeout(async () => { const before = !!st.ext; await detectLocal(); if (!!st.ext !== before) refresh(); }, 1500);
    setInterval(async () => { await detectLocal(); if (!$('#layer').innerHTML) refresh(); }, 30000);
    if (q.has('pair') && st.hub.ok && !st.dev) return onboarding(q.get('pair').replace(/(\d{3})(\d{3})/, '$1 $2'));
    if (!st.dev && st.hub.ok) return onboarding();
    if (NATIVE && !NATIVE.hub()) nativeConnect();
    st.booted = true;
    if (NATIVE) for (const m of window.FSNativeQueue.splice(0)) window.FSNativeReceive(m);
    if (!st.hub.ok) announce('Centro di controllo non raggiungibile: puoi comunque controllare contenuti e prodotti.');
    connectStream();
    sharedContent();
  })();
})();
