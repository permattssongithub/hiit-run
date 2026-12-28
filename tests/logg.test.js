/* K6 F: js/logg.js – loggposten, felstart (D16), idempotent avslut (D27), ogiltigt kuvert (D28)
   och tempoförslag. Syntetiska pass och tider (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avsluta, vikter, tempoForslag, arFelstart } from '../js/logg.js';
import { serialisera } from '../js/resultat.js';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';
import { bygg, starta, hantera } from '../js/faser.js';

const OV = [{ id: 'lopning', typ: 'kondition' }, { id: 'kettlebell-swing', typ: 'styrka' }];
const T0 = Date.UTC(2027, 4, 2, 4, 30);
const PASS = { id: 'syn-1', namn: 'Syntetiskt', segment: [{ typ: 'intervall', varv: 2, ovningar: [
  { id: 'lopning', mangd: 400, enhet: 'm' },
  { id: 'kettlebell-swing', mangd: 15, enhet: 'reps', kg: { herr: 24, dam: 16 } },
] }] };
const ALLT = [['klar', 120], ['klar', 170], ['klar', 290], ['klar', 340]];

function korning(handelser, val = {}, pass = PASS) {
  const b = bygg(pass, val);
  let s = starta(b.faser, 0, b);
  for (const [typ, t] of handelser) s = hantera(s, { typ, t });
  return { s, pass: { kalla: 'bib', id: pass.id, namn: pass.namn }, startMs: T0, paus: { pausMs: 0, sedan: null } };
}
function uuidRaknare() {
  const f = () => { f.n++; return `0b5c6d7e-8f90-4a1b-9c2d-${String(f.n).padStart(12, '0')}`; };
  f.n = 0;
  return f;
}
const opt = (o = {}) => ({ slutMs: T0 + 400000, uuid: uuidRaknare(), appversion: 'hiitrun-v11', ovningar: OV, ...o });

test('loggposten: fälten, kuvertets värden och sandning vantar', () => {
  const { post } = avsluta(korning(ALLT), opt());
  assert.deepStrictEqual(Object.keys(post), ['korning_id', 'start', 'slut', 'pass', 'total_tid_s', 'paus_s', 'avslut', 'segment', 'ovningar', 'vikter', 'lopsplittar', 'tempo_s_per_km', 'strang', 'sandning']);   // S10e: ovningar (lokalt) före vikter
  assert.equal(post.korning_id, '0b5c6d7e-8f90-4a1b-9c2d-000000000001');
  assert.equal(post.start, '2027-05-02T04:30:00.000Z');
  assert.equal(post.slut, '2027-05-02T04:36:40.000Z');
  assert.deepStrictEqual(post.pass, { kalla: 'bib', id: 'syn-1', namn: 'Syntetiskt' });
  assert.deepStrictEqual([post.total_tid_s, post.paus_s, post.avslut, post.tempo_s_per_km], [340, 0, 'klar', 300]);
  assert.deepStrictEqual(post.segment, [{ typ: 'intervall', resultat: 'ingen' }]);
  assert.deepStrictEqual(post.sandning, { lage: 'vantar' });
});

test('loggposten: vikter efter könsval, en rad per övningsrad', () => {
  const { post } = avsluta(korning(ALLT, { kon: 'dam' }), opt());
  assert.deepStrictEqual(post.vikter, [{ seg: 0, rad: 1, id: 'kettlebell-swing', kg: 16, antal: 1 }]);
  assert.deepStrictEqual(vikter(avsluta(korning(ALLT), opt()).post.ovningar), [{ seg: 0, rad: 1, id: 'kettlebell-swing', kg: 24, antal: 1 }]);   // S10e: ur raderna (förut vikter(s))
});

test('loggposten: löpsplittar per varv', () => {
  const { post } = avsluta(korning(ALLT), opt());
  assert.deepStrictEqual(post.lopsplittar, [{ seg: 0, varv: 0, rad: 0, m: 400, tid_s: 120 }, { seg: 0, varv: 1, rad: 0, m: 400, tid_s: 120 }]);
});

test('felstart (D16): aktiv tid under 60 s ger ingen post och inget korning_id', () => {
  const u = uuidRaknare();
  const k = korning([['klar', 30], ['avsluta', 59.9]]);
  k.paus = { pausMs: 300000, sedan: null };
  const r = avsluta(k, opt({ uuid: u }));
  assert.equal(r.post, null);
  assert.equal(u.n, 0);
  assert.equal(arFelstart(59), true);
  assert.equal(r.kor.avslut.felstart, true);
});

test('exakt 60 s aktiv tid loggas', () => {
  const r = avsluta(korning([['klar', 50], ['avsluta', 60]]), opt());
  assert.equal(arFelstart(60), false);
  assert.equal(r.post.total_tid_s, 60);
});

test('avbruten med minst 60 s loggas med avslut avbruten och klämd paus', () => {
  const k = korning([['klar', 120], ['avsluta', 150]]);
  k.paus = { pausMs: 20000, sedan: 160000 };
  const r = avsluta(k, opt({ slutMs: T0 + 200000, tMs: 190000 }));
  assert.equal(r.post.avslut, 'avbruten');
  assert.deepStrictEqual([r.post.total_tid_s, r.post.paus_s], [150, 50]);
  assert.equal(kontrolleraResultat(r.post.strang), null);
});

test('idempotent (D27): andra anropet ger samma post, inget nytt korning_id och ingen ny post', () => {
  const u = uuidRaknare();
  const forsta = avsluta(korning(ALLT), opt({ uuid: u }));
  const andra = avsluta(forsta.kor, opt({ uuid: u, slutMs: T0 + 999000 }));
  assert.equal(u.n, 1);
  assert.equal(forsta.ny, true);
  assert.equal(andra.ny, false);
  assert.equal(andra.post, forsta.post);
  assert.equal(andra.kor, forsta.kor);
  const fel = avsluta(korning([['avsluta', 10]]), opt({ uuid: u }));
  assert.deepStrictEqual(avsluta(fel.kor, opt({ uuid: u })).post, null);
  assert.equal(u.n, 1);
});

test('ogiltigt kuvert (D28): posten sparas med sandning ogiltig och felkoden', () => {
  const { post } = avsluta(korning(ALLT), opt({ appversion: 'ogiltig version' }));
  assert.deepStrictEqual(post.sandning, { lage: 'ogiltig', fel: 'falt:appversion' });
  assert.equal(avsluta(korning(ALLT), opt({ uuid: () => 'inte-ett-uuid' })).post.sandning.fel, 'falt:korning_id');
});

test('strängen i posten är serialisera(kuvert) och passerar kontrollen', () => {
  const { post } = avsluta(korning(ALLT), opt());
  const k = JSON.parse(post.strang);
  assert.equal(post.strang, serialisera(k));
  assert.equal(k.korning_id, post.korning_id);
  assert.equal(kontrolleraResultat(post.strang), null);
});

test('tempoförslag i min/km', () => {
  assert.equal(tempoForslag({ lopning: 318.4 }, 'lopning', 'minkm'), '5:18');
  assert.equal(tempoForslag({ lopning: 318.4 }, 'rodd', 'minkm'), '');
  assert.equal(tempoForslag(null, 'lopning', 'minkm'), '');
});

test('tempoförslag i km/h', () => {
  assert.equal(tempoForslag({ lopning: 300 }, 'lopning', 'kmh'), '12,0');
  assert.equal(tempoForslag({ lopning: 0 }, 'lopning', 'kmh'), '');
});
