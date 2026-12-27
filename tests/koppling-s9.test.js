/* S9e (fynd 3 i granskningen av hiitrun-v21): en titel som bara har tecken som normaliseringen tar bort
   (emoji, kyrilliska, grekiska) fick nyckeln '' och kunde aldrig kopplas – inte ens genom ett val.
   Nu: titelNyckel är oförändrad när normaliseringen ger text; annars "titel:" + titeln trimmad i NFC.
   koppla ger "ingen" bara för en helt tom nyckel; en titel utan ord ger "ingen" efter val och exakt namn,
   aldrig "flera" (allaI av en tom mängd är sann för alla pass). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { titelNyckel, koppla, sparaVal } from '../js/koppling.js';
import { normalisera } from '../js/ovningar.js';

const K = [
  { kalla: 'mina', pass: { id: 'egen-a', namn: 'Vår27 A: Överkropp' } },
  { kalla: 'mina', pass: { id: 'egen-b', namn: 'Vår27 B: Ben' } },
  { kalla: 'bib', pass: { id: 'nelson', namn: 'Nelson' } },
];

test('vanliga titlar: nyckeln är byte-lik med normaliseringen (gamla val gäller)', () => {
  for (const t of ['Vår27 A: Överkropp', '  Nelson ', 'HIIT&Run', 'a:b', 'Löpning 6 × 1 km', 'Γειά Nelson'])
    assert.equal(titelNyckel(t), normalisera(t), t);
});

test('titel utan bokstäver och siffror i normaliseringen: "titel:" + trimmad NFC, olika titlar olika nycklar', () => {
  assert.equal(titelNyckel('  💪💪 '), 'titel:💪💪');
  assert.equal(titelNyckel('Привет мир'), 'titel:Привет мир');
  assert.equal(titelNyckel('Γειά'), 'titel:Γειά');
  assert.equal(titelNyckel('Γεια\u0301'), titelNyckel('Γειά'), 'NFC');
  assert.notEqual(titelNyckel('💪'), titelNyckel('🏃'));
  for (const t of ['', '   ', null, undefined]) assert.equal(titelNyckel(t), '', String(t));
  for (const t of ['Vår27 A', 'a:b', 'x – y']) assert.ok(!normalisera(t).includes(':'), 'normaliserad nyckel har aldrig kolon');
});

test('emoji, kyrilliska och grekiska kopplas genom valet', () => {
  for (const t of ['💪💪', 'Привет мир', 'Γειά']) {
    const val = sparaVal({}, t, { kalla: 'mina', id: 'egen-b' });
    assert.deepStrictEqual(koppla(t, K, val), { lage: 'kopplad', kalla: 'mina', id: 'egen-b', genom: 'val' }, t);
  }
  const val = sparaVal(sparaVal({}, '💪', { kalla: 'mina', id: 'egen-a' }), '🏃', { kalla: 'bib', id: 'nelson' });
  assert.equal(koppla('💪', K, val).id, 'egen-a');
  assert.equal(koppla('🏃', K, val).id, 'nelson');
});

test('titel utan ord och utan val: "ingen", aldrig "flera"', () => {
  for (const t of ['💪💪', 'Привет мир', '–']) assert.deepStrictEqual(koppla(t, K, {}), { lage: 'ingen' }, t);
});

test('titel utan ord kopplas på exakt namn när ett pass heter så', () => {
  const k = [...K, { kalla: 'mina', pass: { id: 'egen-c', namn: '💪💪' } }];
  assert.deepStrictEqual(koppla(' 💪💪', k, {}), { lage: 'kopplad', kalla: 'mina', id: 'egen-c', genom: 'namn' });
});

test('helt tom titel: "ingen", även med ett val på den tomma nyckeln', () => {
  for (const t of ['', '  ', null]) assert.deepStrictEqual(koppla(t, K, { '': { kalla: 'bib', id: 'nelson' } }), { lage: 'ingen' });
});
