/* S10c2 (D79 "2"): vila sist i passet körs inte. bygg() stryker avslutande vilofaser – rader med id vila
   och vila_efter_s, i alla passtyper och även flera i rad; vila före ett senare block står kvar; består
   passet bara av vila ändras inget; passmallen ändras inte. De strukna faserna följer med som strukna, så
   att vilaraden står kvar i kuvertet med planens varv; klara gäller de vilor som kördes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera } from '../js/faser.js';
import { ovningarFalt } from '../js/resultat.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const OV = las('ovningar.json').ovningar;
const BIB = las('bibliotek.json').pass;
const frys = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(frys); Object.freeze(o); } return o; };
const P = (...segment) => frys({ id: 'p', namn: 'P', segment });
const kort = f => [f.seg, f.varv, f.rad, f.typ === 'vila' ? 'efter' : f.ovningar[0].id];
const VILA = s => ({ id: 'vila', mangd: s, enhet: 's' });
const A = { id: 'burpees', mangd: 5, enhet: 'reps' };
const B = { id: 'kb-swings', mangd: 10, enhet: 'reps' };

test('vilorad sist i sista varvet stryks; vilorna i tidigare varv står kvar', () => {
  const b = bygg(P({ typ: 'intervall', varv: 3, ovningar: [A, VILA(60)] }));
  assert.deepStrictEqual(b.fel, []);
  assert.deepStrictEqual(b.faser.map(kort), [[0, 0, 0, 'burpees'], [0, 0, 1, 'vila'], [0, 1, 0, 'burpees'], [0, 1, 1, 'vila'], [0, 2, 0, 'burpees']]);
  assert.deepStrictEqual(b.strukna.map(kort), [[0, 2, 1, 'vila']]);
  assert.deepStrictEqual(b.faser.map(f => f.nr), [0, 1, 2, 3, 4]);
});

test('flera i rad: vilorad och vila_efter_s sist stryks båda, även över segmentgränsen', () => {
  const b = bygg(P(
    { typ: 'fortime', varv: 2, ovningar: [A] },
    { typ: 'intervall', varv: 2, vila_efter_s: 30, ovningar: [B, VILA(60)] },
    { typ: 'intervall', vila_efter_s: 45, ovningar: [VILA(20)] },
  ));
  assert.deepStrictEqual(b.faser.map(kort), [[0, 0, 0, 'burpees'], [0, 1, 0, 'burpees'], [1, 0, 0, 'kb-swings'], [1, 0, 1, 'vila'], [1, 1, 0, 'kb-swings']]);
  assert.deepStrictEqual(b.strukna.map(kort), [[1, 1, 1, 'vila'], [1, null, null, 'efter'], [2, 0, 0, 'vila'], [2, null, null, 'efter']]);
});

test('vila före ett senare block står kvar', () => {
  const b = bygg(P({ typ: 'intervall', vila_efter_s: 30, ovningar: [A, VILA(60)] }, { typ: 'fortime', ovningar: [B] }));
  assert.deepStrictEqual(b.faser.map(kort), [[0, 0, 0, 'burpees'], [0, 0, 1, 'vila'], [0, null, null, 'efter'], [1, 0, 0, 'kb-swings']]);
  assert.equal(b.strukna, undefined);
});

test('passet består bara av vila: inget stryks', () => {
  const b = bygg(P({ typ: 'intervall', vila_efter_s: 30, ovningar: [VILA(60)] }));
  assert.deepStrictEqual(b.faser.map(kort), [[0, 0, 0, 'vila'], [0, null, null, 'efter']]);
  assert.equal(b.strukna, undefined);
});

test('EMOM: viloluckan sist stryks, de andra står kvar; amrap sist stryks aldrig', () => {
  const e = bygg(P({ typ: 'emom', intervall_s: 60, varv: 2, ovningar: [A, VILA(60)] }));
  assert.deepStrictEqual(e.faser.map(f => [f.typ, f.varv, f.ovningar[0].id]), [['lucka', 0, 'burpees'], ['lucka', 0, 'vila'], ['lucka', 1, 'burpees']]);
  assert.deepStrictEqual(e.strukna.map(f => [f.typ, f.varv, f.ovningar[0].id]), [['lucka', 1, 'vila']]);
  const a = bygg(P({ typ: 'fortime', ovningar: [A] }, { typ: 'amrap', tid_s: 60, ovningar: [VILA(30), B] }));
  assert.deepStrictEqual(a.faser.map(f => f.typ), ['upprakning', 'amrap']);
  assert.equal(a.strukna, undefined);
});

test('passmallen ändras inte; vid fel är faser tom och inget strukits', () => {
  const p = P({ typ: 'intervall', varv: 2, vila_efter_s: 30, ovningar: [A, VILA(60)] });
  const fore = JSON.stringify(p);
  bygg(p);
  assert.equal(JSON.stringify(p), fore);
  const fel = bygg(p, { alternativ: { '0/1': 'rodd' } });
  assert.deepStrictEqual([fel.faser, fel.strukna], [[], undefined]);
});

test('motorn: passet slutar efter sista övningen, totaltiden utan den strukna vilan', () => {
  const b = bygg(P({ typ: 'intervall', varv: 3, ovningar: [{ id: 'skierg', mangd: 30, enhet: 's' }, VILA(10)] }));
  let s = starta(b.faser, 0, b);
  s = hantera(s, { typ: 'tick', t: 999 });
  assert.equal(s.klart, true);
  assert.equal(s.total, 110);
  assert.deepStrictEqual(s.logg.map(l => [l.nr, l.tid_s, l.avslut]), [[0, 30, 'tid'], [1, 10, 'tid'], [2, 30, 'tid'], [3, 10, 'tid'], [4, 30, 'tid']]);
  assert.deepStrictEqual(s.strukna, b.strukna);
  assert.deepStrictEqual(starta(b.faser, 0).strukna, []);
});

test('kuvertet: vilaraden behåller planens varv; klara gäller vilorna som kördes; raden finns även när all vila strukits', () => {
  const b = bygg(P({ typ: 'intervall', varv: 3, ovningar: [A, VILA(10)] }));
  let s = starta(b.faser, 0, b);
  for (const [typ, t] of [['klar', 5], ['tick', 15], ['klar', 20], ['tick', 30], ['klar', 35]]) s = hantera(s, { typ, t });
  assert.equal(s.klart, true);
  assert.deepStrictEqual(ovningarFalt(s, OV).map(r => [r.rad, r.id, r.varv, r.klara]), [[0, 'burpees', 3, 3], [1, 'vila', 3, 2]]);
  const en = bygg(P({ typ: 'fortime', ovningar: [A, VILA(60)] }));
  assert.equal(en.faser.length, 1);
  const t = hantera(starta(en.faser, 0, en), { typ: 'klar', t: 5 });
  assert.deepStrictEqual(ovningarFalt(t, OV).map(r => [r.rad, r.id, r.mangd, r.varv, r.klara]), [[0, 'burpees', 5, 1, 1], [1, 'vila', 60, 1, 0]]);
});

test('biblioteket: inget pass slutar med vila; strukna räknade för hand', () => {
  const ANTAL = { nelson: 1, 'bodyweight-hyrox': 1, 'rodd-och-ski-5-rundor': 1, 'var27-b-ben-och-bal': 1, 'var27-d-lopintervaller': 1,
    'lop-7x4-min': 1, 'lop-12x1-km': 1, 'lop-16x400-m': 1, 'hyrox-styrka-5x5': 1, 'you-go-i-go-3-rundor': 1 };
  for (const p of BIB) for (const kon of ['herr', 'dam']) {
    const b = bygg(p, { kon });
    const sist = b.faser.at(-1);
    assert.ok(sist.typ !== 'vila' && (sist.typ === 'amrap' || sist.ovningar[0].id !== 'vila'), `${p.id} ${kon}`);
    assert.equal(b.strukna?.length, ANTAL[p.id], `${p.id} ${kon}`);
  }
});
