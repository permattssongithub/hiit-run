/* S2 (D65): kuvertets fält ovningar och lopsplittar. En rad per övning i hela det planerade passet,
   nycklar {seg, rad, id, namn, mangd, enhet, max_enhet?, per_sida?, varv, klara, redskap?, antal?, kg?}.
   mangd: planerad mängd per varv – alla varv lika ⇒ tal, annars lista; öppen stege {start, okning}; null
   vid max och partner. varv: segmentets planerade varv, null för amrap. klara: uppmätt ur motorns logg
   (klar eller egen tid; hoppad, avbruten och cap räknas inte; amrap ur {varv, ovningar}; EMOM-lucka när
   tiden gick ut eller Klar ✓). Syntetiska pass, övningar ur pass/ovningar.json. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { klam, byggKuvert, ovningarFalt, lopsplittar, serialisera, MAX_BYTE } from '../js/resultat.js';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';
import { avsluta } from '../js/logg.js';
import { bygg, starta, hantera } from '../js/faser.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const OV = las('ovningar.json').ovningar;
const BIB = las('bibliotek.json').pass;
const T0 = Date.UTC(2027, 0, 11, 6);
const ID = '0b5c6d7e-8f90-4a1b-9c2d-3e4f5a6b7c8d';
const REF = { kalla: 'mina', id: 'egen-0a1b2c3d4e5f', namn: 'Syntetiskt' };

function kor(pass, handelser = [], val = { kon: 'herr' }) {
  const b = bygg(pass, val);
  let s = starta(b.faser, 0, b);
  for (const [typ, t] of handelser) s = hantera(s, { typ, t });
  return s;
}
const kuvert = s => byggKuvert({ s, ovningar: OV, pass: REF, korning_id: ID, appversion: 'syntetisk-s2',
  klamt: klam({ startMs: T0, slutMs: T0 + Math.ceil(s.total) * 1000, tickS: s.total, pausMs: 0 }) });
const rad = (s, seg, r) => ovningarFalt(s, OV).find(x => x.seg === seg && x.rad === r);
const seg = (typ, ovningar, extra = {}) => ({ id: 'p', namn: 'P', segment: [{ typ, ovningar, ...extra }] });

test('fälten ovningar och lopsplittar ligger sist i kuvertet, i den ordningen', () => {
  const k = kuvert(kor(seg('fortime', [{ id: 'burpees', mangd: 5, enhet: 'reps' }]), [['klar', 70]]));
  assert.deepStrictEqual(Object.keys(k).slice(-4), ['segment', 'pass', 'ovningar', 'lopsplittar']);
});

test('nyckelordningen i en rad med alla fält', () => {
  const p = seg('intervall', [{ id: 'hantelrodd-en-arm', mangd: 8, enhet: 'reps', kg: 30, antal: 2, per_sida: true, redskap: 'Kettlebell' }, { id: 'dead-hang', enhet: 'max', max_enhet: 's' }, { id: 'vila', mangd: 60, enhet: 's' }], { varv: 2 });
  const s = kor(p);
  assert.deepStrictEqual(Object.keys(rad(s, 0, 0)), ['seg', 'rad', 'id', 'namn', 'mangd', 'enhet', 'per_sida', 'varv', 'klara', 'redskap', 'antal', 'kg', 'set']);
  assert.deepStrictEqual(Object.keys(rad(s, 0, 1)), ['seg', 'rad', 'id', 'namn', 'mangd', 'enhet', 'max_enhet', 'varv', 'klara', 'redskap', 'set']);
});

test('mangd: tal, stege som lista, lika stege som tal, öppen stege, max och partner null', () => {
  const p = { id: 'p', namn: 'P', partner: true, segment: [
    { typ: 'fortime', varv: 3, ovningar: [{ id: 'burpees', mangd: [10, 8, 6], enhet: 'reps' }, { id: 'burpees', mangd: [5, 5, 5], enhet: 'reps' }, { id: 'lopning', mangd: 400, enhet: 'm' }, { id: 'dead-hang', enhet: 'max', max_enhet: 's' }, { id: 'burpees', enhet: 'partner' }] },
    { typ: 'amrap', tid_s: 60, ovningar: [{ id: 'wall-balls', mangd: { start: 10, okning: 2 }, enhet: 'reps' }, { id: 'burpees', mangd: 7, enhet: 'reps' }] },
  ] };
  const s = kor(p);
  assert.deepStrictEqual(rad(s, 0, 0).mangd, [10, 8, 6]);
  assert.strictEqual(rad(s, 0, 1).mangd, 5, 'alla varv lika ⇒ tal');
  assert.strictEqual(rad(s, 0, 2).mangd, 400);
  assert.strictEqual(rad(s, 0, 3).mangd, null);
  assert.strictEqual(rad(s, 0, 3).max_enhet, 's');
  assert.strictEqual(rad(s, 0, 4).mangd, null);
  assert.strictEqual(rad(s, 0, 4).enhet, 'partner');
  assert.deepStrictEqual(rad(s, 1, 0).mangd, { start: 10, okning: 2 });
  assert.strictEqual(rad(s, 1, 1).mangd, 7);
});

test('amrap med varv och lista: listan skickas som den står, lika lista som tal', () => {
  const p = { id: 'p', namn: 'P', segment: [{ typ: 'amrap', tid_s: 60, varv: 2, ovningar: [{ id: 'burpees', mangd: [10, 8], enhet: 'reps' }, { id: 'burpees', mangd: [4, 4], enhet: 'reps' }] }] };
  const s = kor(p);
  assert.deepStrictEqual(rad(s, 0, 0).mangd, [10, 8]);
  assert.strictEqual(rad(s, 0, 1).mangd, 4);
  assert.strictEqual(rad(s, 0, 0).varv, null);
});

test('varv: segmentets planerade varv, emom antal cykler, amrap null; vila-rader med', () => {
  const p = { id: 'p', namn: 'P', segment: [
    { typ: 'intervall', varv: 4, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'vila', mangd: 60, enhet: 's' }] },
    { typ: 'emom', varv: 3, intervall_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'kb-swings', mangd: 10, enhet: 'reps' }] },
    { typ: 'amrap', tid_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] },
    { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }], vila_efter_s: 30 },
  ] };
  const r = ovningarFalt(kor(p), OV);
  assert.deepStrictEqual(r.map(x => [x.seg, x.rad, x.id, x.varv]), [
    [0, 0, 'burpees', 4], [0, 1, 'vila', 4], [1, 0, 'burpees', 3], [1, 1, 'kb-swings', 3], [2, 0, 'burpees', null], [3, 0, 'burpees', 1],
  ], 'vila_efter_s ger ingen rad');
});

test('hela det planerade passet med klara 0 för det som inte nåddes', () => {
  const p = { id: 'p', namn: 'P', segment: [
    { typ: 'fortime', varv: 2, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'lopning', mangd: 200, enhet: 'm' }] },
    { typ: 'amrap', tid_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] },
  ] };
  const s = kor(p, [['klar', 10], ['avsluta', 20]]);
  assert.deepStrictEqual(ovningarFalt(s, OV).map(x => x.klara), [1, 0, 0]);
});

test('klara: klar och egen tid räknas; hoppad, avbruten och cap räknas inte', () => {
  const p = { id: 'p', namn: 'P', segment: [
    { typ: 'intervall', varv: 3, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'vila', mangd: 10, enhet: 's' }] },
  ] };
  // varv 1: Klar, vilan går ut; varv 2: hoppa, hoppa; varv 3: Klar – vilan sist är struken (S10c2), passet är slut
  const s = kor(p, [['klar', 5], ['tick', 15], ['hoppa', 16], ['hoppa', 17], ['klar', 20], ['avsluta', 22]]);
  assert.equal(rad(s, 0, 0).klara, 2);
  assert.equal(rad(s, 0, 1).klara, 1);
  const cap = { id: 'p', namn: 'P', segment: [{ typ: 'fortime', varv: 2, timecap_s: 30, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }] };
  assert.equal(rad(kor(cap, [['klar', 10], ['tick', 40]]), 0, 0).klara, 1, 'faserna som kapades räknas inte');
});

test('klara i amrap: varv för alla rader och +1 för raderna in i nästa varv; aldrig startad = 0', () => {
  const p = { id: 'p', namn: 'P', segment: [{ typ: 'amrap', tid_s: 300, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'kb-swings', mangd: 5, enhet: 'reps' }, { id: 'pull-ups', mangd: 5, enhet: 'reps' }] }] };
  const h = Array.from({ length: 8 }, (_, i) => ['klar', 10 + i]);
  const s = kor(p, [...h, ['tick', 300]]);
  assert.deepStrictEqual(ovningarFalt(s, OV).map(x => x.klara), [3, 3, 2]);
  assert.deepStrictEqual(ovningarFalt(kor(p), OV).map(x => x.klara), [0, 0, 0]);
});

test('klara i EMOM: luckan räknas när tiden gick ut eller med Klar ✓, inte hoppad eller avbruten utan Klar', () => {
  const p = { id: 'p', namn: 'P', segment: [{ typ: 'emom', varv: 4, intervall_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }] };
  // lucka 1 går ut utan Klar; lucka 2 Klar ✓ och går ut; lucka 3 hoppas utan Klar; lucka 4 Klar ✓ och avbryts
  assert.equal(rad(kor(p, [['tick', 60], ['klar', 70], ['tick', 120], ['hoppa', 130], ['klar', 140], ['avsluta', 150]]), 0, 0).klara, 3);
  assert.equal(rad(kor(p, [['tick', 60], ['hoppa', 70], ['avsluta', 80]]), 0, 0).klara, 1);
});

test('redskap: radens eget, annars övningens standard; id egen bara radens eget', () => {
  const p = seg('fortime', [
    { id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'hantelrodd-en-arm', mangd: 5, enhet: 'reps', redskap: 'Kettlebell' },
    { id: 'egen', namn: 'Syntetisk övning', mangd: 5, enhet: 'reps' }, { id: 'egen', namn: 'Syntetisk med redskap', mangd: 5, enhet: 'reps', redskap: 'Sandsäck' },
  ]);
  const r = ovningarFalt(kor(p), OV);
  assert.equal(r[0].redskap, 'Kroppsvikt');
  assert.equal(r[1].redskap, 'Kettlebell');
  assert.ok(!('redskap' in r[2]), 'egen utan eget redskap');
  assert.equal(r[3].redskap, 'Sandsäck');
  assert.equal(r[2].namn, 'Syntetisk övning');
});

test('namn: radens eget, annars övningens; okänt id ger id', () => {
  const p = seg('fortime', [{ id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'burpees', namn: 'Egna burpees', mangd: 5, enhet: 'reps' }, { id: 'okand-syntetisk', mangd: 5, enhet: 'reps' }]);
  assert.deepStrictEqual(ovningarFalt(kor(p), OV).map(x => x.namn), ['Burpees', 'Egna burpees', 'okand-syntetisk']);
});

test('antal och per_sida bara när de finns; kg efter könsval och utelämnat utan vikt', () => {
  const p = seg('fortime', [
    { id: 'farmers-carry', mangd: 40, enhet: 'm', kg: { herr: 32, dam: 24 }, antal: 2 },
    { id: 'kb-swings', mangd: 10, enhet: 'reps' },
    { id: 'kb-swings', mangd: 10, enhet: 'reps', kg: { herr: 24 } },
    { id: 'hantelrodd-en-arm', mangd: 8, enhet: 'reps', kg: 30, per_sida: true, antal: 1 },
  ]);
  const herr = ovningarFalt(kor(p, [], { kon: 'herr' }), OV), dam = ovningarFalt(kor(p, [], { kon: 'dam' }), OV);
  assert.equal(herr[0].kg, 32);
  assert.equal(dam[0].kg, 24);
  assert.equal(herr[0].antal, 2);
  assert.ok(!('per_sida' in herr[0]));
  for (const x of [herr[1], dam[2]]) { assert.ok(!('kg' in x) && !('antal' in x)); assert.equal(x.redskap, 'Kettlebell'); }
  assert.equal(herr[2].kg, 24);
  assert.strictEqual(herr[3].per_sida, true);
  assert.strictEqual(herr[3].antal, 1);
});

test('lopsplittar i kuvertet = loggpostens lopsplittar (bara löpfaser avslutade med Klar)', () => {
  const p = { id: 'p', namn: 'P', segment: [{ typ: 'fortime', varv: 4, ovningar: [{ id: 'lopning', mangd: 400, enhet: 'm' }] }] };
  const s = kor(p, [['klar', 100], ['hoppa', 150], ['klar', 260], ['avsluta', 300]]);
  const k = kuvert(s);
  assert.deepStrictEqual(k.lopsplittar, lopsplittar(s, OV));
  assert.deepStrictEqual(k.lopsplittar.map(x => x.varv), [0, 2], 'hoppad och avbruten löpning saknas');
  const cap = { id: 'p', namn: 'P', segment: [{ typ: 'fortime', varv: 2, timecap_s: 150, ovningar: [{ id: 'lopning', mangd: 400, enhet: 'm' }] }] };
  assert.deepStrictEqual(kuvert(kor(cap, [['klar', 100], ['tick', 200]])).lopsplittar.map(x => x.varv), [0], 'kapad löpning saknas');
});

test('alla förslag i biblioteket: kuvertet med ovningar passerar kontrollen och ryms; en rad per övningsrad', () => {
  for (const p of BIB) {
    const s = kor(p, [['tick', 30], ['klar', 31], ['avsluta', 90]]);
    const text = serialisera(kuvert(s));
    assert.equal(kontrolleraResultat(text), null, p.id);
    const k = JSON.parse(text);
    assert.equal(k.ovningar.length, p.segment.reduce((a, x) => a + x.ovningar.length, 0), p.id);
    assert.ok(new TextEncoder().encode(text).length <= MAX_BYTE, p.id);
    assert.ok(!text.includes('NaN') && !text.includes('"vikter"'), p.id);
  }
});

test('för stort kuvert: ovningar och lopsplittar tas bort med de andra okända fälten och kärnan passerar', () => {
  const p = seg('fortime', [{ id: 'burpees', namn: 'x'.repeat(300000), mangd: 5, enhet: 'reps' }]);
  const text = serialisera(kuvert(kor(p, [['klar', 70]])));
  const k = JSON.parse(text);
  assert.ok(!('ovningar' in k) && !('lopsplittar' in k) && !('pass' in k));
  assert.equal(kontrolleraResultat(text), null);
});

test('avsluta: strängen har ovningar och lopsplittar, byggs en gång (D27); loggposten får ovningar (S10e)', () => {
  const p = seg('fortime', [{ id: 'lopning', mangd: 400, enhet: 'm' }, { id: 'kb-swings', mangd: 10, enhet: 'reps', kg: 24 }]);
  const s = kor(p, [['klar', 100], ['klar', 140]]);
  const k0 = { s, pass: REF, startMs: T0, paus: { pausMs: 0, sedan: null } };
  const opt = { slutMs: T0 + 140000, tMs: 0, uuid: () => ID, appversion: 'syntetisk-s2', ovningar: OV };
  const a = avsluta(k0, opt), b = avsluta(a.kor, { ...opt, uuid: () => 'annat' });
  assert.equal(b.post.strang, a.post.strang);
  const k = JSON.parse(a.post.strang);
  assert.deepStrictEqual(k.ovningar, ovningarFalt(s, OV));
  assert.deepStrictEqual(k.lopsplittar, a.post.lopsplittar);
  assert.deepStrictEqual(Object.keys(a.post), ['korning_id', 'start', 'slut', 'pass', 'total_tid_s', 'paus_s', 'avslut', 'segment', 'ovningar', 'vikter', 'lopsplittar', 'tempo_s_per_km', 'strang', 'sandning']);   // S10e: ovningar (lokalt) före vikter
  assert.deepStrictEqual(a.post.vikter, [{ seg: 0, rad: 1, id: 'kb-swings', kg: 24, antal: 1 }]);
});
