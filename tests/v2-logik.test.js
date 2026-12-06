/* Karaktäriseringstester: v2:s beteende med handskrivna förväntade värden,
   härledda ur index.html i 23ba3d7. Egenheter är avsiktligt låsta. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmt, esc, specOf, ddStations, buildPhases, logRow, normCfg, randomBlock } from '../js/v2/logik.js';
import { sekvens } from './hjalp/v2original.js';

test('fmt', () => {
  assert.equal(fmt(0), '00:00');
  assert.equal(fmt(59), '00:59');
  assert.equal(fmt(60), '01:00');
  assert.equal(fmt(3599), '59:59');
  assert.equal(fmt(6000), '100:00');   // egenhet: tre siffror
  assert.equal(fmt(0.9), '00:00');
});

test('esc escapar " och < men inte & och >', () => {
  assert.equal(esc('a"b<c&d>'), 'a&quot;b&lt;c&d>');
  assert.equal(esc(12), '12');
});

test('specOf', () => {
  assert.equal(specOf({ work: 60, unit: 'm', equip: 'Kroppsvikt', qty: 0, kg: 0 }), '60 m · Kroppsvikt');
  assert.equal(specOf({ work: 240, unit: 'm', equip: 'Kettlebell', qty: 2, kg: 24 }), '240 m · 2 × 24 kg · Kettlebell');
  assert.equal(specOf({ work: 20, unit: 'reps', equip: 'Hantlar', qty: 0, kg: 10 }), '20 reps · 1 × 10 kg · Hantlar');
  assert.equal(specOf({ work: 20, unit: 'reps', equip: 'Hantlar', qty: 1, kg: 0 }), '20 reps · Hantlar');
  assert.equal(specOf({ work: 10, unit: 'kcal', equip: 'Annat', qty: 0, kg: 0 }), '10 kcal · Annat');
});

test('ddStations herr och dam', () => {
  const m = ddStations('m'), f = ddStations('f');
  assert.equal(m.length, 12);
  assert.equal(f.length, 12);
  assert.deepStrictEqual(m[0], { name: 'Farmers carry', equip: 'Kettlebell', work: 240, unit: 'm', qty: 2, kg: 24 });
  assert.deepStrictEqual([m[2].qty, m[2].kg, f[2].qty, f[2].kg], [2, 12.5, 2, 7.5]);
  assert.deepStrictEqual([m[11].qty, m[11].kg, f[11].qty, f[11].kg], [2, 10, 2, 5]);
  assert.deepStrictEqual(ddStations('x'), m);   // allt utom 'f' ger herr
});

const hiit = (cfg) => buildPhases({ mode: 'hiit', cfg, scfg: {}, stations: [] });
const st = (scfg, stations) => buildPhases({ mode: 'stations', cfg: {}, scfg, stations });

test('buildPhases hiit med uppvärmning och löpning', () => {
  assert.deepStrictEqual(hiit({ warm: 5, laps: 2, amrap: 4, dist: 800 }), [
    { type: 'warm', dur: 300 },
    { type: 'amrap', dur: 240, block: 0 }, { type: 'run', block: 0 },
    { type: 'amrap', dur: 240, block: 1 }, { type: 'run', block: 1 },
  ]);
});

test('buildPhases hiit utan uppvärmning och löpning', () => {
  assert.deepStrictEqual(hiit({ warm: 0, laps: 1, amrap: 1.5, dist: 0 }), [{ type: 'amrap', dur: 90, block: 0 }]);
  assert.equal(hiit({ warm: 0, laps: 10, amrap: 4, dist: 400 }).length, 20);
});

test('buildPhases stationer med och utan journey', () => {
  const s2 = [{ name: 'A' }, { name: 'B' }];
  assert.deepStrictEqual(st({ warm: 0, journey: 'Löpning', dist: 400 }, s2), [
    { type: 'journey', st: 0 }, { type: 'labour', st: 0 },
    { type: 'journey', st: 1 }, { type: 'labour', st: 1 },
  ]);
  const bara = [{ type: 'labour', st: 0 }, { type: 'labour', st: 1 }];
  assert.deepStrictEqual(st({ warm: 0, journey: '', dist: 400 }, s2), bara);
  assert.deepStrictEqual(st({ warm: 0, journey: 'Rodd', dist: 0 }, s2), bara);
  assert.deepStrictEqual(st({ warm: 5, journey: 'Löpning', dist: 400 }, []), [{ type: 'warm', dur: 300 }]);
});

test('logRow för alla fastyper', () => {
  const c = { cfg: { dist: 800 }, scfg: { dist: 400 }, stations: [{ name: 'Farmers' }, { name: 'Marklyft' }, { name: '' }], rounds: [3] };
  assert.deepStrictEqual(logRow({ type: 'run', block: 1 }, 245, c), { label: 'Löpning 2 · 800 m', val: '04:05', j: true });
  assert.deepStrictEqual(logRow({ type: 'amrap', dur: 240, block: 0 }, 0, c), { label: 'Block 1', val: '3 varv' });
  assert.deepStrictEqual(logRow({ type: 'amrap', dur: 240, block: 1 }, 0, c), { label: 'Block 2', val: '0 varv' });
  assert.deepStrictEqual(logRow({ type: 'journey', st: 0 }, 90, c), { label: 'Journey 1 · 400 m', val: '01:30', j: true });
  assert.deepStrictEqual(logRow({ type: 'labour', st: 1 }, 61, c), { label: '2. Marklyft', val: '01:01' });
  assert.deepStrictEqual(logRow({ type: 'labour', st: 2 }, 5, c), { label: '3. Station', val: '00:05' });
  assert.equal(logRow({ type: 'warm', dur: 300 }, 0, c), null);
});

test('normCfg klämmer som readCfg', () => {
  assert.deepStrictEqual(normCfg({}), { warm: 0, laps: 1, amrap: 4, dist: 0 });
  assert.deepStrictEqual(normCfg({ warm: '', laps: '', amrap: '', dist: '' }), { warm: 0, laps: 1, amrap: 4, dist: 0 });
  assert.deepStrictEqual(normCfg({ warm: '-3', laps: '-2', amrap: '-1', dist: '-5' }), { warm: 0, laps: 1, amrap: 1, dist: 0 });
  assert.deepStrictEqual(normCfg({ warm: '5', laps: '0', amrap: '4', dist: '800' }), { warm: 5, laps: 1, amrap: 4, dist: 800 });
  assert.equal(normCfg({ laps: '99' }).laps, 10);
  assert.equal(normCfg({ laps: '10' }).laps, 10);
});

test('randomBlock med fast slump', () => {
  assert.deepStrictEqual(randomBlock(() => 0), [{ reps: 10, name: 'Goblet squats' }, { reps: 12, name: 'Gorilla rows' }]);
  const rng = sekvens(0.99, 0.5, 0, 0.3, 0.99);
  assert.deepStrictEqual(randomBlock(rng), [{ reps: 10, name: 'Push press' }, { reps: 30, name: 'Russian twists' }]);
  assert.equal(rng.anrop(), 5);   // par, övning, reps, övning, reps
});
