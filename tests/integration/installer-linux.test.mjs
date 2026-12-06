// Installazione con un clic su Linux (installer/linux.sh) in modalità prova, contro un centro di controllo vero:
// nessuna modifica al sistema, ma tutti i passaggi e i download vengono verificati.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { startHub, tempDir, ROOT } from '../helpers/processes.mjs';

const run = promisify(execFile);
let hub;
before(async () => { hub = await startHub(); });
after(async () => { await hub?.stop(); });

test('script servito dal centro: prova completa senza toccare il sistema', { skip: process.platform === 'win32' }, async () => {
  const home = await tempDir('linux-home');
  const script = await (await fetch(`${hub.base}/api/installer/linux.sh?code=123456&name=PC%20di%20prova`)).text();
  const { stdout } = await run('sh', ['-c', script, 'linux.sh', '--dry-run', '--no-extension'], { env: { ...process.env, HOME: home, PATH: process.env.PATH }, timeout: 60000 });
  assert.match(stdout, /Collegamento al centro di controllo: http:\/\/127\.0\.0\.1:\d+/);
  assert.match(stdout, /Node\.js già presente/);
  assert.match(stdout, /\[prova\] sh .*\/\.local\/share\/farmascudo\/installer\/install\.sh --hub http:\/\/127\.0\.0\.1:\d+ --code 123456 --name PC di prova/);
  assert.match(stdout, /Fatto!/);
  assert.deepEqual(await readdir(home).catch(() => []), [], 'nessun file creato in modalità prova');
});

test('installazione dei servizi: opzioni sconosciute rifiutate con un messaggio chiaro', { skip: process.platform === 'win32' }, async () => {
  await assert.rejects(run('sh', [join(ROOT, 'installer/install.sh'), '--opzione-inesistente']), e => /Opzione sconosciuta/.test(e.stdout));
});
