/* K9 enhet 2 (D61, D49): loggen kan inte läsas (suffr-logg går inte att öppna) – alla egna pass är
   låsta, men Slumpa alla syns och fungerar ändå från ett eget HIIT&Run. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { nyPost } from '../js/redigera.js';
import { dom, element, klocka, repoFetch, miljo, vantaTills } from './hjalp/k9ui.js';

const HR = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass.find(p => p.id === 'hiit-run');

test('oläsbar logg: Slumpa alla fungerar från ett låst eget pass', { timeout: 30000 }, async () => {
  const riktig = new IDBFactory();
  const h3 = await oppnaH3(riktig);
  await h3.skrivAtomiskt({ pass: [nyPost({ ...structuredClone(HR), id: 'egen-lasfel00000', namn: 'Eget', fran_forslag: 'hiit-run' })] });
  h3.stang?.();
  const idb = { open: (namn, v) => { if (namn === 'suffr-logg') throw new Error('kan inte öppnas'); return riktig.open(namn, v); }, deleteDatabase: n => riktig.deleteDatabase(n), cmp: (a, b) => riktig.cmp(a, b) };
  const d = dom();
  const kort = element('kort', { dataset: { k: 'mina:egen-lasfel00000' } });
  d.reg.set('.kort', [kort]);
  miljo({ idb, d, fetch: repoFetch() });
  klocka();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  kort.onclick();
  assert.equal(d.$('dKopia').style.display, '', 'låst eftersom loggen inte kan läsas');
  assert.equal(d.$('dSlumpa').style.display, '');
  d.$('dSlumpa').onclick();
  assert.equal(d.$('dNamn').textContent, 'HIIT&Run (slumpad)');
  assert.equal(d.$('dKopia').style.display, 'none');
});
