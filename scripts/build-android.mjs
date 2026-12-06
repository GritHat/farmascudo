// FarmaScudo – app Android: prepara le schermate interne e lancia Gradle.
//
//   node scripts/build-android.mjs                    → dist/installers/FarmaScudo.apk (assembleRelease)
//   node scripts/build-android.mjs test               → test JUnit (testDebugUnitTest)
//   node scripts/build-android.mjs <task Gradle> …    → qualsiasi altro task
//
// Le schermate dell'app web (app/) vengono copiate negli asset come versione interna per l'uso senza centro di controllo.
// Strumenti: Android SDK (ANDROID_HOME, predefinito ~/Android/Sdk), JDK 17+ (JAVA_HOME), Gradle 8.9+ nel PATH
// (oppure in ~/.local/share/fs-tools/gradle-*, con il JDK in ~/.local/share/fs-tools/jdk21).
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync, mkdirSync, existsSync, readdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const AND = join(ROOT, 'android');
const TOOLS = join(homedir(), '.local/share/fs-tools');
const ALIASES = { test: 'testDebugUnitTest', apk: 'assembleRelease' };
const tasks = process.argv.slice(2).map(t => ALIASES[t] || t);
if (!tasks.length) tasks.push('assembleRelease');

await build({ quiet: true });
const www = join(AND, 'app/src/main/assets/www');
rmSync(www, { recursive: true, force: true }); mkdirSync(www, { recursive: true });
cpSync(join(ROOT, 'app'), www, { recursive: true, filter: s => !/[/\\](sw\.js|manifest\.webmanifest)$/.test(s) });

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(homedir(), 'Android/Sdk');
if (!existsSync(sdk)) { console.error(`Android SDK non trovato in ${sdk}: imposta ANDROID_HOME`); process.exit(1); }
writeFileSync(join(AND, 'local.properties'), `sdk.dir=${sdk.replace(/\\/g, '\\\\')}\n`);
const localJdk = join(TOOLS, 'jdk21');
const javaHome = process.env.JAVA_HOME && existsSync(process.env.JAVA_HOME) ? process.env.JAVA_HOME : existsSync(localJdk) ? localJdk : undefined;
const gradleDir = existsSync(TOOLS) ? readdirSync(TOOLS).find(d => d.startsWith('gradle-')) : null;
const gradle = gradleDir ? join(TOOLS, gradleDir, 'bin/gradle') : 'gradle';
const env = { ...process.env, ANDROID_HOME: sdk, ...(javaHome ? { JAVA_HOME: javaHome } : {}) };
try {
  execFileSync(gradle, ['--no-daemon', '-q', ...tasks], { cwd: AND, stdio: 'inherit', env });
} catch (e) {
  console.error(e.code === 'ENOENT' ? 'Gradle non trovato: installa Gradle 8.9+ (o mettilo nel PATH)' : `Gradle non riuscito (${tasks.join(' ')})`);
  process.exit(1);
}

if (tasks.includes('assembleRelease')) {
  const out = join(ROOT, 'dist/installers'); mkdirSync(out, { recursive: true });
  copyFileSync(join(AND, 'app/build/outputs/apk/release/app-release.apk'), join(out, 'FarmaScudo.apk'));
  console.log('✓ dist/installers/FarmaScudo.apk');
}
