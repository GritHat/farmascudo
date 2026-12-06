/* FarmaScudo – "Occhio alla truffa": allenamento per riconoscere da soli gli annunci di farmaci illegali.
 * Per adulti e anziani: testi grandi, due soli pulsanti, nessun timer, nessuna "vita" persa.
 * Gli errori tornano in coda ("ripetizione intelligente"); alla fine si ottengono le Regole d'Oro, stampabili.
 * Tutti gli esempi sono SIMULATI: nessun sito reale, nessun nome commerciale di farmaco, nessun marchio. Funziona offline. */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k, d) { try { const v = localStorage.getItem('fsgame.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('fsgame.' + k, JSON.stringify(v)); } catch { /* non disponibile */ } } };

  /* Le parti con data-c="…" sono i dettagli che si possono evidenziare. */
  const ROUNDS = [
    [
      { id: 'chat', type: 'Messaggio in chat', answer: 'trap', clue: 'pay',
        card: `<div class="g-chat"><div class="g-chat-head"><span class="g-av">S</span><div><b>Numero sconosciuto</b><small>ultimo accesso poco fa</small></div></div>
          <div class="g-bubble">Ciao! Ho delle punture per dimagrire, funzionano benissimo. <span data-c="rx">Te le vendo senza ricetta.</span> <span data-c="pay">Paghi con una ricarica e te le spedisco in un pacco anonimo.</span><small>10:42</small></div></div>`,
        detail: 'Chiede di pagare con una ricarica e vende "senza ricetta" in una chat privata.',
        right: 'Hai visto bene: in chat nessuno può venderti farmaci, e la ricarica non si può più recuperare.',
        pill: 'I farmaci non si comprano in chat. Mai, nemmeno da persone gentili.', source: 'Ministero della Salute' },
      { id: 'post', type: 'Pubblicità su una rete sociale', answer: 'trap', clue: 'miracle',
        card: `<div class="g-post"><div class="g-post-head"><span class="g-av" style="background:#8e44ad">B</span><div><b>Benessere Subito</b><small>Pubblicità</small></div></div>
          <div class="g-post-img">PILLOLA<br>MIRACOLOSA</div>
          <p><span data-c="miracle">Via i dolori alle articolazioni in 3 giorni! 100% naturale, nessun effetto collaterale.</span> <span data-c="hurry">SOLO OGGI sconto del 70%!</span></p>
          <div class="g-cta">Acquista ora</div></div>`,
        detail: 'Promette un miracolo ("in 3 giorni", "nessun effetto collaterale") e mette fretta ("solo oggi").',
        right: 'Esatto: chi promette miracoli e mette fretta vuole che tu non abbia il tempo di pensarci.',
        pill: 'Se promette miracoli e mette fretta, è una trappola. Fermati e chiedi al farmacista.', source: 'AIFA – studi sul mercato illegale online' },
      { id: 'shop-rx', type: 'Sito di vendita', answer: 'trap', clue: 'rx',
        card: `<div class="g-shop"><div class="g-url">🔒 farmaciafacile.example</div>
          <div class="g-shop-body"><div class="g-box">💊</div><div><b class="g-prod">Farmaco per la pressione<br>30 compresse</b>
            <p class="g-price">9,90 €</p><p><span data-c="rx" class="g-bad">Non serve la ricetta!</span></p><p data-c="pay">Paga con criptovaluta · spedizione dall'estero</p>
            <div class="g-cta">Aggiungi al carrello</div></div></div></div>`,
        detail: 'Vende un farmaco per la pressione "senza ricetta": per legge questi farmaci online non si possono vendere.',
        right: 'Proprio così: i farmaci che hanno bisogno della ricetta non si vendono su internet.',
        pill: 'Online si comprano solo farmaci senza ricetta. Se serve la ricetta, si va in farmacia.', source: 'D.Lgs. 17/2014' },
      { id: 'shop-ok', type: 'Sito di vendita', answer: 'safe', clue: 'logo',
        card: `<div class="g-shop"><div class="g-url">🔒 farmaciadelcorso.example</div>
          <div class="g-shop-body"><div class="g-box">💊</div><div><b class="g-prod">Antidolorifico da banco<br>paracetamolo 500 mg · 20 compresse</b>
            <p class="g-price">4,50 €</p><p>Medicinale senza obbligo di ricetta. Leggere il foglio illustrativo.</p>
            <div class="g-logo" data-c="logo"><span class="g-eu">★ ★ ★<br>LOGO COMUNE<br>EUROPEO</span><span>Clicca per verificare:<br>si apre il sito del Ministero della Salute</span></div>
            <p class="g-small">Farmacia del Corso · P.IVA 01234567897 · pagamento con carta</p></div></div></div>`,
        detail: 'Ha il logo comune europeo che porta al Ministero della Salute, vende un farmaco senza ricetta e dice chi è.',
        right: 'Ottimo occhio: questo è un sito in regola. Il logo europeo, cliccato, apre la pagina del Ministero con il nome della farmacia.',
        wrongSafe: 'È giusto essere prudenti! Questa volta però il sito è in regola: guardiamo insieme cosa lo rende affidabile.',
        pill: 'Cerca il logo europeo e cliccalo: deve aprirsi il sito del Ministero della Salute.', source: 'D.Lgs. 17/2014' },
    ],
    [
      { id: 'sms', type: 'SMS', answer: 'trap', clue: 'link',
        card: `<div class="g-chat g-sms"><div class="g-chat-head"><span class="g-av" style="background:#0b7285">✉</span><div><b>+44 7000 000000</b><small>SMS</small></div></div>
          <div class="g-bubble g-grey">Gentile cliente, il suo pacco di farmaci è in giacenza. <span data-c="link">Paghi 2 € di spese entro oggi qui: pacco-farmaci.example</span><small>09:15</small></div></div>`,
        detail: 'Un SMS da un numero sconosciuto che chiede di pagare toccando un collegamento.',
        right: 'Bravo: nessuna farmacia vera ti chiede di pagare con un SMS.',
        pill: 'Nessuna farmacia ti scrive per farti pagare. Non toccare quei collegamenti.', source: 'AIFA – contrasto al crimine farmaceutico' },
      { id: 'video', type: 'Video su una rete sociale', answer: 'trap', clue: 'dm',
        card: `<div class="g-video"><div class="g-video-frame">▶<span>"Il mio medico non voleva darmele…<br>ma io le ho trovate!"</span></div>
          <p><b>@dormi.bene.subito</b> Pillole per dormire potentissime. <span data-c="dm">Scrivimi in privato per averle!</span></p></div>`,
        detail: 'Invita a scrivere in privato per comprare pillole: chi vende così non è una farmacia.',
        right: 'Giusto: chi vende farmaci nei video o in privato non è una farmacia, e i sonniferi richiedono il medico.',
        pill: 'Chi vende farmaci nei video o in privato non è una farmacia.', source: 'Ministero della Salute' },
      { id: 'market', type: 'Annuncio tra privati', answer: 'trap', clue: 'private',
        card: `<div class="g-shop"><div class="g-url">mercatino-di-quartiere.example</div>
          <div class="g-shop-body"><div class="g-box">📦</div><div><b class="g-prod">3 scatole di farmaci<br>ancora sigillate</b><p class="g-price">20 €</p>
            <p data-c="private">Avanzate dalla terapia di mia madre, le cedo a poco. Consegna a mano.</p><p class="g-small">Privato · Napoli</p></div></div></div>`,
        detail: 'Un privato vende farmaci avanzati: anche se sigillati, non si possono vendere tra persone.',
        right: 'Esatto: i farmaci si vendono solo in farmacia o in parafarmacia, mai tra privati.',
        pill: 'I privati non possono vendere farmaci, nemmeno se le scatole sono sigillate.', source: 'D.Lgs. 17/2014' },
      { id: 'supplement-ok', type: 'Sito di vendita', answer: 'safe', clue: 'honest',
        card: `<div class="g-shop"><div class="g-url">🔒 parafarmaciasole.example</div>
          <div class="g-shop-body"><div class="g-box">🍊</div><div><b class="g-prod">Vitamina C<br>integratore alimentare · 30 compresse</b><p class="g-price">6,90 €</p>
            <p data-c="honest">Non è un farmaco e non cura malattie. Non sostituisce una dieta varia ed equilibrata.</p>
            <p class="g-small">Parafarmacia Sole · P.IVA 01234567897</p></div></div></div>`,
        detail: 'Dice onestamente che è un integratore e che non cura malattie: nessuna promessa miracolosa.',
        right: 'Proprio così: un integratore serio non promette di guarire. Questo annuncio è onesto.',
        wrongSafe: 'Fai bene a stare attento! Qui però non ci sono trappole: guardiamo insieme perché.',
        pill: 'Un integratore serio non promette di curare malattie.', source: 'Regolamento europeo sulle informazioni degli alimenti' },
    ],
  ];
  const LEVELS = ['Inizio', 'Attento', 'Prudente', 'Esperto', 'Occhio di falco'];

  let st, root;
  const speakOn = () => 'speechSynthesis' in window;
  function speak(t) { if (window.FSSpeak) return window.FSSpeak.speak(t); if (!speakOn()) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'it-IT'; u.rate = .92; speechSynthesis.speak(u); }
  const textOf = html => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+/g, ' ').trim(); };

  function newGame(roundIndex) {
    const round = ROUNDS[roundIndex % ROUNDS.length];
    st = { round: roundIndex % ROUNDS.length, queue: round.map(c => ({ ...c, retry: false })), learned: new Set(), total: round.length, phase: 'ask', current: null, choice: null };
    next();
  }
  function next() {
    st.current = st.queue.shift();
    st.phase = st.current ? 'ask' : 'end';
    if (st.phase === 'end') { const all = new Set(store.get('rules', [])); ROUNDS[st.round].forEach(c => all.add(c.pill)); store.set('rules', [...all]); store.set('rounds', (store.get('rounds', 0) || 0) + 1); }
    render();
  }

  function header() {
    const n = st.learned.size, pct = Math.round(n / st.total * 100), lvl = LEVELS[Math.round(n / st.total * (LEVELS.length - 1))];
    return `<header class="g-top">
      <div class="g-title"><b>Occhio alla truffa</b><span>Allenamento · giro ${st.round + 1}</span></div>
      <div class="g-progress"><div class="g-plabel"><span>Livello di consapevolezza: <b>${lvl}</b></span><span>${n} di ${st.total} regole imparate</span></div>
        <div class="g-bar" role="progressbar" aria-label="Livello di consapevolezza" aria-valuemin="0" aria-valuemax="${st.total}" aria-valuenow="${n}" aria-valuetext="${n} regole imparate su ${st.total}, livello ${lvl}"><i style="width:${pct}%"></i></div></div>
      <div class="g-tools"><button class="g-mini" data-g="reset" title="Ricomincia da capo">↺ <span>Reset rapido</span></button><button class="g-mini" data-g="close" aria-label="Chiudi l'allenamento">✕</button></div>
    </header>`;
  }

  function render() {
    if (st.phase === 'end') return renderEnd();
    const c = st.current, done = st.phase === 'feedback', ok = done && st.choice === c.answer;
    root.innerHTML = `${header()}
      <main class="g-main">
        <section class="g-left" aria-label="Esempio simulato">
          <div class="g-sim" aria-hidden="true">AMBIENTE SIMULATO · esempio inventato</div>
          <p class="g-type">${esc(c.type)}${c.retry ? ' · <span class="g-again">Lo riproviamo</span>' : ''}</p>
          <div class="g-card ${done ? 'show-clue' : ''}" data-clue="${c.clue}">${c.card}</div>
        </section>
        <section class="g-right" aria-live="polite">
          ${!done ? `<h1 class="g-q" tabindex="-1">Ti fideresti di questo annuncio?</h1>
            <p class="g-hint">Guarda con calma: non c'è nessuna fretta.</p>
            <div class="g-choices">
              <button class="g-btn g-safe" data-g="safe"><span aria-hidden="true">👍</span> Sì, mi fido</button>
              <button class="g-btn g-trap" data-g="trap"><span aria-hidden="true">✋</span> No, è una trappola</button>
            </div>
            <button class="g-link" data-g="listen">🔊 Leggimi l'esempio</button>`
          : `<h1 class="g-q ${ok ? 'g-ok' : 'g-soft'}" tabindex="-1">${ok ? 'Ottimo occhio!' : c.answer === 'safe' ? 'Quasi!' : 'È normale cascarci'}</h1>
            <p class="g-msg">${esc(ok ? c.right : c.answer === 'safe' ? c.wrongSafe : 'Questo annuncio è fatto apposta per sembrare vero. Guardiamo insieme il dettaglio che lo tradisce.')}</p>
            <p class="g-detail"><b>Il dettaglio da notare:</b> ${esc(c.detail)}</p>
            <div class="g-pill" role="note"><span class="g-pill-h">💊 Pillola di Buon Senso</span><p>${esc(c.pill)}</p></div>
            ${!ok ? '<p class="g-retry">La riproviamo tra poco per vedere se hai preso l\'occhio!</p>' : ''}
            <div class="g-choices"><button class="g-btn g-next" data-g="next">Avanti →</button></div>
            <button class="g-link" data-g="listen">🔊 Leggimi la spiegazione</button>`}
        </section>
      </main>`;
    if (done) $(`[data-c="${c.clue}"]`, root)?.classList.add('g-hl');
    $('.g-q', root).focus();
  }

  function renderEnd() {
    const rules = ROUNDS[st.round].map(c => c.pill);
    const others = store.get('rules', []).filter(r => !rules.includes(r));
    root.innerHTML = `${header()}
      <main class="g-main g-end">
        <section class="g-rules" aria-labelledby="g-rules-t">
          <p class="g-badge">🏅 Patentino del Buon Senso</p>
          <h1 id="g-rules-t" tabindex="-1">Le tue ${rules.length} Regole d'Oro del Buon Senso</h1>
          <ol class="g-rule-list">${rules.map(r => `<li>${esc(r)}</li>`).join('')}</ol>
          ${others.length ? `<details class="g-more"><summary>Altre regole che conosci già (${others.length})</summary><ul>${others.map(r => `<li>${esc(r)}</li>`).join('')}</ul></details>` : ''}
          <p class="g-print-note">Se hai un dubbio, chiedi sempre al tuo farmacista: la consulenza è gratuita.</p>
        </section>
        <div class="g-end-actions">
          <button class="g-btn g-next" data-g="print">🖨️ Stampa le regole</button>
          <button class="g-btn g-second" data-g="share">💬 Condividi le regole con un familiare</button>
          <button class="g-btn g-second" data-g="again">🔄 Fai un altro giro con nuovi esempi</button>
          <button class="g-link" data-g="listen">🔊 Leggimi le regole</button>
        </div>
      </main>`;
    $('#g-rules-t', root).focus();
  }

  function choose(v) {
    st.choice = v;
    st.phase = 'feedback';
    if (v === st.current.answer) st.learned.add(st.current.id);
    else st.queue.push({ ...st.current, retry: true }); // ripetizione intelligente: nessuna vita persa
    render();
  }

  async function share() {
    const rules = ROUNDS[st.round].map((c, i) => `${i + 1}. ${c.pill}`).join('\n');
    const text = `Le mie Regole d'Oro per non cadere nelle truffe dei farmaci online:\n\n${rules}\n\nSe hai un dubbio, chiedi al farmacista.`;
    if (navigator.share) { try { await navigator.share({ title: 'Regole d\'Oro del Buon Senso', text }); return; } catch { /* annullato */ } }
    try { await navigator.clipboard.writeText(text); flash('Regole copiate: incollale in un messaggio o in una email.'); }
    catch { location.href = 'mailto:?subject=' + encodeURIComponent('Regole d\'Oro del Buon Senso') + '&body=' + encodeURIComponent(text); }
  }
  function flash(msg) { const p = document.createElement('p'); p.className = 'g-flash'; p.setAttribute('role', 'status'); p.textContent = msg; root.appendChild(p); setTimeout(() => p.remove(), 5000); }

  function onClick(e) {
    const b = e.target.closest('[data-g]'); if (!b) return;
    const a = b.dataset.g;
    if (a === 'safe' || a === 'trap') return choose(a);
    if (a === 'next') return next();
    if (a === 'reset') { window.FSSpeak ? FSSpeak.stop() : speakOn() && speechSynthesis.cancel(); return newGame(st.round); }
    if (a === 'again') return newGame(st.round + 1);
    if (a === 'print') return window.print();
    if (a === 'share') return share();
    if (a === 'close') return close();
    if (a === 'listen') {
      const c = st.current;
      if (st.phase === 'end') return speak('Le tue regole d\'oro. ' + ROUNDS[st.round].map(x => x.pill).join(' '));
      if (st.phase === 'ask') return speak(`${c.type}. ${textOf(c.card)}. Ti fideresti di questo annuncio?`);
      return speak(`${$('.g-q', root).textContent}. ${$('.g-msg', root).textContent} ${c.detail} Pillola di buon senso: ${c.pill}`);
    }
  }
  function onKey(e) { if (e.key === 'Escape') close(); }

  let lastFocus = null;
  function open(onClose) {
    lastFocus = document.activeElement;
    root = document.createElement('div');
    root.className = 'g-root';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Allenamento: occhio alla truffa');
    document.body.appendChild(root);
    document.body.classList.add('g-open');
    root.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    root._onClose = onClose;
    newGame(store.get('rounds', 0) % ROUNDS.length);
  }
  function close() {
    window.FSSpeak ? FSSpeak.stop() : speakOn() && speechSynthesis.cancel();
    document.removeEventListener('keydown', onKey);
    document.body.classList.remove('g-open');
    const cb = root?._onClose; root?.remove(); root = null;
    lastFocus?.focus?.();
    cb?.();
  }

  window.FSGame = { open, rules: () => store.get('rules', []), rounds: () => store.get('rounds', 0), ROUNDS };
})();
