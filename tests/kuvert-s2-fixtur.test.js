/* S2 (D65): två syntetiska exempelkuvert (avslut klar och avbruten) som fixturer. Strängen som avsluta
   bygger ska vara byte-lik fixturen och passera kontrollen. Passet och körningarna i tests/hjalp/s2.js. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { korning } from './hjalp/s2.js';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';

const REDSKAP = JSON.parse(readFileSync(new URL('../pass/schema.json', import.meta.url), 'utf8')).$defs.redskap.enum;
const fixtur = n => readFileSync(new URL(`./fixtures/kuvert-s2-${n}.json`, import.meta.url), 'utf8');

for (const n of ['klar', 'avbruten']) {
  test(`exempelkuvertet ${n}: byte-likt fixturen, passerar kontrollen, avslut ${n}`, () => {
    const p = korning(n);
    assert.equal(p.strang, fixtur(n));
    assert.equal(kontrolleraResultat(p.strang), null);
    assert.equal(p.sandning.lage, 'vantar');
    assert.equal(JSON.parse(p.strang).avslut, n);
  });
}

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
