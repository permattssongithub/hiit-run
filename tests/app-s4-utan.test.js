/* S4 (D64): utan synkkonfiguration hämtas inget – Hem visar det fästa passet som förut och ingen rad. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { dom, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { s4Fetch } from './hjalp/s4.js';

test('utan konfiguration: ingen hämtning, fäst pass, ingen rad', { timeout: 30000 }, async () => {
  const idb = new IDBFactory();
  const d = dom();
  const fetch = s4Fetch([]);
  miljo({ idb, d, fetch });
  const ur = klocka();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => d.$('dagens').innerHTML.includes('Inget pass fäst')));
  ur.fram(3600); d.document.dispatchEvent({ type: 'visibilitychange' }); await vanta(80);
  assert.equal(fetch.test.length, 0);
  assert.deepStrictEqual(fetch.ut, []);
  assert.equal(d.$('dagensRad').textContent, '');
});
