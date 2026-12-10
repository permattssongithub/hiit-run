/* js/migrering.js: hiitrun2 (rå sträng, exakt som v2:s save() skriver den) → två egna pass. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrera, PASS_ID } from '../js/migrering.js';
import { ddStations } from '../js/v2/logik.js';
import { kontrollera } from '../js/kontroll.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const frys = o => { if (o && typeof o === 'object') { Object.values(o).forEach(frys); Object.freeze(o); } return o; };
const schema = frys(las('schema.json'));
const ovningar = frys(las('ovningar.json'));
const ctx = { schema, ovningar };

/* Som v2:s save(): JSON.stringify({mode, cfg, blocks, scfg, stations}). */
const v2 = ({ mode = 'hiit', cfg = { warm: 5, laps: 4, amrap: 4, dist: 800 }, blocks = BLOCK, scfg = { warm: 5, journey: 'Löpning', dist: 400, div: 'm' }, stations = ddStations('m') } = {}) =>
  JSON.stringify({ mode, cfg, blocks, scfg, stations });
const BLOCK = [
  [{ reps: 15, name: 'Goblet squats' }, { reps: 20, name: 'Kettlebell swings' }],
  [{ reps: 10, name: 'Push-ups' }, { reps: 8, name: 'Burpees' }],
  [{ reps: 12, name: 'Thrusters' }, { reps: 25, name: 'Sit-ups' }],
  [{ reps: 10, name: 'Devil’s press' }, { reps: 30, name: 'V-ups' }],
];
const hiit = r => r.pass.find(p => p.id === PASS_ID.hiit);
const dd = r => r.pass.find(p => p.id === PASS_ID.dd);
const koder = r => r.rapport.map(x => x.kod);
const UPPV = s => ({ typ: 'intervall', namn: 'Uppvärmning', resultat: 'ingen', ovningar: [{ id: 'uppvarmning', mangd: s, enhet: 's' }] });
const LOP = (i, m) => ({ typ: 'fortime', namn: `Löpning ${i}`, resultat: 'tid', ovningar: [{ id: 'lopning', mangd: m, enhet: 'm' }] });
const AMRAP = (i, tid_s, ovningar) => ({ typ: 'amrap', namn: `Block ${i}`, tid_s, resultat: 'varv', ovningar });
const VALFRI = { id: 'egen', namn: 'Valfri övning', enhet: 'max', max_enhet: 'reps' };
const J = { id: 'lopning', mangd: 400, enhet: 'm' };

test('facit: nyinstallerad v2 (standard-cfg, fyra block, DD herr)', () => {
  const r = migrera(v2(), ctx);
  assert.deepStrictEqual(r.pass.map(p => p.id), ['v2-hiit-run', 'v2-deadly-dozen']);
  assert.deepStrictEqual(r.rapport, []);
  assert.deepStrictEqual(hiit(r), {
    id: 'v2-hiit-run', namn: 'HIIT&Run', taggar: ['v2', 'hiit'], kalla: 'Migrerat från v2', fran_forslag: 'hiit-run',
    segment: [
      UPPV(300),
      AMRAP(1, 240, [{ id: 'goblet-squat', namn: 'Goblet squats', mangd: 15, enhet: 'reps' }, { id: 'kb-swings', namn: 'Kettlebell swings', mangd: 20, enhet: 'reps' }]), LOP(1, 800),
      AMRAP(2, 240, [{ id: 'push-ups', namn: 'Push-ups', mangd: 10, enhet: 'reps' }, { id: 'burpees', namn: 'Burpees', mangd: 8, enhet: 'reps' }]), LOP(2, 800),
      AMRAP(3, 240, [{ id: 'thrusters', namn: 'Thrusters', mangd: 12, enhet: 'reps' }, { id: 'sit-ups', namn: 'Sit-ups', mangd: 25, enhet: 'reps' }]), LOP(3, 800),
      AMRAP(4, 240, [{ id: 'devil-press', namn: 'Devil’s press', mangd: 10, enhet: 'reps' }, { id: 'v-ups', namn: 'V-ups', mangd: 30, enhet: 'reps' }]), LOP(4, 800),
    ],
  });
  const d = dd(r);
  assert.deepStrictEqual({ ...d, segment: undefined }, { id: 'v2-deadly-dozen', namn: 'Deadly Dozen', taggar: ['v2', 'stationer'], kalla: 'Migrerat från v2', fran_forslag: 'deadly-dozen', segment: undefined });
  assert.equal(d.segment.length, 2);
  assert.deepStrictEqual(d.segment[0], UPPV(300));
  const s = d.segment[1];
  assert.deepStrictEqual({ ...s, ovningar: undefined }, { typ: 'fortime', namn: 'Stationer', resultat: 'tid', ovningar: undefined });
  assert.equal(s.ovningar.length, 24);
  assert.deepStrictEqual(s.ovningar.slice(0, 10), [
    J, { id: 'farmers-carry', namn: 'Farmers carry', mangd: 240, enhet: 'm', antal: 2, kg: 24 },
    J, { id: 'marklyft', namn: 'Marklyft', mangd: 60, enhet: 'reps', redskap: 'Kettlebell', antal: 1, kg: 32 },
    J, { id: 'lunges', namn: 'Lunges', mangd: 60, enhet: 'm', redskap: 'Hantlar', antal: 2, kg: 12.5 },
    J, { id: 'db-snatch', namn: 'Snatch (alt.)', mangd: 60, enhet: 'reps', antal: 1, kg: 15 },
    J, { id: 'burpee-broad-jumps', namn: 'Burpee broad jump', mangd: 60, enhet: 'm' },
  ]);
  assert.deepStrictEqual(s.ovningar.slice(14, 16), [J, { id: 'push-press', namn: 'Push press', mangd: 60, enhet: 'reps', redskap: 'Hantlar', antal: 2, kg: 12.5 }]);
  assert.deepStrictEqual(s.ovningar.slice(18, 20), [J, { id: 'clean-press', namn: 'Clean & press', mangd: 60, enhet: 'reps', antal: 1, kg: 15 }]);
});

test('båda passen klarar K2-kontrollen', () => {
  const r = migrera(v2(), ctx);
  assert.deepStrictEqual(kontrollera({ schema: 1, pass: r.pass }, schema, ovningar, { egna: true }), []);
});

test('ren funktion: samma indata ger samma utdata, inga sidoeffekter (frysta filer)', () => {
  const raw = v2();
  assert.deepStrictEqual(migrera(raw, ctx), migrera(raw, ctx));
  assert.equal(raw, v2());
});

for (const [namn, raw, kod] of [
  ['hiitrun2 saknas (null)', null, 'saknas'],
  ['ogiltig JSON', '{"cfg":', 'ogiltig'],
  ['JSON som inte är ett objekt', '[1,2]', 'ogiltig'],
  ['JSON null', 'null', 'ogiltig'],
]) {
  test(`ingen migrering: ${namn}`, () => {
    const r = migrera(raw, ctx);
    assert.deepStrictEqual(r.pass, []);
    assert.deepStrictEqual(koder(r), [kod]);
  });
}

test('{} ger v2:s standardvärden; saknade block blir Valfri övning (v2 slumpar där)', () => {
  const r = migrera('{}', ctx);
  const h = hiit(r);
  assert.deepStrictEqual(h.segment.map(s => s.namn), ['Uppvärmning', 'Block 1', 'Löpning 1', 'Block 2', 'Löpning 2', 'Block 3', 'Löpning 3', 'Block 4', 'Löpning 4']);
  for (const i of [1, 3, 5, 7]) assert.deepStrictEqual(h.segment[i].ovningar, [VALFRI]);
  assert.deepStrictEqual(koder(r), ['tomt-block', 'tomt-block', 'tomt-block', 'tomt-block']);
  assert.equal(dd(r).segment[1].ovningar.length, 24);
});

test('cfg kläms som i v2:s readCfg: laps 0 → 1, laps 99 → 10, block utöver laps ignoreras', () => {
  const tolv = Array.from({ length: 12 }, () => [{ reps: 10, name: 'Burpees' }]);
  assert.equal(hiit(migrera(v2({ cfg: { warm: 0, laps: 0, amrap: 4, dist: 0 }, blocks: tolv }), ctx)).segment.length, 1);
  assert.equal(hiit(migrera(v2({ cfg: { warm: 0, laps: 99, amrap: 4, dist: 0 }, blocks: tolv }), ctx)).segment.length, 10);
  const h = hiit(migrera(v2({ cfg: { warm: '2', laps: '2', amrap: '', dist: 'x' } }), ctx));
  assert.deepStrictEqual(h.segment.map(s => [s.typ, s.tid_s ?? s.ovningar[0].mangd]), [['intervall', 120], ['amrap', 240], ['amrap', 240]]);
});

test('amrap 1.33 min → tid_s 80 (heltal), noteras i rapporten', () => {
  const r = migrera(v2({ cfg: { warm: 0, laps: 1, amrap: 1.33, dist: 0 } }), ctx);
  assert.equal(hiit(r).segment[0].tid_s, 80);
  assert.deepStrictEqual(koder(r), ['avrundad-tid']);
  assert.equal(hiit(migrera(v2({ cfg: { warm: 0, laps: 1, amrap: 1.99, dist: 0 } }), ctx)).segment[0].tid_s, 120);   // D7: ⌈119,4⌉
});

test('reps 0 hoppas över; ett block som blir tomt får Valfri övning', () => {
  const r = migrera(v2({ cfg: { warm: 0, laps: 2, amrap: 4, dist: 0 }, blocks: [[{ reps: 0, name: 'Burpees' }, { reps: 10, name: 'Dips' }], [{ reps: 0, name: 'Sit-ups' }]] }), ctx);
  assert.deepStrictEqual(hiit(r).segment[0].ovningar, [{ id: 'dips', namn: 'Dips', mangd: 10, enhet: 'reps' }]);
  assert.deepStrictEqual(hiit(r).segment[1].ovningar, [VALFRI]);
  assert.deepStrictEqual(koder(r), ['mangd-noll', 'mangd-noll', 'tomt-block']);
});

test('namn: v2-texten behålls; tomt blir egen "Namnlös övning"; omatchat blir egen + namn', () => {
  const r = migrera(v2({ cfg: { warm: 0, laps: 1, amrap: 4, dist: 0 }, blocks: [[
    { reps: 10, name: 'goblet SQUATS' }, { reps: 5, name: '   ' }, { reps: 7, name: 'Flygande mattor' }]] }), ctx);
  assert.deepStrictEqual(hiit(r).segment[0].ovningar, [
    { id: 'goblet-squat', namn: 'goblet SQUATS', mangd: 10, enhet: 'reps' },
    { id: 'egen', namn: 'Namnlös övning', mangd: 5, enhet: 'reps' },
    { id: 'egen', namn: 'Flygande mattor', mangd: 7, enhet: 'reps' },
  ]);
  assert.deepStrictEqual(koder(r), ['tomt-namn', 'omatchad']);
});

const st = (ovr = {}) => ({ name: 'Burpees', equip: 'Kroppsvikt', work: 20, unit: 'reps', qty: 0, kg: 0, ...ovr });
const rader = stations => dd(migrera(v2({ scfg: { warm: 0, journey: '', dist: 0, div: 'm' }, stations }), ctx)).segment[0].ovningar;

test('stationer: sek → s, okänd enhet → reps, okänt redskap → Annat', () => {
  const r = migrera(v2({ scfg: { warm: 0, journey: '', dist: 0, div: 'm' }, stations: [st({ unit: 'sek', work: 45 }), st({ unit: 'varv' }), st({ equip: 'Rep' })] }), ctx);
  assert.deepStrictEqual(dd(r).segment[0].ovningar, [
    { id: 'burpees', namn: 'Burpees', mangd: 45, enhet: 's' },
    { id: 'burpees', namn: 'Burpees', mangd: 20, enhet: 'reps' },
    { id: 'burpees', namn: 'Burpees', mangd: 20, enhet: 'reps', redskap: 'Annat' },
  ]);
  assert.deepStrictEqual(koder(r).filter(k => k !== 'tomt-block'), ['okand-enhet', 'okant-redskap']);
});

test('stationer: vikt bara för andra redskap än Kroppsvikt; antal 2 bara vid qty 2', () => {
  assert.deepStrictEqual(rader([
    st({ kg: 20, qty: 2 }),
    st({ equip: 'Hantlar', kg: 10, qty: 2 }),
    st({ equip: 'Hantlar', kg: 10, qty: 0 }),
    st({ equip: 'Hantlar', kg: 10, qty: 3 }),
    st({ equip: 'Hantlar', kg: 0, qty: 2 }),
    st({ name: 'Paddla', equip: 'Annat', kg: 5, qty: 1 }),
  ]), [
    { id: 'burpees', namn: 'Burpees', mangd: 20, enhet: 'reps' },
    { id: 'burpees', namn: 'Burpees', mangd: 20, enhet: 'reps', redskap: 'Hantlar', antal: 2, kg: 10 },
    { id: 'burpees', namn: 'Burpees', mangd: 20, enhet: 'reps', redskap: 'Hantlar', antal: 1, kg: 10 },
    { id: 'burpees', namn: 'Burpees', mangd: 20, enhet: 'reps', redskap: 'Hantlar', antal: 1, kg: 10 },
    { id: 'burpees', namn: 'Burpees', mangd: 20, enhet: 'reps', redskap: 'Hantlar' },
    { id: 'egen', namn: 'Paddla', mangd: 20, enhet: 'reps', redskap: 'Annat', antal: 1, kg: 5 },
  ]);
});

test('stationer: tomt namn → egen "Station N"; work 0 blir enhet max med stationens enhet (D8)', () => {
  const r = migrera(v2({ scfg: { warm: 0, journey: 'Rodd', dist: 250, div: 'm' }, stations: [st({ name: '' }), st({ work: 0 }), st(), st({ work: 0, unit: 'sek' })] }), ctx);
  const R = { id: 'rodd', mangd: 250, enhet: 'm' };
  assert.deepStrictEqual(dd(r).segment[0].ovningar, [
    R, { id: 'egen', namn: 'Station 1', mangd: 20, enhet: 'reps', redskap: 'Kroppsvikt' },
    R, { id: 'burpees', namn: 'Burpees', enhet: 'max', max_enhet: 'reps' },
    R, { id: 'burpees', namn: 'Burpees', mangd: 20, enhet: 'reps' },
    R, { id: 'burpees', namn: 'Burpees', enhet: 'max', max_enhet: 's' },
  ]);
  assert.deepStrictEqual(koder(r).filter(k => k !== 'tomt-block'), ['tomt-namn', 'mangd-noll', 'mangd-noll']);
  for (const [unit, max] of [['reps', 'reps'], ['m', 'm'], ['kcal', 'kcal'], ['sek', 's']])
    assert.equal(dd(migrera(v2({ scfg: { warm: 0, journey: '', dist: 0, div: 'm' }, stations: [st({ work: 0, unit })] }), ctx)).segment[0].ovningar[0].max_enhet, max, unit);
});

test('journey: Ski/Cykel/Löpning/Rodd ger erg/löpning; "" eller dist 0 eller okänd ger ingen', () => {
  for (const [journey, id] of [['Ski', 'skierg'], ['Cykel', 'cykel'], ['Löpning', 'lopning'], ['Rodd', 'rodd']])
    assert.equal(dd(migrera(v2({ scfg: { warm: 0, journey, dist: 300, div: 'm' }, stations: [st()] }), ctx)).segment[0].ovningar[0].id, id);
  for (const scfg of [{ warm: 0, journey: '', dist: 300 }, { warm: 0, journey: 'Löpning', dist: 0 }, { warm: 0, journey: 'Simning', dist: 300 }, { warm: 0, dist: 300 }])
    assert.deepStrictEqual(dd(migrera(v2({ scfg, stations: [st()] }), ctx)).segment[0].ovningar.map(o => o.id), ['burpees']);
});

test('tomma stationer → ddStations(div) som i v2:s load(), dam med div f', () => {
  const r = migrera(v2({ scfg: { warm: 5, journey: 'Löpning', dist: 400, div: 'f' }, stations: [] }), ctx);
  assert.deepStrictEqual(dd(r).segment[1].ovningar[1], { id: 'farmers-carry', namn: 'Farmers carry', mangd: 240, enhet: 'm', antal: 2, kg: 16 });
});

test('bara stationer med work 0, ingen uppvärmning och ingen journey → DD-pass med max-rader (D8)', () => {
  const r = migrera(v2({ scfg: { warm: 0, journey: '', dist: 0, div: 'm' }, stations: [st({ work: 0 })] }), ctx);
  assert.deepStrictEqual(r.pass.map(p => p.id), ['v2-hiit-run', 'v2-deadly-dozen']);
  assert.deepStrictEqual(dd(r).segment[0].ovningar, [{ id: 'burpees', namn: 'Burpees', enhet: 'max', max_enhet: 'reps' }]);
  assert.deepStrictEqual(koder(r), ['mangd-noll']);
});

test('uppvärmning 0 och löpning 0 ger inga sådana segment', () => {
  const h = hiit(migrera(v2({ cfg: { warm: 0, laps: 2, amrap: 3, dist: 0 } }), ctx));
  assert.deepStrictEqual(h.segment.map(s => s.typ), ['amrap', 'amrap']);
  assert.equal(h.segment[0].tid_s, 180);
});

test('ett pass som inte klarar kontrollen returneras inte och hamnar i rapporten', () => {
  const trasig = frys({ ...ovningar, ovningar: ovningar.ovningar.filter(o => o.id !== 'lopning') });
  const r = migrera(v2(), { schema, ovningar: trasig });
  assert.deepStrictEqual(r.pass.map(p => p.id), []);
  assert.deepStrictEqual(koder(r), ['kontroll', 'kontroll']);
  assert.match(r.rapport[0].text, /okand-ovning/);
});

test('K5c2: märkningen fran_forslag – idempotent, godkänd för egna pass, underkänd i biblioteket', () => {
  const r1 = migrera(v2(), ctx), r2 = migrera(v2(), ctx);
  assert.deepStrictEqual(r2, r1);
  assert.deepStrictEqual(r1.pass.map(p => [p.id, p.fran_forslag]), [['v2-hiit-run', 'hiit-run'], ['v2-deadly-dozen', 'deadly-dozen']]);
  assert.deepStrictEqual(kontrollera({ schema: 1, pass: r1.pass }, schema, ovningar, { egna: true }), []);
  assert.deepStrictEqual(kontrollera({ schema: 1, pass: r1.pass }, schema, ovningar).map(f => `${f.sokvag}|${f.kod}`),
    ['pass/0/fran_forslag|fran-forslag-i-bibliotek', 'pass/1/fran_forslag|fran-forslag-i-bibliotek']);
});

test('rapporten har kod, plats och text', () => {
  const r = migrera(v2({ cfg: { warm: 0, laps: 1, amrap: 4, dist: 0 }, blocks: [[{ reps: 0, name: 'Dips' }]] }), ctx);
  assert.deepStrictEqual(r.rapport[0], { kod: 'mangd-noll', plats: 'HIIT&Run · Block 1 · övning 1', text: '"Dips" med mängd 0 hoppades över' });
});

test('CACHE är minst hiitrun-v7 (K4f: migrering.js och schema.json ändrade)', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const m = sw.match(/^const CACHE = 'hiitrun-v(\d+)';$/m);
  assert.ok(m, 'CACHE-raden saknas');
  assert.ok(Number(m[1]) >= 7, `CACHE är hiitrun-v${m[1]}, ska vara minst hiitrun-v7`);
});
