/* S4 fynd 1: det fästa passet på Hem går att trycka på efter start (utan synkkonfiguration). Den levande
   fejkade DOM:en skapar nya kort vid varje omritning av #dagens, så bindningen måste göras efter den
   sista skrivningen. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { dom, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { s4Fetch, levandeHem } from './hjalp/s4.js';

test('fäst pass utan konfiguration: kortet i #dagens öppnar passet efter start', { timeout: 30000 }, async () => {
  const idb = new IDBFactory();
  await (await oppnaH3(idb)).skrivAtomiskt({ meta: [{ namn: 'fast', varde: { kalla: 'bib', id: 'nelson', datum: '2026-12-23' } }] });   // S7 (D67): fäst i dag
  const d = dom();
  const hem = levandeHem(d);
  miljo({ idb, d, fetch: s4Fetch([]) });
  klocka();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => d.$('dagens').innerHTML.includes('data-k="bib:nelson"')));
  await vanta(100);
  const [kort] = hem.alla('#dagens .kort');
  assert.equal(typeof kort?.onclick, 'function', 'kortet efter den sista omritningen är bundet');
  kort.onclick();
  assert.equal(d.skarm(), 'detalj');
  assert.equal(d.$('dNamn').textContent, 'Nelson');
});
