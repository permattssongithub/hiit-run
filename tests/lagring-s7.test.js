/* S7a (D67): lossa tar bort metaposten fast (inte null), så att D35:s tomkontroll blir som före fästningen;
   taBortPass tar fortfarande bort en fästning med datum; annan meta rörs inte. Syntetiska id (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tomOrsak } from '../js/aterstall.js';
import { miljo } from './hjalp/k6r.js';

const FAST = { kalla: 'mina', id: 'egen-a', datum: '2026-12-23' };

test('taBortMeta: tar bort posten; tomkontrollen ger null igen; annan meta orörd', async () => {
  const m = await miljo();
  await m.lagring.skrivAtomiskt({ meta: [{ namn: 'fast', varde: FAST }] });
  assert.equal(await tomOrsak(m), 'meta');
  await m.lagring.taBortMeta('fast');
  assert.equal(await m.lagring.hamtaMeta('fast'), null);
  assert.deepStrictEqual((await m.lagring.dumpa()).meta, [], 'posten är borta, inte null');
  assert.equal(await tomOrsak(m), null);
  await m.lagring.skrivAtomiskt({ meta: [{ namn: 'fast', varde: FAST }, { namn: 'senast', varde: [] }] });
  await m.lagring.taBortMeta('fast');
  assert.deepStrictEqual((await m.lagring.dumpa()).meta.map(x => x.namn), ['senast']);
  await m.lagring.taBortMeta('finns-inte');
  assert.deepStrictEqual((await m.lagring.dumpa()).meta.map(x => x.namn), ['senast']);
});

test('taBortPass: en fästning med datum som pekar på passet tas bort', async () => {
  const m = await miljo();
  await m.lagring.skrivAtomiskt({ pass: [{ id: 'egen-a', pass: { id: 'egen-a', namn: 'A', segment: [] }, kalla: 'mina', skapad: '2026-12-23T06:00:00.000Z' }], meta: [{ namn: 'fast', varde: FAST }] });
  assert.equal(await m.lagring.taBortPass('egen-a'), true);
  assert.equal(await m.lagring.hamtaMeta('fast'), null);
});
