/* K8 fynd: två luckor i sandning-ko.test.js som torrkörningstestet dolde (det fällde varje mutant).
   koStoppad räknar bara läget stopp; Skicka nu (tvinga) tar bara med igen, aldrig klar, slutgiltig,
   ogiltig eller ej. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { koStoppad, attSkicka } from '../js/sandning.js';

const A = '0b6f3c1e-8a52-4d1f-9c7e-2f4a1b3c5d6e';
const post = (id, start, sandning) => ({ korning_id: id, start, strang: '{}', ...(sandning ? { sandning } : {}) });

test('koStoppad: nuvarande konfigId i ett annat läge än stopp stoppar inte kön', () => {
  for (const lage of ['vantar', 'igen', 'klar', 'slutgiltig', 'ogiltig', 'ej'])
    assert.equal(koStoppad([post('x', 'x', { lage, konfigId: A, nasta: 0 })], A), false, lage);
});

test('attSkicka med tvinga: klar, slutgiltig, ogiltig och ej tas aldrig med', () => {
  const poster = [
    post('k', '2027-01-01T06:00:00Z', { lage: 'klar' }),
    post('f', '2027-01-02T06:00:00Z', { lage: 'slutgiltig', http: 409 }),
    post('o', '2027-01-03T06:00:00Z', { lage: 'ogiltig', fel: 'g1' }),
    post('e', '2027-01-04T06:00:00Z', { lage: 'ej' }),
    post('i', '2027-01-05T06:00:00Z', { lage: 'igen', nasta: 9e12 }),
  ];
  assert.deepEqual(attSkicka(poster, { nu: 0, konfigId: A, tvinga: true }).map(p => p.korning_id), ['i']);
});
