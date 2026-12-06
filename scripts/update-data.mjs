// Scarica i dati ufficiali (Ministero della Salute + AIFA) e genera data/data.js, l'indice compatto
// usato dal motore FarmaScudo. Uso: npm run update-data
import { writeFile, mkdir } from 'node:fs/promises';

const OUT = new URL('../data/', import.meta.url);
const UA = { 'User-Agent': 'FarmaScudo-data-updater/1.0' };
const DATI_SALUTE = 'https://www.dati.salute.gov.it';
const AIFA_CONFEZIONI = 'https://drive.aifa.gov.it/farmaci/confezioni.csv';

// Classi ATC tipicamente soggette a prescrizione e/o più colpite da contraffazione
// (fonte: AIFA "Contrasto al crimine farmaceutico" – oltre il 60% dei sequestri sono
// farmaci per disfunzione erettile; seguono analgesici, antivirali, anoressizzanti, antinfiammatori).
const RX_ATC = ['G04BE', 'A10', 'A08', 'N02A', 'N05', 'N06', 'N03', 'J01', 'J02', 'J05', 'P01B', 'P02',
  'H02', 'H03', 'A14', 'G03', 'L01', 'L02', 'L04', 'C01', 'C10', 'D10BA', 'B01', 'M01AH', 'R03'];

async function text(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}

// Il nome del CSV contiene la data di pubblicazione: lo ricaviamo dalla pagina del dataset.
async function latestCsv(dataset) {
  const html = await text(`${DATI_SALUTE}/it/dataset/${dataset}/`);
  const m = html.match(/\/sites\/default\/files\/opendata\/[^"]+\.csv/);
  if (!m) throw new Error(`CSV non trovato per ${dataset}`);
  return DATI_SALUTE + m[0];
}

function parseCsv(src) {
  const lines = src.split(/\r?\n/).filter(Boolean);
  const head = lines.shift().split(';').map(h => h.trim().toLowerCase());
  return lines.map(l => Object.fromEntries(l.split(';').map((v, i) => [head[i], v.trim()])));
}

const isActive = r => !r.data_fine_validita || r.data_fine_validita === '-';

async function main() {
  await mkdir(OUT, { recursive: true });
  const sources = [];

  // 1) Farmacie e parafarmacie attive -> insieme di Partite IVA autorizzate
  const piva = new Set();
  for (const ds of ['farmacie', 'parafarmacie']) {
    const url = await latestCsv(ds);
    const rows = parseCsv(await text(url));
    let n = 0;
    for (const r of rows) {
      const p = (r.p_iva || r.partita_iva || '').replace(/\D/g, '');
      if (p.length === 11 && isActive(r)) { piva.add(p); n++; }
    }
    sources.push({ id: ds, url, records: n });
    console.log(`${ds}: ${n} esercizi attivi`);
  }

  // 2) Banca dati AIFA confezioni -> nomi commerciali e principi attivi autorizzati in Italia
  const rows = parseCsv(await text(AIFA_CONFEZIONI));
  const drugs = new Map();
  for (const r of rows) {
    if (!/autorizzat/i.test(r.stato_amministrativo || '')) continue;
    const name = (r.denominazione || '').toUpperCase();
    if (!name || drugs.has(name)) continue;
    const atc = r.codice_atc || '';
    drugs.set(name, [atc, (r.pa_associati || '').toUpperCase(), RX_ATC.some(p => atc.startsWith(p)) ? 1 : 0]);
  }
  sources.push({ id: 'aifa-confezioni', url: AIFA_CONFEZIONI, records: drugs.size });
  console.log(`AIFA: ${drugs.size} medicinali autorizzati`);

  // Controlli minimi: un download parziale non deve sostituire dati buoni
  if (piva.size < 15000 || drugs.size < 3000) throw new Error(`Dati incompleti (P.IVA: ${piva.size}, medicinali: ${drugs.size}): data/data.js non aggiornato`);
  const meta = { updated: new Date().toISOString(), sources };
  // Script caricabile ovunque (app, estensione anche da file://, Node con require): un solo file per tutti
  await writeFile(new URL('data.js', OUT),
    `globalThis.FS_DATA=${JSON.stringify({ meta, piva: [...piva].sort(), drugs: Object.fromEntries(drugs) })};\n`);
  console.log('Dati aggiornati in data/data.js');
}

main().catch(e => { console.error(e); process.exit(1); });
