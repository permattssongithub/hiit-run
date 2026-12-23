/* V (D55): torrkörningen utan filargument tar med mutationsfilerna för etapp V (mut-V*.json), och
   inget annat än mut-K6*, mut-K7*, mut-K8* och mut-V*, sorterat. Prövar bara urvalet (se torr-k8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { standardFiler } from '../verktyg/mutation/torr.mjs';

const mapp = fileURLToPath(new URL('../verktyg/mutation/', import.meta.url));

test('standardurvalet = mut-K6*, mut-K7*, mut-K8*, mut-K9*, mut-V* och mut-S*, sorterat', () => {
  const valda = standardFiler(mapp).map(f => basename(f));
  const vantat = readdirSync(mapp).filter(f => f.endsWith('.json') && ['mut-K6', 'mut-K7', 'mut-K8', 'mut-K9', 'mut-V', 'mut-S'].some(p => f.startsWith(p))).sort();
  assert.ok(vantat.some(f => f.startsWith('mut-V')));
  assert.ok(valda.some(f => f.startsWith('mut-K9')), 'minst en mut-K9-fil i urvalet');
  assert.deepEqual(valda, vantat);
});
