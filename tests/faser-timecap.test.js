/* js/faser.js – timecap på segment- och passnivå (K4c). D11: totaltiden = all icke-pausad tid
   inklusive vila; segmentets tid exkluderar dess vila_efter_s; passets timecap mäts mot totaltiden. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bygg, starta, hantera, resultat } from '../js/faser.js';

const frys = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(frys); Object.freeze(o); } return o; };
const byggt = (p) => frys(bygg({ id: 'p', namn: 'P', ...p }));
const kor = (s, ...h) => h.reduce((x, e) => hantera(frys(x), e), s);
const fas = s => s.klart ? null : s.faser[s.idx].nr;
const logg = s => s.logg.map(l => [l.nr, l.tid_s, l.avslut]);
const UPP3 = [{ id: 'a', mangd: 10, enhet: 'reps' }, { id: 'b', mangd: 10, enhet: 'reps' }, { id: 'c', mangd: 10, enhet: 'reps' }];

test('segmentets timecap går till nästa segment, resultat cap', () => {
  const b = byggt({ segment: [
    { typ: 'fortime', timecap_s: 100, ovningar: UPP3 },
    { typ: 'fortime', timecap_s: 50, ovningar: UPP3 },
  ] });
  assert.deepStrictEqual(b.faser.map(f => f.segCap_s), [100, 100, 100, 50, 50, 50]);
  let s = kor(starta(b.faser, 0, b), { typ: 'klar', t: 40 }, { typ: 'tick', t: 130 });
  assert.deepStrictEqual(logg(s), [[0, 40, 'klar'], [1, 60, 'cap']]);
  assert.deepStrictEqual([fas(s), s.fasTid, s.segTid], [3, 30, 30]);
  s = kor(s, { typ: 'klar', t: 140 }, { typ: 'tick', t: 1000 });   // segment 2 kapas efter 50 s i segmentet
  assert.deepStrictEqual(logg(s).slice(2), [[3, 40, 'klar'], [4, 10, 'cap']]);
  assert.equal(s.klart, true);
  assert.deepStrictEqual(resultat(s), { total_s: 150, segment: [
    { seg: 0, resultat: 'tid', tid_s: 100, cap: true },
    { seg: 1, resultat: 'tid', tid_s: 50, cap: true },
  ] });
  const utan = kor(starta(b.faser, 0, b), { typ: 'klar', t: 10 }, { typ: 'klar', t: 20 }, { typ: 'klar', t: 30 });
  assert.equal(resultat(utan).segment[0].cap, undefined);
});

test('passets timecap avslutar passet', () => {
  const b = byggt({ timecap_s: 50, segment: [{ typ: 'intervall', varv: 3, ovningar: [{ id: 'a', mangd: 30, enhet: 's' }] }] });
  assert.equal(b.timecap_s, 50);
  const s = kor(starta(b.faser, 0, b), { typ: 'tick', t: 70 });
  assert.equal(s.klart, true);
  assert.equal(s.total, 50);
  assert.deepStrictEqual(logg(s), [[0, 30, 'tid'], [1, 20, 'cap']]);
  assert.equal(starta(b.faser, 0).passCap_s, undefined);   // utan pass: ingen timecap
});

test('timecap räknar inte pausad tid', () => {
  const b = byggt({ timecap_s: 100, segment: [{ typ: 'fortime', timecap_s: 60, ovningar: UPP3 }, { typ: 'fortime', ovningar: UPP3 }] });
  let s = kor(starta(b.faser, 0, b), { typ: 'tick', t: 20 }, { typ: 'paus', t: 20 }, { typ: 'tick', t: 500 }, { typ: 'fortsatt', t: 500 }, { typ: 'tick', t: 539 });
  assert.deepStrictEqual([fas(s), s.segTid, s.total], [0, 59, 59]);
  s = kor(s, { typ: 'tick', t: 540 });
  assert.deepStrictEqual([fas(s), logg(s)], [3, [[0, 60, 'cap']]]);
  s = kor(s, { typ: 'paus', t: 560 }, { typ: 'fortsatt', t: 900 }, { typ: 'tick', t: 919 });
  assert.equal(s.klart, false);
  s = kor(s, { typ: 'tick', t: 920 });
  assert.deepStrictEqual([s.klart, s.total], [true, 100]);
});

test('ingen vila efter passets timecap', () => {
  const b = byggt({ timecap_s: 50, segment: [{ typ: 'fortime', vila_efter_s: 60, ovningar: UPP3 }, { typ: 'fortime', ovningar: UPP3 }] });
  const s = kor(starta(b.faser, 0, b), { typ: 'tick', t: 1000 });
  assert.deepStrictEqual([s.klart, s.total, logg(s)], [true, 50, [[0, 50, 'cap']]]);
  assert.ok(!s.logg.some(l => l.typ === 'vila'));
});

test('segmentets timecap följs av segmentets vila_efter_s', () => {
  const b = byggt({ segment: [{ typ: 'fortime', timecap_s: 30, vila_efter_s: 20, ovningar: UPP3 }, { typ: 'fortime', ovningar: UPP3 }] });
  const s = kor(starta(b.faser, 0, b), { typ: 'tick', t: 45 });
  assert.deepStrictEqual(logg(s), [[0, 30, 'cap']]);
  assert.deepStrictEqual([s.faser[s.idx].typ, s.fasTid], ['vila', 15]);
  const s2 = kor(s, { typ: 'tick', t: 60 });
  assert.deepStrictEqual([logg(s2), fas(s2), s2.fasTid], [[[0, 30, 'cap'], [3, 20, 'tid']], 4, 10]);
  assert.deepStrictEqual(resultat(s2).segment[0], { seg: 0, resultat: 'tid', tid_s: 30, cap: true });
  assert.equal(s2.total, 60);
});

test('passets timecap under en amrap med tid: varv och övningar behålls, resultat cap', () => {
  const b = byggt({ timecap_s: 300, segment: [
    { typ: 'fortime', ovningar: [{ id: 'a', mangd: 10, enhet: 'reps' }] },
    { typ: 'amrap', tid_s: 600, ovningar: [{ id: 'b', mangd: 5, enhet: 'reps' }, { id: 'c', mangd: 5, enhet: 'reps' }] },
  ] });
  let s = kor(starta(b.faser, 0, b), { typ: 'klar', t: 40 },
    { typ: 'klar', t: 60 }, { typ: 'klar', t: 80 },   // varv 1
    { typ: 'klar', t: 100 }, { typ: 'varv', t: 120 },   // +Varv: varv 2, ovningar 0
    { typ: 'klar', t: 140 });                           // varv 2, ovningar 1
  assert.deepStrictEqual([fas(s), s.amrap], [1, { varv: 2, ovningar: 1 }]);
  s = kor(s, { typ: 'tick', t: 1000 });                 // passets timecap 300 löser ut före amrapens 600 s
  assert.equal(s.klart, true);
  assert.deepStrictEqual(logg(s), [[0, 40, 'klar'], [1, 260, 'cap']]);
  assert.deepStrictEqual(resultat(s), { total_s: 300, segment: [
    { seg: 0, resultat: 'tid', tid_s: 40 },
    { seg: 1, resultat: 'varv', varv: 2, ovningar: 1, cap: true },
  ] });
});
