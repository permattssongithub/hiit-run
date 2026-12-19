/* K8 commit 4 (D49): korMigrering hoppar över låsta pass (skickade) med rapporten "skickat – ej
   överskrivet", även när passet inte finns lokalt; övriga pass migreras som förut. Syntetiska data. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportera, korMigrering } from '../js/k3.js';
import { PASS_ID } from '../js/migrering.js';
import { miljo, RAW, TID } from './hjalp/k6r.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const SCHEMA = las('schema.json'), OVNINGAR = las('ovningar.json');

async function redo() {
  const m = await miljo({ raw: RAW });
  await exportera({ lasKalla: m.lasKalla, lagring: m.lagring, logglagring: m.logglagring, tid: TID, dela: async () => true });
  return m;
}
const migrera = (m, skickade) => korMigrering({ lasKalla: m.lasKalla, lagring: m.lagring, schema: SCHEMA, ovningar: OVNINGAR, tid: TID, ...(skickade ? { skickade } : {}) });

test('låst pass som finns lokalt: orört, rapport skickat; det andra migreras; markören som förut', async () => {
  const m = await redo();
  await m.lagring.skrivAtomiskt({ pass: [{ id: PASS_ID.hiit, pass: { id: PASS_ID.hiit, namn: 'HIIT&Run (skickat)', segment: [] }, kalla: 'v2', skapad: '2027-04-01T05:00:00.000Z' }] });
  const fore = await m.lagring.hamtaPass(PASS_ID.hiit);
  const r = await migrera(m, new Set([PASS_ID.hiit]));
  assert.equal(r.status, 'migrerad');
  assert.deepStrictEqual(r.rapport.filter(x => x.kod === 'skickat'), [{ kod: 'skickat', plats: 'HIIT&Run', text: 'skickat – ej överskrivet' }]);
  assert.deepStrictEqual(await m.lagring.hamtaPass(PASS_ID.hiit), fore);
  assert.equal((await m.lagring.hamtaPass(PASS_ID.dd)).pass.id, PASS_ID.dd);
  assert.deepStrictEqual((await m.lagring.hamtaMeta('migrering')).pass_id, [PASS_ID.hiit, PASS_ID.dd]);
});

test('låst pass som inte finns lokalt (borttaget efter sändningen) skapas inte', async () => {
  const m = await redo();
  const r = await migrera(m, new Set([PASS_ID.hiit, PASS_ID.dd]));
  assert.equal(r.status, 'migrerad');
  assert.equal(r.rapport.filter(x => x.kod === 'skickat').length, 2);
  assert.equal(await m.lagring.hamtaPass(PASS_ID.hiit), null);
  assert.equal(await m.lagring.hamtaPass(PASS_ID.dd), null);
});

test('utan skickade (standard) migreras båda som förut', async () => {
  const m = await redo();
  const r = await migrera(m);
  assert.equal(r.status, 'migrerad');
  assert.equal(r.rapport.filter(x => x.kod === 'skickat').length, 0);
  assert.equal((await m.lagring.hamtaPass(PASS_ID.hiit)).pass.id, PASS_ID.hiit);
});
