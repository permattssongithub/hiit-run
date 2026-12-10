/* K5d: manifest.json bär visningsnamnet SUFFR (D15), och varje ikon finns med
   sizes lika med PNG-filens mått enligt IHDR. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const rot = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', rot), 'utf8'));

export function pngMatt(buf) {
  const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  assert.deepStrictEqual([...buf.subarray(0, 8)], SIG, 'PNG-signatur');
  assert.equal(buf.toString('latin1', 12, 16), 'IHDR', 'första chunken är IHDR');
  return { bredd: buf.readUInt32BE(16), hojd: buf.readUInt32BE(20) };
}

test('name och short_name är SUFFR', () => {
  assert.equal(manifest.name, 'SUFFR');
  assert.equal(manifest.short_name, 'SUFFR');
});

test('beskrivningen nämner passbibliotek och funktionell träning, inte HIIT&Run', () => {
  assert.match(manifest.description, /passbibliotek/i);
  assert.match(manifest.description, /funktionell träning/i);
  assert.doesNotMatch(manifest.description, /HIIT&Run/);
});

test('varje ikon finns och sizes = PNG:ns IHDR-mått', () => {
  assert.ok(manifest.icons.length >= 3);
  for (const i of manifest.icons) {
    const url = new URL(i.src, rot);
    assert.ok(existsSync(url), `${i.src} saknas`);
    assert.equal(i.type, 'image/png', i.src);
    const { bredd, hojd } = pngMatt(readFileSync(url));
    assert.equal(i.sizes, `${bredd}x${hojd}`, i.src);
  }
});

test('en ikon för any och en för maskable, båda 512', () => {
  const syfte = p => manifest.icons.filter(i => i.purpose === p).map(i => i.sizes);
  assert.ok(syfte('any').includes('512x512'));
  assert.ok(syfte('maskable').includes('512x512'));
});

test('pngMatt läser IHDR', () => {
  const b = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(300, 16); b.writeUInt32BE(200, 20);
  assert.deepStrictEqual(pngMatt(b), { bredd: 300, hojd: 200 });
});
