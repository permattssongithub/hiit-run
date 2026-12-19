/* K8 commit 5: startprovet med synken inkopplad. Appen utan konfiguration startas i en fejkad DOM,
   alla flikar öppnas (Mer sist): ingen fetch utanför repots filer, ingen POST, hiitrun3, suffr-logg och
   localStorage orörda, suffr-synk utan konfiguration, återställningens tomkontroll ger fortfarande
   "tom app" och statusraden säger Inte konfigurerad. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { tomOrsak } from '../js/aterstall.js';
import { starta as startaDiagnos } from '../js/diagnos.js';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { fejkLs } from './hjalp/k6r.js';
import { dom, spionFetch, vanta, vantaTills } from './hjalp/k8ui.js';

test('appstart utan konfiguration: inget skickas, inget nytt skrivs, appen är fortfarande tom', { timeout: 30000 }, async () => {
  const idb = new IDBFactory();
  const ls = fejkLs(null);
  const d = dom();
  const fetch = spionFetch();
  const navigator = { storage: { persisted: async () => false, persist: async () => true } };
  Object.assign(globalThis, { document: d.document, indexedDB: idb, fetch, alert: () => { throw new Error('alert vid start'); }, confirm: () => { throw new Error('confirm vid start'); } });
  Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true, writable: true });

  await import('../js/app.js');
  assert.ok(await vantaTills(() => d.el.get('synkStatus')?.textContent === 'Inte konfigurerad'), 'Synk ritades');
  await startaDiagnos({ document: d.document, fetch, indexedDB: idb, localStorage: ls, navigator, dela: async () => true, confirm: () => true, alert: () => {} });
  for (const b of d.flikar) { b.onclick(); await vanta(30); }
  for (const [typ, f] of d.lyssnare) if (typ === 'visibilitychange') f();
  globalThis.dispatchEvent?.(new Event('online'));
  await vanta(100);

  assert.deepStrictEqual(fetch.ut(), [], 'ingen fetch utanför repots filer');
  assert.ok(fetch.anrop.every(a => a.init === undefined || (a.init.method ?? 'GET') === 'GET'), 'bara GET');
  const lagring = await oppnaH3(idb), logglagring = await oppnaLogg(idb), konfigDb = await oppnaKonfig(idb);
  assert.equal(await tomOrsak({ lasKalla: () => ls.getItem('hiitrun2'), lagring, logglagring }), null);
  assert.deepStrictEqual(await lagring.dumpa(), { pass: [], meta: [] });
  assert.deepStrictEqual(await logglagring.dumpa(), { logg: [], tempo: [] });
  assert.equal(await konfigDb.hamta(), null);
  assert.deepStrictEqual(ls.anrop.filter(([f]) => f !== 'getItem'), []);
  assert.equal(d.el.get('synkStatus').textContent, 'Inte konfigurerad');
  assert.equal(d.el.get('synkSkicka').textContent, 'Skicka nu (0)');
});
