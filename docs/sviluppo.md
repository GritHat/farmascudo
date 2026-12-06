# Sviluppo

## Requisiti

| Per | Serve |
|---|---|
| App, centro di controllo, estensione, servizio di sistema | Node.js 18.18+ (sviluppo e test: 20+) |
| Test e lint | `npm ci` (Playwright, axe, ESLint), poi `npx playwright install chromium` per i test nel browser |
| Installatori | Go 1.22+ |
| App Android | Android SDK (`ANDROID_HOME`), JDK 17+, Gradle 8.9+ |
| Lettura di screenshot nel servizio di sistema (facoltativa) | `tesseract-ocr` con la lingua italiana |
| Immagini, GIF e video della documentazione | ffmpeg |

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm start` | build e centro di controllo su http://localhost:8080 (solo questo computer) |
| `npm run start:lan` | come sopra, raggiungibile dalla rete locale, con il proxy per i telefoni sulla porta 8899 |
| `npm run agent` | servizio di sistema collegato al centro locale |
| `npm run build` | copia motore e dati in `app/lib/` ed `extension/lib/`, icone in `extension/icons/` (file generati, non versionati) |
| `npm run lint` | ESLint su tutto il codice JavaScript |
| `npm test` | test di unità e di integrazione |
| `npm run test:e2e` | test nel browser con Playwright (app, pagine di prova, estensione) |
| `npm run test:all` | tutto quanto sopra |
| `npm run installers` | installatori grafici per tutti i sistemi in `dist/installers/` |
| `npm run android` / `npm run android:test` | APK in `dist/installers/FarmaScudo.apk` / test JVM dell'app |
| `npm run update-data` | scarica di nuovo gli open data AIFA e del Ministero in `data/data.js` |
| `npm run media [shots\|gif\|video]` | registra con la vera estensione le immagini e la GIF del README e il video dimostrativo (serve ffmpeg) |

Opzioni del centro di controllo: `node hub/server.mjs [porta] [--host 0.0.0.0] [--cert file --key file] [--data cartella] [--proxy-port 8899] [--no-proxy]`. Variabili: `FS_DATA_DIR` (cartella dei dati), `FS_RELEASE_URL` (da dove scaricare gli installatori non compilati in locale), `FS_STORE_ID` / `FS_EDGE_STORE_ID` (estensione pubblicata negli store).

Opzioni del servizio di sistema: `node agent/agent.mjs [--hub url --code 123456] [--name "PC di Anna"] [--port 7878] [--watch cartella] [--hosts] [--no-notify] [--unpair] [--once "testo"]`. Variabile `FARMASCUDO_HOME` per la cartella della configurazione.

## Struttura

```
agent/        servizio di sistema (agent.mjs)
android/      app Android (Kotlin); assets/www generato dalla build
app/          app web (PWA); lib/ generata dalla build; vendor/ librerie per l'uso offline
core/         motore condiviso (UMD: browser, estensione e Node)
data/         open data (data.js generato da update-data) e lista nera iniziale
demo/         pagine di prova fittizie
docs/         documentazione e media del README
extension/    estensione Manifest V3; lib/ e icons/ generate dalla build
hub/          centro di controllo (server.mjs), proxy dei telefoni, pacchetti, voce
installer/    gui/ installatore Go · install.sh servizi · uninstall.sh · linux.sh installazione da terminale
scripts/      build, dati, installatori, Android, registrazione dei media
tests/        unit/ · integration/ · e2e/ · helpers/
```

Il motore in `core/` è **un solo codice** usato ovunque: modifica lì e lancia `npm run build` (lo fanno già `npm start`, i test e gli installatori).

## Test

- **Unità** (`tests/unit/`, `node --test`): motore su casi reali e regressioni, report, contenuti educativi, API del motore, proxy (SSRF, PAC, testo delle pagine), impacchettamento (zip, tar.gz, CRX3), coerenza del progetto (versione unica, file referenziati, link della documentazione, niente file generati nel repository).
- **Integrazione** (`tests/integration/`): avviano davvero centro di controllo, servizio di sistema e proxy su porte libere e cartelle temporanee. Verificano permessi e ruoli, privacy degli eventi, SSE, sicurezza dei file statici, persistenza e aggiornamento dello stato, pacchetti per gli installatori, protezione dell'origine dell'API locale, installazione Linux in modalità prova.
- **Browser** (`tests/e2e/`, Playwright): app (configurazione in un clic, controllo, schermata di blocco, accessibilità con axe su ogni sezione, riflusso a 320 px), pagine di prova senza estensione, **vera estensione** caricata in Chromium (blocco della pagina, lista nera e blocco di rete, sblocco in due passaggi, popup). I siti fittizi usano nomi risolti in locale: nessuna richiesta esce dal computer.
- **Installatore** (`installer/gui/*_test.go`): estrazione degli archivi (prefisso, percorsi `..`, collegamenti che escono dalla cartella), configurazione accodata all'eseguibile.
- **Android** (`android/app/src/test/`): pacchetti DNS della VPN.

## Versione e pubblicazione

La versione è una sola, in `package.json`: centro di controllo, servizio di sistema, installatori (ldflags) e app Android (Gradle) la leggono da lì; `extension/manifest.json` e `installer/gui/winres/winres.json` vanno allineati a mano (lo verifica un test).

Per pubblicare: aggiorna la versione, poi crea e invia un tag `vX.Y.Z`. Il workflow [`release.yml`](../.github/workflows/release.yml) esegue i test, compila installatori e APK e li allega alla release di GitHub con i nomi che il centro di controllo usa per scaricarli.

## Integrazione continua

[`ci.yml`](../.github/workflows/ci.yml) a ogni push e pull request: lint (ESLint, ShellCheck), test di unità e integrazione su Node 20/22/24 (Linux; macOS e Windows informativi), test nel browser, installatore Go (formattazione, vet per tre sistemi, test, compilazione), app Android (test JVM e APK). Gli installatori e l'APK compilati restano disponibili come artefatti per 7 giorni.
