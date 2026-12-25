/* S4 (D64): Dagens pass på Hem i en fejkad DOM med falsk klocka och falsk fetch. Start hämtar en gång
   med samma anrop som Testa anslutning; kopplat kort öppnar passet, okopplat har Välj pass; valet sparas
   i meta dagens_val och följer exporten, svaret gör det inte; synlig inom 15 min hämtar inte, efter 15 min
   hämtar; 204 visar det fästa passet; ingen hämtning under pågående pass; Ta bort skriver bort svaret. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { byggExport } from '../js/k3.js';
import { dom, element, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { VARDEN } from './hjalp/k8.js';
import { s4Fetch, dagens, ANTAL_PASS } from './hjalp/s4.js';

test('Dagens pass på Hem: hämtning, kort, Välj pass, Byt, spärr, 204, pass pågår, export och Ta bort', { timeout: 60000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  const idb = new IDBFactory();
  const h3 = await oppnaH3(idb), lg = await oppnaLogg(idb), kdb = await oppnaKonfig(idb);
  await kdb.spara(VARDEN);
  const d = dom();
  const valj = element('valj', { dataset: { valj: '1' } }), byt = element('byt', { dataset: { byt: '0' } }), valt = element('valt', { dataset: { valt: 'bib:nelson' } });
  const kort = element('kort', { dataset: { k: 'bib:var27-e-langpass' } });
  d.reg.set('#dagens [data-valj]', valj); d.reg.set('#dagens [data-byt]', byt); d.reg.set('#dagensVal [data-valt]', valt); d.reg.set('#dagens .kort', kort); d.reg.set('.kort', kort);
  const fetch = s4Fetch([dagens('ok', [{ titel: 'Syntetisk <tävling>', start: null }, { titel: 'Långpass', start: '07:30' }]), { status: 204 }, { status: 204 }]);
  miljo({ idb, d, fetch });
  const ur = klocka(Date.UTC(2026, 11, 23, 6, 0));
  const $ = id => d.$(id);
  const synlig = () => d.document.dispatchEvent({ type: 'visibilitychange' });
  await import('../js/app.js');

  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('data-k="bib:var27-e-langpass"')), 'kopplat kort');
  assert.equal(fetch.test.length, 1, 'start hämtar en gång');
  const { signal, ...init } = fetch.test[0].init;
  assert.deepStrictEqual(init, { method: 'GET', headers: { Authorization: `Bearer ${VARDEN.token}` }, redirect: 'error', cache: 'no-store' });
  const h = $('dagens').innerHTML;
  assert.ok(h.indexOf('07:30 · Långpass') < h.indexOf('Syntetisk &lt;tävling&gt;') && !h.includes('<tävling>'));
  assert.ok(h.includes('data-byt="0"') && h.includes('data-valj="1"') && !h.includes('Inget pass fäst'));
  assert.equal($('dagensRad').style.display, 'none');
  assert.equal(typeof kort.onclick, 'function', 'det kopplade kortet öppnar passet som andra kort');

  /* Välj pass: ingen träff ⇒ alla kandidater; valet sparas och kortet kopplas. */
  valj.onclick();
  assert.ok($('dagensVal').innerHTML.startsWith('<p class="sub">Välj pass för Syntetisk &lt;tävling&gt;</p>'));
  assert.equal($('dagensVal').innerHTML.split('data-valt=').length - 1, ANTAL_PASS);
  valt.onclick();
  assert.ok(await vantaTills(async () => (await h3.hamtaMeta('dagens_val')) !== null));
  assert.deepStrictEqual(await h3.hamtaMeta('dagens_val'), { 'syntetisk tavling': { kalla: 'bib', id: 'nelson' } });
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('data-k="bib:nelson"')));
  assert.equal($('dagensVal').innerHTML, '');

  /* Byt: alla pass, Avbryt stänger. */
  byt.onclick();
  assert.equal($('dagensVal').innerHTML.split('data-valt=').length - 1, ANTAL_PASS);
  $('dagensAvbryt').onclick();
  assert.equal($('dagensVal').innerHTML, '');

  /* Exporten har valet men inte svaret. */
  const exp = (await byggExport({ lasKalla: () => null, lagring: h3, logglagring: lg })).fil.text;
  assert.ok(exp.includes('dagens_val') && exp.includes('syntetisk tavling'));
  assert.ok(!exp.includes('Syntetisk <tävling>') && !exp.includes('07:30'));

  /* Spärren: synlig inom 15 min hämtar inte, efter 15 min hämtar; 204 ⇒ fäst pass. */
  ur.fram(14 * 60); synlig(); await vanta(50);
  assert.equal(fetch.test.length, 1);
  ur.fram(60); synlig();
  assert.ok(await vantaTills(() => fetch.test.length === 2));
  assert.ok(await vantaTills(() => $('dagensRad').textContent === 'Inget pass planerat i dag'), '204: raden (S7b, D67)');
  assert.equal($('dagensRad').style.display, '');
  assert.equal($('dagens').innerHTML, '', '204 utan fäst pass: ingen text om att fästa (S7b)');

  /* Pågående pass: ingen hämtning. */
  kort.onclick();
  $('go').onclick();
  assert.equal(d.skarm(), 'run');
  ur.fram(20 * 60); synlig(); await vanta(50);
  assert.equal(fetch.test.length, 2, 'ingen hämtning under pass');

  /* Ta bort: svaret skrivs bort och Hem visar fäst pass. */
  $('synkTaBort').onclick();
  assert.ok(await vantaTills(async () => (await kdb.hamta()).adress === null));
  assert.equal(await kdb.hamtaDagens(), null);
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('Inget pass fäst')));

  /* Passet avslutas (timern stoppas). */
  $('quit').onclick();
  assert.equal(d.skarm(), 'done');
  assert.deepStrictEqual(fetch.ut, [], 'inget annat nätanrop');
});
