/* S9h 5: fältet Mängd är avstängt för rader med enhet max och partner (schemat tillåter ingen mängd
   där), i både låst och olåst läge. Övriga rader som förut: öppna i olåst läge, öppna i låst läge
   (D49), och en öppen stege är alltid avstängd. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editorHtml } from '../js/editor.js';

const PASS = { id: 'egen-e', namn: 'E', segment: [{ typ: 'intervall', varv: 2, ovningar: [
  { id: 'dead-hang', enhet: 'max', max_enhet: 's' },
  { id: 'burpees', enhet: 'partner' },
  { id: 'burpees', mangd: 10, enhet: 'reps' },
  { id: 'burpees', mangd: { start: 5, okning: 1 }, enhet: 'reps' },
] }] };
const mangdFalt = html => [...html.matchAll(/<input data-h="ov" data-i="0" data-j="(\d)" data-falt="mangd"[^>]*>/g)].map(m => [Number(m[1]), m[0].endsWith(' disabled>')]);

for (const last of [false, 'skickat', 'okant']) {
  test(`Mängd: max och partner avstängda, reps öppen, stege avstängd (last ${last})`, () => {
    assert.deepStrictEqual(mangdFalt(editorHtml(PASS, { ovningar: [], kon: 'herr', last })), [[0, true], [1, true], [2, false], [3, true]]);
  });
}

test('Mängd för max och partner: värdet som förut (tomt), bara avstängt', () => {
  const h = editorHtml(PASS, { ovningar: [], kon: 'herr', last: false });
  assert.ok(h.includes('<input data-h="ov" data-i="0" data-j="0" data-falt="mangd" inputmode="text" value="" disabled>'));
  assert.ok(h.includes('<input data-h="ov" data-i="0" data-j="2" data-falt="mangd" inputmode="text" value="10">'));
});
