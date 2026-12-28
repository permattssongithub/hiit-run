/* S9c (D72 "3 a"): nästa övning visas bara under vila – fasen vila (vila_efter_s) och rader med övnings-id
   vila, i alla passtyper. Texten kommer från närmaste följande fas som inte är vila, även i nästa segment:
   "Nästa: Bänkpress · varv 3 av 4 · 5 reps · 77,5 kg" (varv som i körvyn, decimalkomma). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera } from '../js/faser.js';
import { visning, nastaText } from '../js/visning.js';

const BIB = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8'));
const OVN = JSON.parse(readFileSync(new URL('../pass/ovningar.json', import.meta.url), 'utf8')).ovningar;
const VAR27A = BIB.pass.find(p => p.id === 'var27-a-overkropp');

/** Tillstånd i fas nr idx (hoppar fram med hoppa). */
function i(pass, idx, val = {}) {
  const b = bygg(pass, val);
  assert.deepEqual(b.fel, []);
  let s = starta(b.faser, 0, b);
  for (let t = 1; s.idx < idx; t++) s = hantera(s, { typ: 'hoppa', t });
  return { s, ctx: { pass, ovningar: OVN } };
}
const P = (...segment) => ({ id: 'egen-t', namn: 'T', segment });

test('Vår27 A: vilan efter bänkpress set 2 visar set 3 av 4 med 5 reps och 77,5 kg', () => {
  const { s, ctx } = i(VAR27A, 2 * 5 + 2 * 2 - 1);   // pull-ups 5 × 2 faser, sedan bänkpress varv 1 och 2: vilan i varv 2
  assert.equal(s.faser[s.idx].ovningar[0].id, 'vila');
  assert.equal(s.faser[s.idx].varv, 1);
  assert.equal(nastaText(s, ctx), 'Nästa: Bänkpress · varv 3 av 4 · 5 reps · 77,5 kg');
  assert.equal(visning(s, ctx).nasta, 'Nästa: Bänkpress · varv 3 av 4 · 5 reps · 77,5 kg');
});

test('Vår27 A: sista vilan i bänkpress visar nästa segments första fas (hantelrodd, per sida)', () => {
  const { s, ctx } = i(VAR27A, 2 * 5 + 2 * 4 - 1);
  assert.equal(nastaText(s, ctx), 'Nästa: Hantelrodd en arm · varv 1 av 4 · 8 reps · per sida · 30 kg');
});

test('ingen Nästa utanför vila', () => {
  const { s, ctx } = i(VAR27A, 0);
  assert.equal(nastaText(s, ctx), null);
  assert.equal(visning(s, ctx).nasta, null);
});

test('vila_efter_s i fortime: nästa segment, varv saknas när segmentet har ett varv; kg per kön', () => {
  const p = P({ typ: 'fortime', vila_efter_s: 60, ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] },
    { typ: 'fortime', ovningar: [{ id: 'kb-swings', mangd: 15, enhet: 'reps', kg: { herr: 24, dam: 16 } }] });
  assert.equal(nastaText(i(p, 1).s, i(p, 1).ctx), `Nästa: ${OVN.find(o => o.id === 'kb-swings').namn} · 15 reps · 24 kg`);
  const dam = i(p, 1, { kon: 'dam' });
  assert.equal(nastaText(dam.s, dam.ctx), `Nästa: ${OVN.find(o => o.id === 'kb-swings').namn} · 15 reps · 16 kg`);
});

test('lista per varv: mängden för just det varvet; antal 2 visas', () => {
  const p = P({ typ: 'intervall', varv: 3, ovningar: [{ id: 'burpees', mangd: [21, 15, 9], enhet: 'reps', kg: 22.5, antal: 2 }, { id: 'vila', mangd: 60, enhet: 's' }] });
  const { s, ctx } = i(p, 3);   // vilan i varv 2
  assert.equal(nastaText(s, ctx), 'Nästa: Burpees · varv 3 av 3 · 9 reps · 2 × 22,5 kg');
});

test('AMRAP efter vila: "12 min AMRAP" och övningarna med mängden för första varvet (lista och öppen stege)', () => {
  const p = P({ typ: 'fortime', vila_efter_s: 90, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] },
    { typ: 'amrap', tid_s: 720, ovningar: [{ id: 'burpees', mangd: [3, 6, 9], enhet: 'reps' }, { id: 'kb-swings', mangd: { start: 10, okning: 2 }, enhet: 'reps' }] });
  const { s, ctx } = i(p, 1);
  assert.equal(nastaText(s, ctx), `Nästa: 12 min AMRAP · Burpees 3 reps · ${OVN.find(o => o.id === 'kb-swings').namn} 10 reps`);
});

test('AMRAP utan tid och med 12,5 min', () => {
  const p = P({ typ: 'intervall', ovningar: [{ id: 'vila', mangd: 30, enhet: 's' }] }, { typ: 'amrap', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] });
  assert.equal(nastaText(i(p, 0).s, i(p, 0).ctx), 'Nästa: AMRAP · Burpees 5 reps');
  const q = P({ typ: 'intervall', ovningar: [{ id: 'vila', mangd: 30, enhet: 's' }] }, { typ: 'amrap', tid_s: 750, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] });
  assert.equal(nastaText(i(q, 0).s, i(q, 0).ctx), 'Nästa: 12,5 min AMRAP · Burpees 5 reps');
});

test('löptempo från passet och från sparat; meter; max', () => {
  const p = P({ typ: 'intervall', ovningar: [{ id: 'vila', mangd: 60, enhet: 's' }, { id: 'lopning', mangd: 1000, enhet: 'm', tempo_s: 245 }] });
  assert.equal(nastaText(i(p, 0).s, i(p, 0).ctx), 'Nästa: Löpning · 1000 m · 4:05 /km');
  const q = P({ typ: 'intervall', ovningar: [{ id: 'vila', mangd: 60, enhet: 's' }, { id: 'lopning', mangd: 400, enhet: 'm' }] });
  const sparat = i(q, 0, { tempo: { lopning: 300 } });
  assert.equal(nastaText(sparat.s, sparat.ctx), 'Nästa: Löpning · 400 m · 5:00 /km');
  const r = P({ typ: 'intervall', ovningar: [{ id: 'vila', mangd: 60, enhet: 's' }, { id: 'dead-hang', enhet: 'max', max_enhet: 's' }] });
  assert.equal(nastaText(i(r, 0).s, i(r, 0).ctx), `Nästa: ${OVN.find(o => o.id === 'dead-hang').namn} · max s`);
});

test('två vilor i rad: båda visar övningen efter vilorna', () => {
  const p = P({ typ: 'intervall', vila_efter_s: 30, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'vila', mangd: 60, enhet: 's' }] },
    { typ: 'intervall', ovningar: [{ id: 'kb-swings', mangd: 20, enhet: 'reps' }] });
  const namn = OVN.find(o => o.id === 'kb-swings').namn;
  assert.equal(nastaText(i(p, 1).s, i(p, 1).ctx), `Nästa: ${namn} · 20 reps`);
  assert.equal(nastaText(i(p, 2).s, i(p, 2).ctx), `Nästa: ${namn} · 20 reps`);
});

test('EMOM-vilolucka visar nästa lucka', () => {
  const p = P({ typ: 'emom', intervall_s: 60, varv: 2, ovningar: [{ id: 'burpees', mangd: 12, enhet: 'reps' }, { id: 'vila', mangd: 60, enhet: 's' }] });
  const { s, ctx } = i(p, 1);
  assert.equal(s.faser[s.idx].typ, 'lucka');
  assert.equal(nastaText(s, ctx), 'Nästa: Burpees · varv 2 av 2 · 12 reps');
});

test('ingen fas efter vilan: "Sista vilan" bara i ett pass av enbart vila (S10c2: vila sist i passet stryks)', () => {
  const p = P({ typ: 'intervall', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'vila', mangd: 60, enhet: 's' }] });
  assert.equal(bygg(p).faser.length, 1);
  const q = P({ typ: 'fortime', vila_efter_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] });
  assert.equal(bygg(q).faser.length, 1);
  const r = P({ typ: 'intervall', vila_efter_s: 30, ovningar: [{ id: 'vila', mangd: 60, enhet: 's' }] });
  assert.equal(nastaText(i(r, 1).s, i(r, 1).ctx), 'Sista vilan');
  assert.equal(nastaText(i(r, 0).s, i(r, 0).ctx), 'Sista vilan');
});

test('egen övning: radens namn', () => {
  const p = P({ typ: 'intervall', ovningar: [{ id: 'vila', mangd: 60, enhet: 's' }, { id: 'egen', namn: 'Sandsäcksbärning', mangd: 50, enhet: 'm' }] });
  assert.equal(nastaText(i(p, 0).s, i(p, 0).ctx), 'Nästa: Sandsäcksbärning · 50 m');
});

test('Deadly Dozens Journey: "Nästa: …" i spec oförändrad, inget nasta-fält', () => {
  const dd = BIB.pass.find(p => p.id === 'deadly-dozen');
  const { s, ctx } = i(dd, 2);   // S10c3: fas 1 är bytet efter uppvärmningen (förut i(dd, 1))
  const v = visning(s, ctx);
  assert.equal(v.fas, 'Journey');
  assert.match(v.spec, /^Nästa: /);
  assert.equal(v.nasta, null);
});
