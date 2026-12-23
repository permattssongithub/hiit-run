/* S2 (regel 13 och 14): övnings-id i pass/ovningar.json byts aldrig och återanvänds aldrig – namnet får
   ändras. Den frysta listan tests/fixtures/ovnings-id.json får nya id i samma commit som en importomgång.
   Redskapsvärdena är schemats fasta lista; "Kroppsvikt" byter aldrig stavning eller språk. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const las = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const OV = las('../pass/ovningar.json').ovningar;
const FRYST = las('./fixtures/ovnings-id.json');
const REDSKAP = ['Kroppsvikt', 'Kettlebell', 'Hantlar', 'Viktskiva', 'Skivstång', 'Sandsäck', 'Slamball', 'Medicinboll', 'Annat', 'Släde', 'Maskin'];

test('regel 13: varje fryst övnings-id finns kvar i ovningar.json, och id är unika', () => {
  const id = OV.map(o => o.id);
  assert.ok(FRYST.length >= 66);
  for (const x of FRYST) assert.ok(id.includes(x), x);
  assert.equal(new Set(id).size, id.length);
  assert.equal(new Set(FRYST).size, FRYST.length);
});

test('regel 13: varje övnings-id i ovningar.json står i den frysta listan (nya id läggs till vid importen)', () => {
  for (const o of OV) assert.ok(FRYST.includes(o.id), o.id);
});

test('regel 14: redskapen är schemats fasta lista och varje övnings standardredskap står i den', () => {
  assert.deepStrictEqual(las('../pass/schema.json').$defs.redskap.enum, REDSKAP);
  for (const o of OV) assert.ok(REDSKAP.includes(o.redskap), o.id);
});
