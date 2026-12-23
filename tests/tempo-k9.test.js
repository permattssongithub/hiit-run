/* K9 8 (D62): skrivOmMinKm – läsbar min/km-text skrivs om till m:ss, oläsbar ger null (orörd).
   Minnet får aldrig ge ett annat värde än texten: samma text som minnet behåller det exakta
   värdet (D25, D32), annars blir minnet {ny text, tolkat värde}. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skrivOmMinKm, lasTempo, franMinKm } from '../js/tempo.js';

test('D62: läsbar text skrivs om till m:ss med minne {text, s}', () => {
  for (const [in_, ut, s] of [['501', '5:01', 301], ['1005', '10:05', 605], ['5,01', '5:01', 301], ['5.01', '5:01', 301],
    [' 518 ', '5:18', 318], ['5:18', '5:18', 318], ['959', '9:59', 599]])
    assert.deepEqual(skrivOmMinKm(in_), { text: ut, minne: { text: ut, s } }, in_);
});

test('D62: oläsbar eller tom text ger null (fältet lämnas orört)', () => {
  for (const t of ['5:1x', '50', '5', '5,6', '5:60', '', '   ', 'abc', '0:00', undefined, null])
    assert.equal(skrivOmMinKm(t), null, String(t));
  assert.equal(skrivOmMinKm('5:1x', { text: '5:18', s: 318.4 }), null);
});

test('D62: samma text som minnet behåller det exakta värdet; annan text ger nytt minne', () => {
  const minne = { text: '5:18', s: 318.4 };
  assert.deepEqual(skrivOmMinKm('5:18', minne), { text: '5:18', minne: { text: '5:18', s: 318.4 } });
  assert.deepEqual(skrivOmMinKm(' 5:18 ', minne), { text: '5:18', minne: { text: '5:18', s: 318.4 } });
  assert.deepEqual(skrivOmMinKm('518', minne), { text: '5:18', minne: { text: '5:18', s: 318 } });
  assert.deepEqual(skrivOmMinKm('5:20', minne), { text: '5:20', minne: { text: '5:20', s: 320 } });
  assert.deepEqual(skrivOmMinKm('501', minne), { text: '5:01', minne: { text: '5:01', s: 301 } });
});

test('D62: texten och minnet ger samma värde för 200 tempon (120–1200 s/km)', () => {
  for (let i = 0; i < 200; i++) {
    const s = 120 + Math.floor(i * 1080 / 199);
    const siffror = `${Math.floor(s / 60)}${String(s % 60).padStart(2, '0')}`;
    const r = skrivOmMinKm(siffror);
    assert.equal(r.minne.s, s, siffror);
    assert.equal(r.text, r.minne.text);
    assert.equal(franMinKm(r.text), s);
    assert.equal(lasTempo(r.text, 'minkm', r.minne), s);
    assert.deepEqual(skrivOmMinKm(r.text, r.minne), r, 'idempotent');
  }
});
