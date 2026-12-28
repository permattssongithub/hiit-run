/* S10c3 (D79 "3"): bytet efter uppvärmningen väntar på Starta. Uppvärmning = passets första block när det är
   intervall eller fortime, 1 varv, alla rader i s, blocket inte slutar med vila (rad eller vila_efter_s), nästa
   block inte börjar med vila och det finns ett block efter. bygg() lägger efter uppvärmningen en fas utan längd
   (typ vila, byte: true) som räknar upp, hör till uppvärmningens segment och avslutas bara med knappen (Klar
   eller Hoppa över), Sluta eller passets timecap. Den räknas i passets totaltid men inte i segmentets tid, som
   vila, och kommer även när uppvärmningen avslutas med knappen; nästa sets tid börjar vid trycket. Ingen rad i
   kuvertets ovningar. Körvyns texter och knapp kommer i S10g; + och − gäller inte under bytet. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera, resultat, arUppvarmning } from '../js/faser.js';
import { visning } from '../js/visning.js';
import { ovningarFalt } from '../js/resultat.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const OV = las('ovningar.json').ovningar;
const BIB = las('bibliotek.json').pass;
const P = (...segment) => ({ id: 'p', namn: 'P', segment });
const UPPV = { typ: 'intervall', namn: 'Uppvärmning', resultat: 'ingen', ovningar: [{ id: 'uppvarmning', mangd: 300, enhet: 's' }] };
const BLOCK = { typ: 'fortime', varv: 2, ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps', kg: 10 }] };
const VILA = { id: 'vila', mangd: 60, enhet: 's' };
const kor = (s, ...h) => h.reduce((x, e) => hantera(x, e), s);
const start = p => { const b = bygg(p); assert.deepStrictEqual(b.fel, []); return starta(b.faser, 0, b); };
const loggen = s => s.logg.map(l => [l.nr, l.tid_s, l.avslut]);

test('arUppvarmning: villkoren var för sig', () => {
  assert.equal(arUppvarmning(P(UPPV, BLOCK)), true);
  assert.equal(arUppvarmning(P({ typ: 'fortime', varv: 1, ovningar: [{ id: 'skierg', mangd: 300, enhet: 's' }, { id: 'rodd', mangd: 120, enhet: 's' }] }, BLOCK)), true, 'fortime, flera rader i s, inget krav på id');
  assert.equal(arUppvarmning(P(UPPV, { typ: 'amrap', tid_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] })), true, 'nästa block amrap');
  const nej = {
    'ett block': P(UPPV),
    'inga block': P(),
    'amrap först': P({ typ: 'amrap', tid_s: 300, ovningar: [{ id: 'uppvarmning', mangd: 300, enhet: 's' }] }, BLOCK),
    'emom först': P({ typ: 'emom', intervall_s: 60, ovningar: [{ id: 'uppvarmning', mangd: 60, enhet: 's' }] }, BLOCK),
    '2 varv': P({ ...UPPV, varv: 2 }, BLOCK),
    'rad i m': P({ typ: 'intervall', ovningar: [{ id: 'uppvarmning', mangd: 300, enhet: 's' }, { id: 'lopning', mangd: 400, enhet: 'm' }] }, BLOCK),
    'tomt block': P({ typ: 'intervall', ovningar: [] }, BLOCK),
    'slutar med vilorad': P({ typ: 'intervall', ovningar: [{ id: 'uppvarmning', mangd: 300, enhet: 's' }, VILA] }, BLOCK),
    'vila_efter_s': P({ ...UPPV, vila_efter_s: 30 }, BLOCK),
    'nästa börjar med vila': P(UPPV, { typ: 'intervall', ovningar: [VILA, { id: 'burpees', mangd: 5, enhet: 'reps' }] }),
  };
  for (const [fall, p] of Object.entries(nej)) assert.equal(arUppvarmning(p), false, fall);
});

test('bygg: fasen efter uppvärmningen – typ vila, byte, ingen längd, uppvärmningens segment', () => {
  const b = bygg(P(UPPV, BLOCK));
  assert.deepStrictEqual(b.faser.map(f => [f.nr, f.seg, f.typ, f.byte ?? false]), [[0, 0, 'nedrakning', false], [1, 0, 'vila', true], [2, 1, 'upprakning', false], [3, 1, 'upprakning', false]]);
  const f = b.faser[1];
  assert.deepStrictEqual([f.varv, f.rad, f.dur_s, f.ovningar, f.segTyp, f.resultat, f.segNamn], [null, null, undefined, [], 'intervall', 'ingen', 'Uppvärmning']);
  assert.ok(!('dur_s' in f));
  assert.ok(!bygg(P({ ...UPPV, vila_efter_s: 30 }, BLOCK)).faser.some(x => x.byte), 'inget byte när villkoren inte håller');
  assert.ok(!bygg(P(BLOCK, UPPV, BLOCK)).faser.some(x => x.byte), 'bara passets första block');
});

test('biblioteket: bytet finns i hiit-run, deadly-dozen och var27-d-lopintervaller, och bara där', () => {
  for (const kon of ['herr', 'dam']) {
    const med = BIB.filter(p => bygg(p, { kon }).faser.some(f => f.byte)).map(p => p.id);
    assert.deepStrictEqual(med, ['hiit-run', 'deadly-dozen', 'var27-d-lopintervaller'], kon);
    for (const id of med) {
      const faser = bygg(BIB.find(p => p.id === id), { kon }).faser;
      assert.deepStrictEqual(faser.filter(f => f.byte).map(f => [f.nr, f.seg]), [[1, 0]], id);
    }
  }
});

test('motorn: bytet tar aldrig slut av tiden; räknas i totaltiden men inte i segmentets tid; nästa set börjar vid trycket', () => {
  const p = P({ ...UPPV, typ: 'fortime', resultat: 'tid', ovningar: [{ id: 'uppvarmning', mangd: 60, enhet: 's' }] }, BLOCK);
  let s = kor(start(p), { typ: 'tick', t: 60 });
  assert.deepStrictEqual([s.idx, s.fasTid, s.faser[s.idx].byte], [1, 0, true]);
  s = kor(s, { typ: 'tick', t: 5000 });
  assert.deepStrictEqual([s.idx, s.fasTid, s.total, s.segTid], [1, 4940, 5000, 60]);
  s = kor(s, { typ: 'klar', t: 5000 }, { typ: 'tick', t: 5010 });
  assert.deepStrictEqual([s.idx, s.fasTid, s.total], [2, 10, 5010]);
  assert.deepStrictEqual(loggen(s), [[0, 60, 'tid'], [1, 4940, 'klar']]);
  s = kor(s, { typ: 'klar', t: 5010 }, { typ: 'klar', t: 5030 });
  assert.equal(s.klart, true);
  assert.deepStrictEqual(resultat(s).segment.map(r => r.tid_s), [60, 30]);
});

test('bytet kommer även när uppvärmningen avslutas med knappen; Hoppa över avslutar bytet', () => {
  let s = kor(start(P(UPPV, BLOCK)), { typ: 'hoppa', t: 10 });
  assert.deepStrictEqual([s.idx, s.faser[s.idx].byte], [1, true]);
  s = kor(s, { typ: 'hoppa', t: 25 });
  assert.deepStrictEqual(loggen(s), [[0, 10, 'hoppad'], [1, 15, 'hoppad']]);
  assert.equal(s.idx, 2);
});

test('segmentets timecap hoppar till bytet och gäller inte under bytet; passets timecap och Sluta avslutar det', () => {
  let s = kor(start(P({ ...UPPV, timecap_s: 100 }, BLOCK)), { typ: 'tick', t: 100 });
  assert.deepStrictEqual([s.idx, loggen(s)], [1, [[0, 100, 'cap']]]);
  s = kor(s, { typ: 'tick', t: 900 });
  assert.deepStrictEqual([s.idx, s.fasTid], [1, 800]);
  const b = bygg({ ...P(UPPV, BLOCK), timecap_s: 400 });
  const c = kor(starta(b.faser, 0, b), { typ: 'tick', t: 999 });
  assert.deepStrictEqual([c.klart, c.total, loggen(c)], [true, 400, [[0, 300, 'tid'], [1, 100, 'cap']]]);
  const a = kor(start(P(UPPV, BLOCK)), { typ: 'tick', t: 320 }, { typ: 'avsluta', t: 330 });
  assert.deepStrictEqual([a.klart, loggen(a)], [true, [[0, 300, 'tid'], [1, 30, 'avbruten']]]);
});

test('paus under bytet räknas som paus, inte som bytets tid', () => {
  const s = kor(start(P(UPPV, BLOCK)), { typ: 'tick', t: 300 }, { typ: 'tick', t: 320 }, { typ: 'paus', t: 320 },
    { typ: 'tick', t: 390 }, { typ: 'fortsatt', t: 400 }, { typ: 'klar', t: 410 });
  assert.deepStrictEqual(loggen(s), [[0, 300, 'tid'], [1, 30, 'klar']]);
  assert.equal(s.total, 330);
});

test('+ och − gäller inte under bytet (samma tillstånd tillbaka); körvyn räknar upp utan NaN', () => {
  const s = kor(start(P(UPPV, BLOCK)), { typ: 'tick', t: 325.5 });
  for (const [falt, steg] of [['vila', 1], ['vila', -1], ['kg', 1], ['kg', -1], ['mangd', 1], ['mangd', -1]])
    assert.equal(hantera(s, { typ: 'andra', t: 326, falt, steg }), s, `${falt} ${steg}`);
  const v = visning(s, { pass: P(UPPV, BLOCK), ovningar: OV });
  assert.equal(v.klocka, 25);
  assert.ok(!JSON.stringify(v).includes('NaN') && !JSON.stringify(v).includes('undefined'));
});

test('kuvertets ovningar: ingen rad för bytet', () => {
  const s = kor(start(P(UPPV, BLOCK)), { typ: 'tick', t: 300 }, { typ: 'klar', t: 310 }, { typ: 'klar', t: 320 }, { typ: 'klar', t: 330 });
  assert.equal(s.klart, true);
  assert.deepStrictEqual(ovningarFalt(s, OV).map(r => [r.seg, r.rad, r.id, r.klara]), [[0, 0, 'uppvarmning', 1], [1, 0, 'burpees', 2]]);
});

test('klar avslutar bytet men aldrig en vanlig vila efter ett block', () => {
  const b = bygg({ id: 'p', namn: 'P', segment: [
    { typ: 'fortime', vila_efter_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] },
    { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }] });
  const vila = hantera(starta(b.faser, 0, b), { typ: 'klar', t: 10 });
  assert.equal(vila.faser[vila.idx].typ, 'vila');
  const efter = hantera(vila, { typ: 'klar', t: 20 });
  assert.deepStrictEqual([efter.idx, efter.logg.length], [vila.idx, 1]);
  assert.equal(hantera(vila, { typ: 'hoppa', t: 20 }).idx, vila.idx + 1);
});
