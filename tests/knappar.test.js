/* js/knappar.js – knapp → motorhändelse per fastyp (K5b, T2) och pip (T8), som i v2:s körvy.
   Knappar: nasta (Klar →/Hoppa över/Klar ✓), varv (+ Varv), paus (Paus/Kör), sluta. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera } from '../js/faser.js';
import { knappar, tryck, pipar, PIP } from '../js/knappar.js';

const ovningar = JSON.parse(readFileSync(new URL('../pass/ovningar.json', import.meta.url), 'utf8')).ovningar;
const P = (...segment) => ({ id: 'p', namn: 'P', segment });
function kla(pass) {
  const b = bygg(pass);
  assert.deepStrictEqual(b.fel, []);
  return { s: starta(b.faser, 0, b), ctx: { pass, ovningar } };
}
const vy = k => [k.nasta.text, k.nasta.aktiv, k.varv.aktiv, k.paus.text, k.sluta.aktiv];
const logg = s => s.logg.map(l => [l.nr, l.avslut]);

test('uppräkning: Klar → skickar klar; +Varv inaktiv och utan verkan', () => {
  const { s } = kla(P({ typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }, { id: 'burpees', mangd: 5, enhet: 'reps' }] }));
  assert.deepStrictEqual(vy(knappar(s)), ['Klar →', true, false, 'Paus', true]);
  assert.deepStrictEqual(logg(tryck(s, 'nasta', 12)), [[0, 'klar']]);
  assert.equal(tryck(s, 'varv', 12), s);
});

test('nedräkning: Klar → skickar klar (S10c, D73)', () => {
  const { s } = kla(P({ typ: 'intervall', ovningar: [{ id: 'burpees', mangd: 30, enhet: 's' }, { id: 'burpees', mangd: 5, enhet: 'reps' }] }));
  assert.deepStrictEqual(vy(knappar(s)), ['Klar →', true, false, 'Paus', true]);
  assert.deepStrictEqual(logg(tryck(s, 'nasta', 4)), [[0, 'klar']]);
});

test('amrap med tid: Hoppa över → hoppa, + Varv → varv; amrap utan tid: Klar → → segmentKlar', () => {
  let { s } = kla(P({ typ: 'amrap', tid_s: 240, ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] }));
  assert.deepStrictEqual(vy(knappar(s)), ['Hoppa över', true, true, 'Paus', true]);
  s = tryck(tryck(s, 'varv', 30), 'varv', 60);
  assert.deepStrictEqual(s.amrap, { varv: 2, ovningar: 0 });
  assert.deepStrictEqual(logg(tryck(s, 'nasta', 61)), [[0, 'hoppad']]);
  ({ s } = kla(P({ typ: 'amrap', ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] })));
  assert.deepStrictEqual(vy(knappar(s)), ['Klar →', true, true, 'Paus', true]);
  s = tryck(tryck(s, 'varv', 30), 'nasta', 40);
  assert.deepStrictEqual([logg(s), s.logg[0].amrap, s.klart], [[[0, 'segmentKlar']], { varv: 1, ovningar: 0 }, true]);
});

test('lucka: Klar ✓ markerar utförd och blir inaktiv; luckan slutar på tid', () => {
  const { s } = kla(P({ typ: 'emom', intervall_s: 60, varv: 2, ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] }));
  assert.deepStrictEqual(vy(knappar(s)), ['Klar ✓', true, false, 'Paus', true]);
  const u = tryck(s, 'nasta', 20);
  assert.deepStrictEqual([u.utford, u.idx, knappar(u).nasta.aktiv], [true, 0, false]);
  assert.equal(tryck(u, 'nasta', 21), u);
  assert.deepStrictEqual(logg(hantera(u, { typ: 'tick', t: 60 })), [[0, 'tid']]);
});

test('vila: Hoppa över → hoppa; klart pass: alla knappar inaktiva och utan verkan', () => {
  const { s } = kla(P({ typ: 'fortime', vila_efter_s: 30, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }, { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }));
  const v = tryck(s, 'nasta', 10);
  assert.deepStrictEqual(vy(knappar(v)), ['Hoppa över', true, false, 'Paus', true]);
  const slut = tryck(tryck(v, 'nasta', 12), 'nasta', 14);
  assert.deepStrictEqual([logg(slut), slut.klart], [[[0, 'klar'], [1, 'hoppad'], [2, 'klar']], true]);
  assert.deepStrictEqual(vy(knappar(slut)), ['', false, false, 'Paus', false]);
  for (const k of ['nasta', 'varv', 'paus', 'sluta']) assert.equal(tryck(slut, k, 20), slut, k);
});

test('Paus/Kör växlar; Sluta avslutar; Nästa och + Varv under paus fungerar som i v2', () => {
  const { s } = kla(P({ typ: 'amrap', tid_s: 240, ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] }, { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }));
  const p = tryck(s, 'paus', 10);
  assert.deepStrictEqual([p.pausad, knappar(p).paus.text], [true, 'Kör']);
  const k = tryck(p, 'paus', 50);
  assert.deepStrictEqual([k.pausad, k.total, knappar(k).paus.text], [false, 10, 'Paus']);
  const v = tryck(p, 'varv', 20);                    // v2: + Varv räknar även under paus, pausen står kvar
  assert.deepStrictEqual([v.amrap.varv, v.pausad, v.total], [1, true, 10]);
  const n = tryck(p, 'nasta', 30);                   // v2: Nästa under paus går vidare och släpper pausen
  assert.deepStrictEqual([logg(n), n.pausad, n.idx, n.total], [[[0, 'hoppad']], false, 1, 10]);
  const a = tryck(s, 'sluta', 15);
  assert.deepStrictEqual([logg(a), a.klart], [[[0, 'avbruten']], true]);
});

test('pip vid start, fasbyte (löpning/erg 520, övrigt 880) och slut, som i v2', () => {
  assert.deepStrictEqual(PIP.start, { frek: 880, len: 0.2 });
  const { s, ctx } = kla(P({ typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'lopning', mangd: 400, enhet: 'm' }, { id: 'burpees', mangd: 5, enhet: 'reps' }] }));
  const a = tryck(s, 'nasta', 10), b = tryck(a, 'nasta', 20), c = tryck(b, 'nasta', 30);
  assert.deepStrictEqual(pipar(s, a, ctx), [{ frek: 520, len: 0.18 }]);
  assert.deepStrictEqual(pipar(a, b, ctx), [{ frek: 880, len: 0.18 }]);
  assert.deepStrictEqual(pipar(b, c, ctx), [{ frek: 440, len: 0.5, vol: 0.6 }]);
  assert.deepStrictEqual(pipar(s, hantera(s, { typ: 'tick', t: 5 }), ctx), []);
});

test('pip de sista 3 sekunderna av en nedräkning och vid + Varv', () => {
  const { s, ctx } = kla(P({ typ: 'amrap', tid_s: 10, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }, { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }));
  const vid = t => hantera(s, { typ: 'tick', t });
  const tre = { frek: 700, len: 0.08, vol: 0.35 };
  assert.deepStrictEqual([[5, 6], [6, 7], [7, 8], [8, 9], [6.2, 6.9]].map(([a, b]) => pipar(vid(a), vid(b), ctx)), [[], [tre], [tre], [tre], []]);
  assert.deepStrictEqual(pipar(vid(9), vid(10), ctx), [{ frek: 880, len: 0.18 }]);
  assert.deepStrictEqual(pipar(s, tryck(s, 'varv', 2), ctx), [{ frek: 1040, len: 0.05, vol: 0.3 }]);
});
