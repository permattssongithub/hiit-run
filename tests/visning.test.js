/* js/visning.js – ren visningsmodell för körvyn (K5a, T1). visning(s, ctx) läser bara tillståndet;
   klockan flyttas av hantera(s, {typ:'tick', t}). Nedräkning = ⌈dur_s − fasTid⌉, uppräkning = ⌊fasTid⌋.
   HIIT&Run och Deadly Dozen (förslagen och egna pass som härstammar från dem) får v2:s texter;
   övriga pass generiska texter. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera } from '../js/faser.js';
import { migrera, PASS_ID } from '../js/migrering.js';
import { visning, resultatrader } from '../js/visning.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const schema = las('schema.json'), ovningar = las('ovningar.json').ovningar;
const kor = (s, ...h) => h.reduce((x, e) => hantera(x, e), s);
const tick = t => ({ typ: 'tick', t });
function kla(pass) {
  const b = bygg(pass);
  assert.deepStrictEqual(b.fel, []);
  return { s: starta(b.faser, 0, b), ctx: { pass, ovningar } };
}
const v2 = (d) => migrera(JSON.stringify(d), { schema, ovningar: { ovningar } }).pass;
const HIIT = v2({ mode: 'hiit', cfg: { warm: 5, laps: 2, amrap: 4, dist: 800 }, blocks: [[{ reps: 10, name: 'Burpees' }], [{ reps: 12, name: 'Dips' }]] })
  .find(p => p.id === PASS_ID.hiit);
const DD = v2({ scfg: { warm: 0, journey: 'Rodd', dist: 250, div: 'm' }, stations: [
  { name: 'Farmers carry', equip: 'Kettlebell', work: 240, unit: 'm', qty: 2, kg: 24 },
  { name: 'Burpees', equip: 'Kroppsvikt', work: 20, unit: 'reps', qty: 0, kg: 0 },
] }).find(p => p.id === PASS_ID.dd);
const P = (...segment) => ({ id: 'p', namn: 'P', segment });

test('uppräkning: ⌊fasTid⌋, generiska texter; v2-löpning, journey och labour som i v2', () => {
  let { s, ctx } = kla(P({ typ: 'fortime', namn: 'Hyrox', varv: 2, ovningar: [{ id: 'burpees', mangd: 20, enhet: 'reps' }, { id: 'rodd', mangd: 500, enhet: 'm', tempo_s: 110 }] }));
  let v = visning(kor(s, tick(12.7)), ctx);
  assert.deepStrictEqual([v.klocka, v.klockText, v.lap, v.fas, v.vad, v.spec, v.hint, v.farg, v.varning, v.raknare],
    [12, '00:12', 'Varv 1 av 2', 'Hyrox', [{ fore: '20 ×', text: 'Burpees' }], '', '', 'amrap', false, null]);   // S10g (D79 "1"): förut 'Tiden räknar upp'
  v = visning(kor(s, { typ: 'klar', t: 5 }), ctx);
  assert.deepStrictEqual([v.vad, v.spec, v.farg], [[{ fore: '500 m', text: 'Rodd' }], '1:50 /500 m', 'run']);

  ({ s, ctx } = kla(HIIT));
  s = kor(s, { typ: 'hoppa', t: 1 }, { typ: 'klar', t: 1 }, { typ: 'hoppa', t: 2 });   // uppvärmning, bytet och block 1 hoppas över
  v = visning(s, ctx);
  assert.deepStrictEqual([v.lap, v.fas, v.vad, v.spec, v.hint, v.farg], ['Varv 1 av 2', 'Löpning', [{ fore: '', text: '800 m' }], '', '', 'run']);   // S10g3 (D79 "1", avsteg från D15): förut 'Tiden räknar upp'

  ({ s, ctx } = kla(DD));
  v = visning(s, ctx);
  assert.deepStrictEqual([v.lap, v.fas, v.vad, v.spec, v.farg], ['Station 1 av 2', 'Journey', [{ fore: '', text: '250 m Rodd' }], 'Nästa: Farmers carry', 'run']);
  v = visning(kor(s, { typ: 'klar', t: 1 }), ctx);
  assert.deepStrictEqual([v.lap, v.fas, v.vad, v.spec, v.hint, v.farg], ['Station 1 av 2', 'Labour', [{ fore: '', text: 'Farmers carry' }], '240 m · 2 × 24 kg · Kettlebell', '', 'amrap']);   // S10g3: förut 'Tiden räknar upp'
  v = visning(kor(s, { typ: 'klar', t: 1 }, { typ: 'klar', t: 2 }, { typ: 'klar', t: 3 }), ctx);
  assert.deepStrictEqual([v.lap, v.fas, v.spec], ['Station 2 av 2', 'Labour', '20 reps · Kroppsvikt']);
});

test('nedräkning: ⌈dur_s − fasTid⌉; v2-uppvärmning som i v2', () => {
  const { s, ctx } = kla(HIIT);
  assert.deepStrictEqual([0, 0.2, 1, 299.01, 299.99].map(t => visning(kor(s, tick(t)), ctx).klocka), [300, 300, 299, 1, 1]);
  const v = visning(s, ctx);
  assert.deepStrictEqual([v.klockText, v.lap, v.fas, v.vad, v.hint, v.farg, v.raknare], ['05:00', 'Start', 'Uppvärmning', [{ fore: '', text: 'Uppvärmning' }], 'Rörlighet, lätt jogg, teknik', 'warm', null]);
  const g = kla(P({ typ: 'intervall', ovningar: [{ id: 'burpees', mangd: 30, enhet: 's' }] }));
  const w = visning(kor(g.s, tick(10.5)), g.ctx);
  assert.deepStrictEqual([w.klocka, w.fas, w.vad, w.hint], [20, 'Intervall', [{ fore: '30 s', text: 'Burpees' }], '']);   // S10g: förut 'Tiden räknar ned'
});

test('amrap med tid räknar ned, utan tid räknar upp; v2-blocket som i v2; räknaren visar varv', () => {
  let { s, ctx } = kla(HIIT);
  s = kor(s, { typ: 'hoppa', t: 1 }, { typ: 'klar', t: 1 }, { typ: 'hoppa', t: 2 }, { typ: 'klar', t: 3 }, { typ: 'varv', t: 4 }, { typ: 'varv', t: 5 }, tick(63.5));
  let v = visning(s, ctx);
  assert.deepStrictEqual([v.klocka, v.lap, v.fas, v.vad, v.hint, v.farg, v.raknare],
    [180, 'Varv 2 av 2', '4 min AMRAP', [{ fore: '12 ×', text: 'Dips' }], 'Så många varv du hinner', 'amrap', { n: 2 }]);
  ({ s, ctx } = kla(P({ typ: 'amrap', namn: 'Till döds', ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] })));
  v = visning(kor(s, tick(75.9), { typ: 'varv', t: 76 }), ctx);
  assert.deepStrictEqual([v.klocka, v.lap, v.fas, v.raknare, v.varning], [76, 'Till döds', 'Till döds', { n: 1 }, false]);
  ({ s, ctx } = kla(P({ typ: 'amrap', tid_s: 90, ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] })));
  assert.deepStrictEqual([visning(s, ctx).fas, visning(s, ctx).klocka], ['1.5 min AMRAP', 90]);
  const h15 = v2({ mode: 'hiit', cfg: { warm: 0, laps: 1, amrap: 1.5, dist: 0 }, blocks: [[{ reps: 10, name: 'Burpees' }]] }).find(p => p.id === PASS_ID.hiit);
  assert.equal(visning(kla(h15).s, { pass: h15, ovningar }).fas, '1.5 min AMRAP');   // v2: `${cfg.amrap} min AMRAP`
});

test('lucka (emom): nedräkning per lucka, max-rad och vila i luckan', () => {
  const { s, ctx } = kla(P({ typ: 'emom', intervall_s: 60, varv: 2, ovningar: [{ id: 'burpees', enhet: 'max', max_enhet: 'reps' }, { id: 'vila', mangd: 60, enhet: 's' }] }));
  let v = visning(kor(s, tick(14.2)), ctx);
  assert.deepStrictEqual([v.klocka, v.lap, v.fas, v.vad, v.hint, v.farg], [46, 'Varv 1 av 2', 'EMOM', [{ fore: 'max reps', text: 'Burpees' }], 'Utför – vila resten av luckan', 'amrap']);
  v = visning(kor(s, tick(70)), ctx);
  assert.deepStrictEqual([v.klocka, v.vad, v.farg], [50, [{ fore: '60 s', text: 'Vila' }], 'warm']);
});

test('vila efter segmentet: nedräkning, fas Vila, färg warm', () => {
  const { s, ctx } = kla(P({ typ: 'fortime', vila_efter_s: 45, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }, { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }));
  const v = visning(kor(s, { typ: 'klar', t: 10 }, tick(12)), ctx);
  assert.deepStrictEqual([v.klocka, v.lap, v.fas, v.vad, v.hint, v.farg, v.raknare], [43, 'Vila', 'Vila', [], 'Vila', 'warm', null]);
});

test('varning de sista 5 sekunderna av en nedräkning, aldrig i uppräkning', () => {
  const { s, ctx } = kla(P({ typ: 'intervall', ovningar: [{ id: 'burpees', mangd: 30, enhet: 's' }, { id: 'burpees', mangd: 5, enhet: 'reps' }] }));
  assert.deepStrictEqual([24, 24.5, 25, 25.5, 29.9].map(t => visning(kor(s, tick(t)), ctx).varning), [false, false, true, true, true]);   // 6, 6, 5, 5, 1 kvar
  assert.deepStrictEqual([31, 33, 36].map(t => visning(kor(s, tick(t)), ctx).varning), [false, false, false]);   // uppräkning 1, 3, 6 s
});

test('total: icke-pausad tid, mm:ss; spår med status och löpfärg; klart', () => {
  const { s, ctx } = kla(HIIT);
  const p = kor(s, tick(10.4), { typ: 'paus', t: 10.4 }, { typ: 'fortsatt', t: 100 }, tick(105.6));
  const v = visning(p, ctx);
  assert.deepStrictEqual([v.total, v.totText], [16, '00:16']);
  // S10c3 (D79 "3"): bytet efter uppvärmningen är fas 2 i spåret (förut 5 faser)
  assert.deepStrictEqual(v.track, [{ run: false, status: 'now' }, { run: false, status: '' }, { run: false, status: '' }, { run: true, status: '' }, { run: false, status: '' }, { run: true, status: '' }]);
  const h = kor(s, { typ: 'hoppa', t: 1 });
  assert.deepStrictEqual(visning(h, ctx).track.map(x => x.status), ['done', 'now', '', '', '', '']);
  const slut = kor(s, { typ: 'avsluta', t: 7 });
  assert.deepStrictEqual(visning(slut, ctx), { klart: true, total: 7, totText: '00:07' });
});

/* K5c2 (D15): v2:s körvy gäller förslaget, migrerade pass med och utan märkning (V2_FORSLAG i lista.js)
   och märkta egna pass med annat id; ett orelaterat pass får generiska texter. */
const utanMarkning = ({ fran_forslag, ...p }) => p;
const VARIANTER = (bas, forslag, v2id) => [
  ['förslags-id', { ...utanMarkning(bas), id: forslag }, true],
  ['v2-id utan märkning', { ...utanMarkning(bas), id: v2id }, true],
  ['märkt eget pass med annat id', { ...utanMarkning(bas), id: 'mitt-1', fran_forslag: forslag }, true],
  ['orelaterat pass', { ...utanMarkning(bas), id: 'mitt-2' }, false],
];

for (const [namn, pass, arV2] of VARIANTER(HIIT, 'hiit-run', 'v2-hiit-run')) {
  test(`K5c2 HIIT&Run, ${namn}: ${arV2 ? 'v2:s' : 'generiska'} texter, färger och resultatrader`, () => {
    const { s, ctx } = kla(pass);
    const lop = kor(s, { typ: 'hoppa', t: 1 }, { typ: 'hoppa', t: 2 }, { typ: 'hoppa', t: 3 });   // S10c3: uppvärmning, bytet, block 1
    const v = visning(lop, ctx), u = visning(s, ctx);
    const rader = resultatrader(kor(lop, { typ: 'klar', t: 4 }), ctx).map(r => r.label);
    if (arV2) {
      assert.deepStrictEqual([u.lap, u.fas, u.hint, u.farg], ['Start', 'Uppvärmning', 'Rörlighet, lätt jogg, teknik', 'warm']);
      assert.deepStrictEqual([v.lap, v.fas, v.vad, v.farg], ['Varv 1 av 2', 'Löpning', [{ fore: '', text: '800 m' }], 'run']);
      assert.deepStrictEqual(rader, ['Block 1', 'Löpning 1 · 800 m']);
    } else {
      assert.deepStrictEqual([u.lap, u.fas, u.hint], ['Uppvärmning', 'Uppvärmning', '']);   // S10g: förut 'Tiden räknar ned'
      assert.deepStrictEqual([v.lap, v.fas, v.vad], ['Löpning 1', 'Löpning 1', [{ fore: '800 m', text: 'Löpning' }]]);
      assert.deepStrictEqual(rader, ['Uppvärmning', 'Block 1', 'Löpning']);
    }
  });
}

for (const [namn, pass, arV2] of VARIANTER(DD, 'deadly-dozen', 'v2-deadly-dozen')) {
  test(`K5c2 Deadly Dozen, ${namn}: ${arV2 ? 'v2:s' : 'generiska'} texter, färger och resultatrader`, () => {
    const { s, ctx } = kla(pass);
    const v = visning(s, ctx), w = visning(kor(s, { typ: 'klar', t: 1 }), ctx);
    const rader = resultatrader(kor(s, { typ: 'klar', t: 1 }, { typ: 'klar', t: 2 }), ctx).map(r => r.label);
    if (arV2) {
      assert.deepStrictEqual([v.lap, v.fas, v.vad, v.spec, v.farg], ['Station 1 av 2', 'Journey', [{ fore: '', text: '250 m Rodd' }], 'Nästa: Farmers carry', 'run']);
      assert.deepStrictEqual([w.fas, w.spec, w.farg], ['Labour', '240 m · 2 × 24 kg · Kettlebell', 'amrap']);
      assert.deepStrictEqual(rader, ['Journey 1 · 250 m', '1. Farmers carry']);
    } else {
      assert.deepStrictEqual([v.lap, v.fas, v.vad], ['Stationer', 'Stationer', [{ fore: '250 m', text: 'Rodd' }]]);
      assert.notEqual(w.fas, 'Labour');
      assert.deepStrictEqual(rader, ['Rodd', 'Farmers carry']);
    }
  });
}
