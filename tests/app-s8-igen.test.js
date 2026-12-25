/* S8b (D69, fynd 1): ett pass över midnatt – timern löser ut under passet utan hämtning; Igen hämtar den nya
   dagens pass (ny dag bryter spärren), tjänstens kort syns och går att öppna. Falsk fetch (D29). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { dom, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { VARDEN } from './hjalp/k8.js';
import { s4Fetch, dagens, levandeHem, langaTimers } from './hjalp/s4.js';

test('Igen efter ett pass över midnatt hämtar den nya dagens pass; korten syns och öppnar passet', { timeout: 60000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  const ur = klocka(Date.UTC(2026, 11, 23, 22, 59, 0));   // 23:59 lokal tid
  const timers = langaTimers();
  const idb = new IDBFactory();
  await (await oppnaKonfig(idb)).spara(VARDEN);
  const d = dom();
  const hem = levandeHem(d, { lista: ['bib:nelson'] });
  const fetch = s4Fetch([{ status: 204 }, dagens('ok', [{ titel: 'Långpass', start: '07:30' }], '2026-12-24')]);
  miljo({ idb, d, fetch });
  const $ = id => d.$(id);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => fetch.test.length === 1 && $('dagensRad').textContent === 'Inget pass planerat i dag'));
  await vanta(50);

  hem.lista('bib:nelson').onclick();
  $('go').onclick();
  ur.fram(70);
  await vanta(100);
  timers[0].f();   // midnatt under passet
  await vanta(100);
  assert.equal(fetch.test.length, 1, 'ingen hämtning under passet');
  $('quit').onclick();
  assert.equal(d.skarm(), 'done');

  await $('again').onclick();
  assert.equal(d.skarm(), 'skal');
  assert.ok(await vantaTills(() => fetch.test.length === 2), 'Igen hämtar');
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('07:30 · Långpass')), 'tjänstens kort för den nya dagen');
  assert.equal($('dagensRad').style.display, 'none');
  const [k] = hem.alla('#dagens .kort');
  assert.equal(k.dataset.k, 'bib:var27-e-langpass');
  k.onclick();
  assert.equal(d.skarm(), 'detalj');
  assert.equal($('dNamn').textContent, 'Vår27 E: Långpass');
});
