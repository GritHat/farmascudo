// Test end-to-end nel browser: app, pagine di prova e vera estensione Chromium.
// Il centro di controllo parte su una porta dedicata con una cartella dei dati nuova a ogni esecuzione.
import { defineConfig, devices } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = Number(process.env.FS_E2E_PORT || 18780);
process.env.FS_E2E_PORT = String(PORT);
// Stessa cartella per il processo principale e per i worker (che ereditano l'ambiente);
// la cancella il processo principale all'uscita, dopo aver fermato il centro di controllo
if (!process.env.FS_E2E_DATA) {
  const dir = process.env.FS_E2E_DATA = mkdtempSync(join(tmpdir(), 'farmascudo-e2e-'));
  process.once('exit', () => rmSync(dir, { recursive: true, force: true }));
}

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'it-IT',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chromium' } }],
  webServer: {
    command: `node hub/server.mjs ${PORT} --data "${process.env.FS_E2E_DATA}" --no-proxy`,
    url: `http://127.0.0.1:${PORT}/api/hello`,
    reuseExistingServer: false,
    timeout: 30_000,
    env: { FS_RELEASE_URL: 'http://127.0.0.1:9/none' },
  },
});
