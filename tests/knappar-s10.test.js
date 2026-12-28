/* S10c (D73, D78 T2): under en övning på tid (nedräkning) heter knappen "Klar →" och skickar klar, så att
   övningen räknas som gjord med den tid som kördes. Vila (rad med id vila och vila efter ett block) och
   rader med id uppvarmning behåller "Hoppa över" → hoppa, i alla pass. tryck(s, 'andra', t, {falt, steg})
   skickar ändringen till motorn. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bygg, starta, aktuellt } from '../js/faser.js';
import { knappar, tryck } from '../js/knappar.js';

const P = (...segment) => ({ id: 'p', namn: 'P', segment });
const kla = pass => { const b = bygg(pass); assert.deepStrictEqual(b.fel, []); return starta(b.faser, 0, b); };
const nasta = s => [knappar(s).nasta.text, knappar(s).nasta.handelse];

test('nedräkning på en övning: Klar → skickar klar och fasen stängs med klar', () => {
  const s = kla(P({ typ: 'intervall', ovningar: [{ id: 'skierg', enhet: 's', mangd: 900 }, { id: 'burpees', enhet: 'reps', mangd: 5 }] }));
  assert.deepStrictEqual(nasta(s), ['Klar →', 'klar']);
  assert.deepStrictEqual(tryck(s, 'nasta', 300).logg.map(l => [l.nr, l.tid_s, l.avslut]), [[0, 300, 'klar']]);
});

test('vila som rad, vila efter ett block och uppvärmning: Hoppa över skickar hoppa', () => {
  let s = kla(P({ typ: 'intervall', ovningar: [{ id: 'uppvarmning', enhet: 's', mangd: 300 }] },
    { typ: 'intervall', varv: 2, vila_efter_s: 60, ovningar: [{ id: 'burpees', enhet: 'reps', mangd: 5 }, { id: 'vila', enhet: 's', mangd: 30 }] },
    { typ: 'intervall', ovningar: [{ id: 'burpees', enhet: 'reps', mangd: 5 }] }));
  assert.deepStrictEqual(nasta(s), ['Hoppa över', 'hoppa'], 'uppvärmning');
  s = tryck(s, 'nasta', 10);
  assert.equal(s.logg[0].avslut, 'hoppad');
  s = tryck(s, 'nasta', 15);   // bytet
  s = tryck(s, 'nasta', 20);
  assert.equal(s.faser[s.idx].ovningar[0].id, 'vila');
  assert.deepStrictEqual(nasta(s), ['Hoppa över', 'hoppa'], 'vila som rad');
  s = tryck(tryck(tryck(s, 'nasta', 21), 'nasta', 30), 'nasta', 31);
  assert.equal(s.faser[s.idx].typ, 'vila');
  assert.deepStrictEqual(nasta(s), ['Hoppa över', 'hoppa'], 'vila efter blocket');
});

test("tryck 'andra' skickar ändringen till motorn; under paus ingen ändring", () => {
  const s = kla(P({ typ: 'intervall', ovningar: [{ id: 'burpees', enhet: 'reps', mangd: 5 }] }));
  assert.equal(aktuellt(tryck(s, 'andra', 1, { falt: 'mangd', steg: 1 }), 0).mangd, 6);
  assert.equal(aktuellt(tryck(tryck(s, 'paus', 1), 'andra', 2, { falt: 'mangd', steg: 1 }), 0).mangd, 5);
});
