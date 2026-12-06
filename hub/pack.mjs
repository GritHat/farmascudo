// FarmaScudo – impacchettamento senza dipendenze:
//  - archivio ZIP e tar.gz del programma (scaricati dagli installatori)
//  - estensione in formato CRX3 firmato + manifesto di aggiornamento (installazione automatica tramite criteri del browser)
import { readFile, writeFile, mkdir, readdir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { deflateRawSync, gzipSync } from 'node:zlib';
import { createHash, createSign, generateKeyPairSync, createPrivateKey, createPublicKey } from 'node:crypto';

/* ------------------------------------------------------------------ file */
export async function listFiles(root, { exclude = [] } = {}) {
  const out = [];
  async function walk(dir) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      const rel = relative(root, p).split(sep).join('/');
      if (exclude.some(x => x instanceof RegExp ? x.test(rel) : rel === x || rel.startsWith(x + '/'))) continue;
      if (e.isDirectory()) await walk(p); else if (e.isFile()) out.push({ rel, abs: p, mode: (await stat(p)).mode });
    }
  }
  await walk(root);
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

/* ------------------------------------------------------------------ ZIP */
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export async function zip(files, prefix = '') {
  const parts = [], central = [];
  let offset = 0;
  const d = new Date();
  const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const data = f.data ?? await readFile(f.abs);
    const comp = deflateRawSync(data, { level: 9 });
    const name = Buffer.from(prefix + f.rel, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(dosTime, 10); local.writeUInt16LE(dosDate, 12); local.writeUInt32LE(crc, 14); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    parts.push(local, name, comp);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x031e, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt16LE(dosTime, 12); c.writeUInt16LE(dosDate, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(name.length, 28); c.writeUInt32LE(((f.mode & 0o777) | 0o100000) << 16 >>> 0, 38); c.writeUInt32LE(offset, 42);
    central.push(c, name);
    offset += local.length + name.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}

/* ------------------------------------------------------------------ tar.gz */
export async function targz(files, prefix = '') {
  const blocks = [];
  for (const f of files) {
    const data = f.data ?? await readFile(f.abs);
    let name = prefix + f.rel, pre = '';
    if (Buffer.byteLength(name) > 100) { const i = name.lastIndexOf('/', 154); pre = name.slice(0, i); name = name.slice(i + 1); }
    const h = Buffer.alloc(512);
    h.write(name, 0, 100, 'utf8');
    h.write(((f.mode & 0o777) || 0o644).toString(8).padStart(7, '0') + '\0', 100);
    h.write('0000000\0', 108); h.write('0000000\0', 116);
    h.write(data.length.toString(8).padStart(11, '0') + '\0', 124);
    h.write(Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0', 136);
    h.write('        ', 148); h.write('0', 156); h.write('ustar\0', 257); h.write('00', 263);
    h.write(pre, 345, 155, 'utf8');
    let sum = 0; for (const b of h) sum += b;
    h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
    blocks.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks), { level: 9 });
}

/* ------------------------------------------------------------------ CRX3 */
const varint = n => { const o = []; while (n > 0x7f) { o.push((n & 0x7f) | 0x80); n = Math.floor(n / 128); } o.push(n); return Buffer.from(o); };
const field = (num, bytes) => Buffer.concat([varint(num * 8 + 2), varint(bytes.length), bytes]);

export async function extensionKey(file) {
  try { return createPrivateKey(await readFile(file, 'utf8')); } catch { /* nuova chiave */ }
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  return privateKey;
}

/** ID dell'estensione di Chrome: primi 16 byte dello SHA-256 della chiave pubblica, cifre 0-f → lettere a-p. */
export function extensionId(privateKey) {
  const spki = createPublicKey(privateKey).export({ type: 'spki', format: 'der' });
  const crxId = createHash('sha256').update(spki).digest().subarray(0, 16);
  return { spki, crxId, id: [...crxId.toString('hex')].map(c => String.fromCharCode(97 + parseInt(c, 16))).join('') };
}

export function crx3(zipBuf, privateKey) {
  const { spki, crxId } = extensionId(privateKey);
  const signedHeaderData = field(1, crxId);                       // SignedData { crx_id = 1 }
  const len = Buffer.alloc(4); len.writeUInt32LE(signedHeaderData.length);
  const signer = createSign('sha256');
  signer.update(Buffer.concat([Buffer.from('CRX3 SignedData\0'), len, signedHeaderData, zipBuf]));
  const signature = signer.sign(privateKey);
  const proof = Buffer.concat([field(1, spki), field(2, signature)]); // AsymmetricKeyProof
  const header = Buffer.concat([field(2, proof), field(10000, signedHeaderData)]); // CrxFileHeader
  const pre = Buffer.alloc(12); pre.write('Cr24', 0); pre.writeUInt32LE(3, 4); pre.writeUInt32LE(header.length, 8);
  return Buffer.concat([pre, header, zipBuf]);
}

export const updateManifest = (id, version, crxUrl) =>
  `<?xml version='1.0' encoding='UTF-8'?>\n<gupdate xmlns='http://www.google.com/update2/response' protocol='2.0'>\n  <app appid='${id}'>\n    <updatecheck codebase='${crxUrl}' version='${version}' />\n  </app>\n</gupdate>\n`;

/** Pacchetto del programma per gli installatori: solo ciò che serve a eseguirlo
 *  (niente documentazione, test, sorgenti dell'installatore e dell'app Android, stato locale). */
export const PROGRAM_EXCLUDE = ['hub-data', 'node_modules', '.git', '.github', 'docs', 'tests', 'dist', 'installer/gui', 'android',
  'test-results', 'playwright-report', 'coverage', /(^|\/)_metadata(\/|$)/, /(^|\/)\.[^/]+$/, /\.(log|tmp)$/];
