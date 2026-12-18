/* K8: torrkörningen utan filargument tar med mutationsfilerna för K6, K7 och K8 (mut-K[678]*.json). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const mapp = fileURLToPath(new URL('../verktyg/mutation/', import.meta.url));
const rot = fileURLToPath(new URL('..', import.meta.url));

test('standardkörningen räknar alla mutanter i mut-K6*, mut-K7* och mut-K8*', () => {
  const filer = readdirSync(mapp).filter(f => /^mut-K[678].*\.json$/.test(f));
  assert.ok(filer.some(f => f.startsWith('mut-K8')));
  const antal = filer.reduce((n, f) => n + JSON.parse(readFileSync(mapp + f, 'utf8')).length, 0);
  const ut = spawnSync(process.execPath, [mapp + 'torr.mjs', rot], { encoding: 'utf8' });
  assert.match(ut.stdout, new RegExp(`^${antal} mutanter, 0 utan exakt en träff$`, 'm'));
});
