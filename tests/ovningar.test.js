/* js/ovningar.js: normalisering (samma fall som Python i verktyg/test_kontrollera.py). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalisera } from '../js/ovningar.js';

const { fall } = JSON.parse(readFileSync(new URL('./normalisering.json', import.meta.url), 'utf8'));

test('normalisera: gemensamma fall', () => {
  assert.ok(fall.length >= 13);
  for (const [in_, ut] of fall) assert.equal(normalisera(in_), ut, JSON.stringify(in_));
});
