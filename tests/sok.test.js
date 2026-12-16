/* K7 e (D4, D41): sökning på delord i passets namn, taggar, övningsnamn och alias, utan hänsyn
   till versaler och diakritik. Varje ord i frågan måste träffa. Syntetiska pass och övningar. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchar, sokPass } from '../js/sok.js';

const OV = [
  { id: 'rodd', namn: 'Rodd', alias: ['row', 'roddmaskin'] },
  { id: 'burpees', namn: 'Burpees', alias: ['burpee'] },
  { id: 'lopning', namn: 'Löpning', alias: ['run'] },
];
const seg = (...id) => [{ typ: 'fortime', ovningar: id.map(i => ({ id: i, enhet: 'reps', mangd: 10 })) }];
const A = { id: 'a', namn: 'Morgonpass', taggar: ['kondition'], segment: seg('rodd') };
const B = { id: 'b', namn: 'Burpeestege', taggar: ['styrka'], segment: seg('burpees') };
const C = { id: 'c', namn: 'Intervaller', segment: [{ typ: 'intervall', ovningar: [{ id: 'lopning', namn: 'Backlöpning', enhet: 'm', mangd: 200 }] }] };
const ALLA = [A, B, C];

test('delord i övningsnamnet: "rodd" hittar passet med Rodd, "maskin" via aliaset roddmaskin', () => {
  assert.deepEqual(sokPass(ALLA, 'rodd', OV), [A]);
  assert.deepEqual(sokPass(ALLA, 'maskin', OV), [A]);
});

test('passets namn och taggar, delord', () => {
  assert.deepEqual(sokPass(ALLA, 'morgon', OV), [A]);
  assert.deepEqual(sokPass(ALLA, 'stege', OV), [B]);
  assert.deepEqual(sokPass(ALLA, 'kondi', OV), [A]);
});

test('versaler och diakritik spelar ingen roll', () => {
  for (const q of ['ROdd', 'rödd', ' Rodd ']) assert.deepEqual(sokPass(ALLA, q, OV), [A], q);
  assert.deepEqual(sokPass(ALLA, 'lopning', OV), [C]);
  assert.deepEqual(sokPass(ALLA, 'LÖP', OV), [C]);
});

test('passets eget övningsnamn (namn på raden) räknas också', () => {
  assert.deepEqual(sokPass(ALLA, 'backlop', OV), [C]);
});

test('övningens namn i ovningar.json (inte i alias eller radens namn)', () => {
  const ov = [...OV, { id: 'kb-swing', namn: 'Kettlebellsving', alias: ['kb swing'] }];
  const F = { id: 'f', namn: 'Pass F', segment: seg('kb-swing') };
  assert.equal(matchar(F, 'sving', ov), true);
  assert.equal(matchar(F, 'sving', OV), false);
});

test('alias: "burpee" och "run"', () => {
  assert.deepEqual(sokPass(ALLA, 'burpee', OV), [B]);
  assert.deepEqual(sokPass(ALLA, 'run', OV), [C]);
});

test('två ord betyder och', () => {
  assert.deepEqual(sokPass(ALLA, 'rodd kondition', OV), [A]);
  assert.deepEqual(sokPass(ALLA, 'rodd styrka', OV), []);
});

test('tom fråga ger hela listan, samma objekt i samma ordning; ingen träff ger tom lista', () => {
  const r = sokPass(ALLA, '', OV);
  assert.deepEqual(r, ALLA);
  r.forEach((p, i) => assert.equal(p, ALLA[i]));
  assert.deepEqual(sokPass(ALLA, '   ', OV), ALLA);
  assert.deepEqual(sokPass(ALLA, 'xyzzy', OV), []);
  assert.deepEqual(sokPass([C, A], 'o', OV), [C, A]);
});

test('okänd övning och pass utan taggar eller segment tål sökningen', () => {
  const D = { id: 'd', namn: 'Trasigt' };
  const E = { id: 'e', namn: 'Okänd', segment: seg('finns-inte') };
  assert.equal(matchar(D, 'trasig', OV), true);
  assert.equal(matchar(E, 'finns', OV), false);
  assert.equal(matchar(E, 'okand', OV), true);
});
