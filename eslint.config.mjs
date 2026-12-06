// Analisi statica del codice JavaScript: errori veri, non stile.
import js from '@eslint/js';
import globals from 'globals';

const engine = { FarmaScudo: 'writable', FarmaScudoReport: 'writable', FarmaScudoEdu: 'writable', FarmaScudoPrices: 'writable', FarmaScudoProducts: 'writable',
  FarmaScudoSamples: 'writable', FS_DATA: 'writable', FS_BLOCKLIST: 'writable', FS_SAMPLE: 'readonly', FS_SAMPLES: 'readonly', FSGame: 'writable', FSSpeak: 'writable' };

export default [
  { ignores: ['node_modules/', 'dist/', 'app/vendor/', 'app/lib/', 'extension/lib/', 'android/**/build/', 'android/app/src/main/assets/', 'test-results/', 'playwright-report/', 'coverage/', 'hub-data/', 'data/data.js', 'docs/'] },
  js.configs.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-control-regex': 'off',
      'no-misleading-character-class': 'off',
      eqeqeq: ['error', 'smart'],
      'no-var': 'error',
      'prefer-const': ['error', { destructuring: 'all' }],
    },
  },
  // Motore condiviso (UMD): gira nel browser, nell'estensione e in Node
  { files: ['core/**/*.js', 'data/blocklist.js'], languageOptions: { sourceType: 'script', globals: { ...globals.browser, ...globals.node, ...engine } } },
  // App, pagine di prova e service worker dell'app
  { files: ['app/**/*.js', 'demo/**/*.js'], languageOptions: { sourceType: 'script', globals: { ...globals.browser, ...engine } } },
  { files: ['app/sw.js'], languageOptions: { globals: { ...globals.serviceworker } } },
  // Estensione Manifest V3
  { files: ['extension/**/*.js'], languageOptions: { sourceType: 'script', globals: { ...globals.browser, ...globals.webextensions, ...globals.serviceworker, ...engine, importScripts: 'readonly' } } },
  // Node: centro di controllo, servizio di sistema, script, test
  { files: ['**/*.mjs', 'scripts/**/*.js'], languageOptions: { sourceType: 'module', globals: { ...globals.node } } },
  { files: ['tests/**/*.cjs'], languageOptions: { sourceType: 'commonjs', globals: { ...globals.node, ...engine } } },
  // Codice eseguito nella pagina dai test end-to-end (page.evaluate)
  // Playwright: il codice passato a page.evaluate() gira nel browser
  { files: ['tests/e2e/**/*.mjs', 'scripts/record-media.mjs'], languageOptions: { globals: { ...globals.browser, chrome: 'readonly' } } },
];
