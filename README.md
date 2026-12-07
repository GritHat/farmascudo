<div align="center">

<img src="app/icons/icon-192.png" width="96" height="96" alt="">

# FarmaScudo

**Protegge le persone dalla vendita illegale di farmaci online e dai prodotti non conformi.**
Blocca siti, inserzioni, messaggi e video pericolosi su computer e telefono, spiega perché sono pericolosi e dice cos'è davvero il prodotto.

[![CI](https://github.com/GritHat/farmascudo/actions/workflows/ci.yml/badge.svg)](https://github.com/GritHat/farmascudo/actions/workflows/ci.yml)
![Versione](https://img.shields.io/badge/versione-1.2.0-0e5d57)
![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A518.18-339933?logo=nodedotjs&logoColor=white)
![Piattaforme](https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux%20%C2%B7%20Android-supportati-555)

Progetto del team per **Beautiful Hack 2026** (Codemotion Roma) · giorno 1, sfida 2: [contrasto al crimine farmaceutico online](docs/challenge.md)

</div>

![FarmaScudo in azione: su un sito di notizie lecito oscura solo le inserzioni di farmaci illegali e blocca il popup; un sito che vende farmaci illegalmente viene bloccato per intero](docs/media/farmascudo.gif)

<p align="center"><sub>Su un giornale online <b>lecito</b> vengono oscurate solo le inserzioni di farmaci illegali (anche dentro i riquadri pubblicitari) e il popup viene fermato; una farmacia online <b>illegale</b> viene bloccata per intero. Siti e annunci sono fittizi (<a href="demo/">pagine di prova</a>).<br>🎬 Tutte le funzioni in meno di 4 minuti: <a href="docs/media/farmascudo-demo.mp4">video dimostrativo</a>.</sub></p>

## Il problema

Secondo AIFA **6 annunci online illeciti su 10 non vengono riconosciuti** dalle persone. In Italia online si possono vendere solo farmaci **senza obbligo di ricetta**, e solo da farmacie e parafarmacie autorizzate con il logo comune europeo (D.Lgs. 17/2014). Eppure inserzioni sui social, video brevi, chat e siti «senza ricetta» offrono ogni giorno Ozempic, ansiolitici, farmaci per la disfunzione erettile e integratori «miracolosi»: prodotti spesso falsi, con dosi sbagliate o sostanze pericolose.

## Cosa fa

| | |
|---|---|
| 🛡️ **Blocca i siti illegali** | La pagina viene coperta da una schermata che spiega in due righe cosa è successo e perché, con «Torna indietro» subito a portata di mano. Il sito entra nella lista nera condivisa: alla visita successiva non viene nemmeno caricato. |
| 🧩 **Oscura i singoli contenuti** | Su siti leciti, social, marketplace e chat web oscura solo le inserzioni, i post, i video e i messaggi pericolosi, anche dentro i riquadri pubblicitari. Il resto della pagina resta leggibile. |
| 🚫 **Ferma pubblicità e popup** | Blocco facoltativo delle reti pubblicitarie e delle finestre aperte senza un clic, con un avviso chiaro. |
| 💊 **Dice cos'è davvero il prodotto** | Farmaco con ricetta, da banco o integratore; per cosa è approvato, effetti collaterali, dosi fuori norma e promesse di cura. Per i farmaci leciti propone equivalenti AIFA e confronto prezzi. |
| 📷 **Controlla screenshot, foto e video** | Testo letto sul dispositivo (le immagini non lo lasciano), anche da «Condividi → FarmaScudo» sul telefono. |
| 👨‍👩‍👧 **Per una persona, una famiglia o un'organizzazione** | Centro di controllo con regole per età, collegamento con QR o codice, avvisi in tempo reale a chi amministra (solo l'esito, salvo consenso). |
| ♿ **Per tutte le età** | Linguaggio semplice, testo grande, lettura ad alta voce, uso completo da tastiera, WCAG 2.1 AA verificate nei test. |

**Regola di fondo:** un farmaco con ricetta offerto in vendita online è **sempre bollino rosso**, chiunque sia il venditore. Le pagine informative (notizie, enciclopedie, siti istituzionali) non vengono mai bloccate; le grandi piattaforme non vengono mai bloccate per intero.

### Le schermate di blocco

| Sito illegale (pagina intera) | Inserzione su un sito lecito | Popup bloccato |
|---|---|---|
| ![Schermata di blocco di un sito che vende farmaci illegalmente](docs/media/blocco-sito.png) | ![Inserzione di farmaci illegale oscurata dentro un articolo](docs/media/blocco-inserzione.png) | ![Avviso di popup bloccato](docs/media/blocco-popup.png) |

## Prova subito

Serve solo [Node.js](https://nodejs.org) 18.18 o superiore (nessuna dipendenza da installare per usarlo).

```bash
git clone https://github.com/GritHat/farmascudo.git
cd farmascudo
npm start                 # centro di controllo su http://localhost:8080
```

- **App:** http://localhost:8080/app/ → «Proteggi questo dispositivo»
- **Pagine di prova:** http://localhost:8080/demo/ (funzionano in qualsiasi browser, anche senza estensione)
- **Estensione:** in Chrome/Edge apri `chrome://extensions`, attiva «Modalità sviluppatore» → «Carica estensione non pacchettizzata» → cartella `extension/`

Per l'installazione vera su computer e telefoni (installatore con un pulsante per Windows, macOS e Linux, app Android, criteri per le aziende) vedi **[docs/installazione.md](docs/installazione.md)**.

## Come è fatto

```
 core/ + data/   motore di analisi e open data AIFA / Ministero della Salute (stesso codice ovunque)
    │
    ├── extension/   estensione Chromium MV3: blocco di pagine, contenuti, rete, pubblicità e popup ──┐
    ├── agent/       servizio di sistema: API locale, cartella screenshot, file hosts, notifiche ───────┼──► hub/  centro di controllo
    ├── app/         app web (PWA): controlli, prodotto, famiglia e dispositivi, impara ─────────────────┤    gruppo, regole, eventi in tempo reale,
    └── android/     app Android: le stesse schermate + VPN locale sui nomi dei siti ───────────────────┘    lista nera condivisa, proxy per i telefoni
```

| Cartella | Contenuto |
|---|---|
| [`core/`](core) | Motore (rischio di vendita illegale), verifica del prodotto, sensibilizzazione, alternative lecite, esito compatto |
| [`data/`](data) | Open data AIFA (≈10.500 medicinali) e Ministero della Salute (≈27.800 farmacie e parafarmacie); lista nera iniziale |
| [`app/`](app) | App web installabile; lettura delle immagini con Tesseract.js sul dispositivo |
| [`extension/`](extension) | Estensione Manifest V3 per i browser basati su Chromium |
| [`hub/`](hub) | Centro di controllo Node.js senza dipendenze, proxy di filtro per i telefoni, pacchetti e installatori |
| [`agent/`](agent) | Servizio di sistema (API locale su `127.0.0.1:7878`) |
| [`android/`](android) | App Android (Kotlin, WebView + VpnService) |
| [`installer/`](installer) | Installatore grafico in Go (Windows, macOS, Linux) e script di installazione |
| [`demo/`](demo) | Pagine di prova fittizie: giornale con pubblicità, social, mercatino, negozi leciti e illegali |
| [`scripts/`](scripts) | Build, aggiornamento dei dati, compilazione di installatori e APK |
| [`tests/`](tests) | Test di unità, integrazione e browser (end-to-end) |
| [`docs/`](docs) | [Architettura](docs/architettura.md) · [Installazione](docs/installazione.md) · [Sviluppo](docs/sviluppo.md) · [Demo dal vivo](docs/demo.md) |

## Qualità

Ogni push esegue la [CI](.github/workflows/ci.yml): lint, test su Node 20/22/24, test nel browser con la vera estensione, compilazione degli installatori per tutti i sistemi e dell'app Android.

| Tipo | Cosa verifica | Comando |
|---|---|---|
| **Unità** | motore su casi reali (farmacie, notizie, messaggi, truffe, falsi positivi), report, contenuti educativi, proxy, impacchettamento, coerenza del progetto | `npm run test:unit` |
| **Integrazione** | centro di controllo e servizio di sistema avviati davvero: permessi, privacy, SSE, sicurezza dei file, persistenza, proxy, installazione Linux in prova | `npm run test:integration` |
| **Browser** | app, pagine di prova, estensione Chromium (blocco, lista nera, sblocco in due passaggi, popup), accessibilità con axe, riflusso a 320 px | `npm run test:e2e` |
| **Installatore** | estrazione sicura degli archivi, configurazione accodata all'eseguibile | `cd installer/gui && go test ./...` |
| **Android** | gestione dei pacchetti DNS della VPN | `npm run android:test` |

## Limiti

- **Siti HTTPS sul telefono:** proxy e VPN vedono solo il nome del sito e non possono sostituire una pagina cifrata: il browser mostra «sito non raggiungibile» e la spiegazione arriva nell'app (su Android anche sopra il browser).
- **Messaggi delle altre app** sul telefono: si controllano con «Condividi → FarmaScudo». Su iOS servirebbe un'app nativa.
- **Estensione su Windows e macOS:** l'installazione automatica è possibile solo dagli store o su computer gestiti (GPO/MDM); l'installatore guida gli ultimi due clic.
- **Eseguibili non firmati:** alla prima apertura Windows e macOS chiedono conferma.

## Fonti

AIFA (Contrasto al crimine farmaceutico, Banca dati dei farmaci) · Ministero della Salute (vendita online, open data di farmacie e parafarmacie) · OMS (allerte su prodotti medici falsificati) · D.Lgs. 17/2014, 219/2006, 169/2004 · Reg. (UE) 1169/2011, 2022/860 · Reg. (CE) 1924/2006 · Reg. (UE) 432/2012.

FarmaScudo non fa diagnosi e non dà consigli terapeutici: rimanda sempre a medico e farmacista.

## Il team

FarmaScudo è nato alla Beautiful Hack Roma 2026 di Codemotion.

- Danilo Amalfitano
- Emanuele Ciotola
- Federico Dellini
- Ignazio Crocchiolo - [GritHat](https://github.com/GritHat)

## Licenza

[MIT](LICENSE). I componenti di terze parti mantengono le proprie licenze (elenco in [app/vendor/README.md](app/vendor/README.md)).
