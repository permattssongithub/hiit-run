/* verktyg/forslag_v2.mjs: HIIT&Run och Deadly Dozen som förslag i biblioteket (K5c2, D15).
   Det syntetiska v2-tillståndet är v2:s standard; facit för HIIT&Run är skrivet för hand ur
   js/v2/data.js (BANK, PAIRS, REPS) innan skriptet fanns. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { forslagV2, syntetisktV2, granska } from '../verktyg/forslag_v2.mjs';
import { migrera } from '../js/migrering.js';
import { ddStations } from '../js/v2/logik.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const frys = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(frys); Object.freeze(o); } return o; };
const ctx = frys({ schema: las('schema.json'), ovningar: las('ovningar.json') });

const UPPV = { typ: 'intervall', namn: 'Uppvärmning', resultat: 'ingen', ovningar: [{ id: 'uppvarmning', mangd: 300, enhet: 's' }] };
const LOP = i => ({ typ: 'fortime', namn: `Löpning ${i}`, resultat: 'tid', ovningar: [{ id: 'lopning', mangd: 800, enhet: 'm' }] });
const R = (id, namn, mangd) => ({ id, namn, mangd, enhet: 'reps' });
const AMRAP = (i, a, b) => ({ typ: 'amrap', namn: `Block ${i}`, tid_s: 240, resultat: 'varv', ovningar: [a, b] });

test('syntetiskt v2-tillstånd: v2:s standard, block ur PAIRS[0–3], första oanvända övningen per kategori, REPS[kat][0]', () => {
  assert.deepStrictEqual(JSON.parse(syntetisktV2()), {
    mode: 'hiit',
    cfg: { warm: 5, laps: 4, amrap: 4, dist: 800 },
    blocks: [
      [{ name: 'Goblet squats', reps: 10 }, { name: 'Gorilla rows', reps: 12 }],
      [{ name: 'Weighted lunges', reps: 10 }, { name: 'Burpee box jumps', reps: 8 }],
      [{ name: 'Bent-over rows', reps: 12 }, { name: 'Push-ups', reps: 10 }],
      [{ name: 'Burpees', reps: 8 }, { name: 'Sit-ups', reps: 15 }],
    ],
    scfg: { warm: 5, journey: 'Löpning', dist: 400, div: 'm' },
    stations: ddStations('m'),
  });
});

test('facit: HIIT&Run', () => {
  const [h] = forslagV2(ctx);
  assert.deepStrictEqual(h, {
    id: 'hiit-run', namn: 'HIIT&Run', taggar: ['hiit'], kalla: 'Standard från v2',
    segment: [
      UPPV,
      AMRAP(1, R('goblet-squat', 'Goblet squats', 10), R('gorilla-rows', 'Gorilla rows', 12)), LOP(1),
      AMRAP(2, R('lunges', 'Weighted lunges', 10), R('burpee-box-jumps', 'Burpee box jumps', 8)), LOP(2),
      AMRAP(3, R('bent-over-rows', 'Bent-over rows', 12), R('push-ups', 'Push-ups', 10)), LOP(3),
      AMRAP(4, R('burpees', 'Burpees', 8), R('sit-ups', 'Sit-ups', 15)), LOP(4),
    ],
  });
});

test('facit: Deadly Dozen = v2:s standardstationer (herr) med 400 m löpning, nytt id, taggar och källa', () => {
  const [, d] = forslagV2(ctx);
  assert.deepStrictEqual({ ...d, segment: undefined }, { id: 'deadly-dozen', namn: 'Deadly Dozen', taggar: ['stationer'], kalla: 'Standard från v2', segment: undefined });
  assert.deepStrictEqual(d.segment[0], UPPV);
  const rader = d.segment[1].ovningar;
  assert.equal(rader.length, 24);
  assert.deepStrictEqual(rader.slice(0, 4), [
    { id: 'lopning', mangd: 400, enhet: 'm' }, { id: 'farmers-carry', namn: 'Farmers carry', mangd: 240, enhet: 'm', antal: 2, kg: 24 },
    { id: 'lopning', mangd: 400, enhet: 'm' }, { id: 'marklyft', namn: 'Marklyft', mangd: 60, enhet: 'reps', redskap: 'Kettlebell', antal: 1, kg: 32 },
  ]);
  const standard = migrera(JSON.stringify({ mode: 'stations', scfg: { warm: 5, journey: 'Löpning', dist: 400, div: 'm' }, stations: ddStations('m') }), ctx);
  assert.deepStrictEqual(d.segment, standard.pass.find(p => p.namn === 'Deadly Dozen').segment);
});

test('inget fran_forslag, ingen egen övning, inga v2-taggar; id:na byts aldrig (F5)', () => {
  const pass = forslagV2(ctx);
  assert.deepStrictEqual(pass.map(p => p.id), ['hiit-run', 'deadly-dozen']);
  for (const p of pass) {
    assert.ok(!Object.hasOwn(p, 'fran_forslag'), p.id);
    assert.ok(!p.taggar.includes('v2'), p.id);
    for (const s of p.segment) for (const o of s.ovningar) assert.notEqual(o.id, 'egen', p.id);
  }
});

test('deterministiskt: två körningar ger samma pass', () => {
  assert.deepStrictEqual(forslagV2(ctx), forslagV2(ctx));
  assert.equal(syntetisktV2(), syntetisktV2());
});

test('granska: avrundning tillåts, alla andra notiser och egen-övningar fäller', () => {
  const p = [{ id: 'x', segment: [{ ovningar: [{ id: 'burpees' }] }] }];
  assert.doesNotThrow(() => granska([{ kod: 'avrundad-tid', plats: 'p', text: 't' }], p));
  assert.throws(() => granska([{ kod: 'omatchad', plats: 'p', text: 't' }], p), /omatchad/);
  assert.throws(() => granska([{ kod: 'avrundad-tid' }, { kod: 'mangd-noll', plats: 'p', text: 't' }], p), /mangd-noll/);
  assert.throws(() => granska([], [{ id: 'x', segment: [{ ovningar: [{ id: 'egen', namn: 'Planka' }] }] }]), /egen/);
});

test('forslagV2 fäller när en v2-övning inte finns i övningslistan', () => {
  const utan = { ...ctx, ovningar: { ...ctx.ovningar, ovningar: ctx.ovningar.ovningar.filter(o => o.id !== 'gorilla-rows') } };
  assert.throws(() => forslagV2(utan), /omatchad/);
});

test('bibliotek.json innehåller förslagen exakt som forslagV2 ger dem, på plats 21–22 (efter de 20 första, före senare importomgångar)', () => {
  const bib = las('bibliotek.json');
  assert.deepStrictEqual(bib.pass.slice(20, 22), forslagV2(ctx));
});
