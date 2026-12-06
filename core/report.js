/*
 * FarmaScudo – esito compatto di un'analisi, condiviso da estensione del browser e pagine di prova.
 * Unisce rischio, verifica del prodotto, sensibilizzazione e confronto prezzi.
 */
(function (root) {
  'use strict';
  function build(ad, opts = {}) {
    const F = root.FarmaScudo, EDU = root.FarmaScudoEdu, PR = root.FarmaScudoPrices;
    ad = ad || {};
    const r = F.analyze(ad, { policy: opts.policy, thresholds: opts.thresholds, blockMisleading: opts.blockMisleading });
    const ins = r.inspection && r.inspection.products.length ? r.inspection : null;
    const p0 = ins && ins.products[0];
    const cmp = PR ? PR.compare(ad, r) : null;
    return {
      key: ad.key, title: ad.title, score: r.score, level: r.level, action: r.action, pharma: r.pharma, verdict: r.verdict, kind: r.kind, kindLabel: r.kindLabel,
      reasons: r.signals.slice(0, 4).map(s => s.label), positives: r.positives.map(p => p.label),
      product: ins && {
        declared: ins.declaredLabel, actual: ins.actualLabel, consistent: ins.consistent,
        issues: ins.issues.map(i => i.label + ': ' + i.detail),
        name: p0.name, type: p0.typeLabel,
        what: p0.approvedFor.length ? 'Approvato per: ' + p0.approvedFor.slice(0, 2).join('; ') : p0.proven && p0.proven.length ? 'Effetti dimostrati: ' + p0.proven.slice(0, 2).join('; ') : p0.notProven || '',
        side: p0.side.slice(0, 3), warn: p0.warn.slice(0, 2),
      },
      education: r.level === 'danger' && EDU ? EDU.educate(r, { simple: opts.simple, audience: opts.audience }) : null,
      prices: cmp ? { product: cmp.product.name, active: cmp.product.active, equivalents: cmp.equivalents.slice(0, 5).map(e => e.name), search: cmp.search, sellerVerified: cmp.sellerVerified } : null,
    };
  }
  const api = { build };
  root.FarmaScudoReport = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
