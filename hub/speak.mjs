// FarmaScudo – lettura ad alta voce con la sintesi vocale del sistema operativo.
// Serve quando il browser non ha voci: su Linux Chrome, Chromium e Thorium le usano solo se avviati con
// --enable-speech-dispatcher. Linux: speech-dispatcher (spd-say) · macOS: say · Windows: System.Speech.
import { spawn, execFile } from 'node:child_process';
import { platform } from 'node:os';

let current = null;
const clean = t => String(t || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}️]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 4000);

export function stopSpeaking() {
  if (current) { try { current.kill(); } catch { /* già terminato */ } current = null; }
  if (platform() === 'linux') execFile('spd-say', ['-C'], () => {});
}

/** Legge il testo con la voce del sistema. Risolve true se la lettura è partita. */
export function speakText(text, { rate = 1 } = {}) {
  const t = clean(text);
  if (!t) return Promise.resolve(false);
  stopSpeaking();
  const os = platform();
  const [cmd, args] = os === 'linux' ? ['spd-say', ['-l', 'it', '-r', String(Math.round((rate - 1) * 100)), '-w', '--', t]]
    : os === 'darwin' ? ['say', ['-r', String(Math.round(180 * rate)), '--', t]]
      : os === 'win32' ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        'Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ' +
        '$v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like "it*" } | Select-Object -First 1; if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }; ' +
        '$s.Speak([Console]::In.ReadToEnd())']]
        : [null, []];
  if (!cmd) return Promise.resolve(false);
  return new Promise(res => {
    let p;
    try { p = spawn(cmd, args, { stdio: [os === 'win32' ? 'pipe' : 'ignore', 'ignore', 'ignore'], windowsHide: true }); } catch { return res(false); }
    current = p;
    p.on('error', () => { if (current === p) current = null; res(false); });
    p.on('spawn', () => { if (os === 'win32') { p.stdin.end(t); } res(true); });
    p.on('exit', () => { if (current === p) current = null; });
  });
}
