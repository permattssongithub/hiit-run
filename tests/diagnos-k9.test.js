/* K9 enhet 4: diagnosraden "Egna pass: n" räknas om när appen läst om passlistan efter en ändring
   (händelsen suffr-passlista från app.js, diagnos.js kör sin befintliga uppdatera). App och diagnos i
   samma fejkade DOM: Redigera som eget pass + Spara ger 1, Ta bort ger 0. Testerna i filen körs i
   ordning; det andra tar bort passet som det första sparade. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { starta as startaDiagnos } from '../js/diagnos.js';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { fejkLs } from './hjalp/k6r.js';
import { dom, element, klocka, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';

const idb = new IDBFactory();
const d = dom();
const kortBib = element('kortBib', { dataset: { k: 'bib:hiit-run' } });
let kortEget = null;
const egnaText = () => d.$('diag').textContent.match(/Egna pass: \d+/)?.[0];

test('Egna pass räknas om efter sparat nytt pass (Redigera som eget pass + Spara)', { timeout: 30000 }, async () => {
  d.reg.set('.kort', [kortBib]);
  const fetch = repoFetch();
  const m = miljo({ idb, d, fetch });
  klocka();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kortBib.onclick));
  await startaDiagnos({ document: d.document, fetch, indexedDB: idb, localStorage: fejkLs(null), navigator: m.navigator, dela: async () => true, confirm: () => true, alert: () => {} });
  assert.equal(egnaText(), 'Egna pass: 0');
  kortBib.onclick();
  d.$('dRedigera').onclick();
  assert.equal(d.skarm(), 'redigera');
  await d.$('rSpara').onclick();
  const h3 = await oppnaH3(idb);
  assert.equal((await h3.allaPass()).length, 1, 'passet sparades');
  assert.equal(d.skarm(), 'detalj');
  assert.ok(await vantaTills(() => egnaText() === 'Egna pass: 1', 3000), `diagnosraden: ${egnaText()}`);
  kortEget = (await h3.allaPass())[0].id;
});

test('Egna pass räknas om efter borttaget pass (Ta bort)', { timeout: 30000 }, async () => {
  assert.ok(kortEget, 'passet från föregående test');
  assert.equal(egnaText(), 'Egna pass: 1');
  await d.$('dTaBort').onclick();
  const h3 = await oppnaH3(idb);
  assert.equal((await h3.allaPass()).length, 0, 'passet togs bort');
  assert.equal(d.skarm(), 'skal');
  assert.ok(await vantaTills(() => egnaText() === 'Egna pass: 0', 3000), `diagnosraden: ${egnaText()}`);
  await vanta(50);
});
