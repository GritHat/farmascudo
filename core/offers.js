/*
 * FarmaScudo – alternative e confronto prezzi per gli acquisti LECITI.
 * Quando una persona apre un annuncio lecito di un farmaco senza ricetta proponiamo:
 *  - gli equivalenti autorizzati da AIFA con lo stesso principio attivo (spesso più economici, es. generici);
 *  - la ricerca dei prezzi su comparatori, da usare solo con farmacie e parafarmacie autorizzate
 *    (logo comune UE che rimanda al Ministero della Salute).
 * Nessun prezzo è inventato: i prezzi dei farmaci da banco sono liberi e si leggono sui comparatori.
 */
(function (root) {
  'use strict';

  // Comparatori di prezzo (modello di URL: {q} = nome del prodotto)
  const SEARCH = (root.FS_PRICE_SEARCH || [
    { name: 'PrezziFarmaco', url: 'https://www.prezzifarmaco.it/cerca?query={q}' },
    { name: 'Trovaprezzi', url: 'https://www.trovaprezzi.it/categoria.aspx?libera={q}&id=-1' },
  ]);

  const cap = s => s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());

  /** Medicinali senza ricetta con lo stesso principio attivo (banca dati AIFA). */
  function equivalents(active, exclude, limit = 8) {
    const D = root.FS_DATA && root.FS_DATA.drugs;
    if (!D || !active) return [];
    const pa = active.toUpperCase();
    const out = [];
    for (const [name, v] of Object.entries(D)) {
      if (v[1] !== pa || v[2]) continue;
      if (exclude && name.toLowerCase().startsWith(exclude.toLowerCase())) continue;
      out.push({ name: cap(name), atc: v[0] });
      if (out.length >= limit) break;
    }
    return out;
  }

  /**
   * @param {{title?:string,text?:string,url?:string,price?:number}} ad
   * @param {object} r risultato di FarmaScudo.analyze
   */
  function compare(ad, r) {
    if (!r || !r.pharma || !r.inspection) return null;
    // Solo farmaci senza ricetta: per quelli con ricetta l'unica alternativa lecita è medico + farmacia.
    if (r.drugs.some(d => d.rx) || r.inspection.products.some(p => p.type === 'rx' || p.type === 'unauthorized')) return null;
    const p = r.inspection.products.find(x => x.kind === 'drug' && x.type === 'otc');
    if (!p) return null;
    const query = [p.name, (String(ad.title || ad.text || '').match(/\d+\s?(mg|g|ml)\b.*?(\d+\s?(compresse|cpr|bustine|capsule|g))?/i) || [''])[0]].join(' ').trim();
    return {
      product: { name: p.name, active: p.active }, adPrice: ad.price != null ? ad.price : r.price,
      equivalents: equivalents(p.active, p.name.split(' ')[0]),
      search: SEARCH.map(s => ({ name: s.name, url: s.url.replace('{q}', encodeURIComponent(query).replace(/%20/g, '+')) })),
      sellerVerified: r.positives.some(x => ['logo', 'piva_ok', 'authorized_site'].includes(x.id)),
    };
  }

  const api = { compare, equivalents, SEARCH };
  root.FarmaScudoPrices = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
