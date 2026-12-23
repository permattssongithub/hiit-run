/* S: torrkörningens standardurval tar med mut-S*.json (urvalet prövas, aldrig torrkörningen mot repot, D58). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { standardFiler } from '../verktyg/mutation/torr.mjs';

const mapp = fileURLToPath(new URL('../verktyg/mutation/', import.meta.url));

test('standardurvalet tar med alla mut-S*', () => {
  const valda = standardFiler(mapp).map(f => basename(f));
  const s = readdirSync(mapp).filter(f => f.startsWith('mut-S') && f.endsWith('.json'));
  assert.ok(s.length >= 1);
  for (const f of s) assert.ok(valda.includes(f), f);
});
