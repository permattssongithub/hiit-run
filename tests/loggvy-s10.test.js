/* S10i (D78; prompten för S10, F "Loggen"): den utfällda posten visar varje övning set för set ur postens lokala fält
   ovningar (samma rader som kuvertets, D75), t.ex. "Bänkpress: 5 × 77,5 · 4 × 77,5 · 5 × 75 · 5 × 75 kg"; hoppade set
   syns som "ej gjort" (D80, som i slutvyn; förut "hoppat"). Raderna står efter segmentraderna och de slumpade blocken och före Tempo; vikterna står redan i
   seten, så raden Vikter faller bort. Vila och AMRAP (inga set) visas inte. Äldre poster (utan set) visas som i dag. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loggRader, loggHtml } from '../js/loggvy.js';
import { bygg, starta, hantera } from '../js/faser.js';
import { utkastVidSlut, sparaUtkast } from '../js/logg.js';
import { OV } from './hjalp/v23.js';
import { readFileSync } from 'node:fs';

const NU = new Date(2027, 2, 1, 12);
const fixtur = n => JSON.parse(readFileSync(new URL(`./fixtures/kuvert-v23-${n}.json`, import.meta.url), 'utf8'));
const post = (extra = {}) => ({
  korning_id: 'k1', start: '2027-03-01T06:00:00.000Z', total_tid_s: 1800, avslut: 'klar', pass: { kalla: 'mina', id: 'p', namn: 'P' },
  segment: [{ seg: 0, typ: 'intervall', resultat: 'ingen' }], vikter: [{ seg: 0, rad: 0, id: 'bankpress', kg: 77.5 }], tempo_s_per_km: null, ...extra,
});
const fran = n => { const k = fixtur(n); return post({ segment: k.segment, ovningar: k.ovningar }); };

test('set för set med kg sist; blandade set med och utan vikt; egen övning med sitt namn; vilan visas inte', () => {
  const [r] = loggRader([fran('andrad-vikt')], NU, OV);
  assert.deepStrictEqual(r.set, [
    'Bänkpress: 5 × 77,5 · 4 × 77,5 · 5 × 75 · 5 × 75 kg',
    'Hantelrodd en arm: 8 × 30 · 8 × 32 · 7 × 32 kg',
    'Pull-ups: 6 · 5 × 5 · 4 × 5 kg',
    'Syntetisk stångövning: 5 × 40 · 5 × 40 · 5 × 42,5 kg',
  ]);
  assert.deepStrictEqual(r.vikter, [], 'vikterna står i seten');
});

test('hoppade set, tid i s och m:ss, max, rader utan set visas inte', () => {
  const [r] = loggRader([fran('rattat-avbruten')], NU, OV);
  assert.deepStrictEqual(r.set, [
    'Pull-ups: 5 · 4 · ej gjort',
    'Syntetisk sidohållning: 30 s · 22,5 s',
    'Dead hang: 48,6 s · 41,2 s',
    'Armhävningar: 24 · max',
    'SkiErg: 12:00',
    'Rodd: ej gjort',
  ]);
});

test('meter med tiden, EMOM med vikt, AMRAP utan set visas inte', () => {
  const [r] = loggRader([fran('emom-amrap')], NU, OV);
  assert.deepStrictEqual(r.set, [
    'Kettlebell swings: 15 × 24 · 15 × 24 · 12 × 20 kg',
    'Löpning: 400 m (1:38) · 300 m (1:16) · 400 m (1:41)',
    'Burpees: 10 · 8 · 6',
  ]);
  assert.equal(r.segment.length, 2, 'segmentraderna som förut (for time och AMRAP)');
});

test('kcal, partner, vikt på annat än reps, kg före ett hoppat sista set; per sida och antal ändrar inte raden', () => {
  const rad = (namn, enhet, set, extra = {}) => ({ seg: 0, rad: 0, id: 'x', namn, mangd: 1, enhet, varv: set.length, klara: 0, ...extra, set });
  const s = (mangd, kg, gjord = true, tid_s = 60) => ({ varv: 0, mangd, ...(kg !== undefined ? { kg } : {}), tid_s, gjord });
  const [r] = loggRader([post({ ovningar: [
    rad('Rodd', 'kcal', [s(15), s(12.5)]),
    rad('Wall balls', 'partner', [{ varv: 0, mangd: null, tid_s: 80, gjord: true }]),
    rad('Farmers carry', 'm', [s(100, 24, true, 50)]),
    rad('Marklyft', 'reps', [s(5, 100), s(5, 100, false)]),
    rad('Utfall', 'reps', [s(10, 12)], { per_sida: true, antal: 2 }),
    rad('Curl', 'reps', [s(8, 11.25)]),
  ] })], NU);
  assert.deepStrictEqual(r.set, [
    'Rodd: 15 kcal · 12,5 kcal',
    'Wall balls: partner',
    'Farmers carry: 100 m (0:50) med 24 kg',
    'Marklyft: 5 × 100 kg · ej gjort',
    'Utfall: 10 × 12 kg',
    'Curl: 8 × 11,25 kg',
  ]);
});

test('loggHtml: setraderna efter segmenten och de slumpade blocken, före Tempo; ingen rad Vikter; escapad', () => {
  const p = post({
    segment: [{ seg: 0, typ: 'fortime', resultat: 'tid', tid_s: 754 }], tempo_s_per_km: 300,
    slumpade: [{ namn: 'Block 1', ovningar: [{ id: 'a', namn: 'A', mangd: 5 }] }],
    ovningar: [{ seg: 0, rad: 0, id: 'x', namn: '<X & Y>', mangd: 5, enhet: 'reps', varv: 1, klara: 1, set: [{ varv: 0, mangd: 5, tid_s: 30, gjord: true }] }],
  });
  const h = loggHtml(loggRader([p], NU, OV));
  assert.ok(h.endsWith('<div class="ex">For time 12:34</div><div class="ex">Block 1: 5 × A</div><div class="ex">&lt;X &amp; Y&gt;: 5</div>'
    + '<div class="ex">Tempo: 5:00 min/km</div></details>'), h);
  assert.ok(!h.includes('Vikter'));
});

test('äldre poster som i dag: utan ovningar, eller med rader utan set, inget fält set och raden Vikter kvar', () => {
  for (const p of [post(), post({ ovningar: [{ seg: 0, rad: 0, id: 'bankpress', namn: 'Bänkpress', mangd: 5, enhet: 'reps', varv: null, klara: 3 }] }), post({ ovningar: null })]) {
    const [r] = loggRader([p], NU, OV);
    assert.ok(!Object.hasOwn(r, 'set'), JSON.stringify(r));
    assert.deepStrictEqual(r.vikter, ['Bänkpress 77,5 kg']);
    assert.ok(loggHtml([r]).endsWith('<div class="ex">Vikter: Bänkpress 77,5 kg</div></details>'));
  }
});

test('en post ur passmotorn: ett hoppat set syns som ej gjort (samma uppgifter som kuvertet)', () => {
  const pass = { id: 'egen-l', namn: 'L', segment: [{ typ: 'intervall', varv: 3, ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5 }] }] };
  const b = bygg(pass, { kon: 'herr' });
  let s = starta(b.faser, 0, b);
  for (const [typ, t] of [['klar', 40], ['hoppa', 50], ['klar', 90]]) s = hantera(s, { typ, t });
  const kor = { s, pass: { kalla: 'mina', id: 'egen-l', namn: 'L' }, startMs: Date.UTC(2027, 2, 1, 6), paus: { pausMs: 0, sedan: null } };
  const u = utkastVidSlut(kor, { slutMs: Date.UTC(2027, 2, 1, 6) + 90000, tMs: 0, uuid: () => 'k-l', appversion: 'syntetisk-v23' });
  const { post: p } = sparaUtkast(u.kor, { ovningar: OV });
  assert.ok(p, 'posten byggd');
  assert.deepStrictEqual(loggRader([p], NU, OV)[0].set, ['Bänkpress: 5 × 77,5 · ej gjort · 5 × 77,5 kg']);
});
