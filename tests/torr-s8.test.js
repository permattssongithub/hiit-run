/* S8c (D70): torrkörningens standardurval omfattar alla mut-*.json, även K4 och K5 (hela provet före en
   release behåller sitt eget urval). Bara urvalet prövas, aldrig torrkörningen mot repot (D58). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { standardFiler } from '../verktyg/mutation/torr.mjs';

const mapp = fileURLToPath(new URL('../verktyg/mutation/', import.meta.url));

test('standardurvalet = alla mut-*.json, sorterat, med K4 och K5', () => {
  const valda = standardFiler(mapp).map(f => basename(f));
  for (const f of ['mut-K4b.json', 'mut-K4f.json', 'mut-K5a-tempo.json', 'mut-K5a-visning.json', 'mut-K5d.json']) assert.ok(valda.includes(f), f);
  assert.deepEqual(valda, readdirSync(mapp).filter(f => /^mut-.*\.json$/.test(f)).sort());
});
