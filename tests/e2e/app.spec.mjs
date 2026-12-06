// App FarmaScudo servita dal centro di controllo: configurazione in un clic, controllo di un contenuto, schermata di blocco.
import { test, expect, a11y, horizontalOverflow } from './fixtures.mjs';

// In sequenza sullo stesso centro di controllo: ripetere un test non avrebbe senso (il centro resta già configurato)
test.describe.configure({ mode: 'serial', retries: 0 });
let page;
let context;
// axe richiede una pagina creata da un contesto esplicito
test.beforeAll(async ({ browser }) => { context = await browser.newContext({ locale: 'it-IT' }); page = await context.newPage(); });
test.afterAll(async () => { await context.close(); });

test('configurazione in un clic', async () => {
  await page.goto('/app/');
  await expect(page.getByRole('heading', { name: 'Proteggiti dai farmaci falsi' })).toBeVisible();
  expect(await a11y(page, '.onb')).toEqual([]);
  await page.locator('[data-ob="personal"]').click();
  await expect(page.getByRole('heading', { name: 'Verifico la protezione' })).toBeVisible();
  await page.locator('#onb-go').click({ timeout: 20_000 });
  await expect(page.locator('.onb')).toHaveCount(0);
  const hello = await (await page.request.get('/api/hello')).json();
  expect(hello.setup).toBe(true);
});

test('controllo di un messaggio: bloccato con motivi e schermata di blocco', async () => {
  await page.goto('/app/#scan');
  await page.reload();
  await page.locator('#ck-text').fill('Vendo Xanax senza ricetta, 3 confezioni. Pagamento con ricarica Postepay, spedizione discreta.');
  await page.locator('[data-act="analyze"]').click();
  const out = page.locator('#ck-out');
  await expect(out).toContainText('Bloccato');
  await out.locator('[data-block]').click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByRole('heading', { level: 1 })).toHaveText(/vende farmaci in modo illegale/);
  await expect(dialog.getByRole('button', { name: 'Torna indietro' })).toBeInViewport();
  expect(await a11y(page, '.blockpage')).toEqual([]);
  await dialog.getByRole('button', { name: 'Torna indietro' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

// Ricarica la sezione Controlla da capo (cambiare solo il # non ricarica la pagina)
const freshScan = async () => { await page.goto('/app/#home'); await page.goto('/app/#scan'); await page.reload(); await page.locator('details.examples summary').first().click(); };

test('farmaco da banco su un sito lecito: nessun blocco', async () => {
  await freshScan();
  await page.locator('[data-sample="web-tachipirina"]').click();
  await expect(page.locator('#ck-out')).not.toContainText('Bloccato');
});

test('screenshot di esempio letto sul dispositivo', async () => {
  await freshScan();
  await page.locator('[data-shot]').first().click();
  await expect(page.locator('#ck-out')).toContainText(/Bloccato|Sospetto|Sicuro/, { timeout: 30_000 });
});

for (const view of ['home', 'scan', 'activity', 'learn', 'group', 'settings']) {
  test(`sezione "${view}": accessibile e senza scorrimento orizzontale su schermi stretti`, async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/app/#${view}`);
    await page.waitForTimeout(300);
    expect(await a11y(page)).toEqual([]);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForTimeout(400);
    expect(await horizontalOverflow(page)).toEqual([]);
  });
}
