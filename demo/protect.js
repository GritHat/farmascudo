/* Se l'estensione FarmaScudo non è installata, carica lo stesso motore direttamente nella pagina
   così la demo del blocco funziona in qualsiasi browser (anche su smartphone). */
setTimeout(async () => {
  if (document.documentElement.dataset.farmascudo) return; // estensione già attiva
  const inFrame = window.top !== window;
  // Come l'estensione con "Blocca pubblicità e popup" acceso: blocca le finestre aperte senza un clic
  if (!inFrame) document.documentElement.dataset.fsPopupGuard = '1';
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = '../extension/content.css';
  document.head.appendChild(css);
  for (const src of ['../extension/popup-guard.js', '../app/lib/data.js', '../app/lib/blocklist.js', '../app/lib/products.js', '../app/lib/engine.js', '../app/lib/education.js', '../app/lib/offers.js', '../app/lib/report.js', '../extension/content.js']) {
    await new Promise(r => { const s = document.createElement('script'); s.src = src; s.onload = r; document.body.appendChild(s); });
  }
  if (inFrame) return;
  const b = document.createElement('div');
  b.textContent = '🛡️ FarmaScudo (modalità demo nella pagina)';
  b.style.cssText = 'position:fixed;bottom:12px;left:12px;z-index:2147483645;background:#0e5d57;color:#fff;font:700 12px system-ui;padding:6px 12px;border-radius:99px;box-shadow:0 4px 14px rgba(0,0,0,.2)';
  document.body.appendChild(b);
}, 1200);
