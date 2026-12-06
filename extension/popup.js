chrome.runtime.sendMessage({ type: 'stats' }, ({ stats = {}, recent = [], agent = null, adblock = true, blocklist = 0, policy = {}, learned = [] } = {}) => {
  learnedList(learned, policy);
  for (const k of ['scanned', 'blocked', 'misleading', 'warned', 'popups', 'ads']) document.getElementById('s-' + k).textContent = stats[k] || 0;
  const ab = document.getElementById('adblock');
  ab.checked = adblock !== false;
  ab.onchange = () => chrome.runtime.sendMessage({ type: 'adblock', on: ab.checked });
  document.getElementById('agent').innerHTML = agent
    ? `<span><b>Servizio di sistema attivo</b><small>"${agent.name}" · modalità ${agent.mode}${agent.systemBlock ? ' · blocco per tutte le app' : ''} · ${blocklist} siti in lista nera</small></span>`
    : `<span><b>Solo protezione del browser</b><small>Servizio di sistema non installato · ${blocklist} siti in lista nera</small></span>`;
  const list = document.getElementById('list');
  if (!recent.length) { list.innerHTML = '<p class="empty">Nessun problema finora 👍</p>'; return; }
  for (const r of recent.slice(0, 5)) {
    const d = document.createElement('div');
    d.className = 'item ' + r.level;
    d.innerHTML = '<b></b><small></small>';
    d.querySelector('b').textContent = (r.level === 'danger' ? '🛡️ ' : '⚠️ ') + (r.title || r.host).slice(0, 60);
    d.querySelector('small').textContent = `${r.kind ? r.kind + ' · ' : ''}${r.host} · ${new Date(r.time).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
    list.appendChild(d);
  }
});

/* Siti che il browser ha bloccato da solo: chi può sbloccare li toglie dalla lista se sono stati bloccati per errore. */
function learnedList(learned, policy) {
  if (!learned.length || (policy.unlock || 'self') !== 'self') return;
  const box = document.getElementById('learned');
  box.hidden = false;
  for (const host of learned.slice(-8).reverse()) {
    const d = document.createElement('div');
    d.className = 'item learned';
    d.innerHTML = '<span></span><button type="button">Togli dal blocco</button>';
    d.querySelector('span').textContent = host;
    const b = d.querySelector('button');
    b.setAttribute('aria-label', 'Togli ' + host + ' dalla lista nera');
    b.onclick = () => chrome.runtime.sendMessage({ type: 'unlearn', host }, r => {
      d.querySelector('span').textContent = !r?.ok ? host + ': non è stato possibile' : r.stillBlocked ? host + ': resta in un\'altra lista nera' : host + ': tolto dalla lista';
      b.remove();
    });
    box.appendChild(d);
  }
}
