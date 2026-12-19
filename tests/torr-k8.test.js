/* K8: torrkörningen utan filargument tar med mutationsfilerna för K6, K7 och K8. Testet prövar bara
   urvalet (standardFiler), aldrig torrkörningen mot repot: under ett mutationsprov saknas mutantens
   eget fran i filen, och ett sådant test skulle då fälla varje mutant. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { standardFiler } from '../verktyg/mutation/torr.mjs';

const mapp = fileURLToPath(new URL('../verktyg/mutation/', import.meta.url));

test('standardurvalet tar med alla mut-K6*, mut-K7* och mut-K8*', () => {
  const valda = standardFiler(mapp).map(f => basename(f));
  const k = readdirSync(mapp).filter(f => f.endsWith('.json') && ['mut-K6', 'mut-K7', 'mut-K8'].some(p => f.startsWith(p)));
  assert.ok(k.some(f => f.startsWith('mut-K8')));
  for (const f of k) assert.ok(valda.includes(f), f);
});
