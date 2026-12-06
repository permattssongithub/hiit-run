/* Före/efter: modulerna ska ge samma utfall som originalkoden i fixturen. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ny from '../js/v2/logik.js';
import { EQUIP } from '../js/v2/data.js';
import { laddaOriginal, seedad } from './hjalp/v2original.js';

const orig = laddaOriginal();
const N = 200;

function slumpaLage(r) {
  const valj = a => a[Math.floor(r() * a.length)];
  const heltal = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const stationer = Array.from({ length: heltal(0, 14) }, () => ({
    name: valj(['', 'Farmers carry', 'Egen <övning>', 'Devil "press"']),
    equip: valj(EQUIP),
    work: valj([0, 20, 60, 240, 12.5]),
    unit: valj(['reps', 'm', 'kcal', 'sek']),
    qty: valj([0, 1, 2]),
    kg: valj([0, 6, 12.5, 24]),
  }));
  return {
    mode: valj(['hiit', 'stations']),
    cfg: { warm: valj([0, 0, 1, 5, 2.5]), laps: heltal(1, 10), amrap: valj([1, 2, 4, 6, 1.5]), dist: valj([0, 200, 400, 800]) },
    scfg: { warm: valj([0, 5]), journey: valj(['Löpning', 'Rodd', 'Ski', 'Cykel', '']), dist: valj([0, 400, 1000]), div: valj(['m', 'f']) },
    stations: stationer,
  };
}

test(`buildPhases och logRow lika originalet (${N} lägen)`, () => {
  for (let seed = 1; seed <= N; seed++) {
    const r = seedad(seed);
    const s = slumpaLage(r);
    const faser = ny.buildPhases(s);
    assert.deepStrictEqual(faser, orig.buildPhases(s), `seed ${seed}`);
    const rounds = Array.from({ length: s.cfg.laps }, () => Math.floor(r() * 9));
    for (const p of faser) {
      const t = Math.floor(r() * 4000);
      const c = { cfg: s.cfg, scfg: s.scfg, stations: s.stations, rounds };
      assert.deepStrictEqual(ny.logRow(p, t, c), orig.logRow(p, t, c), `seed ${seed} ${p.type}`);
    }
  }
});

test(`specOf lika originalet (${N} lägen)`, () => {
  for (let seed = 1; seed <= N; seed++) {
    for (const st of slumpaLage(seedad(seed)).stations) assert.equal(ny.specOf(st), orig.specOf(st));
  }
});

test('ddStations lika originalet', () => {
  for (const div of ['m', 'f']) assert.deepStrictEqual(ny.ddStations(div), orig.ddStations(div));
});

test('fmt och esc lika originalet', () => {
  for (let s = 0; s <= 7200; s += 7) assert.equal(ny.fmt(s), orig.fmt(s));
  for (const s of [0.5, 59.9, 6000, 1e5]) assert.equal(ny.fmt(s), orig.fmt(s));
  for (const s of ['', 'a"b<c&d>', 'Devil’s press', 42]) assert.equal(ny.esc(s), orig.esc(s));
});

test(`randomBlock lika originalet med samma slump (${N} frön)`, () => {
  for (let seed = 1; seed <= N; seed++) {
    assert.deepStrictEqual(ny.randomBlock(seedad(seed)), orig.randomBlock(seedad(seed)), `seed ${seed}`);
  }
});
