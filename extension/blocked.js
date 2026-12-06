document.getElementById('h').focus(); document.getElementById('back').onclick = () => (history.length > 1 ? history.back() : location.replace('about:blank'));

document.getElementById('listen').onclick = e => {
  const b = e.currentTarget;
  const text = [document.getElementById('h').textContent, document.getElementById('d').textContent, 'Perché è pericoloso', ...[...document.querySelectorAll('.fs-reasons li')].map(l => l.textContent)].join('. ');
  fsSay(text, () => { b.textContent = 'Lettura non disponibile su questo computer'; });
};

/* Sito richiesto (l'estensione lo passa dopo il #): nome del sito, sblocco e "bloccato per errore" secondo le regole. */
(() => {
  let url = null;
  try { const u = new URL(location.hash.slice(1)); if (/^https?:$/.test(u.protocol)) url = u; } catch { /* aperta senza indirizzo */ }
  if (!url) return;
  const host = url.hostname.replace(/^www\./, '');
  const pill = document.getElementById('pill');
  pill.textContent = 'Sito bloccato: ';
  pill.appendChild(document.createElement('b')).textContent = host;
  document.title = host + ' bloccato – FarmaScudo';
  const box = document.getElementById('unlock-box');
  const note = t => { const p = document.createElement('p'); p.className = 'fs-note'; p.textContent = t; return p; };
  const btn = (id, t, cls = 'fs-link') => { const b = document.createElement('button'); b.className = cls; b.id = id; b.textContent = t; return b; };
  chrome.runtime.sendMessage({ type: 'blocked-info', host }, info => {
    if (!info || !info.listed) return;
    if (info.unlock !== 'self') return box.replaceChildren(note('Questo sito può essere consentito solo da chi amministra la protezione.'));
    const show = btn('unlock', 'Ho capito i rischi: mostra comunque la pagina');
    box.replaceChildren(show);
    if (info.canRemove) box.append(btn('remove', 'Il sito è stato bloccato per errore? Toglilo dalla lista nera'));
    // Due passaggi, come nella pagina bloccata dall'analisi del contenuto
    show.onclick = () => {
      const label = document.createElement('label'); label.className = 'fs-confirm';
      const ok = document.createElement('input'); ok.type = 'checkbox'; ok.id = 'ok';
      label.append(ok, ' Ho letto i rischi e non comprerò farmaci da questo sito');
      const go = btn('show', 'Mostra la pagina', 'fs-btn');
      box.replaceChildren(label, go);
      ok.focus();
      go.onclick = () => {
        if (!ok.checked) return ok.focus();
        chrome.runtime.sendMessage({ type: 'unlock', host }, r => { if (r?.ok) location.replace(url.href); else box.replaceChildren(note('Non è stato possibile sbloccare il sito.')); });
      };
    };
    const rm = document.getElementById('remove');
    if (rm) rm.onclick = () => {
      if (!confirm(`Togliere ${host} dalla lista nera? FarmaScudo controllerà di nuovo le sue pagine quando le apri.`)) return;
      chrome.runtime.sendMessage({ type: 'unlearn', host }, r => {
        if (!r?.ok) return box.replaceChildren(note('Non è stato possibile togliere il sito dalla lista nera.'));
        if (r.stillBlocked) return box.replaceChildren(note('Il sito è anche in un\'altra lista nera (verificata o del gruppo): resta bloccato.'));
        location.replace(url.href);
      });
    };
  });
})();

/* Lettura ad alta voce: voce del browser se disponibile, altrimenti voce del sistema (servizio di sistema). */
function fsSay(text, onFail) {
  const go = voices => {
    if (voices.length) {
      speechSynthesis.cancel();
      const it = voices.find(v => /^it/i.test(v.lang));
      (String(text).match(/[^.!?;\n]+[.!?;\n]*/g) || [text]).forEach(p => { const u = new SpeechSynthesisUtterance(p.trim()); u.lang = 'it-IT'; if (it) u.voice = it; speechSynthesis.speak(u); });
      return;
    }
    chrome.runtime.sendMessage({ type: 'speak', text }, r => { if (!r || !r.ok) onFail && onFail(); });
  };
  if (!('speechSynthesis' in window)) return go([]);
  const v = speechSynthesis.getVoices();
  if (v.length) return go(v);
  let done = false;
  const fin = () => { if (!done) { done = true; go(speechSynthesis.getVoices()); } };
  speechSynthesis.addEventListener('voiceschanged', fin, { once: true });
  setTimeout(fin, 900);
}
