/* FarmaScudo – lista nera di partenza: siti di vendita illegale di farmaci verificati a mano.
 * Si aggiorna da sola: il centro di controllo aggiunge i siti di vendita che il motore blocca per contenuto
 * e li distribuisce a tutti i dispositivi collegati. Formato: { domain, reason, checked }. */
globalThis.FS_BLOCKLIST = [];
