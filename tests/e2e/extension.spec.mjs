// Vera estensione FarmaScudo caricata in Chromium.
import { test, expect, site, ILLEGAL_HOST } from './fixtures.mjs';

test('sito lecito: popup bloccato dall\'estensione e inserzioni oscurate', async ({ extContext, extensionId }) => {
  expect(extensionId).toMatch(/^[a-p]{32}$/);
  const page = await extContext.newPage();
  await page.goto('/demo/notizie.html'.replace(/^/, `http://127.0.0.1:${process.env.FS_E2E_PORT}`));
  await expect(page.locator('html')).toHaveAttribute('data-farmascudo', '1');
  await expect(page.locator('.fs-veil')).toHaveCount(2);
  await expect(page.locator('.fs-toast')).toContainText('Popup bloccato', { timeout: 8000 });
  expect(extContext.pages()).toHaveLength(2); // pagina vuota iniziale + notizie: nessun popup aperto
});

test('sito illegale: blocco della pagina, lista nera e sblocco consapevole in due passaggi', async ({ extContext, extensionId }) => {
  const page = await extContext.newPage();
  await page.goto(site(ILLEGAL_HOST, '/demo/farmacia-illegale.html'));
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText(`Sito bloccato: ${ILLEGAL_HOST}`);
  await expect(dialog.getByRole('heading', { level: 1 })).toHaveText('Questo sito vende farmaci in modo illegale');
  await expect(dialog.getByRole('button', { name: /Ho capito i rischi/ })).toBeVisible();

  // La prima visita ha messo il sito in lista nera: ora la richiesta viene fermata prima di caricare la pagina
  const popup = await extContext.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect.poll(() => popup.evaluate(() => new Promise(r => chrome.storage.local.get('learned', x => r(x.learned || []))))).toContain(ILLEGAL_HOST);
  const again = await extContext.newPage();
  await again.goto(site(ILLEGAL_HOST, '/demo/mercatino.html')).catch(() => {});
  await expect(again).toHaveURL(new RegExp(`^chrome-extension://${extensionId}/blocked\\.html#`));
  await expect(again.getByRole('heading', { level: 1 })).toHaveText('Questo sito vende farmaci falsi o illegali');
  await expect(again.locator('#pill')).toContainText(ILLEGAL_HOST);
  await expect(again.getByRole('button', { name: /bloccato per errore/ })).toBeVisible();

  // Sblocco: serve una conferma esplicita, poi il sito si apre
  await again.getByRole('button', { name: /Ho capito i rischi/ }).click();
  await expect(again.getByRole('checkbox')).toBeFocused();
  await again.getByRole('button', { name: 'Mostra la pagina' }).click();
  await expect(again).toHaveURL(/blocked\.html/);
  await again.getByRole('checkbox').check();
  await again.getByRole('button', { name: 'Mostra la pagina' }).click();
  await expect(again).toHaveURL(site(ILLEGAL_HOST, '/demo/mercatino.html'));
  await expect(again.getByRole('heading', { name: 'Bicicletta da città' })).toBeVisible();
});

test('pagina della lista nera aperta senza indirizzo: nessun errore', async ({ extContext, extensionId }) => {
  const page = await extContext.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${extensionId}/blocked.html`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});
