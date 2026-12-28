/* S9d (fynd 1 i granskningen av hiitrun-v21): v2:s texter gäller bara v2:s egna faser. Kopior av
   HIIT&Run och Deadly Dozen fick v2-texter för allt – en vila efter ett segment kraschade körvyn
   (o.mangd på en fas utan övning), en tillagd rad blev "Journey" och en AMRAP med max visade "NaN ×".
   v2Fas(pass, f) avgör en gång; v2Text, förloppsraden och sammanfattningen använder den.
   Fixturen visning-v2-s9.json är dagens texter för originalen (genererad på 8baf967, före S9d). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera } from '../js/faser.js';
import { visning, resultatrader, v2Fas } from '../js/visning.js';
import { genomkor, v2Del, unika } from './hjalp/s9v2.js';

const BIB = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass;
const OV = JSON.parse(readFileSync(new URL('../pass/ovningar.json', import.meta.url), 'utf8')).ovningar;
const FIX = JSON.parse(readFileSync(new URL('./fixtures/visning-v2-s9.json', import.meta.url), 'utf8'));
const HIIT = BIB.find(p => p.id === 'hiit-run');
const DD = BIB.find(p => p.id === 'deadly-dozen');
const klon = x => JSON.parse(JSON.stringify(x));
const kopia = (p, f = q => q) => f({ ...klon(p), id: `egen-${p.id}`, fran_forslag: p.id });

function fas(pass, villkor) {
  const b = bygg(pass, {});
  assert.deepEqual(b.fel, []);
  let s = starta(b.faser, 0, b);
  for (let t = 1; !villkor(s.faser[s.idx]); t++) { s = hantera(s, { typ: 'hoppa', t }); assert.ok(!s.klart, 'fasen hittades inte'); }
  return { s, ctx: { pass, ovningar: OV }, f: s.faser[s.idx] };
}
const v2Delar = (p, kon) => { const r = genomkor(p, OV, kon); return { vyer: unika(r.vyer.map(v2Del)), rader: r.rader }; };
/* S10c3 (D79 "3"): fixturen är oförändrad; bytet efter uppvärmningen läggs till här – en generisk vilovy direkt
   efter uppvärmningen och ett tecken (vila, inte löpning) på plats 2 i förloppsraden. Sammanfattningen oförändrad.
   S10g3 (D79 "1", avsteg från D15): hinten "Tiden räknar upp" (Löpning, Journey, Labour) tas bort här; fixturen är oförändrad. */
const utanUpp = v => (v.hint === 'Tiden räknar upp' ? { ...v, hint: '' } : v);
const medByte = fix => {
  const spar = t => `${t[0]}-${t.slice(1)}`;
  const vyer = fix.vyer.map(utanUpp).map(v => (v.track === undefined ? v : { ...v, track: spar(v.track) }));
  vyer.splice(1, 0, { lap: 'Byt plats', fas: 'Byt plats', vad: [], spec: '', hint: '', farg: 'warm', track: vyer[0].track });   // S10g (D79 "3"): förut lap/fas 'Vila', hint 'Vila'
  return { ...fix, vyer };
};

test('originalen och deras kopior ger exakt dagens texter, förloppsrad och sammanfattning', () => {
  for (const p of [HIIT, DD]) for (const kon of ['herr', 'dam']) {
    assert.deepStrictEqual(v2Delar(p, kon), medByte(FIX[`${p.id} ${kon}`]), `${p.id} ${kon}`);
    assert.deepStrictEqual(v2Delar(kopia(p), kon), medByte(FIX[`${p.id} ${kon}`]), `kopia av ${p.id} ${kon}`);
  }
});

test('Per 1: HIIT&Run-kopia med rodd 200 m i AMRAP – generisk, inte "200 ×"', () => {
  const p = kopia(HIIT, q => { q.segment[1].ovningar.push({ id: 'rodd', mangd: 200, enhet: 'm' }); return q; });
  const { s, ctx, f } = fas(p, x => x.seg === 1);
  assert.equal(v2Fas(p, f), null);
  const v = visning(s, ctx);
  assert.deepEqual(v.vad.map(r => `${r.fore} ${r.text}`), ['10 × Goblet squats', '12 × Gorilla rows', '200 m Rodd']);
  assert.equal(v.fas, '4 min AMRAP');
  const block1 = fas(HIIT, x => x.seg === 1);
  assert.equal(v2Fas(HIIT, block1.f), 'amrap');
});

test('Per 2: HIIT&Run-kopia med burpees max i AMRAP – ingen "NaN ×"', () => {
  const p = kopia(HIIT, q => { q.segment[3].ovningar.push({ id: 'burpees', enhet: 'max', max_enhet: 'reps' }); return q; });
  const { s, ctx } = fas(p, x => x.seg === 3);
  const v = visning(s, ctx);
  assert.ok(!JSON.stringify(v).includes('NaN'));
  assert.equal(v.vad.at(-1).fore, 'max reps');
});

test('Per 3: Deadly Dozen-kopia med burpees 10 reps sist – inte "Station 13 av 12 · Journey"', () => {
  const p = kopia(DD, q => { q.segment[1].ovningar.push({ id: 'burpees', mangd: 10, enhet: 'reps' }); return q; });
  const { s, ctx, f } = fas(p, x => x.seg === 1 && x.rad === 24);
  assert.equal(v2Fas(p, f), null);
  const v = visning(s, ctx);
  assert.notEqual(v.fas, 'Journey');
  assert.ok(!v.lap.startsWith('Station 13'));
  assert.deepEqual(v.vad, [{ fore: '10 ×', text: 'Burpees' }]);
});

test('Per 4: Deadly Dozen-kopia med vilorad 60 s – vila med Nästa, inte "60 m Vila"', () => {
  const p = kopia(DD, q => { q.segment[1].ovningar.splice(2, 0, { id: 'vila', mangd: 60, enhet: 's' }); return q; });
  const { s, ctx, f } = fas(p, x => x.seg === 1 && x.rad === 2);
  assert.equal(v2Fas(p, f), null);
  const v = visning(s, ctx);
  assert.notEqual(v.fas, 'Journey');
  assert.ok(!JSON.stringify(v.vad).includes('60 m'));
  assert.equal(v.hint, '');   // S10g (D79 "1"): förut 'Tiden räknar ned'
  assert.equal(v.nasta, 'Nästa: Löpning · 400 m');
});

test('vila efter ett segment i båda kopiorna: ingen krasch, generisk vila med Nästa', () => {
  for (const [orig, seg] of [[HIIT, 1], [HIIT, 2], [DD, 0]]) {   // S10c2: [DD, 1] borta – vilan sist i passet stryks
    const p = kopia(orig, q => { q.segment[seg].vila_efter_s = 60; return q; });
    const { s, ctx, f } = fas(p, x => x.typ === 'vila' && !x.byte);   // S10c3: inte bytet efter uppvärmningen
    assert.equal(v2Fas(p, f), null);
    const v = visning(s, ctx);
    assert.equal(v.fas, 'Vila');
    assert.ok(v.nasta.startsWith('Nästa: '));
  }
  const sist = kopia(DD, q => { q.segment[1].vila_efter_s = 60; return q; });
  assert.ok(!bygg(sist, {}).faser.some(x => x.typ === 'vila' && !x.byte), 'vila efter sista segmentet stryks');
});

test('EMOM i en HIIT&Run-kopia: generisk, inte "Löpning"', () => {
  const p = kopia(HIIT, q => { q.segment.splice(2, 0, { typ: 'emom', intervall_s: 60, varv: 2, ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] }); return q; });
  const { s, ctx, f } = fas(p, x => x.typ === 'lucka');
  assert.equal(v2Fas(p, f), null);
  assert.equal(visning(s, ctx).fas, 'EMOM');
});

test('villkoren var för sig', () => {
  const amrapUtanTid = kopia(HIIT, q => { delete q.segment[1].tid_s; return q; });
  assert.equal(v2Fas(amrapUtanTid, fas(amrapUtanTid, x => x.seg === 1).f), null, 'amrap utan tid');
  const tvaLopningar = kopia(HIIT, q => { q.segment[2].ovningar.push({ id: 'lopning', mangd: 200, enhet: 'm' }); return q; });
  assert.equal(v2Fas(tvaLopningar, fas(tvaLopningar, x => x.seg === 2).f), null, 'två rader i löpsegmentet');
  const lopningKcal = kopia(HIIT, q => { q.segment[2].ovningar[0] = { id: 'rodd', mangd: 400, enhet: 'm' }; return q; });
  assert.equal(v2Fas(lopningKcal, fas(lopningKcal, x => x.seg === 2).f), null, 'löpsegment med annan övning');
  const lopningS = kopia(HIIT, q => { q.segment[2].ovningar[0] = { id: 'lopning', mangd: 120, enhet: 's' }; return q; });
  assert.equal(v2Fas(lopningS, fas(lopningS, x => x.seg === 2).f), null, 'löpning i s');
  const journeyS = kopia(DD, q => { q.segment[1].ovningar[0] = { id: 'lopning', mangd: 60, enhet: 's' }; return q; });
  assert.equal(v2Fas(journeyS, fas(journeyS, x => x.seg === 1).f), null, 'journey i s');
  const journeyAnnan = kopia(DD, q => { q.segment[1].ovningar[0] = { id: 'farmers-carry', mangd: 100, enhet: 'm' }; return q; });
  assert.equal(v2Fas(journeyAnnan, fas(journeyAnnan, x => x.seg === 1).f), null, 'journey med övning utanför JOURNEYNAMN');
  const journeySist = kopia(DD, q => { q.segment[1].ovningar.push({ id: 'lopning', mangd: 200, enhet: 'm' }); return q; });
  assert.equal(v2Fas(journeySist, fas(journeySist, x => x.seg === 1 && x.rad === 24).f), null, 'journey utan station efter');
  assert.equal(v2Fas(DD, fas(DD, x => x.seg === 1 && x.rad === 0).f), 'journey');
  assert.equal(v2Fas(DD, fas(DD, x => x.seg === 1 && x.rad === 1).f), 'labour');
  assert.equal(v2Fas(DD, fas(DD, x => x.seg === 0).f), 'uppvarmning');
  assert.equal(v2Fas(HIIT, fas(HIIT, x => x.seg === 2).f), 'lopning');
  const annat = BIB.find(p => p.id !== 'hiit-run' && p.id !== 'deadly-dozen' && p.segment.some(g => g.typ === 'amrap'));
  assert.equal(v2Fas(annat, fas(annat, x => x.typ === 'amrap').f), null, 'pass som inte är v2');
});

test('HIIT&Run-kopia: en löprad i ett intervallsegment är inte v2-löpning', () => {
  const p = kopia(HIIT, q => { q.segment.splice(2, 0, { typ: 'intervall', ovningar: [{ id: 'lopning', mangd: 400, enhet: 'm' }] }); return q; });
  const { s, ctx, f } = fas(p, x => x.seg === 2);
  assert.equal(v2Fas(p, f), null);
  assert.equal(visning(s, ctx).fas, 'Intervall');
});

test('Deadly Dozen-kopia: AMRAP och EMOM med stationsrader (namn) är inte labour', () => {
  for (const typ of ['amrap', 'emom']) {
    const rad = klon(DD.segment[1].ovningar[1]);
    const p = kopia(DD, q => { q.segment.push({ typ, tid_s: 120, intervall_s: 60, varv: 1, ovningar: [rad] }); return q; });
    const { s, ctx, f } = fas(p, x => x.seg === 2);
    assert.equal(v2Fas(p, f), null, typ);
    assert.notEqual(visning(s, ctx).fas, 'Labour', typ);
  }
});

test('förloppsraden i en DD-kopia: tillagd rad och vila efter är inte löpning', () => {
  const p = kopia(DD, q => { q.segment[1].ovningar.push({ id: 'burpees', mangd: 10, enhet: 'reps' }); q.segment[0].vila_efter_s = 30; return q; });
  const { s, ctx } = fas(p, x => x.seg === 0);
  const t = visning(s, ctx).track.map(x => (x.run ? 'r' : '-')).join('');
  assert.equal(t, `--${'r-'.repeat(12)}-`);
});

test('sammanfattningen: tillagd rad och vila efter i en DD-kopia ger generiska rader, inte Journey', () => {
  const p = kopia(DD, q => { q.segment[1].ovningar.push({ id: 'burpees', mangd: 10, enhet: 'reps' }); q.segment[0].vila_efter_s = 30; return q; });
  const { rader } = genomkor(p, OV);
  assert.equal(rader.length, 25);
  assert.deepEqual(rader.at(-1), { label: 'Burpees', val: rader.at(-1).val });
  assert.ok(!rader.some(r => r.label.startsWith('Journey 13')));
});

test('svep: alla bibliotekspass, även som egna kopior, med och utan vila efter varje segment – ingen krasch, ingen NaN eller undefined', () => {
  const ren = (v, fall) => { const t = JSON.stringify(v); assert.ok(!/NaN|undefined/.test(t), `${fall}: ${t.slice(0, 300)}`); };
  let n = 0;
  for (const p of BIB) for (const variant of [p, kopia(p)]) for (const vila of [false, true]) {
    const q = vila ? { ...klon(variant), segment: variant.segment.map(g => ({ ...klon(g), vila_efter_s: 45 })) } : variant;
    const r = genomkor(q, OV);
    for (const v of r.vyer) ren(v, `${q.id} vila ${vila}`);
    ren(r.rader, `${q.id} vila ${vila} sammanfattning`);
    n++;
  }
  assert.equal(n, BIB.length * 4);
});
