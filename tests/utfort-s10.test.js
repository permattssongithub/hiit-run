/* S10d (D78): det utförda passet set för set – utfort(s, ovningar) → {rader, vila_tid_s, lopsplittar}.
   rader['seg/rad'] = {klara, set} för varje rad utom AMRAP som har minst en stängd fas; set {varv, mangd, kg?,
   tid_s, gjord} i varvordning; klara = antal set med gjord true. Seten:
   - tid_s = fasens verkliga tid utan paus, en decimal. Set som aldrig påbörjades finns inte.
   - gjord: Klar eller egen tid (EMOM: luckan gick ut eller Klar ✓); hoppad, avbruten och cap inte.
   - vilorad: mangd = tid_s (T5: Hoppa över ger gjord false).
   - nedräkning och max i s: mangd = den tid som kördes (Klar → räknas som gjord, D73).
   - annars: gjord ⇒ mangd = den ändrade eller planerade (max: ifylld eller null); inte gjord ⇒ null.
   - rättning (ratta, efter setet): mangd > 0 ⇒ gjord; 0 ⇒ null och inte gjord (T1); en ändring under passet
     på ett set som sedan inte blev gjort skickas inte.
   - kg = vikten som gällde (ändrad eller planerad) när den är > 0, annars ingen nyckel.
   vila_tid_s = vilan efter blocket och bytet efter uppvärmningen, per segment, när den påbörjats.
   lopsplittar ur seten: löpning (typ kondition) i m, gjord, utom EMOM. Exemplen i tests/fixtures/kuvert-v23-*.json
   återskapas i motorn; kuvertets rader och segment byggs här som S10e bygger dem (ovningarFalt/segmentFalt + utfort). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera, ratta } from '../js/faser.js';
import { ovningarFalt, segmentFalt } from '../js/resultat.js';
import { kontrolleraSet } from '../js/kontroll-set.js';
import { utfort } from '../js/utfort.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const OV = las('ovningar.json').ovningar;
const REDSKAP = Object.fromEntries(OV.map(o => [o.id, o.redskap]));
const fixtur = n => JSON.parse(readFileSync(new URL(`./fixtures/kuvert-v23-${n}.json`, import.meta.url), 'utf8'));
const P = (...segment) => ({ id: 'egen-t', namn: 'T', segment });

function start(pass, senast = {}) {
  const b = bygg(pass, { kon: 'herr' });
  assert.deepStrictEqual(b.fel, []);
  return starta(b.faser, 0, { ...b, senast, redskap: REDSKAP });
}
/* Händelser i ordning: [typ, t] eller [typ, t, {falt, steg}] för andra; funktioner körs på tillståndet. */
const kor = (s, ...h) => h.reduce((x, e) => (typeof e === 'function' ? e(x) : hantera(x, { typ: e[0], t: e[1], ...(e[2] ?? {}) })), s);
const andra = (t, falt, steg, n = 1) => Array.from({ length: n }, () => ['andra', t, { falt, steg }]);
const nr = (s, seg, rad, varv) => s.faser.find(f => f.seg === seg && f.rad === rad && f.varv === varv).nr;
const satt = (seg, rad, varv, falt, varde) => s => ({ ...s, faktiskt: { ...s.faktiskt, [nr(s, seg, rad, varv)]: { ...s.faktiskt[nr(s, seg, rad, varv)], [falt]: varde } } });
const ratt = (seg, rad, varv, falt, varde) => s => ratta(s, { nr: nr(s, seg, rad, varv), falt, varde });

/* Kuvertets delar som S10e bygger dem: raderna med klara ur seten och set sist, vila_tid_s sist i segmentet. */
function delar(s) {
  const u = utfort(s, OV);
  const ovningar = ovningarFalt(s, OV).map(r => {
    if (r.varv === null) return r;
    const x = u.rader[`${r.seg}/${r.rad}`] ?? { klara: 0, set: [] };
    return { ...r, klara: x.klara, set: x.set };
  });
  const segment = segmentFalt(s).map((g, i) => (i in u.vila_tid_s ? { ...g, vila_tid_s: u.vila_tid_s[i] } : g));
  return { segment, ovningar, lopsplittar: u.lopsplittar };
}
const likaFixtur = (s, namn) => {
  const f = fixtur(namn), d = delar(s);
  for (const k of ['segment', 'ovningar', 'lopsplittar']) assert.equal(JSON.stringify(d[k]), JSON.stringify(f[k]), `${namn}: ${k}`);
  assert.equal(kontrolleraSet(JSON.stringify({ ...f, ...d })), null, namn);
};

const STYRKA = P(
  { typ: 'intervall', varv: 4, resultat: 'ingen', ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5 }, { id: 'vila', mangd: 150, enhet: 's' }] },
  { typ: 'intervall', varv: 3, resultat: 'ingen', ovningar: [{ id: 'hantelrodd-en-arm', mangd: 8, enhet: 'reps', kg: 30, per_sida: true }] },
  { typ: 'intervall', varv: 3, resultat: 'ingen', ovningar: [{ id: 'pull-ups', mangd: [6, 5, 4], enhet: 'reps' }] },
  { typ: 'intervall', varv: 3, resultat: 'ingen', ovningar: [{ id: 'egen', namn: 'Syntetisk stångövning', mangd: 5, enhet: 'reps', redskap: 'Skivstång' }] },
);

test('exempel 1 (ändrad vikt): ändringar under passet, vilan sänkt under den tid som gått, rättning, kg på kroppsvikt', () => {
  const s = kor(start(STYRKA, { egen: { kg: 40 } }),
    ['klar', 31.2], ['tick', 181.2], ['klar', 209.2], ratt(0, 0, 1, 'mangd', 4), ['tick', 359.2],
    ...andra(359.2, 'kg', -1), ['klar', 389.6],
    ...andra(400, 'vila', -1, 2), ['tick', 509.6],
    ['klar', 539.5], ...andra(634.1, 'vila', -1, 2),
    ['klar', 686.2], ...andra(686.2, 'kg', 1, 2), ['klar', 736.9], ...andra(736.9, 'mangd', -1), ['klar', 786.2],
    satt(2, 0, 1, 'kg', 5), satt(2, 0, 2, 'kg', 5), ['klar', 806.7], ['klar', 829], ['klar', 850.8],
    ...andra(850.8, 'kg', 1), ['klar', 876.8], ['klar', 904.2], ...andra(904.2, 'kg', 1), ['klar', 933]);
  assert.equal(s.klart, true);
  likaFixtur(s, 'andrad-vikt');
});

const AVBRUTET = P(
  { typ: 'intervall', varv: 3, resultat: 'ingen', ovningar: [{ id: 'pull-ups', mangd: 5, enhet: 'reps' }] },
  { typ: 'intervall', varv: 2, resultat: 'ingen', ovningar: [{ id: 'egen', namn: 'Syntetisk sidohållning', mangd: 30, enhet: 's', per_sida: true, redskap: 'Kroppsvikt' }] },
  { typ: 'intervall', varv: 2, resultat: 'ingen', ovningar: [{ id: 'dead-hang', enhet: 'max', max_enhet: 's' }] },
  { typ: 'intervall', varv: 2, resultat: 'ingen', ovningar: [{ id: 'push-ups', enhet: 'max', max_enhet: 'reps' }] },
  { typ: 'intervall', resultat: 'ingen', ovningar: [{ id: 'skierg', mangd: 900, enhet: 's' }] },
  { typ: 'intervall', resultat: 'ingen', ovningar: [{ id: 'rodd', mangd: 600, enhet: 's' }] },
  { typ: 'intervall', resultat: 'ingen', ovningar: [{ id: 'lopning', mangd: 1000, enhet: 'm' }] },
);

test('exempel 2 (rättat och avbrutet): rättning till 0, Klar → på nedräkning, max, paus, avbruten, aldrig påbörjad', () => {
  const s = kor(start(AVBRUTET),
    ['klar', 18.2], ['klar', 36.1], ['klar', 39.2], ratt(0, 0, 1, 'mangd', 4), ratt(0, 0, 2, 'mangd', 0),
    ['tick', 69.2], ['klar', 91.7], ['klar', 140.3], ['klar', 181.5], ['klar', 217.2], ratt(3, 0, 0, 'mangd', 24), ['klar', 248.6],
    ['klar', 968.6], ['tick', 1000], ['paus', 1000], ['fortsatt', 1015], ['avsluta', 1196]);
  assert.equal(s.klart, true);
  likaFixtur(s, 'rattat-avbruten');
});

const EMOM = P(
  { typ: 'emom', intervall_s: 60, varv: 3, resultat: 'ingen', vila_efter_s: 120, ovningar: [{ id: 'kb-swings', mangd: 15, enhet: 'reps', kg: 24 }, { id: 'vila', mangd: 60, enhet: 's' }] },
  { typ: 'fortime', varv: 3, ovningar: [{ id: 'lopning', mangd: 400, enhet: 'm' }, { id: 'burpees', mangd: [10, 8, 6], enhet: 'reps' }] },
  { typ: 'amrap', tid_s: 480, resultat: 'varv', ovningar: [{ id: 'air-squats', mangd: 15, enhet: 'reps' }, { id: 'kb-swings', mangd: 10, enhet: 'reps', kg: 16 }] },
);

test('exempel 3 (EMOM och AMRAP): ändring i en lucka, vila efter blocket hoppad, rättad löpsträcka, AMRAP utan set', () => {
  const s = kor(start(EMOM),
    ['tick', 240], ...andra(240, 'mangd', -1, 3), ...andra(240, 'kg', -1, 4), ['tick', 450.4], ['hoppa', 450.4],
    ['klar', 548.8], ['klar', 590.1], ['klar', 666], ratt(1, 0, 1, 'mangd', 300), ['klar', 699.6], ['klar', 800.8], ['klar', 826],
    ...Array.from({ length: 7 }, (_, i) => ['klar', 830 + i]), ['tick', 1306]);
  assert.equal(s.klart, true);
  likaFixtur(s, 'emom-amrap');
});

const u = (pass, ...h) => utfort(kor(start(pass), ...h), OV);
const REPS = (varv = 2) => P({ typ: 'intervall', varv, ovningar: [{ id: 'kb-swings', mangd: 10, enhet: 'reps' }] }, { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] });

test('reps: Klar ger planen; ändring under passet gäller setet; avbrutet set har ingen mängd, inte heller en ändrad', () => {
  const r = u(REPS(), ['klar', 10], ...andra(11, 'mangd', 1, 2), ['avsluta', 20]).rader;
  assert.deepStrictEqual(r['0/0'], { klara: 1, set: [{ varv: 0, mangd: 10, tid_s: 10, gjord: true }, { varv: 1, mangd: null, tid_s: 10, gjord: false }] });
  const k = u(REPS(), ...andra(1, 'mangd', -1), ['klar', 10]).rader['0/0'].set[0];
  assert.deepStrictEqual(k, { varv: 0, mangd: 9, tid_s: 10, gjord: true });
  assert.equal(u(REPS(), ['klar', 10]).rader['1/0'], undefined, 'aldrig påbörjad: ingen rad');
});

test('rättning: ifyllt efter avbrott gör setet gjort; 0 ger null och inte gjord (T1); kg rättas utan att gjord ändras', () => {
  const s = kor(start(REPS()), ['klar', 10], ['avsluta', 14]);
  const fyll = utfort(ratta(s, { nr: 1, falt: 'mangd', varde: 6 }), OV).rader['0/0'];
  assert.deepStrictEqual(fyll, { klara: 2, set: [{ varv: 0, mangd: 10, tid_s: 10, gjord: true }, { varv: 1, mangd: 6, tid_s: 4, gjord: true }] });
  const noll = utfort(ratta(s, { nr: 0, falt: 'mangd', varde: 0 }), OV).rader['0/0'];
  assert.deepStrictEqual(noll.set[0], { varv: 0, mangd: null, tid_s: 10, gjord: false });
  assert.equal(noll.klara, 0);
  const kg = utfort(ratta(s, { nr: 1, falt: 'kg', varde: 10 }), OV).rader['0/0'].set[1];
  assert.deepStrictEqual(kg, { varv: 1, mangd: null, kg: 10, tid_s: 4, gjord: false });
  const tillbaka = ratta(ratta(s, { nr: 0, falt: 'mangd', varde: 0 }), { nr: 0, falt: 'mangd', varde: 10 });
  assert.deepStrictEqual(utfort(tillbaka, OV).rader['0/0'].set[0], { varv: 0, mangd: 10, tid_s: 10, gjord: true });
  assert.deepStrictEqual(tillbaka.rattade, [0]);
  const tom = utfort(ratta(s, { nr: 0, falt: 'mangd', varde: null }), OV).rader['0/0'].set[0];
  assert.deepStrictEqual(tom, { varv: 0, mangd: null, tid_s: 10, gjord: false }, 'borttagen mängd på reps: inte gjord (E5)');
});

test('nedräkning: egen tid och Klar → är gjorda med den tid som kördes; hoppad, cap och avbruten mäts men är inte gjorda; 0 s blir null', () => {
  const p = P({ typ: 'intervall', varv: 4, ovningar: [{ id: 'skierg', mangd: 60, enhet: 's' }] }, { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] });
  const r = u(p, ['tick', 60], ['klar', 100], ['hoppa', 120.04], ['hoppa', 120.04], ['avsluta', 130]).rader['0/0'];
  assert.deepStrictEqual(r.set, [
    { varv: 0, mangd: 60, tid_s: 60, gjord: true }, { varv: 1, mangd: 40, tid_s: 40, gjord: true },
    { varv: 2, mangd: 20, tid_s: 20, gjord: false }, { varv: 3, mangd: null, tid_s: 0, gjord: false }]);
  assert.equal(r.klara, 2);
  const rattad = kor(start(p), ['tick', 60], ['klar', 100], ['hoppa', 120.04], ratt(0, 0, 2, 'mangd', 50));
  assert.deepStrictEqual(utfort(rattad, OV).rader['0/0'].set[2], { varv: 2, mangd: 50, tid_s: 20, gjord: true }, 'rättad tid gäller före den uppmätta');
  const cap = { ...P({ typ: 'intervall', ovningar: [{ id: 'skierg', mangd: 60, enhet: 's' }] }, { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }), timecap_s: 45 };
  assert.deepStrictEqual(u(cap, ['tick', 99]).rader['0/0'].set, [{ varv: 0, mangd: 45, tid_s: 45, gjord: false }]);
});

test('max: i s den tid som kördes; i reps ifyllt eller null med Klar; avbrutet max utan mängd', () => {
  const p = P({ typ: 'intervall', varv: 2, ovningar: [{ id: 'dead-hang', enhet: 'max', max_enhet: 's' }, { id: 'push-ups', enhet: 'max', max_enhet: 'reps' }] });
  const r = u(p, ['klar', 30.25], ['klar', 50], ratt(0, 1, 0, 'mangd', 10), ['klar', 70], ['avsluta', 80]).rader;
  assert.deepStrictEqual(r['0/0'].set, [{ varv: 0, mangd: 30.3, tid_s: 30.3, gjord: true }, { varv: 1, mangd: 20, tid_s: 20, gjord: true }]);
  assert.deepStrictEqual(r['0/1'].set, [{ varv: 0, mangd: 10, tid_s: 19.8, gjord: true }, { varv: 1, mangd: null, tid_s: 10, gjord: false }]);
});

test('vilorad: mangd = tid_s; Hoppa över inte gjord (T5); ändrad vila; ingen kg', () => {
  const p = P({ typ: 'intervall', varv: 3, ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: 60 }, { id: 'vila', mangd: 90, enhet: 's' }] });
  const r = u(p, ['klar', 10], ['tick', 100], ['klar', 110], ['hoppa', 140], ['klar', 150], ...andra(160, 'vila', 1), ['tick', 255]).rader;
  assert.deepStrictEqual(r['0/1'], { klara: 1, set: [{ varv: 0, mangd: 90, tid_s: 90, gjord: true }, { varv: 1, mangd: 30, tid_s: 30, gjord: false }] });
  const q = P({ typ: 'intervall', varv: 2, ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: 60 }, { id: 'vila', mangd: 90, enhet: 's' }] }, { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] });
  const v = u(q, ['klar', 10], ...andra(20, 'vila', 1), ['tick', 115]).rader['0/1'].set;
  assert.deepStrictEqual(v, [{ varv: 0, mangd: 105, tid_s: 105, gjord: true }]);
  const noll = u(q, ['klar', 10], ['hoppa', 10]).rader['0/1'].set;
  assert.deepStrictEqual(noll, [{ varv: 0, mangd: 0, tid_s: 0, gjord: false }], 'vilan hoppad direkt: mangd = tid_s även vid 0 (E11)');
});

test('EMOM: luckan som går ut eller får Klar ✓ är gjord med planen; hoppad utan Klar ✓ utan mängd; max ifylld', () => {
  const p = P({ typ: 'emom', intervall_s: 60, varv: 2, ovningar: [{ id: 'kb-swings', mangd: 15, enhet: 'reps', kg: 24 }, { id: 'rodd', enhet: 'max', max_enhet: 'kcal' }] });
  const r = u(p, ['tick', 120], ratt(0, 1, 0, 'mangd', 12), ['klar', 130], ['hoppa', 140], ['avsluta', 155]).rader;
  assert.deepStrictEqual(r['0/0'].set, [{ varv: 0, mangd: 15, kg: 24, tid_s: 60, gjord: true }, { varv: 1, mangd: 15, kg: 24, tid_s: 20, gjord: true }]);
  assert.deepStrictEqual(r['0/1'].set, [{ varv: 0, mangd: 12, tid_s: 60, gjord: true }, { varv: 1, mangd: null, tid_s: 15, gjord: false }]);
  const utan = u(p, ['tick', 60], ['hoppa', 70], ['avsluta', 75]).rader['0/1'].set;
  assert.deepStrictEqual(utan, [{ varv: 0, mangd: null, tid_s: 10, gjord: false }], 'hoppad lucka utan Klar ✓');
});

test('kg: planen eller den ändrade när den är > 0; borttagen vikt ger ingen nyckel; senast ger första vikten', () => {
  const p = P({ typ: 'intervall', varv: 3, ovningar: [{ id: 'kb-swings', mangd: 10, enhet: 'reps', kg: 2 }] });
  const r = u(p, ['klar', 10], ...andra(11, 'kg', -1, 2), ['klar', 20], ...andra(21, 'kg', 1), ['klar', 30]).rader['0/0'].set;
  assert.deepStrictEqual(r.map(x => x.kg), [2, undefined, 5]);
  assert.ok(!('kg' in r[1]));
  const b = { typ: 'intervall', varv: 2, ovningar: [{ id: 'goblet-squat', mangd: 10, enhet: 'reps' }] };
  const s = kor(start(P(b), { 'goblet-squat': { kg: 16 } }), ...andra(1, 'kg', 1), ['klar', 10], ['klar', 20]);
  assert.deepStrictEqual(utfort(s, OV).rader['0/0'].set.map(x => x.kg), [16, 16]);
});

test('vila_tid_s: vilan efter blocket och bytet efter uppvärmningen när de påbörjats, en decimal, paus räknas inte', () => {
  const p = P({ typ: 'fortime', vila_efter_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }, { typ: 'fortime', vila_efter_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }, { typ: 'fortime', ovningar: [{ id: 'kb-swings', mangd: 5, enhet: 'reps' }] });
  assert.deepStrictEqual(u(p, ['klar', 10], ['tick', 40.04], ['avsluta', 40.04]).vila_tid_s, { 0: 30 });
  assert.deepStrictEqual(u(p, ['klar', 10], ['tick', 70], ['klar', 80], ['hoppa', 95.26]).vila_tid_s, { 0: 60, 1: 15.3 });
  assert.deepStrictEqual(u(p, ['klar', 10]).vila_tid_s, {});
  const uppv = P({ typ: 'intervall', ovningar: [{ id: 'uppvarmning', mangd: 300, enhet: 's' }] }, { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] });
  const x = u(uppv, ['tick', 320], ['paus', 320], ['fortsatt', 400], ['klar', 412.5], ['klar', 420]);
  assert.deepStrictEqual(x.vila_tid_s, { 0: 32.5 });
  assert.deepStrictEqual(Object.keys(x.rader), ['0/0', '1/0'], 'bytet har ingen rad');
});

test('lopsplittar ur seten: gjorda löpset i m med rättad sträcka; inte EMOM, inte ogjorda, inte andra övningar', () => {
  const p = P({ typ: 'fortime', varv: 3, ovningar: [{ id: 'lopning', mangd: 400, enhet: 'm' }, { id: 'rodd', mangd: 500, enhet: 'm' }] },
    { typ: 'emom', intervall_s: 120, ovningar: [{ id: 'lopning', mangd: 200, enhet: 'm' }] });
  const s = kor(start(p), ['klar', 100], ['klar', 200], ['klar', 290], ratt(0, 0, 1, 'mangd', 350), ['klar', 390], ['avsluta', 450]);
  assert.deepStrictEqual(utfort(s, OV).lopsplittar, [{ seg: 0, varv: 0, rad: 0, m: 400, tid_s: 100 }, { seg: 0, varv: 1, rad: 0, m: 350, tid_s: 90 }]);
  const e = kor(start(p), ...Array.from({ length: 6 }, (_, i) => ['klar', 10 * (i + 1)]), ['tick', 180]);
  assert.deepStrictEqual(utfort(e, OV).lopsplittar.map(l => l.seg), [0, 0, 0], 'EMOM-luckan ger ingen splitt');
  const ovrigt = P({ typ: 'intervall', ovningar: [{ id: 'lopning', mangd: 60, enhet: 's' }, { id: 'lopning', mangd: 400, enhet: 'm' }] }, { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] });
  assert.deepStrictEqual(u(ovrigt, ['tick', 60], ['klar', 60]).lopsplittar, [], 'löpning på tid och ett set på 0 s ger ingen splitt');
});

test('AMRAP och vila efter blocket ger inga rader; ett pass som inte startat ger inget', () => {
  const p = P({ typ: 'amrap', tid_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }, { typ: 'fortime', vila_efter_s: 30, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }, { typ: 'fortime', ovningar: [{ id: 'kb-swings', mangd: 5, enhet: 'reps' }] });
  assert.deepStrictEqual(Object.keys(u(p, ['tick', 60], ['klar', 70], ['tick', 100], ['klar', 110]).rader), ['1/0', '2/0']);
  assert.deepStrictEqual(u(p), { rader: {}, vila_tid_s: {}, lopsplittar: [] });
});
