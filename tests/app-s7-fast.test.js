/* S7a (D67): fäst → Hem visar passet → öppna det från Hem → tryck igen lossar → Hem visar det inte →
   omstart av appen → fortfarande borta. Lossa tar bort metaposten (inte null). Levande fejkad DOM (nya
   element vid varje omritning), ingen synkkonfiguration, inget nät. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { dom, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { s4Fetch, levandeHem } from './hjalp/s4.js';

const MED = 'Fäst som dagens pass ✓', UTAN = 'Fäst som dagens pass';

async function starta(idb, fraga) {
  const d = dom();
  const hem = levandeHem(d, { lista: ['bib:nelson'] });
  miljo({ idb, d, fetch: s4Fetch([]) });
  await import(`../js/app.js?${fraga}`);
  assert.ok(await vantaTills(() => d.$('dagens').innerHTML !== ''));
  await vanta(50);
  return { d, hem, $: id => d.$(id) };
}

test('fäst, öppna från Hem, lossa, omstart: borta', { timeout: 60000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  klocka(Date.UTC(2026, 11, 23, 6, 0));
  const idb = new IDBFactory();
  const h3 = await oppnaH3(idb);
  const { d, hem, $ } = await starta(idb, 'a');
  assert.ok($('dagens').innerHTML.includes('Inget pass fäst'));

  hem.lista('bib:nelson').onclick();
  assert.equal(d.skarm(), 'detalj');
  assert.equal($('dFast').textContent, UTAN);
  await $('dFast').onclick();
  assert.equal($('dFast').textContent, MED);
  assert.deepStrictEqual(await h3.hamtaMeta('fast'), { kalla: 'bib', id: 'nelson', datum: '2026-12-23' });
  assert.ok($('dagens').innerHTML.includes('data-k="bib:nelson"'), 'Hem ritas om direkt efter fäst');

  $('tillbaka').onclick();
  const [kort] = hem.alla('#dagens .kort');
  assert.equal(kort?.dataset.k, 'bib:nelson');
  kort.onclick();
  assert.equal(d.skarm(), 'detalj');
  assert.equal($('dFast').textContent, MED, 'bocken när passet är fäst i dag');

  await $('dFast').onclick();
  assert.equal($('dFast').textContent, UTAN, 'tryck igen lossar');
  assert.ok(!(await h3.dumpa()).meta.some(m => m.namn === 'fast'), 'posten är borttagen, inte null');
  assert.ok(!$('dagens').innerHTML.includes('data-k="bib:nelson"'), 'Hem ritas om direkt efter lossning');
  assert.ok($('dagens').innerHTML.includes('Inget pass fäst'));

  /* Omstart: en ny instans av appen läser lagringen. */
  const ny = await starta(idb, 'b');
  assert.ok(ny.$('dagens').innerHTML.includes('Inget pass fäst'), 'fortfarande borta efter omstart');
  ny.hem.lista('bib:nelson').onclick();
  assert.equal(ny.$('dFast').textContent, UTAN);
});
