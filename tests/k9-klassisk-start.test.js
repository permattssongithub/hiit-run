/* K9 10 (D60): hiitrun2 lämnas orörd. app.js och diagnos.js startar i en fejkad DOM med v2-data i
   localStorage; alla flikar öppnas och Exportera data körs. Därefter har localStorage bara lästs och
   hiitrun2 är identisk. Syntetiska data. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { starta as startaDiagnos } from '../js/diagnos.js';
import { fejkLs, RAW } from './hjalp/k6r.js';
import { dom, element, klocka, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';

test('hiitrun2 identisk efter start av appen, alla flikar och export', { timeout: 30000 }, async () => {
  const idb = new IDBFactory();
  const ls = fejkLs(RAW);
  const d = dom();
  const kortBib = element('kortBib', { dataset: { k: 'bib:hiit-run' } });
  d.reg.set('.kort', [kortBib]);
  const fetch = repoFetch();
  const m = miljo({ idb, d, fetch });
  globalThis.localStorage = ls;
  klocka();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kortBib.onclick), 'app.js startade');
  const delat = [];
  await startaDiagnos({ document: d.document, fetch, indexedDB: idb, localStorage: ls, navigator: m.navigator, dela: async f => { delat.push(f); return true; }, confirm: () => true, alert: () => {} });
  assert.match(d.$('diag').textContent, /Egna pass: 0/);
  for (const b of d.flikar) { b.onclick?.(); await vanta(30); }
  await d.$('k3Export').onclick();
  assert.equal(delat.length, 1);
  assert.equal(JSON.parse(delat[0].text).hiitrun2_raw, RAW);
  await vanta(50);
  assert.deepStrictEqual(ls.anrop.filter(([f]) => f !== 'getItem'), []);
  assert.deepStrictEqual([...ls.data], [['hiitrun2', RAW]]);
  assert.deepEqual(fetch.ut, []);
});
