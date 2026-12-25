/* S7a (D67): dygnsskifte utan synkkonfiguration. Timern för midnatt sätts till nästa lokala midnatt + 1 s
   (unref) och ritar om Hem när den löser ut, och sätts på nytt; när appen blir synlig en ny dag ritas Hem om. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { dom, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { VARDEN } from './hjalp/k8.js';
import { s4Fetch, levandeHem, langaTimers } from './hjalp/s4.js';

const H = 3600000;

test('midnatt och synlig ny dag ritar om Hem; timern sätts på nytt', { timeout: 60000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  const ur = klocka(Date.UTC(2026, 11, 23, 6, 0));   // 07:00 lokal tid
  const timers = langaTimers();
  const idb = new IDBFactory();
  const h3 = await oppnaH3(idb);
  await h3.skrivAtomiskt({ meta: [{ namn: 'fast', varde: { kalla: 'bib', id: 'nelson', datum: '2026-12-23' } }] });
  const d = dom();
  const hem = levandeHem(d, { lista: ['bib:nelson'] });
  miljo({ idb, d, fetch: s4Fetch([]) });
  const $ = id => d.$(id);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('data-k="bib:nelson"')));
  await vanta(50);

  assert.equal(timers.length, 1, 'en timer för midnatt');
  assert.equal(timers[0].ms, 17 * H + 1000);
  assert.equal(timers[0].unrefad, true);

  ur.fram(17 * 3600 + 1);
  timers[0].f();
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('Inget pass fäst')), 'midnatt ritar om Hem');
  assert.equal(timers.length, 2, 'timern sätts på nytt');
  assert.equal(timers[1].ms, 24 * H - 1000 + 1000);

  /* Fäst för den nya dagen; appen ligger i bakgrunden över nästa midnatt och blir synlig. */
  hem.lista('bib:nelson').onclick();
  await $('dFast').onclick();
  $('tillbaka').onclick();
  assert.ok($('dagens').innerHTML.includes('data-k="bib:nelson"'));
  ur.fram(24 * 3600);
  d.document.hidden = false;
  d.document.dispatchEvent({ type: 'visibilitychange' });
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('Inget pass fäst')), 'synlig en ny dag ritar om Hem utan konfiguration');
});

/* Med konfiguration och en hämtning som aldrig svarar (dagensHamtar): hämtningen ritar inte om Hem, så
   synlig en ny dag måste rita om Hem på egen väg (nyDag). Ny instans av appen i samma process. */
test('synlig en ny dag medan hämtningen hänger: Hem ritas om ändå', { timeout: 60000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  const ur = klocka(Date.UTC(2026, 11, 23, 6, 0));
  langaTimers();
  const idb = new IDBFactory();
  await (await oppnaH3(idb)).skrivAtomiskt({ meta: [{ namn: 'fast', varde: { kalla: 'bib', id: 'nelson', datum: '2026-12-23' } }] });
  await (await oppnaKonfig(idb)).spara(VARDEN);
  const d = dom();
  levandeHem(d, { lista: ['bib:nelson'] });
  const fetch = s4Fetch([{ status: 204 }, { hanger: true }]);
  miljo({ idb, d, fetch });
  const $ = id => d.$(id);
  await import('../js/app.js?hanger');
  assert.ok(await vantaTills(() => fetch.test.length === 1 && $('dagens').innerHTML.includes('data-k="bib:nelson"')));
  await vanta(50);

  ur.fram(24 * 3600);
  d.document.hidden = false;
  d.document.dispatchEvent({ type: 'visibilitychange' });
  assert.ok(await vantaTills(() => fetch.test.length === 2), 'den nya dagen hämtas (och hänger)');
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('Inget pass fäst')), 'Hem ritas om trots att hämtningen hänger');
});
