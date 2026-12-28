/* S2 (D65): syntetiska exempelkuvert som fixturer – avslut klar och avbruten (S2) och EMOM + amrap (S5b,
   godkänt av mottagaren; fixturen ändras aldrig). Strängen som avsluta bygger ska vara byte-lik fixturen
   och passera kontrollen. Passen och körningarna i tests/hjalp/s2.js. S10e (D78 tillägg 7): strängen har nu
   set på raderna och kan ha vila_tid_s på segmenten; den jämförs med dem borttagna, och seten kontrolleras
   med kontrolleraSet. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { korning } from './hjalp/s2.js';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';
import { kontrolleraSet } from '../js/kontroll-set.js';

const REDSKAP = JSON.parse(readFileSync(new URL('../pass/schema.json', import.meta.url), 'utf8')).$defs.redskap.enum;
const fixtur = n => readFileSync(new URL(`./fixtures/kuvert-s2-${n}.json`, import.meta.url), 'utf8');
const utanV23 = text => {
  const k = JSON.parse(text);
  for (const r of k.ovningar ?? []) delete r.set;
  for (const g of k.segment ?? []) delete g.vila_tid_s;
  return JSON.stringify(k);
};

for (const [n, avslut] of [['klar', 'klar'], ['avbruten', 'avbruten'], ['emom-amrap', 'klar']]) {
  test(`exempelkuvertet ${n}: byte-likt fixturen, passerar kontrollen, avslut ${avslut}`, () => {
    const p = korning(n);
    assert.equal(utanV23(p.strang), fixtur(n));   // förut: assert.equal(p.strang, fixtur(n))
    assert.ok(JSON.parse(p.strang).ovningar.some(r => Array.isArray(r.set)), 'set finns');
    assert.equal(kontrolleraSet(p.strang), null);
    assert.equal(kontrolleraResultat(p.strang), null);
    assert.equal(p.sandning.lage, 'vantar');
    assert.equal(JSON.parse(p.strang).avslut, avslut);
  });
}

test('exempelkuvertet emom-amrap: EMOM-luckor med och utan Klar ✓, max kcal, lista i emom och amrap med kg per kön', () => {
  const k = JSON.parse(fixtur('emom-amrap'));
  assert.deepStrictEqual(k.segment, [{ typ: 'emom', resultat: 'ingen' }, { typ: 'amrap', resultat: 'varv', varv: 4, ovningar: 1 }]);
  assert.deepStrictEqual(k.ovningar.map(r => [r.id, r.klara]), [['kb-swings', 2], ['burpees', 2], ['rodd', 2], ['wall-balls', 5], ['push-ups', 4]]);
  assert.deepStrictEqual(k.lopsplittar, []);
  assert.equal(k.tempo_s_per_km, null);
});

test('exempelkuverten täcker lista, per_sida, antal 2, kroppsvikt, max, amrap, egen utan redskap och redskap utan kg', () => {
  const rader = ['klar', 'avbruten'].flatMap(n => JSON.parse(fixtur(n)).ovningar);
  assert.ok(rader.some(r => Array.isArray(r.mangd)), 'lista');
  assert.ok(rader.some(r => r.per_sida === true), 'per_sida');
  assert.ok(rader.some(r => r.antal === 2), 'antal 2');
  assert.ok(rader.some(r => r.redskap === 'Kroppsvikt'), 'kroppsvikt');
  assert.ok(rader.some(r => r.enhet === 'max' && r.mangd === null && r.max_enhet === 's'), 'max');
  assert.ok(rader.some(r => r.varv === null && r.mangd?.start !== undefined), 'amrap med öppen stege');
  assert.ok(rader.some(r => r.id === 'egen' && !('redskap' in r)), 'egen utan redskap');
  assert.ok(rader.some(r => r.redskap === 'Kettlebell' && !('kg' in r)), 'redskap utan kg');
  for (const r of rader) assert.ok(!('redskap' in r) || REDSKAP.includes(r.redskap), r.id);
});

test('klara i exempelkuverten: klar ger hela passet, avbruten 0 för det som inte nåddes', () => {
  const k = n => JSON.parse(fixtur(n)).ovningar.map(r => r.klara);
  assert.deepStrictEqual(k('klar'), [3, 3, 3, 2, 2, 2, 2, 4, 3, 3]);
  assert.deepStrictEqual(k('avbruten'), [3, 3, 3, 2, 1, 1, 1, 0, 0, 0]);
});
