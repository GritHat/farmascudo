/* FarmaScudo – blocco dei popup non richiesti (eseguito nel contesto della pagina).
 * Attivo solo se la persona ha acceso "Blocca pubblicità e popup" (attributo impostato dall'estensione).
 * Blocca le finestre aperte senza un clic della persona e quelle verso reti pubblicitarie note. */
(() => {
  const AD = /(popads|popcash|propellerads|adsterra|exoclick|juicyads|hilltopads|onclickads|onclkds|popmyads|clickadu|adcash|admaven|popunder|clickaine|galaksion|richpush|pushground|doubleclick|trafficjunky)\./i;
  const on = () => document.documentElement.dataset.fsPopupGuard === '1';
  const report = url => window.postMessage({ __farmascudo: 'popup-blocked', url: String(url || '') }, '*');
  const open = window.open;
  window.open = function (url, ...rest) {
    if (on()) {
      const active = navigator.userActivation ? navigator.userActivation.isActive : true;
      if (!active || AD.test(String(url || ''))) { report(url); return null; }
    }
    return open.call(this, url, ...rest);
  };
})();
