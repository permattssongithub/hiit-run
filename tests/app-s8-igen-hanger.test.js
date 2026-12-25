/* S8b (Per 2026-12-25): Igen väntar inte in hämtningen – skalet och Hem visas direkt även när hämtningen
   aldrig svarar. Falsk fetch (D29). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { dom, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { VARDEN } from './hjalp/k8.js';
import { s4Fetch, levandeHem, langaTimers } from './hjalp/s4.js';

test('Igen med en hämtning som aldrig svarar: skalet och Hem för den nya dagen visas ändå', { timeout: 60000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  const ur = klocka(Date.UTC(2026, 11, 23, 22, 59, 0));
  const timers = langaTimers();
  const idb = new IDBFactory();
  await (await oppnaKonfig(idb)).spara(VARDEN);
  const d = dom();
  const hem = levandeHem(d, { lista: ['bib:nelson'] });
  const fetch = s4Fetch([{ status: 204 }, { hanger: true }]);
  miljo({ idb, d, fetch });
  const $ = id => d.$(id);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => fetch.test.length === 1 && $('dagensRad').textContent === 'Inget pass planerat i dag'));
  await vanta(50);
  hem.lista('bib:nelson').onclick();
  $('go').onclick();
  ur.fram(70);
  await vanta(100);
  timers[0].f();
  await vanta(50);
  $('quit').onclick();

  const svar = await Promise.race([Promise.resolve($('again').onclick()).then(() => 'klar'), vanta(2000).then(() => 'hänger')]);
  assert.equal(svar, 'klar', 'Igen väntar inte in hämtningen');
  assert.equal(d.skarm(), 'skal');
  assert.ok(await vantaTills(() => fetch.test.length === 2), 'hämtningen har startat');
  assert.equal($('dagensRad').style.display, 'none', 'gårdagens rad visas inte');
  assert.ok($('dagens').innerHTML.includes('Inget pass fäst'), 'Hem för den nya dagen');
});
