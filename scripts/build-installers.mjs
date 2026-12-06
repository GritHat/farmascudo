// FarmaScudo – compila gli installatori con interfaccia grafica (serve Go 1.22+, sorgenti in installer/gui).
//   Windows: FarmaScudo-Installa.exe (x64) e FarmaScudo-Installa-ARM.exe
//   macOS:   FarmaScudo-Installa-Mac.zip (Apple Silicon) e FarmaScudo-Installa-Mac-Intel.zip, con l'app "Installa FarmaScudo"
//   Linux:   FarmaScudo-Installa-Linux (x64) e FarmaScudo-Installa-Linux-ARM
// Uso: node scripts/build-installers.mjs   →  dist/installers/
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile, chmod, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from '../hub/pack.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const VERSION = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')).version;
const SRC = join(ROOT, 'installer', 'gui');
const OUT = join(ROOT, 'dist', 'installers');
await mkdir(OUT, { recursive: true });

function go(goos, goarch, out, gui) {
  const ldflags = ['-s', '-w', '-X', `main.version=${VERSION}`, ...(gui ? ['-H', 'windowsgui'] : [])].join(' ');
  execFileSync('go', ['build', '-trimpath', '-ldflags', ldflags, '-o', out, '.'], { cwd: SRC, stdio: 'inherit', env: { ...process.env, GOOS: goos, GOARCH: goarch, CGO_ENABLED: '0' } });
  console.log('✓', out.replace(ROOT, ''));
}

// Icona macOS (.icns) con le immagini PNG a 256 e 512 pixel
async function icns() {
  const p512 = await readFile(join(ROOT, 'app', 'icons', 'icon-512.png'));
  const p256 = await readFile(join(SRC, 'winres', 'icon.png'));
  const entry = (type, data) => { const h = Buffer.alloc(8); h.write(type, 0); h.writeUInt32BE(data.length + 8, 4); return Buffer.concat([h, data]); };
  const body = Buffer.concat([entry('ic08', p256), entry('ic09', p512)]);
  const head = Buffer.alloc(8); head.write('icns', 0); head.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([head, body]);
}
const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Installa FarmaScudo</string>
  <key>CFBundleDisplayName</key><string>Installa FarmaScudo</string>
  <key>CFBundleIdentifier</key><string>app.farmascudo.installer</string>
  <key>CFBundleVersion</key><string>${VERSION}</string>
  <key>CFBundleShortVersionString</key><string>${VERSION}</string>
  <key>CFBundleExecutable</key><string>FarmaScudo</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>
`;

go('windows', 'amd64', join(OUT, 'FarmaScudo-Installa.exe'), true);
go('windows', 'arm64', join(OUT, 'FarmaScudo-Installa-ARM.exe'), true);
go('linux', 'amd64', join(OUT, 'FarmaScudo-Installa-Linux'), false);
go('linux', 'arm64', join(OUT, 'FarmaScudo-Installa-Linux-ARM'), false);
const icon = await icns();
for (const [arch, name] of [['arm64', 'FarmaScudo-Installa-Mac'], ['amd64', 'FarmaScudo-Installa-Mac-Intel']]) {
  const bin = join(OUT, `.mac-${arch}`);
  go('darwin', arch, bin, false);
  const app = 'Installa FarmaScudo.app/Contents/';
  const z = await zip([
    { rel: app + 'Info.plist', data: Buffer.from(plist), mode: 0o644 },
    { rel: app + 'MacOS/FarmaScudo', data: await readFile(bin), mode: 0o755 },
    { rel: app + 'Resources/AppIcon.icns', data: icon, mode: 0o644 },
  ]);
  await writeFile(join(OUT, name + '.zip'), z);
  await rm(bin);
  console.log('✓', `dist/installers/${name}.zip`);
}
for (const f of ['FarmaScudo-Installa-Linux', 'FarmaScudo-Installa-Linux-ARM']) await chmod(join(OUT, f), 0o755);
