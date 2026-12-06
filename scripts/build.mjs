// FarmaScudo – build: copia il motore condiviso (core/) e i dati ufficiali (data/) nell'app e nell'estensione,
// più le icone dell'app nell'estensione. Le cartelle generate (app/lib, extension/lib, extension/icons) non sono in git.
// Uso: node scripts/build.mjs
import { cp, mkdir, rm, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

/** File condivisi: [sorgente, nome nella cartella lib/]. L'ordine di caricamento è nelle pagine HTML e nel manifest. */
export const SHARED = [
  ['core/engine.js', 'engine.js'], ['core/products.js', 'products.js'], ['core/education.js', 'education.js'],
  ['core/offers.js', 'offers.js'], ['core/report.js', 'report.js'], ['core/samples.js', 'samples.js'],
  ['data/data.js', 'data.js'], ['data/blocklist.js', 'blocklist.js'],
];
export const TARGETS = ['app/lib', 'extension/lib'];

export async function build({ quiet = false } = {}) {
  for (const [src] of SHARED) await access(join(ROOT, src)).catch(() => { throw new Error(`File mancante: ${src}`); });
  for (const target of TARGETS) {
    const dir = join(ROOT, target);
    await rm(dir, { recursive: true, force: true }); // niente file vecchi rimasti da build precedenti
    await mkdir(dir, { recursive: true });
    for (const [src, name] of SHARED) await cp(join(ROOT, src), join(dir, name));
  }
  await rm(join(ROOT, 'extension/icons'), { recursive: true, force: true });
  await cp(join(ROOT, 'app/icons'), join(ROOT, 'extension/icons'), { recursive: true });
  if (!quiet) console.log(`Build completata: ${TARGETS.join(', ')}, extension/icons`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  build().catch(e => { console.error(e.message); process.exit(1); });
}
