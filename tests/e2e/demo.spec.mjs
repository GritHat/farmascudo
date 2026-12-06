// Pagine di prova aperte in un browser senza estensione: lo stesso motore viene caricato nella pagina (demo/protect.js).
import { test, expect, a11y, noHorizontalScroll } from './fixtures.mjs';

test.describe('sito lecito con pubblicità (Cronache di Valdora)', () => {
  test('oscura solo le inserzioni di farmaci illegali, blocca il popup, il resto resta leggibile', async ({ page }) => {
    const popups = [];
    page.on('popup', p => popups.push(p.url()));
    await page.goto('/demo/notizie.html');
    const veils = page.locator('.fs-veil');
    await expect(veils).toHaveCount(2);
    await expect(veils.first()).toContainText('Inserzione bloccata');
    await expect(veils.first()).toContainText('Vende farmaci in modo illegale');
    await expect(veils.first().locator('.fs-veil-chips li').first()).toContainText('ricetta');
    // Pubblicità dentro un riquadro: il riquadro intero diventa il messaggio
    const frame = page.frameLocator('aside iframe');
    await expect(frame.locator('.fs-frame-veil')).toContainText('Pubblicità bloccata');
    // Pubblicità normali e articolo restano visibili
    await expect(page.getByText('Agriturismo Le Querce')).toBeVisible();
    await expect(page.getByText('Ferramenta Bassi')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Influenza, il picco/ })).toBeVisible();
    await expect(page.locator('.fs-overlay')).toHaveCount(0);
    // Il popup aperto senza clic viene fermato e spiegato
    await expect(page.locator('.fs-toast')).toContainText('Popup bloccato', { timeout: 8000 });
    expect(popups).toEqual([]);
    // Il contenuto sotto il velo non si può cliccare
    await expect(page.locator('.fs-card.fs-danger a.go')).toHaveAttribute('tabindex', '-1');
    await page.locator('.fs-veil-more summary').first().click();
    await expect(page.locator('.fs-veil-risk').first()).toBeVisible();
    expect(await a11y(page, '.fs-veil')).toEqual([]);
  });
});

test.describe('sito che vende farmaci illegalmente', () => {
  test('pagina intera bloccata con spiegazione, azioni subito visibili e consigli', async ({ page }) => {
    await page.goto('/demo/index.html');
    await page.goto('/demo/farmacia-illegale.html');
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { level: 1 })).toHaveText('Questo sito vende farmaci in modo illegale');
    await expect(dialog.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(dialog.getByRole('button', { name: 'Torna indietro' })).toBeInViewport();
    await expect(dialog.locator('.fs-reasons li')).not.toHaveCount(0);
    await expect(dialog.getByText('Cosa fare invece')).toBeVisible();
    await expect(dialog.getByText('Chiedi al medico o al farmacista')).toBeVisible();
    expect(await a11y(page, '.fs-overlay')).toEqual([]);
    await dialog.getByRole('button', { name: 'Torna indietro' }).click();
    await expect(page).toHaveURL(/\/demo\/index\.html$/);
  });

  test('su telefono la schermata si adatta senza scorrimento orizzontale', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/demo/farmacia-illegale.html');
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Torna indietro' })).toBeInViewport();
    expect(await noHorizontalScroll(page)).toBe(true);
  });

  test('integratore a dose da farmaco: prodotto non conforme', async ({ page }) => {
    await page.goto('/demo/negozio-integratori.html');
    await expect(page.getByRole('alertdialog').getByRole('heading', { level: 1 })).toHaveText('Questo prodotto non è quello che promette');
    await expect(page.getByText('Il prodotto', { exact: true })).toBeVisible();
  });
});

test.describe('social, annunci e farmacie autorizzate', () => {
  test('social: inserzioni, video e messaggi illegali oscurati uno per uno', async ({ page }) => {
    await page.goto('/demo/social.html');
    await expect(page.locator('.fs-veil')).toHaveCount(5);
    await expect(page.locator('.fs-veil-title', { hasText: 'Messaggio bloccato' })).toHaveCount(2);
    await expect(page.locator('.fs-veil-title', { hasText: 'Video bloccato' })).toHaveCount(1);
    await expect(page.locator('.fs-veil-title', { hasText: 'Inserzione bloccata' })).not.toHaveCount(0);
    await expect(page.getByText('Ricordati di passare in farmacia')).toBeVisible();
    await expect(page.locator('.fs-overlay')).toHaveCount(0);
  });

  test('mercatino: solo gli annunci di farmaci sono oscurati', async ({ page }) => {
    await page.goto('/demo/mercatino.html');
    await expect(page.locator('.fs-veil-title', { hasText: 'Annuncio bloccato' })).toHaveCount(4);
    for (const t of ['Bicicletta da città', 'Divano 3 posti grigio', 'Misuratore di pressione da braccio']) await expect(page.getByRole('heading', { name: t })).toBeVisible();
  });

  test('farmacia autorizzata: avviso positivo discreto che sparisce da solo', async ({ page }) => {
    await page.goto('/demo/farmacia-autorizzata.html');
    const ok = page.locator('.fs-ok');
    await expect(ok).toContainText(/Venditore verificato|Nessun problema/);
    await expect(page.locator('.fs-overlay, .fs-veil')).toHaveCount(0);
    await expect(ok).toHaveCount(0, { timeout: 6000 });
  });
});
