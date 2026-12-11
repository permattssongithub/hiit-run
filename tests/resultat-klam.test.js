/* K6 B: G1-klämningen (D26) och paustiden ur motorns övergångar. Syntetiska tider. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { klam, pausRakna, NY_PAUS } from '../js/resultat.js';
import { bygg, starta } from '../js/faser.js';
import { tryck } from '../js/knappar.js';

const T0 = Date.UTC(2027, 4, 2, 4, 30);   // syntetisk start

test('klam: tick = vägg + 1 s ger total = vägg', () => {
  const r = klam({ startMs: T0, slutMs: T0 + 600000, tickS: 601.4, pausMs: 0 });
  assert.deepStrictEqual(r, { startMs: T0, slutMs: T0 + 600000, vagg: 600, total: 600, paus: 0 });
});

test('klam: paus med bråkdel avrundas nedåt och tick likaså', () => {
  const r = klam({ startMs: T0, slutMs: T0 + 600999, tickS: 500.9, pausMs: 3999 });
  assert.deepStrictEqual([r.vagg, r.total, r.paus], [600, 500, 3]);
});

test('klam: total + paus = vägg exakt, och en för lång paus kläms till resten', () => {
  const r = klam({ startMs: T0, slutMs: T0 + 60500, tickS: 50.2, pausMs: 10400 });
  assert.deepStrictEqual([r.vagg, r.total, r.paus], [60, 50, 10]);
  const r2 = klam({ startMs: T0, slutMs: T0 + 60500, tickS: 50.2, pausMs: 15000 });
  assert.deepStrictEqual([r2.total, r2.paus], [50, 10]);
  assert.equal(r2.total + r2.paus, r2.vagg);
});

test('klam: slut = start ger noll överallt', () => {
  assert.deepStrictEqual(klam({ startMs: T0, slutMs: T0, tickS: 0.2, pausMs: 900 }), { startMs: T0, slutMs: T0, vagg: 0, total: 0, paus: 0 });
});

test('klam: slut före start (klockan ställd bakåt) ⇒ slut = start; ogiltiga värden blir 0', () => {
  assert.deepStrictEqual(klam({ startMs: T0, slutMs: T0 - 5000, tickS: 300, pausMs: 1000 }), { startMs: T0, slutMs: T0, vagg: 0, total: 0, paus: 0 });
  assert.deepStrictEqual(klam({ startMs: T0, slutMs: T0 + 9000, tickS: NaN, pausMs: -3000 }), { startMs: T0, slutMs: T0 + 9000, vagg: 9, total: 0, paus: 0 });
});

/* Motorn med ett AMRAP-block på 10 min; t i sekunder (motorn), paus i ms. */
const PASS = { id: 'p', namn: 'Syntetiskt', segment: [{ typ: 'amrap', tid_s: 600, ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] }] };
function kedja(steg) {
  const b = bygg(PASS);
  let s = starta(b.faser, 0, b), acc = NY_PAUS;
  for (const [knapp, t] of steg) { const e = tryck(s, knapp, t); acc = pausRakna(acc, s, e, t * 1000); s = e; }
  return { s, acc };
}

test('pausRakna: paus → kör summerar varje paus', () => {
  const { acc } = kedja([['paus', 10], ['paus', 25.5], ['paus', 40], ['paus', 42]]);
  assert.deepStrictEqual(acc, { pausMs: 17500, sedan: null });
});

test('pausRakna: + Varv under paus ger inget glapp (pausen står kvar)', () => {
  const { s, acc } = kedja([['paus', 10], ['varv', 15], ['paus', 30]]);
  assert.equal(s.amrap.varv, 1);
  assert.deepStrictEqual(acc, { pausMs: 20000, sedan: null });
});

test('pausRakna: avslut under paus stänger pausen vid slutet', () => {
  const { s, acc } = kedja([['paus', 10], ['sluta', 70]]);
  assert.equal(s.klart, true);
  assert.deepStrictEqual(acc, { pausMs: 60000, sedan: null });
});
