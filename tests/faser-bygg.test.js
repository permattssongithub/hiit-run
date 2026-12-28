/* js/faser.js – bygg(pass, val): passmodellen → faser, en segmenttyp i taget (K4a). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bygg, mangdFor } from '../js/faser.js';

const frys = o => { if (o && typeof o === 'object') { Object.values(o).forEach(frys); Object.freeze(o); } return o; };
const pass = (...segment) => frys({ id: 'p', namn: 'P', segment });
const kort = f => [f.typ, f.seg, f.varv, f.rad, f.dur_s ?? null];

test('bygg fortime: varv × rader, stege per varv, s räknar ned', () => {
  const { faser, fel } = bygg(pass({ typ: 'fortime', varv: 2, ovningar: [
    { id: 'wall-balls', mangd: [20, 10], enhet: 'reps' },
    { id: 'plank', mangd: 30, enhet: 's' },
    { id: 'lopning', mangd: 400, enhet: 'm' },
  ] }));
  assert.deepStrictEqual(fel, []);
  assert.deepStrictEqual(faser.map(kort), [
    ['upprakning', 0, 0, 0, null], ['nedrakning', 0, 0, 1, 30], ['upprakning', 0, 0, 2, null],
    ['upprakning', 0, 1, 0, null], ['nedrakning', 0, 1, 1, 30], ['upprakning', 0, 1, 2, null],
  ]);
  assert.deepStrictEqual(faser.map(f => f.ovningar[0].mangd), [20, 30, 400, 10, 30, 400]);
  assert.deepStrictEqual(faser.map(f => f.nr), [0, 1, 2, 3, 4, 5]);
  assert.deepStrictEqual([faser[0].segTyp, faser[0].varvAv, faser[0].resultat], ['fortime', 2, 'tid']);
});

test('bygg amrap: en fas, tid_s nedräkning, utan tid_s öppen', () => {
  const ov = [{ id: 'rodd', mangd: 800, enhet: 'm' }, { id: 'push-press', enhet: 'max', max_enhet: 'reps' }];
  const med = bygg(pass({ typ: 'amrap', namn: 'A', tid_s: 300, ovningar: ov })).faser;
  assert.equal(med.length, 1);
  assert.deepStrictEqual(kort(med[0]), ['amrap', 0, 0, null, 300]);
  assert.deepStrictEqual(med[0].ovningar, [
    { id: 'rodd', mangd: 800, enhet: 'm', partner: false },
    { id: 'push-press', enhet: 'max', max_enhet: 'reps', partner: false },
  ]);
  assert.equal(med[0].segNamn, 'A');
  const utan = bygg(pass({ typ: 'amrap', ovningar: ov })).faser;
  assert.deepStrictEqual(kort(utan[0]), ['amrap', 0, 0, null, null]);
  assert.ok(!('dur_s' in utan[0]));
});

test('bygg amrap öppen stege: mangdFor ger start + okning·varv', () => {
  const [f] = bygg(pass({ typ: 'amrap', ovningar: [{ id: 'wall-balls', mangd: { start: 10, okning: 2 }, enhet: 'reps' }, { id: 'lopning', mangd: 200, enhet: 'm' }] })).faser;
  assert.deepStrictEqual(f.ovningar[0].mangd, { start: 10, okning: 2 });
  assert.deepStrictEqual([0, 1, 2, 5].map(v => mangdFor(f.ovningar[0], v)), [10, 12, 14, 20]);
  assert.deepStrictEqual([0, 7].map(v => mangdFor(f.ovningar[1], v)), [200, 200]);
  assert.deepStrictEqual([0, 1].map(v => mangdFor({ mangd: [5, 3] }, v)), [5, 3]);
  assert.equal(mangdFor({ enhet: 'max' }, 0), undefined);
});

test('bygg emom: varv × luckor à intervall_s, max = resten av luckan', () => {
  const { faser, fel } = bygg(pass({ typ: 'emom', intervall_s: 60, varv: 2, ovningar: [
    { id: 'burpees', mangd: [10, 12], enhet: 'reps' },
    { id: 'skierg', enhet: 'max', max_enhet: 'kcal' },
    { id: 'vila', mangd: 60, enhet: 's' },
  ] }));
  assert.deepStrictEqual(fel, []);
  assert.deepStrictEqual(faser.map(kort), [   // S10c2 (D79 "2"): viloluckan sist i passet stryks
    ['lucka', 0, 0, 0, 60], ['lucka', 0, 0, 1, 60], ['lucka', 0, 0, 2, 60],
    ['lucka', 0, 1, 0, 60], ['lucka', 0, 1, 1, 60],
  ]);
  assert.deepStrictEqual(faser.map(f => f.ovningar[0].mangd ?? f.ovningar[0].enhet), [10, 'max', 60, 12, 'max']);
});

test('bygg intervall: s ned, m/reps/kcal upp', () => {
  const { faser } = bygg(pass({ typ: 'intervall', varv: 2, ovningar: [
    { id: 'lopning', mangd: 600, enhet: 'm' },
    { id: 'vila', mangd: 12.5, enhet: 's' },
    { id: 'burpees', mangd: 10, enhet: 'reps' },
    { id: 'cykel', mangd: 15, enhet: 'kcal' },
  ] }));
  assert.deepStrictEqual(faser.map(kort), [
    ['upprakning', 0, 0, 0, null], ['nedrakning', 0, 0, 1, 13], ['upprakning', 0, 0, 2, null], ['upprakning', 0, 0, 3, null],
    ['upprakning', 0, 1, 0, null], ['nedrakning', 0, 1, 1, 13], ['upprakning', 0, 1, 2, null], ['upprakning', 0, 1, 3, null],
  ]);
});

test('bygg vila_efter_s: vilofas efter segmentet', () => {
  const { faser } = bygg(pass(
    { typ: 'fortime', varv: 2, vila_efter_s: 120, ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] },
    { typ: 'amrap', tid_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] },
  ));
  assert.deepStrictEqual(faser.map(kort), [
    ['upprakning', 0, 0, 0, null], ['upprakning', 0, 1, 0, null], ['vila', 0, null, null, 120], ['amrap', 1, 0, null, 60],
  ]);
  assert.deepStrictEqual(faser[2].ovningar, []);
});

test('bygg kg herr/dam, herr som standard', () => {
  const p = pass({ typ: 'fortime', ovningar: [
    { id: 'wall-balls', mangd: 15, enhet: 'reps', kg: { herr: 9, dam: 6 } },
    { id: 'kb-swings', mangd: 15, enhet: 'reps', kg: 24, antal: 1 },
    { id: 'thrusters', mangd: 15, enhet: 'reps', kg: { herr: 22.5 } },
  ] });
  const kg = val => bygg(p, val).faser.map(f => f.ovningar[0].kg);
  assert.deepStrictEqual(kg(), [9, 24, 22.5]);
  assert.deepStrictEqual(kg({ kon: 'herr' }), [9, 24, 22.5]);
  assert.deepStrictEqual(kg({ kon: 'dam' }), [6, 24, undefined]);
  assert.ok(!('kg' in bygg(p, { kon: 'dam' }).faser[2].ovningar[0]));
  assert.equal(bygg(p).faser[1].ovningar[0].antal, 1);
});

test('bygg tempo_s, annars sparat tempo', () => {
  const p = pass({ typ: 'intervall', varv: 1, ovningar: [
    { id: 'rodd', mangd: 90, enhet: 's', tempo_s: [112, 115] },
    { id: 'rodd', mangd: 30, enhet: 's' },
    { id: 'lopning', mangd: 400, enhet: 'm' },
  ] });
  const t = val => bygg(p, val).faser.map(f => [f.ovningar[0].tempo_s ?? null, f.ovningar[0].tempoKalla ?? null]);
  assert.deepStrictEqual(t(), [[[112, 115], 'pass'], [null, null], [null, null]]);
  assert.deepStrictEqual(t({ tempo: { rodd: 120, lopning: 300 } }), [[[112, 115], 'pass'], [120, 'sparat'], [300, 'sparat']]);
});

test('bygg är ren: frysta indata, samma utdata', () => {
  const p = pass(
    { typ: 'fortime', varv: 2, ovningar: [{ id: 'a', mangd: [1, 2], enhet: 'reps', kg: { herr: 1, dam: 2 } }] },
    { typ: 'emom', intervall_s: 30, ovningar: [{ id: 'b', mangd: 10, enhet: 's' }] },
  );
  const val = frys({ kon: 'dam', tempo: { a: 1 } });
  const a = bygg(p, val), b = bygg(p, val);
  assert.deepStrictEqual(a, b);
  assert.notEqual(a.faser[0].ovningar[0], p.segment[0].ovningar[0]);
});

test('bygg emom: s > intervall_s ger fel emom-s-over-lucka', () => {
  const r = bygg(pass(
    { typ: 'fortime', ovningar: [{ id: 'a', mangd: 1, enhet: 'reps' }] },
    { typ: 'emom', intervall_s: 30, varv: 2, ovningar: [{ id: 'b', mangd: 10, enhet: 'reps' }, { id: 'vila', mangd: [30, 31], enhet: 's' }] },
  ));
  assert.deepStrictEqual(r.fel, [{ kod: 'emom-s-over-lucka', seg: 1, rad: 1, text: 'segment 2, rad 2: 31 s är längre än luckan på 30 s' }]);
  assert.deepStrictEqual(r.faser, []);
  assert.deepStrictEqual(bygg(pass({ typ: 'emom', intervall_s: 30, ovningar: [{ id: 'vila', mangd: 30, enhet: 's' }] })).fel, []);
});

test('bygg standardresultat: fortime tid, amrap varv, emom och intervall ingen', () => {
  const ov = [{ id: 'a', mangd: 1, enhet: 's' }];
  const res = (seg) => bygg(pass(seg)).faser[0].resultat;
  assert.equal(res({ typ: 'fortime', ovningar: ov }), 'tid');
  assert.equal(res({ typ: 'amrap', ovningar: ov }), 'varv');
  assert.equal(res({ typ: 'emom', intervall_s: 5, ovningar: ov }), 'ingen');
  assert.equal(res({ typ: 'intervall', ovningar: ov }), 'ingen');
  assert.equal(res({ typ: 'amrap', resultat: 'summa', ovningar: ov }), 'summa');
});
