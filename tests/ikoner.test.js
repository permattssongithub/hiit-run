/* K5d: ikonerna kommer från verktyg/ikoner.mjs. Två körningar ger samma bytes, och
   repots fyra filer är lika med utdata (ikon.svg jämförs med LF, eftersom
   arbetskopian kan ha CRLF). Färgerna är skalets, och maskable-motivet ligger
   inom cirkeln med radien 40 % av sidan. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ikoner, rendera, FARG, MASKABLE_R } from '../verktyg/ikoner.mjs';

const rot = new URL('../', import.meta.url);
const forsta = ikoner(), andra = ikoner();

test('två körningar ger samma bytes', () => {
  assert.deepStrictEqual(Object.keys(forsta), ['ikon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']);
  for (const [namn, data] of Object.entries(forsta)) assert.ok(data.equals(andra[namn]), namn);
});

test('repots fyra filer är byte-lika med ikoner.mjs utdata', () => {
  for (const [namn, data] of Object.entries(forsta)) {
    let fil = readFileSync(new URL(namn, rot));
    if (namn.endsWith('.svg')) fil = Buffer.from(fil.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
    assert.ok(fil.equals(data), `${namn} skiljer sig från ikoner.mjs – kör: node verktyg/ikoner.mjs .`);
  }
});

test('färgerna är skalets: --ink, --paper och randen --warm, --amrap, --run, --hot', () => {
  const css = readFileSync(new URL('index.html', rot), 'utf8');
  const v = n => (css.match(new RegExp(`--${n}:(#[0-9A-Fa-f]{6});`)) || [])[1];
  assert.equal(FARG.ink, v('ink'));
  assert.equal(FARG.paper, v('paper'));
  assert.deepStrictEqual(FARG.rand, ['warm', 'amrap', 'run', 'hot'].map(v));
  const svg = forsta['ikon.svg'].toString('utf8');
  for (const f of [FARG.ink, FARG.paper, ...FARG.rand]) assert.ok(svg.includes(`"${f}"`), f);
});

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgbPa = (rgb, sida, x, y) => [...rgb.subarray((y * sida + x) * 3, (y * sida + x) * 3 + 3)];

test('maskable: allt motiv ligger inom cirkeln med radien 40 % av sidan', () => {
  const sida = 512, rgb = rendera('maskable', sida), bas = hex(FARG.ink);
  let motiv = 0;
  for (let y = 0; y < sida; y++) for (let x = 0; x < sida; x++) {
    if (rgbPa(rgb, sida, x, y).every((c, q) => c === bas[q])) continue;
    motiv++;
    /* Pixelns längst bort belägna hörn ska ligga inom cirkeln. */
    const dx = Math.max(Math.abs(x - sida / 2), Math.abs(x + 1 - sida / 2)), dy = Math.max(Math.abs(y - sida / 2), Math.abs(y + 1 - sida / 2));
    assert.ok(Math.hypot(dx, dy) <= MASKABLE_R * sida, `pixel (${x}, ${y}) utanför säkerhetszonen`);
  }
  assert.ok(motiv > 10000, `${motiv} motivpixlar`);
});

test('any: S i --paper i mitten och randens fyra färger i ordning under', () => {
  const sida = 512, rgb = rendera('any', sida);
  /* Randens mittlinje: leta upp raden där alla fyra fälten syns rent. */
  const ren = FARG.rand.map(hex);
  let hittad = false;
  for (let y = sida / 2; y < sida && !hittad; y++) {
    const rad = Array.from({ length: sida }, (_, x) => rgbPa(rgb, sida, x, y));
    const ordning = [];
    for (const p of rad) {
      const i = ren.findIndex(c => c.every((v, q) => v === p[q]));
      if (i >= 0 && ordning.at(-1) !== i) ordning.push(i);
    }
    if (ordning.length === 4) { assert.deepStrictEqual(ordning, [0, 1, 2, 3]); hittad = true; }
  }
  assert.ok(hittad, 'randen hittades inte');
  const paper = hex(FARG.paper);
  let s = 0;
  for (let y = 0; y < sida / 2; y++) for (let x = 0; x < sida; x++) if (rgbPa(rgb, sida, x, y).every((c, q) => c === paper[q])) s++;
  assert.ok(s > 5000, `${s} S-pixlar i övre halvan`);
});

test('PNG: RGB 8 bitar utan alfa', () => {
  for (const n of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) {
    const b = forsta[n];
    assert.equal(b.toString('latin1', 12, 16), 'IHDR', n);
    assert.equal(b[24], 8, `${n}: bitdjup`);
    assert.equal(b[25], 2, `${n}: färgtyp RGB`);
  }
});
