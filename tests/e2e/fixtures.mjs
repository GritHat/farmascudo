// Strumenti comuni ai test end-to-end: estensione caricata in Chromium e controllo di accessibilità.
import { test as base, chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXTENSION = fileURLToPath(new URL('../../extension', import.meta.url));
export const PORT = Number(process.env.FS_E2E_PORT || 18780);
// Nomi di siti fittizi risolti sul centro di controllo locale: nessuna richiesta esce dal computer
export const ILLEGAL_HOST = 'pillolefacili24.example.com'; // example.com è riservato da IANA: nessun sito reale
export const site = (host, path) => `http://${host}:${PORT}${path}`;

export const test = base.extend({
  // Chromium con la vera estensione FarmaScudo (Manifest V3)
  // eslint-disable-next-line no-empty-pattern -- Playwright richiede la destrutturazione anche senza dipendenze
  extContext: async ({}, use) => {
    const profile = mkdtempSync(join(tmpdir(), 'farmascudo-chrome-'));
    const ctx = await chromium.launchPersistentContext(profile, {
      channel: 'chromium', locale: 'it-IT',
      args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, `--host-resolver-rules=MAP ${ILLEGAL_HOST} 127.0.0.1`],
    });
    await use(ctx);
    await ctx.close();
    rmSync(profile, { recursive: true, force: true });
  },
  extensionId: async ({ extContext }, use) => {
    let [sw] = extContext.serviceWorkers();
    sw ||= await extContext.waitForEvent('serviceworker');
    await use(new URL(sw.url()).host);
  },
});
export { expect };

/** Violazioni di accessibilità gravi o critiche (WCAG 2.1 A/AA) nella pagina o in una sua parte. */
export async function a11y(page, include) {
  // Prima si aspettano le animazioni di comparsa: durante una dissolvenza il contrasto misurato è più basso di quello reale
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime))
    .map(a => a.finished.catch(() => {}))));
  let b = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  if (include) b = b.include(include);
  const { violations } = await b.analyze();
  return violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => `${v.id}: ${v.help} (${v.nodes.map(n => n.target.join(' ')).slice(0, 3).join(', ')})`);
}

/** Elementi che escono a destra dallo schermo (riflusso WCAG 1.4.10): lista vuota se non c'è scorrimento orizzontale. */
export const horizontalOverflow = page => page.evaluate(() => {
  if (document.documentElement.scrollWidth <= window.innerWidth + 1) return [];
  const W = window.innerWidth;
  return [...document.querySelectorAll('body *')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > W + 1; })
    .slice(0, 5).map(el => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}: ${(el.textContent || '').trim().slice(0, 40)}`);
});
export const noHorizontalScroll = async page => (await horizontalOverflow(page)).length === 0;
