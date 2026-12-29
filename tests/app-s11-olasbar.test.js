/* S11 (krav 8): ett oläsbart pågående pass (okänd version) ger en fast text under Mer, appen startar som vanligt
   utan fråga, och nästa startade pass skriver över posten. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vantaTills } from './hjalp/k9ui.js';
import { medPass } from './hjalp/s9.js';
import { PASS, forbered, miljoS11 } from './hjalp/s11.js';
import { oppna as oppnaUtkast } from '../js/utkastlagring.js';

test('oläsbart pagaende: texten under Mer, ingen fråga, nästa pass skriver över', { timeout: 30000 }, async () => {
  const idb = await medPass([PASS]);
  await forbered(idb, { ratt: { version: 2, id: 'framtida' } });
  const { d, kort, $ } = miljoS11(idb);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  assert.ok(await vantaTills(() => $('pagaendeStatus').hidden === false));
  assert.equal($('pagaendeStatus').textContent, 'Ett pågående pass kunde inte läsas – det skrivs över när nästa pass startar.');
  assert.notEqual(d.skarm(), 'fortsatt');
  kort.onclick(); $('go').onclick();
  const ut = await oppnaUtkast(idb);
  assert.ok(await vantaTills(async () => (await ut.hamtaPagaende()).lage === 'ok'), 'det nya passet skrev över');
});
