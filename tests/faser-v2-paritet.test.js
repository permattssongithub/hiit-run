/* v2-paritet (K4e): v2:s båda lägen via migrera() + bygg() ger samma fasstruktur som v2:s
   buildPhases (D9: struktur, inte tick). Facit: K1:s handskrivna fall (tests/v2-logik.test.js) och
   oraklet, alltså originalkoden i fixturen via tests/hjalp/v2original.js. Inget av dem ändras här.
   Jämförelsen sker mot v2:s effektiva läge efter load(): tomma stationer blir ddStations(div).
   Känd avvikelse till K4f: en DD-station med mängd ≤ 0 saknar labour-fas (filtret nedan). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrera, PASS_ID } from '../js/migrering.js';
import { bygg } from '../js/faser.js';
import { EQUIP } from '../js/v2/data.js';
import { laddaOriginal, seedad } from './hjalp/v2original.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const ctx = { schema: las('schema.json'), ovningar: las('ovningar.json') };
const orig = laddaOriginal();

/* v3-faser → v2:s fasform. HIIT: intervall = warm, amrap = amrap (block i ordning), fortime = run
   (efter sitt block). DD: intervall = warm, rad utan namn = journey, rad med namn = labour. */
function projektion(faser, lage) {
  const ut = [];
  let block = -1, st = 0;
  for (const f of faser) {
    if (f.segTyp === 'intervall') ut.push({ type: 'warm', dur: f.dur_s });
    else if (lage === 'hiit' && f.typ === 'amrap') ut.push({ type: 'amrap', dur: f.dur_s, block: ++block });
    else if (lage === 'hiit') ut.push({ type: 'run', block });
    else if (f.ovningar[0].namn === undefined) ut.push({ type: 'journey', st });
    else ut.push({ type: 'labour', st: st++ });
  }
  return ut;
}

/* v2:s faser med tick-längd (v2 räknar ned hela sekunder: dur s varar ⌈dur⌉ tick, D7). */
const v2Faser = (lage, d) => orig.buildPhases({ ...d, mode: lage }).map(p => (p.dur !== undefined ? { ...p, dur: Math.ceil(p.dur) } : p));

const arDdNoll = s => !(Number(s?.work) > 0);
/* Känd avvikelse (K4f): labour-faser för stationer med mängd ≤ 0 saknas; st räknas om i ordning. */
function utanNollStationer(faser, stationer) {
  const ut = [];
  let st = 0;
  for (const p of faser) {
    if (p.type === 'labour' && arDdNoll(stationer[p.st])) continue;
    ut.push(p.type === 'warm' ? p : { type: p.type, st: p.type === 'labour' ? st++ : st });
  }
  return ut;
}

/* Kör ett v2-läge genom migrera + bygg och jämför båda lägena. → true om DD-filtret användes. */
function jamfor(d, fall) {
  const eff = { ...d, stations: d.stations.length ? d.stations : orig.ddStations(d.scfg.div) };
  const { pass, rapport } = migrera(JSON.stringify({ mode: d.mode, cfg: d.cfg, blocks: d.blocks ?? [], scfg: d.scfg, stations: d.stations }), ctx);
  assert.ok(!rapport.some(r => r.kod === 'kontroll'), fall);
  const faser = id => { const p = pass.find(x => x.id === id); if (!p) return []; const b = bygg(p); assert.deepStrictEqual(b.fel, [], fall); return b.faser; };
  assert.deepStrictEqual(projektion(faser(PASS_ID.hiit), 'hiit'), v2Faser('hiit', eff), `${fall} hiit`);
  const dd = projektion(faser(PASS_ID.dd), 'stations');
  const filtrerad = eff.stations.some(arDdNoll);
  if (filtrerad) assert.deepStrictEqual(dd, utanNollStationer(v2Faser('stations', eff), eff.stations), `${fall} stationer (DD-filter)`);
  else assert.deepStrictEqual(dd, v2Faser('stations', eff), `${fall} stationer`);
  return filtrerad;
}

const cfg0 = { warm: 5, laps: 4, amrap: 4, dist: 800 }, scfg0 = { warm: 5, journey: 'Löpning', dist: 400, div: 'm' };

test('K1:s handskrivna fall ger samma faser', () => {
  /* Indata ur tests/v2-logik.test.js (buildPhases-testerna); v2:s förväntade listor står där. */
  const hiit = [{ warm: 5, laps: 2, amrap: 4, dist: 800 }, { warm: 0, laps: 1, amrap: 1.5, dist: 0 }, { warm: 0, laps: 10, amrap: 4, dist: 400 }];
  for (const cfg of hiit) jamfor({ mode: 'hiit', cfg, scfg: scfg0, stations: [] }, JSON.stringify(cfg));
  assert.deepStrictEqual(projektion(bygg(migrera(JSON.stringify({ cfg: hiit[0], scfg: scfg0 }), ctx).pass[0]).faser, 'hiit'), [
    { type: 'warm', dur: 300 },
    { type: 'amrap', dur: 240, block: 0 }, { type: 'run', block: 0 },
    { type: 'amrap', dur: 240, block: 1 }, { type: 'run', block: 1 },
  ]);
  const s2 = [{ name: 'A' }, { name: 'B' }];   // K1:s stationer saknar work → DD-filtret (K4f)
  const filtrerade = [{ warm: 0, journey: 'Löpning', dist: 400 }, { warm: 0, journey: '', dist: 400 }, { warm: 0, journey: 'Rodd', dist: 0 }]
    .map(scfg => jamfor({ mode: 'stations', cfg: cfg0, scfg: { ...scfg, div: 'm' }, stations: s2 }, JSON.stringify(scfg)));
  assert.deepStrictEqual(filtrerade, [true, true, true]);
  const s2w = s2.map(s => ({ ...s, work: 20, unit: 'reps', equip: 'Kroppsvikt' }));
  assert.equal(jamfor({ mode: 'stations', cfg: cfg0, scfg: { warm: 0, journey: 'Löpning', dist: 400, div: 'm' }, stations: s2w }, 's2 med work'), false);
  assert.deepStrictEqual(projektion(bygg(migrera(JSON.stringify({ scfg: { warm: 0, journey: 'Löpning', dist: 400, div: 'm' }, stations: s2w }), ctx).pass[1]).faser, 'stations'), [
    { type: 'journey', st: 0 }, { type: 'labour', st: 0 }, { type: 'journey', st: 1 }, { type: 'labour', st: 1 },
  ]);
  /* K1-fallet med warm 5 och inga stationer: i v2:s effektiva läge blir stationerna ddStations. */
  assert.equal(jamfor({ mode: 'stations', cfg: cfg0, scfg: scfg0, stations: [] }, 'tomma stationer'), false);
});

/* Samma generator och frön som tests/v2-orakel.test.js (slumpaLage), kopierad oförändrad. */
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

/* Lägen av 200 där minst en station har mängd ≤ 0 (DD-filtret). Låst så att K4f visar ändringen. */
const ANTAL_DD_FILTRERADE = 132;

test('oraklet: 200 lägen, fixturens buildPhases = projektionen', () => {
  let filtrerade = 0;
  for (let seed = 1; seed <= 200; seed++) if (jamfor(slumpaLage(seedad(seed)), `seed ${seed}`)) filtrerade++;
  assert.equal(filtrerade, ANTAL_DD_FILTRERADE);
});

test('amrap och uppvärmning i bråkdelsminuter: ⌈dur⌉', () => {
  const kor = cfg => projektion(bygg(migrera(JSON.stringify({ cfg, scfg: scfg0 }), ctx).pass[0]).faser, 'hiit');
  /* uppvärmning 2.51 min = 150,6 s → v2 151 tick; amrap 1.33 min = 79,8 s → v2 80 tick */
  assert.deepStrictEqual(kor({ warm: 2.51, laps: 1, amrap: 1.33, dist: 0 }), v2Faser('hiit', { cfg: { warm: 2.51, laps: 1, amrap: 1.33, dist: 0 } }));
  assert.deepStrictEqual(kor({ warm: 2.51, laps: 1, amrap: 1.33, dist: 0 }), [{ type: 'warm', dur: 151 }, { type: 'amrap', dur: 80, block: 0 }]);
  /* amrap 1.99 min = 119,4 s → v2 120 tick. Känd avvikelse (D7, rättas i K4f): migrera avrundar till 119. */
  assert.deepStrictEqual(v2Faser('hiit', { cfg: { warm: 0, laps: 1, amrap: 1.99, dist: 0 } }), [{ type: 'amrap', dur: 120, block: 0 }]);
  assert.deepStrictEqual(kor({ warm: 0, laps: 1, amrap: 1.99, dist: 0 }), [{ type: 'amrap', dur: 119, block: 0 }]);
});
