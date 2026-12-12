/* K6 D31/D32: tempo i min/km utan kolon (iPhones sifferpanel) och omräkning vid enhetsbyte.
   tempo.test.js är låst och rörs inte; där gäller fortfarande att 1–2 siffror ger null. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { franMinKm, tillMin500, TEMPO_PLATS, lasTempo, visaTempo, omrakna } from '../js/tempo.js';

test('franMinKm godtar m:ss, m,ss, m.ss och 3–4 siffror (D31)', () => {
  const fall = { '5:18': 318, '5,18': 318, '5.18': 318, '518': 318, '1005': 605, '500': 300, ' 518 ': 318, '10,05': 605, '0518': 318 };
  for (const [text, s] of Object.entries(fall)) assert.equal(franMinKm(text), s, JSON.stringify(text));
});

test('franMinKm ger null för fel sekunder, fel längd och skräp (D31)', () => {
  for (const text of ['560', '5,6', '5:6', '5.6', '', '   ', 'abc', '12345', '5', '10', '00:00', '000', '0000', '5;18', '5:18:00', '5 18', '-518'])
    assert.equal(franMinKm(text), null, JSON.stringify(text));
});

test('ergvisningen är oförändrad', () => {
  assert.equal(tillMin500(105), '1:45');
  assert.equal(tillMin500(119.6), '2:00');
});

test('platshållaren per enhet (D32)', () => {
  assert.deepStrictEqual(TEMPO_PLATS, { minkm: '5:18', kmh: '11,3' });
  assert.equal(visaTempo(lasTempo(TEMPO_PLATS.minkm, 'minkm'), 'kmh'), TEMPO_PLATS.kmh);   // samma tempo i båda
});

test('visaTempo och lasTempo följer enheten', () => {
  assert.equal(visaTempo(318, 'minkm'), '5:18');
  assert.equal(visaTempo(318, 'kmh'), '11,3');
  assert.equal(lasTempo('518', 'minkm'), 318);
  assert.equal(lasTempo('12,0', 'kmh'), 300);
  assert.equal(lasTempo('518', 'kmh'), 6.9);     // 518 km/h tolkas som km/h, inte min/km
  assert.equal(lasTempo('', 'minkm'), null);
});

test('omräkning min/km → km/h → min/km med "518" ger 11,3 och tillbaka 5:18 (D32)', () => {
  const a = omrakna('518', 'minkm', 'kmh');
  assert.deepStrictEqual(a, { text: '11,3', minne: { text: '11,3', s: 318 } });
  const b = omrakna(a.text, 'kmh', 'minkm', a.minne);
  assert.deepStrictEqual(b, { text: '5:18', minne: { text: '5:18', s: 318 } });
  const c = omrakna(b.text, 'minkm', 'kmh', b.minne);
  assert.equal(c.text, '11,3');
});

test('oläsbar text töms och minnet nollas (D32)', () => {
  for (const [text, fran, till] of [['abc', 'minkm', 'kmh'], ['5,6', 'minkm', 'kmh'], ['x', 'kmh', 'minkm'], ['', 'minkm', 'kmh'], ['560', 'minkm', 'kmh']])
    assert.deepStrictEqual(omrakna(text, fran, till, { text: 'gammalt', s: 300 }), { text: '', minne: null }, JSON.stringify(text));
});

test('minnet används bara när texten är oförändrad', () => {
  const minne = { text: '11,3', s: 318 };
  assert.equal(lasTempo('11,3', 'kmh', minne), 318);
  assert.equal(lasTempo(' 11,3 ', 'kmh', minne), 318);
  assert.equal(lasTempo('11,3', 'kmh'), 318.6);
  assert.equal(lasTempo('11,4', 'kmh', minne), 315.8);
  assert.equal(omrakna('11,4', 'kmh', 'minkm', minne).text, '5:16');
  assert.equal(omrakna('5:00', 'minkm', 'kmh', { text: '5:18', s: 318 }).text, '12,0');
});
