/* K9: torrkörningens standardurval tar med mut-K9*.json (urvalet prövas, aldrig torrkörningen mot repot, D58). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { standardFiler } from '../verktyg/mutation/torr.mjs';

const mapp = fileURLToPath(new URL('../verktyg/mutation/', import.meta.url));

test('standardurvalet tar med alla mut-K9*', () => {
  const valda = standardFiler(mapp).map(f => basename(f));
  const k9 = readdirSync(mapp).filter(f => f.startsWith('mut-K9') && f.endsWith('.json'));
  assert.ok(k9.length >= 1);
  for (const f of k9) assert.ok(valda.includes(f), f);
});
