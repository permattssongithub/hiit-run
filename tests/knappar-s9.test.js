/* S9a: efter sömn hoppar klockan. pipar() ger då högst ett pip, hur många faser som än passerats. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bygg, starta, hantera } from '../js/faser.js';
import { pipar, PIP } from '../js/knappar.js';

const P = { id: 't', namn: 'T', segment: [{ typ: 'intervall', varv: 3, ovningar: [{ id: 'skierg', mangd: 120, enhet: 's' }, { id: 'vila', mangd: 60, enhet: 's' }] }] };
const ctx = { pass: P, ovningar: [{ id: 'skierg', namn: 'SkiErg', typ: 'erg' }, { id: 'vila', namn: 'Vila', typ: 'vila' }] };
const start = () => { const b = bygg(P, {}); return starta(b.faser, 0, b); };

test('hopp över flera faser: exakt ett pip (för den nya fasen)', () => {
  const s = start();
  const e = hantera(s, { typ: 'tick', t: 400 });
  assert.equal(e.idx, 4);
  assert.equal(pipar(s, e, ctx).length, 1);
});

test('hopp inom en nedräkning in i de sista sekunderna: högst ett pip', () => {
  const s = hantera(start(), { typ: 'tick', t: 10 });
  const e = hantera(s, { typ: 'tick', t: 118 });
  assert.deepStrictEqual(pipar(s, e, ctx), [PIP.nedrakning]);
});

test('hopp förbi passets slut: bara slutpipet', () => {
  const s = start();
  const e = hantera(s, { typ: 'tick', t: 5000 });
  assert.ok(e.klart);
  assert.deepStrictEqual(pipar(s, e, ctx), [PIP.slut]);
});
