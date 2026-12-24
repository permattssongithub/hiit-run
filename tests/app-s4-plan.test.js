/* S4 (D64): planlägena på Hem. Misslyckad hämtning utan sparat svar ger raden "Dagens pass kunde inte
   hämtas" och det fästa passet; gammal ger raden och korten (tom lista: raden och fäst pass); saknas ger
   "Ingen plan hittades" och fäst pass, aldrig korten; ett nytt datum bryter 15-minutersspärren. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { dom, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { VARDEN } from './hjalp/k8.js';
import { s4Fetch, dagens } from './hjalp/s4.js';

test('planlägen och misslyckad hämtning på Hem', { timeout: 60000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  const idb = new IDBFactory();
  const kdb = await oppnaKonfig(idb);
  await kdb.spara(VARDEN);
  /* Ett sparat val från en tidigare session (meta dagens_val) läses vid start. */
  await (await oppnaH3(idb)).skrivAtomiskt({ meta: [{ namn: 'dagens_val', varde: { langpass: { kalla: 'bib', id: 'nelson' } } }] });
  const d = dom();
  const P = [{ titel: 'Långpass', start: '07:30' }];
  const fetch = s4Fetch([{ status: 500 }, { status: 200, kropp: 'trasig' }, dagens('gammal', P), dagens('gammal', []), dagens('saknas', P), dagens('ok', P, '2026-12-24')]);
  miljo({ idb, d, fetch });
  const ur = klocka(Date.UTC(2026, 11, 23, 6, 0));
  const $ = id => d.$(id);
  const nasta = async n => { ur.fram(15 * 60); d.document.dispatchEvent({ type: 'visibilitychange' }); assert.ok(await vantaTills(() => fetch.test.length === n), `hämtning ${n}`); await vanta(30); };
  await import('../js/app.js');

  assert.ok(await vantaTills(() => $('dagensRad').textContent === 'Dagens pass kunde inte hämtas'), 'fel');
  assert.equal($('dagensRad').style.display, '');
  assert.ok($('dagens').innerHTML.includes('Inget pass fäst'));

  await nasta(2);
  assert.equal($('dagensRad').textContent, 'Dagens pass kunde inte hämtas', 'ignorerat svar');

  await nasta(3);
  assert.equal($('dagensRad').textContent, 'Planen kan vara inaktuell');
  assert.ok($('dagens').innerHTML.includes('07:30 · Långpass') && !$('dagens').innerHTML.includes('Inget pass fäst'));
  assert.ok($('dagens').innerHTML.includes('data-k="bib:nelson"'), 'det sparade valet går före namnträffen');

  await nasta(4);
  assert.equal($('dagensRad').textContent, 'Planen kan vara inaktuell');
  assert.ok($('dagens').innerHTML.includes('Inget pass fäst'), 'gammal tom lista: fäst pass');

  await nasta(5);
  assert.equal($('dagensRad').textContent, 'Ingen plan hittades');
  assert.ok($('dagens').innerHTML.includes('Inget pass fäst') && !$('dagens').innerHTML.includes('Långpass'));

  /* Ny dag: spärren bryts direkt, och svaret för den nya dagen visas. */
  ur.fram(17 * 3600); d.document.dispatchEvent({ type: 'visibilitychange' });
  assert.ok(await vantaTills(() => fetch.test.length === 6), 'ny dag hämtar trots spärren');
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('07:30 · Långpass')));
  assert.equal($('dagensRad').style.display, 'none');

  /* Ta bort i Synk: Hem visar det fästa passet direkt. */
  $('synkTaBort').onclick();
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('Inget pass fäst')), 'Ta bort ritar om Hem');
  assert.equal($('dagensRad').textContent, '');
});
