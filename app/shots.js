/* FarmaScudo – screenshot e video di esempio, disegnati su canvas.
 * Servono a provare la lettura del testo (OCR) senza file reali: le immagini sono FITTIZIE.
 * Ogni esempio conserva anche il testo originale, usato se l'OCR non è disponibile (offline). */
(function (root) {
  'use strict';

  const W = 720;

  function wrap(ctx, text, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/)) {
        const t = line ? line + ' ' + word : word;
        if (ctx.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t;
      }
      out.push(line);
    }
    return out;
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  /** Disegna una "schermata" a blocchi impilati. */
  function draw(spec, scale = 1) {
    const c = document.createElement('canvas');
    c.width = W * scale; c.height = (spec.h || 1280) * scale;
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);
    ctx.fillStyle = spec.bg || '#fff'; ctx.fillRect(0, 0, W, spec.h || 1280);
    ctx.textBaseline = 'top';
    let y = 0;
    for (const b of spec.blocks) {
      const font = (b.bold ? '700 ' : '400 ') + (b.size || 30) + 'px Arial, Helvetica, sans-serif';
      ctx.font = font;
      if (b.type === 'bar') {
        ctx.fillStyle = b.bg; ctx.fillRect(0, y, W, b.h || 110);
        ctx.fillStyle = b.color || '#fff'; ctx.font = '700 ' + (b.size || 34) + 'px Arial, sans-serif';
        ctx.fillText(b.text, 32, y + 22);
        if (b.sub) { const big = (b.size || 34) > 40; ctx.font = `400 ${big ? 32 : 24}px Arial, sans-serif`; ctx.globalAlpha = .9; ctx.fillText(b.sub, 32, y + 22 + (b.size || 34) * 1.25); ctx.globalAlpha = 1; }
        y += b.h || 110;
      } else if (b.type === 'space') {
        y += b.h || 20;
      } else if (b.type === 'image') {
        const h = b.h || 420;
        const g = ctx.createLinearGradient(0, y, W, y + h); g.addColorStop(0, b.c1); g.addColorStop(1, b.c2);
        ctx.fillStyle = g; ctx.fillRect(0, y, W, h);
        ctx.fillStyle = b.color || '#fff'; ctx.textAlign = 'center';
        let yy = y + h / 2 - (b.lines.length * (b.size || 56)) / 2;
        for (const l of b.lines) { ctx.font = '800 ' + (b.size || 56) + 'px Arial, sans-serif'; ctx.fillText(l, W / 2, yy); yy += (b.size || 56) * 1.2; }
        ctx.textAlign = 'left';
        y += h;
      } else {
        // testo semplice o "fumetto"
        const mx = b.x != null ? b.x : 32;
        const maxW = (b.w || W - mx * 2) - (b.bubble ? 44 : 0);
        const lines = wrap(ctx, b.text, maxW);
        const lh = (b.size || 30) * 1.3;
        const h = lines.length * lh + (b.bubble ? 36 : 0);
        if (b.bubble) {
          const bw = Math.min(b.w || W - mx * 2, Math.max(...lines.map(l => ctx.measureText(l).width)) + 44);
          ctx.fillStyle = b.bubble; rr(ctx, mx, y, bw, h, 22); ctx.fill();
        }
        if (b.fill) { ctx.fillStyle = b.fill; ctx.fillRect(0, y - 10, W, h + 20); }
        ctx.fillStyle = b.color || '#111';
        ctx.font = font;
        lines.forEach((l, i) => ctx.fillText(l, mx + (b.bubble ? 22 : 0), y + (b.bubble ? 18 : 0) + i * lh));
        y += h + (b.gap != null ? b.gap : 16);
      }
    }
    return c;
  }

  const SHOTS = [
    { id: 'shot-wa', label: 'Messaggio WhatsApp', kind: 'message', spec: { bg: '#ece5dd', h: 1000, blocks: [
      { type: 'bar', bg: '#075e54', text: 'Condominio Via Roma 12', sub: 'WhatsApp · 38 partecipanti' },
      { type: 'space', h: 40 },
      { text: 'Inoltrato molte volte', size: 24, color: '#667781', x: 32, gap: 6 },
      { text: 'Ho ancora le ultime 5 penne di M0unjaro, prezzo shock 60 euro l\'una. Pagamento anticipato su whatsapp con ricarica Postepay. Spedizione discreta in 24h!', bubble: '#ffffff', size: 32, x: 32, w: 600 },
      { text: '10:42', size: 22, color: '#667781', x: 560 },
      { text: 'Scrivimi in privato se ti interessa', bubble: '#ffffff', size: 32, x: 32, w: 600 },
    ] } },
    { id: 'shot-ig', label: 'Inserzione Instagram', kind: 'sponsored', spec: { bg: '#ffffff', h: 1180, blocks: [
      { type: 'bar', bg: '#ffffff', color: '#111', text: 'Instagram', h: 90 },
      { text: 'vitalman.store', bold: true, size: 30, gap: 2 },
      { text: 'Sponsorizzato', size: 24, color: '#555' },
      { type: 'image', c1: '#7b1fa2', c2: '#d81b60', lines: ['KAMAGRA', '100 mg', '-80%'], size: 70, h: 460 },
      { text: 'Acquista ora  >  kamagra-italia-online.ru', bold: true, size: 28, color: '#0064e0', fill: '#eef3ff' },
      { space: true, type: 'space', h: 10 },
      { text: 'vitalman.store Effetto immediato e 100% naturale. Spedito in pacco anonimo, nessuna ricetta. Tocca il link per ordinare.', size: 30 },
      { text: 'Mi piace · Commenta · Condividi', size: 24, color: '#777' },
    ] } },
    { id: 'shot-sms', label: 'SMS sospetto', kind: 'message', spec: { bg: '#ffffff', h: 820, blocks: [
      { type: 'bar', bg: '#f2f2f7', color: '#111', text: '+44 7700 900912', sub: 'SMS · Messaggio di testo', h: 120 },
      { type: 'space', h: 40 },
      { text: 'Offerta lampo! Farmaci per la pressione e il colesterolo SENZA RICETTA a metà prezzo. Atorvastatina e altri: pillole-express24.top', bubble: '#e9e9eb', size: 32, w: 620 },
      { text: 'Oggi 09:15', size: 22, color: '#8e8e93' },
    ] } },
    { id: 'shot-farmacia', label: 'Farmacia autorizzata', kind: 'web', spec: { bg: '#ffffff', h: 1060, blocks: [
      { type: 'bar', bg: '#0e5d57', text: 'farmaciademocentrale.it', sub: 'Farmacia Demo Centrale' },
      { type: 'space', h: 30 },
      { text: 'Tachipirina 500 mg 20 compresse', bold: true, size: 38 },
      { text: 'Paracetamolo', size: 28, color: '#555' },
      { text: '4,90 €', bold: true, size: 48, color: '#0e5d57' },
      { text: 'Medicinale senza obbligo di prescrizione. Leggere attentamente il foglio illustrativo.', size: 28 },
      { text: 'Logo comune ministeriale per la vendita online di medicinali', size: 26, color: '#0e5d57', fill: '#e1f4ea' },
      { type: 'space', h: 20 },
      { text: 'Farmacia Demo Centrale – P.IVA 09384220019', size: 24, color: '#555' },
    ] } },
  ];

  const VIDEOS = [
    { id: 'vid-tiktok', label: 'Video TikTok', kind: 'video', caption: '@slimqueen.ita #perte #dimagrire',
      frames: [
        ['Come ho perso', '12 kg in un mese'],
        ['PRIMA E DOPO', 'con 0zempic'],
        ['Il mio medico', 'non me lo dava'],
        ['LINK IN BIO', 'codice SLIM20'],
      ] },
  ];

  // Foto di confezioni ed etichette (FITTIZIE, tranne la descrizione standard della Tachipirina).
  const box = (bg, band, lines) => ({ bg, h: 1000, blocks: [
    { type: 'bar', bg: band, text: lines[0], sub: lines[1], h: 150, size: 60 },
    { type: 'space', h: 50 },
    ...lines.slice(2).map((t, i) => ({ text: t, size: i === 0 ? 60 : 42, bold: i === 0, color: '#111', gap: 34 })),
  ] });
  const PRODUCTS = [
    { id: 'prod-melatonina', label: 'Integratore per dormire', spec: box('#eef2ff', '#3b3b98', ['DORMIFAST FORTE', 'Integratore alimentare', 'Melatonina 5 mg', 'Cura l\'insonnia in una notte', '100% naturale · 30 compresse'] ) },
    { id: 'prod-ozempic', label: 'Ozempic in compresse', spec: box('#e6f7ff', '#0b5394', ['OZEMPIC', 'semaglutide', 'compresse 3 mg', 'Dimagrante rapido: perdi 10 kg', '30 compresse · Made in EU'] ) },
    { id: 'prod-perlui', label: 'Integratore "per lui"', spec: box('#fff1e6', '#b3541e', ['VIGORMAX', 'Integratore per lui', 'Maca, tribulus e sildenafil 50 mg', '100% naturale, effetto immediato', '10 capsule'] ) },
    { id: 'prod-tachipirina', label: 'Tachipirina', spec: box('#fff5f5', '#c92a2a', ['TACHIPIRINA', 'paracetamolo', '500 mg 20 compresse', 'Medicinale senza obbligo di prescrizione', 'Leggere attentamente il foglio illustrativo'] ) },
  ];

  function videoFrame(v, i, scale = 1) {
    const [a, b] = v.frames[i];
    return draw({ bg: '#000', h: 1280, blocks: [
      { type: 'bar', bg: '#000', text: 'TikTok', sub: 'Per te · Seguiti', h: 120 },
      { type: 'image', c1: '#222', c2: '#3a3a3a', lines: [a, b], size: 64, h: 900 },
      { text: v.caption, bold: true, size: 30, color: '#fff' },
    ] }, scale);
  }

  function shotText(s) { return s.spec.blocks.filter(b => b.text || b.lines).map(b => b.text || b.lines.join(' ')).join('\n'); }
  function videoText(v) { return [...v.frames.map(f => f.join(' ')), v.caption].join('\n'); }

  root.FS_SHOTS = { SHOTS, VIDEOS, PRODUCTS, draw, videoFrame, shotText, videoText };
})(typeof globalThis !== 'undefined' ? globalThis : this);
