/* Körvyns paritet med v2 (K5c, T7). v2-fixturens hela skript körs i vm (tests/hjalp/v2korvy.js):
   Starta, + Varv och Nästa fas för fas. Samma läge migreras och körs i nya motorn med visning() och
   knappar(); texterna, färgen, räknaren, spåret och sammanfattningen ska vara desamma.
   Klockan står still i båda (tick-paritet gäller inte, D9). Kända avvikelser normaliseras på v2-sidan
   och räknas: (1) v2 skriver "Nästa: station N" för en namnlös station, v3 "Station N";
   (2) work 0: v2 "0 reps", v3 "max" (D8); (3) sek-station räknar ned i v3 (⚑5) – sedan S10c (D73) heter knappen Klar → som i v2, ingen avvikelse;
   (4) sammanfattningen för en namnlös station: v2 "N. Station", v3 "N. Station N";
   (5) S10c3 (D79 "3"): efter uppvärmningen väntar v3 på Starta (bytet) – skärmen hoppas över och fasen
   räknas inte i spåret;
   (6) S10g3 (D79 "1", avsteg från D15): v2:s hint "Tiden räknar upp" är tom i v3 – räknas i upp, utanför summa. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta } from '../js/faser.js';
import { migrera, PASS_ID } from '../js/migrering.js';
import { visning, resultatrader } from '../js/visning.js';
import { knappar, tryck } from '../js/knappar.js';
import { esc } from '../js/v2/logik.js';
import { EQUIP } from '../js/v2/data.js';
import { seedad } from './hjalp/v2original.js';
import { korV2 } from './hjalp/v2korvy.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const schema = las('schema.json'), ovningsfil = las('ovningar.json'), ovningar = ovningsfil.ovningar;
const varvFor = b => b % 3;

function skarmV3(s, ctx) {
  const v = visning(s, ctx);
  return {
    lap: v.lap, fas: v.fas, spec: v.spec, hint: v.hint, next: knappar(s).nasta.text,
    what: v.vad.map(r => (r.fore ? `<div><span>${r.fore}</span> ${esc(r.text)}</div>` : `<div>${esc(r.text)}</div>`)).join(''),
    farg: `var(--${v.farg})`, raknare: v.raknare !== null,
    track: v.track.filter((x, i) => !s.faser[i].byte).map(x => `<i class="${x.run ? 'run ' : ''}${x.status}"></i>`).join(''),
  };
}

let upp = 0;   // avvikelse 6, räknas för sig så att summa nedan står
/* Kör läget i båda och jämför. → antal normaliserade avvikelser per sort. */
function jamfor(d, fall) {
  const avvik = [0, 0, 0, 0, 0];
  const v2 = korV2(JSON.stringify(d), varvFor);
  const pass = migrera(JSON.stringify(d), { schema, ovningar: ovningsfil }).pass.find(p => p.id === (d.mode === 'hiit' ? PASS_ID.hiit : PASS_ID.dd));
  const ctx = { pass, ovningar };
  const b = bygg(pass);
  assert.deepStrictEqual(b.fel, [], fall);
  let s = starta(b.faser, 0, b);
  v2.skarmar.forEach((v, i) => {
    const vantat = { ...v };
    delete vantat.typ;
    if (/^Nästa: station \d+$/.test(vantat.spec)) { vantat.spec = vantat.spec.replace('station', 'Station'); avvik[0]++; }
    if (v.typ === 'labour' && /^0 \S+/.test(vantat.spec)) { vantat.spec = vantat.spec.replace(/^0 \S+/, 'max'); avvik[1]++; }
    if (vantat.hint === 'Tiden räknar upp') { vantat.hint = ''; upp++; }
    assert.deepStrictEqual(skarmV3(s, ctx), vantat, `${fall}, fas ${i} (${v.typ})`);
    if (s.faser[s.idx].typ === 'amrap') for (let k = 0; k < varvFor(s.logg.filter(l => l.amrap).length); k++) s = tryck(s, 'varv', 0);
    s = tryck(s, 'nasta', 0);
    if (s.faser[s.idx]?.byte) { s = tryck(s, 'nasta', 0); avvik[4]++; }
  });
  assert.equal(s.klart, true, `${fall}: v3 slut samtidigt som v2`);
  const loggV2 = v2.logg.map(r => {
    const m = /^(\d+)\. Station$/.exec(r.label);
    if (m) { avvik[3]++; return { ...r, label: `${m[1]}. Station ${m[1]}` }; }
    return r;
  });
  assert.deepStrictEqual(resultatrader(s, ctx), loggV2, `${fall}: sammanfattning`);
  return avvik;
}

const NAMN = ['Burpees', 'Dips', 'Wall balls', 'Egen <övning>', 'Devil "press"'];
const block = (r, laps) => Array.from({ length: laps }, () => Array.from({ length: 1 + Math.floor(r() * 3) }, () => ({ reps: [5, 10, 12, 20][Math.floor(r() * 4)], name: NAMN[Math.floor(r() * NAMN.length)] })));

test('K1-fallen och v2-standardläget: körvyn och sammanfattningen som i v2', () => {
  const st = [{ name: 'Farmers carry', equip: 'Kettlebell', work: 240, unit: 'm', qty: 2, kg: 24 }, { name: '', equip: 'Kroppsvikt', work: 0, unit: 'reps', qty: 0, kg: 0 }, { name: 'Planka', equip: 'Kroppsvikt', work: 60, unit: 'sek', qty: 0, kg: 0 }];
  const fall = [
    { cfg: { warm: 5, laps: 2, amrap: 4, dist: 800 }, blocks: [[{ reps: 10, name: 'Burpees' }], [{ reps: 12, name: 'Dips' }, { reps: 15, name: 'Sit-ups' }]] },
    { cfg: { warm: 0, laps: 1, amrap: 1.5, dist: 0 }, blocks: [[{ reps: 8, name: 'Thrusters' }]] },
    { cfg: { warm: 0, laps: 10, amrap: 4, dist: 400 }, blocks: block(seedad(99), 10) },
  ];
  const summa = [0, 0, 0, 0, 0];
  for (const f of fall) for (const scfg of [{ warm: 5, journey: 'Löpning', dist: 400, div: 'm' }, { warm: 0, journey: '', dist: 400, div: 'f' }, { warm: 0, journey: 'Rodd', dist: 250, div: 'm' }])
    for (const mode of ['hiit', 'stations']) for (const stations of [st, []])
      jamfor({ mode, ...f, scfg, stations }, `${mode} ${JSON.stringify(f.cfg)} ${JSON.stringify(scfg)} ${stations.length}`).forEach((n, i) => { summa[i] += n; });
  /* Stationsläget med listan st körs 3 cfg × 3 scfg = 9 gånger, var och en med en namnlös station med
     work 0 (avvikelse 2 och 4) och en sek-station (3, sedan S10c ingen avvikelse: 0). "Nästa: station N" kräver journey: 2 av 3 scfg → 6.
     Bytet (5) kommer när uppvärmningen finns: hiit med warm 5 (1 cfg × 3 scfg × 2 stationslistor) och stationer
     med warm 5 (3 cfg × 1 scfg × 2) → 12; tomma stationer blir ddStations, så blocket efter finns alltid. */
  assert.deepStrictEqual(summa, [6, 9, 0, 9, 12]);   // förut [6, 9, 0, 9]
  assert.ok(upp > 0, 'avvikelse 6 har normaliserats');
});

/* Samma generator och frön som tests/v2-orakel.test.js (slumpaLage); blocken dras ur ett eget frö. */
function slumpaLage(r) {
  const valj = a => a[Math.floor(r() * a.length)];
  const heltal = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const stationer = Array.from({ length: heltal(0, 14) }, () => ({
    name: valj(['', 'Farmers carry', 'Egen <övning>', 'Devil "press"']), equip: valj(EQUIP),
    work: valj([0, 20, 60, 240, 12.5]), unit: valj(['reps', 'm', 'kcal', 'sek']), qty: valj([0, 1, 2]), kg: valj([0, 6, 12.5, 24]),
  }));
  return {
    mode: valj(['hiit', 'stations']),
    cfg: { warm: valj([0, 0, 1, 5, 2.5]), laps: heltal(1, 10), amrap: valj([1, 2, 4, 6, 1.5]), dist: valj([0, 200, 400, 800]) },
    scfg: { warm: valj([0, 5]), journey: valj(['Löpning', 'Rodd', 'Ski', 'Cykel', '']), dist: valj([0, 400, 1000]), div: valj(['m', 'f']) },
    stations: stationer,
  };
}

test('200 orakellägen × båda lägena: körvyn och sammanfattningen som i v2', () => {
  let antal = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const d = slumpaLage(seedad(seed));
    d.blocks = block(seedad(seed + 1000), d.cfg.laps);
    for (const mode of ['hiit', 'stations']) { jamfor({ ...d, mode }, `seed ${seed} ${mode}`); antal++; }
  }
  assert.equal(antal, 400);
});
