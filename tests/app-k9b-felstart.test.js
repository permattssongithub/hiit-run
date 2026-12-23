/* K9 enhet 2 (D16, D61): ett slumpat pass som avslutas efter 30 s är en felstart – ingen loggpost,
   inget i hiitrun3; valt nollställs ändå (Nytt pass → Avbryt ger skalet). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { dom, element, klocka, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';

test('felstart under 60 s: ingen loggpost och hiitrun3 orört', { timeout: 30000 }, async () => {
  const idb = new IDBFactory();
  const d = dom();
  const kort = element('kort', { dataset: { k: 'bib:hiit-run' } });
  d.reg.set('.kort', [kort]);
  miljo({ idb, d, fetch: repoFetch() });
  const ur = klocka();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  await vanta(50);
  const h3 = await oppnaH3(idb), lg = await oppnaLogg(idb);
  const fore = await h3.dumpa();
  kort.onclick();
  d.$('dSlumpa').onclick();
  d.$('go').onclick();
  ur.fram(30);
  await vanta(400);
  d.$('quit').onclick();
  await vanta(300);
  assert.equal(d.skarm(), 'done');
  assert.deepEqual(await lg.allaKorningar(), []);
  assert.deepStrictEqual(await h3.dumpa(), fore);
  await d.$('again').onclick();
  d.$('nyttPass').onclick();
  d.$('rAvbryt').onclick();
  assert.equal(d.skarm(), 'skal');
});
