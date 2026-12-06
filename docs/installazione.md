# Installazione

FarmaScudo si installa con **un pulsante** su Windows, macOS e Linux, e con l'app sui telefoni Android. Il primo computer diventa il **centro di controllo** del gruppo (anche se lo usi solo per te); gli altri dispositivi si collegano con un QR o un codice di 6 cifre.

## Installatore con interfaccia grafica

Scarica l'installatore per il tuo sistema dalle [release del repository](https://github.com/GritHat/farmascudo/releases) (oppure compilalo con `npm run installers` → `dist/installers/`), aprilo e premi **Installa**. Fa tutto da solo:

- scarica Node.js se manca e installa FarmaScudo;
- configura il centro di controllo, oppure il collegamento al tuo gruppo;
- avvia il servizio di sistema e lo fa ripartire a ogni accensione;
- configura l'estensione nei browser basati su Chromium che trova.

Con **Personalizza** scegli il ruolo del computer (centro di controllo o collegato), indirizzo e codice del centro, il nome del computer, i browser in cui installare l'estensione e il blocco per tutte le app. Se FarmaScudo è già installato, l'installatore offre **Aggiorna** e **Disinstalla**.

| File | Sistema |
|---|---|
| `FarmaScudo-Installa.exe` / `FarmaScudo-Installa-ARM.exe` | Windows x64 / ARM |
| `FarmaScudo-Installa-Mac.zip` / `FarmaScudo-Installa-Mac-Intel.zip` | macOS Apple Silicon / Intel |
| `FarmaScudo-Installa-Linux` / `FarmaScudo-Installa-Linux-ARM` | Linux x64 / ARM |
| `FarmaScudo.apk` | Android 8 o superiore |

## Dispositivo per dispositivo

| Dove | Come |
|---|---|
| **Primo computer** (diventa il centro di controllo) | apri l'installatore e premi **Installa**; nell'app che si apre premi **«Proteggi questo dispositivo»** (o «Proteggi tutta la famiglia»): il servizio di sistema si collega da solo |
| **Altri computer** | nell'app: Dispositivi → **Collega** → «Computer» → **Scarica l'installatore**. Il file contiene già indirizzo e codice del gruppo: basta premere **Installa** |
| **Telefoni Android** | inquadra il QR (Dispositivi → Collega → «Telefono») e tocca **Apri nell'app** (o **Scarica l'app Android**: `<centro>/dist/FarmaScudo.apk`), poi **Proteggi** e conferma la richiesta di Android |
| **Altri telefoni e tablet** | inquadra il QR, poi «Attiva la protezione del browser»: nelle impostazioni Wi‑Fi imposta il proxy automatico `<centro>/proxy.pac` |
| **Linux da terminale** | `curl -fsSL "<centro>/api/installer/linux.sh?code=…" \| sh` (il comando completo si copia dall'app; `--dry-run` mostra cosa farebbe senza toccare nulla) |
| **Organizzazioni** | criteri per l'installazione silenziosa dell'estensione: `<centro>/api/policies/windows.reg` (GPO), `mac.mobileconfig` (MDM), `linux.json` |

Per raggiungere il centro di controllo dagli altri dispositivi della rete di casa, il centro va avviato per la rete locale (lo fa l'installatore; a mano: `npm run start:lan`).

## L'estensione nei browser

| Sistema | Cosa succede |
|---|---|
| **Linux** | installazione **automatica** nei browser basati su Chromium, tramite i criteri gestiti del browser e il pacchetto CRX firmato servito dal centro di controllo; chiede solo la password di amministratore |
| **Windows e macOS** | i browser permettono l'installazione automatica solo di estensioni degli store o su computer gestiti (GPO o MDM). L'installatore apre la pagina delle estensioni, copia il percorso e guida gli ultimi due clic |
| **Dopo la pubblicazione negli store** | avvia il centro con `FS_STORE_ID=<id>` e `FS_EDGE_STORE_ID=<id>`: gli installatori configurano il browser e basta premere «Attiva» |

Per provarla a mano: `chrome://extensions` → «Modalità sviluppatore» → «Carica estensione non pacchettizzata» → cartella `extension/` (dopo `npm run build`, che copia motore e dati in `extension/lib/`).

## Protezione dei telefoni

- **App Android:** una VPN locale controlla **solo i nomi dei siti** in tutte le app, anche fuori casa e con i dati mobili; il traffico non lascia il telefono. I siti già noti come pericolosi restano bloccati ovunque; quelli con nomi da farmacia li valuta il centro di controllo quando è raggiungibile. Quando blocca un sito apre la schermata di blocco di FarmaScudo sopra il browser (facoltativo) e invia una notifica con il motivo. In più: «Condividi → FarmaScudo» da qualsiasi app, voce e notifiche.
- **Altri telefoni (browser):** i browser per telefono non accettano estensioni. Il centro di controllo avviato per la rete locale fa anche da **proxy di filtro** (porta 8899), usato grazie al file `proxy.pac` impostato nel Wi‑Fi: blocca i siti in lista nera e quelli vietati da chi amministra, controlla al volo i siti con nomi da farmacia. Fuori dalla rete di casa il telefono naviga normalmente. Per le pagine `https` il telefono mostra un errore di connessione e l'avviso arriva nell'app; le pagine `http` mostrano la schermata di blocco.

## Firma digitale

Gli eseguibili non sono ancora firmati, quindi alla prima apertura:

- **Windows** mostra «PC protetto da Windows» → *Ulteriori informazioni → Esegui comunque*;
- **macOS** chiede conferma in *Impostazioni di Sistema → Privacy e sicurezza → Apri comunque*.

Per la distribuzione pubblica servono i certificati di firma del codice dei due sistemi.

## Disinstallazione

- **Windows:** riapri l'installatore → «Disinstalla», oppure `%LOCALAPPDATA%\FarmaScudo\FarmaScudo.exe --uninstall`.
- **macOS e Linux:** riapri l'installatore → «Disinstalla», oppure `npm run uninstall-all` (`sh installer/uninstall.sh`; con `--keep-data` mantiene gruppo e dispositivi). Toglie servizi, processi, programma, dati, criteri dei browser e voci del file `hosts`.
- **Android:** disinstalla l'app come di consueto.

## Funzionamento senza internet

L'app, il motore, i dati AIFA e del Ministero e le pagine di prova funzionano offline. QR e lettura delle immagini usano due librerie già incluse in `app/vendor/` (qrcode-generator 1.4.4, Tesseract.js 5.1.1 con i dati per italiano e inglese); se mancano, l'app le carica da jsDelivr.
