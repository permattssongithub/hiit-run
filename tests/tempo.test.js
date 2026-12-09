/* js/tempo.js – omräkning av löptempo (K5a, M8). Lagring i s/km med 0,1 s upplösning;
   visning som min/km (m:ss) eller km/h med en decimal (decimalkomma). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tillMinKm, franMinKm, tillKmh, franKmh, tillMin500 } from '../js/tempo.js';

test('min/km: m:ss fram och tillbaka utan drift 120–1200 s, avrundning och ogiltig inmatning', () => {
  for (let s = 120; s <= 1200; s++) assert.equal(franMinKm(tillMinKm(s)), s, String(s));
  assert.deepStrictEqual([300, 299.6, 359.5, 359.4, 144.6].map(tillMinKm), ['5:00', '5:00', '6:00', '5:59', '2:25']);
  assert.deepStrictEqual(['5:00', ' 4:05 ', '10:30'].map(franMinKm), [300, 245, 630]);
  for (const fel of ['', '5', '5:60', '5:6', 'a:bc', '0:00', '-1:00', null, undefined, 300]) assert.equal(franMinKm(fel), null, String(fel));
  assert.equal(tillMin500(105), '1:45');
});

test('km/h 3,0–30,0: km/h → s/km → km/h utan drift (0,1 s upplösning)', () => {
  for (let i = 30; i <= 300; i++) {
    const k = i / 10, s = franKmh(k);
    assert.equal(s, Math.round(s * 10) / 10, `${k}: 0,1 s`);
    assert.equal(tillKmh(s), k.toFixed(1).replace('.', ','), String(k));
  }
  assert.equal(franKmh(24.9), 144.6);
  assert.equal(franKmh('24,9'), 144.6);
  for (const fel of [0, -5, '', 'x', null, undefined, Infinity]) assert.equal(franKmh(fel), null, String(fel));
});

test('12,0 km/h → 300 s/km → 12,0 km/h och 5:00 min/km', () => {
  assert.equal(franKmh(12), 300);
  assert.equal(franKmh('12,0'), 300);
  assert.equal(tillKmh(300), '12,0');
  assert.equal(tillMinKm(franKmh('12,0')), '5:00');
});
