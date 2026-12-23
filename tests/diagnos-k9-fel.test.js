/* K9 enhet 4: fel i händelsen får aldrig störa sparandet. dispatchEvent som kastar: Spara och Ta
   bort fullföljs ändå (detaljvyn öppnas, skalet visas). diagnos.js med env utan addEventListener
   startar som förut, och en lyssnare vars uppdatera kastar ger inget ohanterat avvisat löfte. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { starta as startaDiagnos } from '../js/diagnos.js';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { fejkLs } from './hjalp/k6r.js';
import { dom, element, klocka, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';

test('dispatchEvent som kastar stör inte Spara eller Ta bort', { timeout: 30000 }, async () => {
  const idb = new IDBFactory();
  const d = dom();
  d.document.dispatchEvent = () => { throw new Error('händelsen kastar'); };
  const kort = element('kort', { dataset: { k: 'bib:hiit-run' } });
  d.reg.set('.kort', [kort]);
  const m = miljo({ idb, d, fetch: repoFetch() });
  klocka();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  kort.onclick();
  d.$('dRedigera').onclick();
  await d.$('rSpara').onclick();
  const h3 = await oppnaH3(idb);
  assert.equal((await h3.allaPass()).length, 1);
  assert.equal(d.skarm(), 'detalj', 'sparandet fullföljdes');
  assert.match(d.$('dNamn').textContent, /HIIT&Run/);
  await d.$('dTaBort').onclick();
  assert.equal((await h3.allaPass()).length, 0);
  assert.equal(d.skarm(), 'skal', 'borttagningen fullföljdes');
  assert.deepEqual(m.rutor, []);
});

test('diagnos: env utan addEventListener startar; en kastande uppdatering ger inget ohanterat fel', { timeout: 30000 }, async () => {
  const ohanterade = [];
  const fanga = e => ohanterade.push(e);
  process.on('unhandledRejection', fanga);
  try {
    const rad = element('diag'), lyss = [];
    const env = (doc) => ({ document: doc, fetch: repoFetch(), indexedDB: new IDBFactory(), localStorage: fejkLs(null), navigator: { storage: { persisted: async () => false, persist: async () => true } }, dela: async () => true, confirm: () => true, alert: () => {} });
    await startaDiagnos(env({ getElementById: id => (id === 'diag' ? rad : null) }));
    assert.match(rad.textContent, /Egna pass: 0/);
    let kasta = false;
    const rad2 = { set textContent(t) { if (kasta) throw new Error('raden kastar'); this._t = t; }, get textContent() { return this._t; } };
    await startaDiagnos(env({ getElementById: id => (id === 'diag' ? rad2 : null), addEventListener: (t, f) => lyss.push([t, f]) }));
    assert.deepEqual(lyss.map(([t]) => t), ['suffr-passlista']);
    kasta = true;
    lyss[0][1](new Event('suffr-passlista'));
    await vanta(100);
    assert.deepEqual(ohanterade, []);
  } finally { process.off('unhandledRejection', fanga); }
});
