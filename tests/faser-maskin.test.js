/* js/faser.js – tillståndsmaskinen (K4b): starta(faser, t) och hantera(tillstand, händelse).
   Ren: tid kommer in som argument, tillståndet fryses före varje anrop och får inte ändras. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera, resultat } from '../js/faser.js';

const frys = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(frys); Object.freeze(o); } return o; };
const faser = (...segment) => frys(bygg({ id: 'p', namn: 'P', segment }).faser);
/* Kör händelser i ordning; tillståndet fryses före varje steg (bevisar att hantera inte muterar). */
const kor = (s, ...h) => h.reduce((x, e) => hantera(frys(x), e), s);
const fas = s => s.klart ? null : s.faser[s.idx].nr;
const logg = s => s.logg.map(l => [l.nr, l.tid_s, l.avslut]);

const UPP = { typ: 'fortime', ovningar: [{ id: 'a', mangd: 10, enhet: 'reps' }, { id: 'b', mangd: 400, enhet: 'm' }] };
const NED = { typ: 'intervall', varv: 3, ovningar: [{ id: 'a', mangd: 30, enhet: 's' }, { id: 'vila', mangd: 10, enhet: 's' }] };
const AMRAP = (tid_s) => ({ typ: 'amrap', ...(tid_s ? { tid_s } : {}), ovningar: [{ id: 'a', mangd: 5, enhet: 'reps' }, { id: 'b', mangd: 10, enhet: 'reps' }, { id: 'c', mangd: 200, enhet: 'm' }] });

test('start: första fasen, klocka 0', () => {
  const s = starta(faser(UPP), 1000);
  assert.deepStrictEqual([s.idx, s.fasTid, s.total, s.klart, s.pausad, s.senast], [0, 0, 0, false, false, 1000]);
  assert.deepStrictEqual(s.logg, []);
  assert.deepStrictEqual(starta([], 5).klart, true);
});

test('tick: nedräkning byter fas, gles tick hoppar flera faser rätt', () => {
  const f = faser(NED);
  let s = kor(starta(f, 0), { typ: 'tick', t: 29 });
  assert.deepStrictEqual([fas(s), s.fasTid], [0, 29]);
  s = kor(s, { typ: 'tick', t: 30 });
  assert.deepStrictEqual([fas(s), s.fasTid], [1, 0]);
  s = kor(s, { typ: 'tick', t: 85 });   // 30 + 10 + 30 + 10 = 80 → fas 4 med 5 s
  assert.deepStrictEqual([fas(s), s.fasTid, s.total], [4, 5, 85]);
  assert.deepStrictEqual(logg(s), [[0, 30, 'tid'], [1, 10, 'tid'], [2, 30, 'tid'], [3, 10, 'tid']]);
  s = kor(s, { typ: 'tick', t: 999 });
  assert.equal(s.klart, true);
  assert.equal(s.total, 110);   // S10c2 (D79 "2"): vilan sist i passet stryks (förut 120)
});

test('klar avslutar upprakning och loggar tiden', () => {
  let s = kor(starta(faser(UPP), 0), { typ: 'tick', t: 41 }, { typ: 'klar', t: 42.5 });
  assert.deepStrictEqual([fas(s), logg(s)], [1, [[0, 42.5, 'klar']]]);
  s = kor(s, { typ: 'klar', t: 100 });
  assert.equal(s.klart, true);
  assert.deepStrictEqual(logg(s), [[0, 42.5, 'klar'], [1, 57.5, 'klar']]);
  const ned = kor(starta(faser(NED), 0), { typ: 'klar', t: 5 });
  assert.deepStrictEqual(logg(ned), [[0, 5, 'klar']]);   // S10c (D73): klar stänger nedräkningen med den tid som kördes
});

test('hoppa avslutar valfri fas', () => {
  const s = kor(starta(faser(NED, UPP, AMRAP(60)), 0),
    { typ: 'hoppa', t: 3 }, { typ: 'hoppa', t: 4 }, { typ: 'tick', t: 200 });
  assert.deepStrictEqual(logg(s).slice(0, 2), [[0, 3, 'hoppad'], [1, 1, 'hoppad']]);
  const a = kor(starta(faser(AMRAP(60)), 0), { typ: 'hoppa', t: 20 });
  assert.deepStrictEqual([a.klart, logg(a)], [true, [[0, 20, 'hoppad']]]);
});

test('amrap: klar stegar en övning, klar på sista ger varv+1 och ovningar 0', () => {
  let s = kor(starta(faser(AMRAP(600)), 0), { typ: 'klar', t: 10 }, { typ: 'klar', t: 20 });
  assert.deepStrictEqual(s.amrap, { varv: 0, ovningar: 2 });
  assert.equal(fas(s), 0);
  s = kor(s, { typ: 'klar', t: 30 });
  assert.deepStrictEqual(s.amrap, { varv: 1, ovningar: 0 });
  s = kor(s, { typ: 'klar', t: 40 }, { typ: 'tick', t: 600 });
  assert.equal(s.klart, true);
  assert.deepStrictEqual(s.logg[0].amrap, { varv: 1, ovningar: 1 });
  assert.equal(s.logg[0].avslut, 'tid');
});

test('amrap: +Varv ger varv+1 och nollställer ovningar', () => {
  const s = kor(starta(faser(AMRAP(600)), 0), { typ: 'klar', t: 1 }, { typ: 'varv', t: 2 }, { typ: 'varv', t: 3 }, { typ: 'klar', t: 4 });
  assert.deepStrictEqual(s.amrap, { varv: 2, ovningar: 1 });
  const utan = kor(starta(faser(UPP), 0), { typ: 'varv', t: 1 });
  assert.deepStrictEqual([fas(utan), utan.amrap], [0, null]);   // varv gäller bara amrap
});

test('amrap: klar avslutar inte amrap; öppen amrap slutar bara med segmentKlar', () => {
  let s = starta(faser(AMRAP(), UPP), 0);
  for (let i = 1; i <= 9; i++) s = kor(s, { typ: 'klar', t: i * 100 });
  s = kor(s, { typ: 'tick', t: 99999 });
  assert.deepStrictEqual([fas(s), s.amrap], [0, { varv: 3, ovningar: 0 }]);
  s = kor(s, { typ: 'segmentKlar', t: 100000 });
  assert.deepStrictEqual(logg(s), [[0, 100000, 'segmentKlar']]);
  assert.deepStrictEqual(s.logg[0].amrap, { varv: 3, ovningar: 0 });
  assert.deepStrictEqual([fas(s), s.amrap], [1, null]);
  const ej = kor(starta(faser(UPP), 0), { typ: 'segmentKlar', t: 5 });
  assert.equal(fas(ej), 0);   // segmentKlar gäller bara amrap
});

test('emom: luckan slutar på tid oavsett Klar', () => {
  const f = faser({ typ: 'emom', intervall_s: 60, varv: 2, ovningar: [{ id: 'a', mangd: 10, enhet: 'reps' }, { id: 'b', enhet: 'max', max_enhet: 'kcal' }] });
  let s = kor(starta(f, 0), { typ: 'klar', t: 25 });
  assert.deepStrictEqual([fas(s), s.utford], [0, true]);
  s = kor(s, { typ: 'tick', t: 60 });
  assert.deepStrictEqual([fas(s), s.utford], [1, false]);
  assert.deepStrictEqual(s.logg[0], { nr: 0, seg: 0, typ: 'lucka', varv: 0, rad: 0, tid_s: 60, avslut: 'tid', utford: true });
  s = kor(s, { typ: 'tick', t: 240 });
  assert.equal(s.klart, true);
  assert.deepStrictEqual(s.logg.map(l => l.utford), [true, false, false, false]);
});

test('paus/fortsätt: pausad tid räknas inte', () => {
  let s = kor(starta(faser(NED), 0), { typ: 'tick', t: 10 }, { typ: 'paus', t: 12 }, { typ: 'tick', t: 500 }, { typ: 'klar', t: 501 }, { typ: 'hoppa', t: 502 });
  assert.deepStrictEqual([fas(s), s.fasTid, s.total, s.pausad], [0, 12, 12, true]);
  s = kor(s, { typ: 'fortsatt', t: 600 }, { typ: 'tick', t: 610 });
  assert.deepStrictEqual([fas(s), s.fasTid, s.total, s.pausad], [0, 22, 22, false]);
  s = kor(s, { typ: 'tick', t: 620 });
  assert.deepStrictEqual([fas(s), s.fasTid, s.total], [1, 2, 32]);
});

test('summa sparas för segment med resultat summa', () => {
  const sum = { typ: 'amrap', tid_s: 60, resultat: 'summa', ovningar: [{ id: 'push-press', enhet: 'max', max_enhet: 'reps' }] };
  let s = kor(starta(faser(sum, UPP), 0), { typ: 'tick', t: 60 }, { typ: 'summa', seg: 0, varde: 47 }, { typ: 'summa', seg: 1, varde: 9 });
  assert.deepStrictEqual(s.summa, { 0: 47 });
  s = kor(s, { typ: 'summa', varde: 50 });   // utan seg: senaste summa-segmentet som avslutats eller pågår
  assert.deepStrictEqual(s.summa, { 0: 50 });
  assert.deepStrictEqual(kor(s, { typ: 'summa', seg: 0, varde: -1 }).summa, { 0: 50 });   // ogiltigt värde ignoreras
});

test('slut: logg med total tid och resultat per segment', () => {
  const f = faser(
    { typ: 'fortime', varv: 2, vila_efter_s: 30, ovningar: [{ id: 'a', mangd: 10, enhet: 'reps' }] },
    AMRAP(120),
    { typ: 'amrap', tid_s: 60, resultat: 'summa', ovningar: [{ id: 'b', enhet: 'max', max_enhet: 'reps' }] },
    { typ: 'emom', intervall_s: 10, ovningar: [{ id: 'c', mangd: 5, enhet: 'reps' }] },
  );
  const s = kor(starta(f, 0), { typ: 'klar', t: 50 }, { typ: 'klar', t: 110 }, { typ: 'tick', t: 140 },
    { typ: 'klar', t: 150 }, { typ: 'varv', t: 160 }, { typ: 'tick', t: 260 }, { typ: 'summa', varde: 33 }, { typ: 'tick', t: 400 });
  assert.equal(s.klart, true);
  assert.deepStrictEqual(resultat(s), {
    total_s: 330,
    segment: [
      { seg: 0, resultat: 'tid', tid_s: 110 },
      { seg: 1, resultat: 'varv', varv: 1, ovningar: 0 },
      { seg: 2, resultat: 'summa', summa: 33 },
      { seg: 3, resultat: 'ingen' },
    ],
  });
  const avbr = kor(starta(f, 0), { typ: 'tick', t: 20 }, { typ: 'avsluta', t: 25 });
  assert.deepStrictEqual([avbr.klart, logg(avbr)], [true, [[0, 25, 'avbruten']]]);
  assert.deepStrictEqual(kor(avbr, { typ: 'klar', t: 30 }), avbr);   // händelser efter slut ignoreras
});

test('tid bakåt ignoreras', () => {
  let s = kor(starta(faser(UPP), 100), { typ: 'tick', t: 150 }, { typ: 'tick', t: 120 }, { typ: 'klar', t: 110 });
  assert.deepStrictEqual([s.senast, s.fasTid, s.total, fas(s)], [150, 0, 50, 1]);   // klar utförs, klockan flyttas inte bakåt
  s = kor(s, { typ: 'tick', t: 160 });
  assert.deepStrictEqual([s.fasTid, s.total], [10, 60]);
  for (const t of [undefined, NaN, '200', Infinity]) assert.deepStrictEqual(kor(s, { typ: 'tick', t }), s, String(t));
});

test('js/faser.js innehåller inte Date.now, performance.now eller document', () => {
  const kod = readFileSync(new URL('../js/faser.js', import.meta.url), 'utf8');
  for (const forbjudet of ['Date.now', 'performance.now', 'document', 'new Date', 'setInterval', 'setTimeout', 'window'])
    assert.ok(!kod.includes(forbjudet), forbjudet);
});
