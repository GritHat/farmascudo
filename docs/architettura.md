# FarmaScudo

FarmaScudo protegge le persone dalla vendita illegale di farmaci online e dai prodotti non conformi. Blocca siti, inserzioni, messaggi e video pericolosi. Spiega perché sono pericolosi e dice cos'è davvero il prodotto: farmaco con ricetta, da banco o integratore, per cosa è approvato e con quali effetti collaterali. Funziona per una persona sola, per una famiglia o per un'organizzazione, ed è pensato anche per anziani e per chi non è pratico di tecnologia.

Challenge: Beautiful Hack 2026 Roma (Codemotion), giorno 1, sfida 2: [contrasto al crimine farmaceutico online](challenge.md). Per installazione e sviluppo vedi [installazione.md](installazione.md) e [sviluppo.md](sviluppo.md).

---

## 1. Componenti

### Motore di analisi (`core/`)
È lo stesso codice JavaScript per app, estensione, servizio di sistema e centro di controllo (formato UMD: funziona nel browser, nel service worker dell'estensione e in Node).

- **`engine.js` — rischio di vendita illegale**
  - **Cosa riconosce:**
    - farmaci nel testo, anche con il nome camuffato (lettere sostituite da numeri o simboli);
    - intenzione di vendita;
    - canale (sito, chat, social, inserzione, video, SMS, email, annunci).
  - **Cosa verifica:**
    - il venditore, cioè la P.IVA (formale e negli elenchi del Ministero) e il logo UE con link al Ministero;
    - i segnali delle truffe: «senza ricetta», pagamento in ricarica, contatto solo in chat, promesse miracolose, urgenza.
  - **Risultato:** un punteggio da 0 a 100 e un livello (sicuro, sospetto, bloccato) secondo il livello di protezione scelto: standard, rigoroso o tollerante (che avvisa invece di bloccare).
  - **Regole contro i falsi allarmi:**
    - farmacie registrate al massimo «sospetto»;
    - pagine informative non bloccate;
    - motori di ricerca, social e marketplace mai bloccati per intero né messi in lista nera;
    - negli screenshot logo e P.IVA non visibili non contano.
- **`products.js` — cosa stai comprando**
  - **Classificazione:** cosa dichiara l'annuncio e cos'è davvero il prodotto (con ricetta, da banco, integratore, non autorizzato in Italia).
  - **Incongruenze:**
    - integratori che contengono farmaci;
    - dosi da farmaco vendute come integratore (es. melatonina 5 mg);
    - usi non approvati (es. un farmaco per il diabete venduto per dimagrire);
    - promesse di cura.
  - **Schede prodotto:** per cosa è approvato, effetti dimostrati, effetti collaterali, avvertenze.
  - **Lettura degli screenshot:** il menu del sito (es. la voce «Integratori») non viene scambiato per la descrizione del prodotto.
- **`education.js`:** rischi spiegati per categoria (disfunzione erettile, dimagranti e GLP‑1, ansiolitici e sonniferi, antibiotici, doping, integratori), regole per comprare in sicurezza, dati e quiz.
- **`offers.js`:** alternative lecite, cioè equivalenti AIFA con lo stesso principio attivo e link ai comparatori di prezzo. Non inventa prezzi.
- **`report.js`:** esito compatto, uguale per estensione, servizio di sistema e centro di controllo.

### Dati ufficiali (`data/`)
Open data reali, aggiornabili con `npm run update-data`:
- AIFA: circa 10.500 medicinali, con principio attivo, ATC e obbligo di ricetta;
- Ministero della Salute: circa 20.700 farmacie e 7.100 parafarmacie (P.IVA).

### App web / PWA (`app/`)
- **Controlla:** un solo punto d'ingresso per screenshot, foto, video, testo, link o nome del prodotto, con suggerimenti dalla banca dati AIFA. Il risultato è diviso in due riquadri: «È sicuro comprarlo?» e «Cos'è davvero il prodotto?».
- **Lettura delle immagini sul dispositivo:** Tesseract.js con l'italiano. Nei video vengono letti fotogrammi su tutta la durata, con una seconda lettura a colori invertiti per le scritte chiare. Le immagini non lasciano il dispositivo.
- **Scudo (home):** stato della protezione, ultimi controlli, riepilogo.
- **Attività:** registro con filtri per livello, tipo e persona. Dal dettaglio puoi segnalare ad AIFA, vedere la schermata di blocco o consentire il sito.
- **Famiglia / Dispositivi:**
  - collegamento con QR e codice di 6 cifre;
  - modalità personale, famiglia o organizzazione;
  - ruoli (amministratore, tutore, membro) e regole per età (bambino, adulto, anziano);
  - chi può sbloccare un sito, avvisi e privacy.
- **Impara:** gioco «Occhio alla truffa», con esempi simulati e nessun timer. Riprova gli esempi sbagliati, finisce con 4 Regole d'Oro stampabili e condivisibili. Contiene anche fonti e riferimenti normativi.
- **Impostazioni:**
  - accessibilità: testo grande, contrasto elevato, linguaggio semplice, lettura ad alta voce, animazioni ridotte, tema;
  - stato reale delle protezioni e delle notifiche;
  - avanzate: soglie, siti sempre consentiti o bloccati, siti imparati con «Consenti», esportazione della configurazione.
- **Accessibilità (WCAG 2.1 AA, verificata con axe nei test):** gestione del focus, regioni aria-live, uso completo da tastiera, riflusso a 320 px.

### Estensione del browser (`extension/`, Manifest V3)
Funziona sui browser basati su Chromium.
- **Cosa analizza:** pagine, inserzioni, post, messaggi delle web app di chat e video, anche dentro gli iframe.
- **Pagina pericolosa:** coperta da una schermata di blocco che dice subito cosa è successo («Questo sito vende farmaci in modo illegale»), con «Torna indietro» e «Ascolta» a portata di mano; sotto, i motivi, il prodotto, i rischi con la fonte e «Cosa fare invece». Lo sblocco consapevole (due passaggi, con conferma esplicita) è possibile solo se le regole del gruppo lo consentono.
- **Singoli contenuti** (inserzioni, post, video, messaggi): un velo copre il contenuto e dice cosa è stato bloccato e perché in due righe, con i motivi principali e «Perché è pericoloso» da aprire; il contenuto sotto non si può più cliccare. Si adatta alla forma del riquadro (orizzontale nei post larghi, compatto nelle chat). Le pubblicità dentro un iframe diventano un riquadro «Pubblicità bloccata».
- **Blocco di rete:** usa le regole dichiarative del browser (declarativeNetRequest) con la lista nera del gruppo; la richiesta viene deviata su `blocked.html`, con la stessa grafica.
- **Pubblicità e popup:** blocco opzionale delle reti pubblicitarie (60 domini) e delle finestre aperte senza un clic, con un avviso «Popup bloccato» che si aggiorna e sparisce da solo.
- **Esito positivo:** piccolo avviso «Venditore verificato» che sparisce da solo.
- **Stili isolati:** tutte le classi iniziano con `fs-` e partono da valori neutri, così gli stili del sito non deformano le schermate di FarmaScudo.

### Servizio di sistema (`agent/`)
- **API locale** su `127.0.0.1:7878`, protetta per origine.
- **Cartella degli screenshot:** analizza da solo le nuove catture con tesseract e manda notifiche di sistema.
- **Blocco per tutte le app** (opzionale) tramite il file hosts.
- **Collegamento:** si collega al centro di controllo, riceve le regole e la lista nera condivisa.
- **Voce di sistema:** permette la lettura ad alta voce anche quando il browser non ha voci.

### Centro di controllo (`hub/`)
È un server Node senza dipendenze per famiglia o organizzazione.
- **Dispositivi:** gruppo, persone e regole; token per dispositivo; codici di collegamento validi 15 minuti e usabili una volta.
- **Avvisi in tempo reale:** eventi trasmessi subito alle app di chi amministra (Server-Sent Events).
- **Lista nera condivisa:** impara solo dall'analisi di pagine intere, mai da screenshot. Chi amministra può togliere un sito.
- **Pagine dai link incollati:** apre la pagina e restituisce il testo, solo per indirizzi pubblici.
- **Distribuzione:**
  - pacchetti del programma ed estensione (`.crx` con aggiornamenti automatici);
  - criteri per i browser;
  - installatori e app Android.
- **Protezione del browser dei telefoni** (`hub/proxy.mjs`): un proxy di filtro con configurazione automatica (`proxy.pac`) per la rete di casa; le pagine `http` bloccate mostrano la stessa schermata dell'estensione. Il controllo dei siti è condiviso con la VPN di Android. Mai verso indirizzi interni (protezione SSRF).

### Installatori (`installer/`)
- **Un solo eseguibile** per Windows (.exe), macOS (.app) e Linux, con interfaccia grafica: un pulsante «Installa» o le impostazioni personalizzate.
- **Cosa fa:**
  - rileva i browser compatibili;
  - installa l'estensione tramite i criteri del browser;
  - installa il servizio di sistema e Node.js se manca;
  - collega tutto al centro di controllo con il codice già incluso.
- **Accessibilità:** lettura ad alta voce, testo grande, contrasto.
- **Disinstallazione rapida:** `--uninstall`, oppure `npm run uninstall-all` (`installer/uninstall.sh`) per i test.
- **Da terminale:** `installer/install.sh` installa i servizi; `installer/linux.sh` è l'installazione con un comando servita dal centro di controllo (con `--dry-run`).

### App Android (`android/`, Kotlin)
- **Schermate:** guscio nativo con tutte le schermate dell'app web, aperte dal centro di controllo o dalla copia interna senza centro. La prima schermata è **Controlla**.
- **Protezione del telefono:** VPN locale che filtra solo i nomi dei siti (DNS). Si attiva con un tocco e protegge tutte le app, anche con i dati mobili.
  - Fuori casa i siti già noti come pericolosi restano bloccati ovunque; i siti nuovi vengono controllati quando il centro di controllo è raggiungibile.
  - Il traffico non lascia il telefono.
  - I siti con nomi da farmacia li valuta il centro di controllo.
  - Ogni blocco produce una notifica con il motivo.
- **Funzioni del telefono:**
  - «Condividi → FarmaScudo» da qualsiasi app;
  - voce del telefono;
  - notifiche;
  - collegamento con un tocco dalla pagina del QR («Apri nell'app»);
  - riattivazione della protezione dopo il riavvio.
- **Compilazione:** `npm run android` produce `dist/installers/FarmaScudo.apk`, scaricabile dal centro di controllo all'indirizzo `/dist/FarmaScudo.apk`.

---

## 2. Stack tecnologico

| Parte | Tecnologie |
|---|---|
| Motore, app, estensione | JavaScript (ES2022) senza framework né build complessa, CSS con variabili, SVG inline |
| Lettura di immagini e video | Tesseract.js 5 (WebAssembly, offline) nel browser; tesseract 5 nel servizio di sistema |
| Centro di controllo, servizio, proxy | Node.js (18.18+) senza dipendenze esterne (http, Server-Sent Events, proxy HTTP/CONNECT, file PAC) |
| Estensione | Manifest V3 (browser basati su Chromium), service worker, declarativeNetRequest, pacchetto `.crx` firmato |
| Installatori | Go 1.22 con interfaccia HTML incorporata, risorse Windows (go-winres), criteri dei browser |
| App Android | Kotlin, WebView con WebViewAssetLoader, VpnService, TextToSpeech, Gradle 8 / AGP 8.7, minSdk 26 / targetSdk 35 |
| Voce | Web Speech API; fallback su speech-dispatcher (Linux), `say` (macOS), System.Speech (Windows); TextToSpeech su Android |
| Dati | Open data AIFA e Ministero della Salute |
| Test e CI | `node --test` (unità e integrazione con processi veri), Playwright + axe (app, pagine di prova, vera estensione), `go test`, JUnit per la VPN, ESLint, GitHub Actions; verifica manuale su siti reali (16 siti leciti, 5 illeciti) |

---

## 3. Principi
- **Dati reali e fonti citate:** ogni motivo di blocco rimanda alla norma o alla fonte (D.Lgs. 17/2014, D.Lgs. 219/2006, D.Lgs. 169/2004, regolamenti UE, AIFA, Ministero, OMS).
- **Privacy:** testi, immagini e video vengono analizzati sul dispositivo. A chi amministra arriva solo l'esito, salvo consenso o minori.
- **Spiega, non solo blocca:** ogni blocco insegna perché il prodotto è pericoloso e come comprare in sicurezza.
- **Un clic:** configurazione consigliata automatica, impostazioni avanzate per chi le vuole.
- **Nessuna diagnosi né consiglio terapeutico:** rimanda sempre a medico e farmacista.
