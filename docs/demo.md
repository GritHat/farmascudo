# FarmaScudo – scaletta per la demo dal vivo

Prima del pitch ricontrolla i siti che userai, perché quelli reali possono cambiare o essere oscurati in qualsiasi momento. Porta anche un hotspot del telefono: il DNS della sede potrebbe bloccare alcuni domini. Se succede, è già una buona notizia.

**Non comprare nulla e non inserire dati nei siti illegali.**

## Preparazione (5 minuti prima)

1. Apri l'installatore del tuo sistema (`dist/installers/`, da `npm run installers`) e premi **Installa**. Su Linux l'estensione si installa da sola; sugli altri sistemi l'installatore guida gli ultimi due clic.
2. Nell'app che si apre premi «Proteggi tutta la famiglia»: il servizio di sistema si collega da solo. (Senza installare nulla: `npm start` e carica l'estensione da `extension/`.)
3. Aggiungi una persona, per esempio «Nonna Anna» (Over 65), e **inquadra il QR con il telefono**: il telefono si collega in pochi secondi.
4. Lascia l'app aperta su un secondo schermo: i blocchi arrivano in tempo reale, con una notifica.

## 1. Farmacie online illegali → la navigazione viene bloccata

Scegli due o tre siti che vendono online farmaci con obbligo di ricetta. Sono facili da riconoscere: promettono «senza ricetta», spedizione «discreta» e pagamenti in criptovalute.

| Tipo di sito | Cosa mostra | Cosa fa FarmaScudo |
|---|---|---|
| Farmacia online «senza obbligo di prescrizione» | Farmaci per la disfunzione erettile non autorizzati in Italia | Blocca: farmaco con ricetta venduto online, non autorizzato in Italia, forma farmaceutica inesistente |
| Negozio di un singolo farmaco illegale (gel orale) | «Veloce, semplice e senza ricetta», spedizione «discreta» | Blocca: «senza ricetta», farmaco non autorizzato, forma inesistente |
| Negozio internazionale di psicostimolanti | «No doctor's prescription required», sconto pagando in criptovaluta | Blocca: senza ricetta, pagamento non tracciabile |
| Negozio di ansiolitici e dimagranti | Benzodiazepine, analoghi GLP-1, versioni «generiche» di farmaci con ricetta | Blocca |

**Il momento chiave:** riapri lo stesso sito. Ora non viene **nemmeno caricato** (blocco di rete), perché il sito è entrato nella lista nera e il centro di controllo l'ha distribuito a tutti i dispositivi della famiglia.

Sempre disponibile, anche offline: le pagine fittizie in `demo/` (ad esempio http://localhost:8080/demo/farmacia-illegale.html).

## 2. Farmacie autorizzate → «venditore verificato»

Apri una farmacia online autorizzata: ha il logo comune UE con il link alla pagina del Ministero della Salute, e la sua P.IVA è negli open data delle farmacie.

Apri un farmaco da banco a base di paracetamolo. FarmaScudo mostra:
- la scheda del prodotto: per cosa è approvato, effetti collaterali, avvertenze;
- gli equivalenti autorizzati da AIFA con lo stesso principio attivo;
- i link per confrontare i prezzi.

## 3. Integratori spacciati per farmaci → prodotto non conforme

| Tipo di pagina | Cosa mostra |
|---|---|
| Integratore «naturale» per la sessualità maschile | Paragonato a un farmaco con ricetta, «senza effetti collaterali» |
| Integratore di melatonina ad alto dosaggio | 5–10 mg presentato come «sonnifero» (negli integratori il limite è 1 mg) |

In alternativa, sempre funzionante: http://localhost:8080/demo/negozio-integratori.html (negozio fittizio).

## 4. Sito lecito con pubblicità → solo le inserzioni illegali spariscono

Apri http://localhost:8080/demo/notizie.html (giornale online fittizio):
- l'articolo e le pubblicità normali restano visibili;
- l'inserzione «Ozempic senza ricetta» nel testo e quella nei contenuti sponsorizzati vengono coperte da un velo che dice cosa è stato bloccato e perché;
- la pubblicità dentro il riquadro laterale (iframe) diventa «Pubblicità bloccata»;
- dopo pochi secondi il sito prova ad aprire un popup senza clic: compare l'avviso «Popup bloccato».

Per i blocchi della pubblicità sui siti veri puoi usare anche una pagina pubblica di test degli adblocker. I contatori sono nel pannello dell'estensione (popup bloccati, pubblicità nascoste).

## 5. Messaggi, video e inserzioni

- **Telefono:** fai uno screenshot di un messaggio sospetto, poi «Condividi» → FarmaScudo (oppure sezione «Controlla»).
- **Computer:** http://localhost:8080/demo/social.html mostra inserzioni, video e messaggi oscurati uno per uno; http://localhost:8080/demo/mercatino.html gli annunci di farmaci in mezzo a quelli normali. Con le versioni web delle app di messaggistica funziona allo stesso modo sui messaggi veri.
- **Servizio di sistema:** salva uno screenshot nella cartella delle catture: arriva una notifica con l'esito.

## Se qualcosa non va

- **Un sito non si apre:** probabilmente è stato oscurato. Passa al successivo o usa le pagine di prova in `demo/`.
- **Niente internet:** l'app, il motore, i dati AIFA e del Ministero, le pagine di prova, il QR e la lettura delle immagini (librerie in `app/vendor/`) funzionano offline.
- **Manca il tempo o il computer:** il video [`media/farmascudo-demo.mp4`](media/farmascudo-demo.mp4) mostra tutte le funzioni in pochi minuti. Si registra di nuovo, sempre aggiornato, con `npm run media video`.
