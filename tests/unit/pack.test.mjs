// Test dell'impacchettamento: ZIP, tar.gz, CRX3 firmato (installazione automatica dell'estensione)
import test from 'node:test';
import assert from 'node:assert';
import { createVerify, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { inflateRawSync, gunzipSync } from 'node:zlib';
import * as P from '../../hub/pack.mjs';

const files = [{ rel: 'a.txt', data: Buffer.from('ciao'), mode: 0o644 }, { rel: 'bin/run', data: Buffer.from('#!/bin/sh\necho ok\n'), mode: 0o755 }];

test('ZIP: contenuto e permessi', async () => {
  const z = await P.zip(files, 'x/');
  const end = z.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.equal(z.readUInt16LE(end + 10), 2);
  const name = z.toString('utf8', 30, 30 + z.readUInt16LE(26));
  assert.equal(name, 'x/a.txt');
  const data = inflateRawSync(z.subarray(30 + name.length, 30 + name.length + z.readUInt32LE(18)));
  assert.equal(data.toString(), 'ciao');
});

test('tar.gz: intestazione ustar e permessi eseguibili', async () => {
  const t = gunzipSync(await P.targz(files, 'x/'));
  assert.equal(t.toString('utf8', 257, 262), 'ustar');
  assert.equal(t.toString('utf8', 512 + 512, 512 + 512 + 9), 'x/bin/run');
  assert.equal(parseInt(t.toString('utf8', 1024 + 100, 1024 + 107), 8), 0o755);
});

test('CRX3: firma valida e ID dell\'estensione', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const z = await P.zip(files);
  const c = P.crx3(z, privateKey);
  assert.equal(c.toString('utf8', 0, 4), 'Cr24');
  assert.equal(c.readUInt32LE(4), 3);
  const hl = c.readUInt32LE(8);
  assert.ok(c.subarray(12 + hl).equals(z));
  const { id, crxId } = P.extensionId(privateKey);
  assert.match(id, /^[a-p]{32}$/);
  // Legge l'intestazione protobuf e verifica la firma come fa il browser
  const fields = buf => { const out = []; let i = 0; const vi = () => { let n = 0, m = 1, b; do { b = buf[i++]; n += (b & 0x7f) * m; m *= 128; } while (b & 0x80); return n; };
    while (i < buf.length) { const tag = vi(), l = vi(); out.push([Math.floor(tag / 8), buf.subarray(i, i + l)]); i += l; } return out; };
  const header = fields(c.subarray(12, 12 + hl));
  const proof = fields(header.find(([n]) => n === 2)[1]);
  const signed = header.find(([n]) => n === 10000)[1];
  assert.ok(fields(signed)[0][1].equals(crxId));
  const pub = createPublicKey({ key: proof.find(([n]) => n === 1)[1], format: 'der', type: 'spki' });
  const len = Buffer.alloc(4); len.writeUInt32LE(signed.length);
  const v = createVerify('sha256'); v.update(Buffer.concat([Buffer.from('CRX3 SignedData\0'), len, signed, z]));
  assert.ok(v.verify(pub, proof.find(([n]) => n === 2)[1]));
  assert.ok(P.updateManifest(id, '1.0.0', 'http://x/f.crx').includes(`appid='${id}'`));
});
