/* S4 fynd 1 och 3: efter hämtningen går det kopplade kortet att trycka på; Välj pass, Byt och valistans
   knappar binds efter varje omritning; valistan med fler än 10 pass har ett sökfält överst med Avbryt
   direkt under, och skrivning filtrerar knapparna utan att fältet ritas om. Levande fejkad DOM. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { dom, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { VARDEN } from './hjalp/k8.js';
import { s4Fetch, dagens, levandeHem, ANTAL_PASS } from './hjalp/s4.js';

test('kopplat kort, Välj pass, sök i valistan, val och Byt med nya element efter varje omritning', { timeout: 60000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  const idb = new IDBFactory();
  const h3 = await oppnaH3(idb);
  await (await oppnaKonfig(idb)).spara(VARDEN);
  const d = dom();
  const hem = levandeHem(d);
  miljo({ idb, d, fetch: s4Fetch([dagens('ok', [{ titel: 'Långpass', start: '07:30' }, { titel: 'Syntetisk tävling', start: null }])]) });
  klocka(Date.UTC(2026, 11, 23, 6, 0));
  const $ = id => d.$(id);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('data-k="bib:var27-e-langpass"')));
  await vanta(100);

  /* Kopplat kort öppnar passet. */
  const [kort] = hem.alla('#dagens .kort');
  assert.equal(typeof kort?.onclick, 'function', 'kopplat kort bundet efter hämtningen');
  kort.onclick();
  assert.equal(d.skarm(), 'detalj');
  assert.equal($('dNamn').textContent, 'Vår27 E: Långpass');
  $('tillbaka').onclick();

  /* Välj pass på det okopplade kortet: alla pass, sökfält överst, Avbryt direkt under, före listan. */
  const [valj] = hem.alla('#dagens [data-valj]');
  assert.equal(typeof valj?.onclick, 'function', 'Välj pass bundet');
  valj.onclick();
  const h = $('dagensVal').innerHTML;
  assert.equal(hem.alla('#dagensVal [data-valt]').length, ANTAL_PASS);
  assert.ok(h.indexOf('id="dagensSok"') > 0 && h.indexOf('id="dagensSok"') < h.indexOf('id="dagensAvbryt"') && h.indexOf('id="dagensAvbryt"') < h.indexOf('data-valt='));
  assert.ok(/<input[^>]*id="dagensSok"[^>]*class="sok"|<input[^>]*class="sok"[^>]*id="dagensSok"/.test(h));

  /* Sök: filtrerar knapparna, fältet och listan ritas inte om. */
  const sok = $('dagensSok'), fore = $('dagensVal').innerHTML, knappar = hem.alla('#dagensVal [data-valt]');
  sok.value = 'nelson';
  sok.oninput();
  assert.equal($('dagensSok'), sok, 'samma fält (fokus och tangentbord står kvar)');
  assert.equal($('dagensVal').innerHTML, fore, 'listan ritas inte om');
  const synliga = knappar.filter(b => b.style.display !== 'none').map(b => b.dataset.valt);
  assert.deepStrictEqual(synliga, ['bib:nelson']);
  sok.value = '';
  sok.oninput();
  assert.equal(knappar.filter(b => b.style.display !== 'none').length, ANTAL_PASS);

  /* Val: sparas, Hem ritas om och det nya kortet är bundet. */
  knappar.find(b => b.dataset.valt === 'bib:nelson').onclick();
  assert.ok(await vantaTills(async () => (await h3.hamtaMeta('dagens_val')) !== null));
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('data-k="bib:nelson"')));
  const nytt = hem.alla('#dagens .kort').find(k => k.dataset.k === 'bib:nelson');
  assert.equal(typeof nytt?.onclick, 'function', 'det nya kopplade kortet är bundet');

  /* Byt på ett kopplat kort och Avbryt. */
  const [byt] = hem.alla('#dagens [data-byt]');
  assert.equal(typeof byt?.onclick, 'function', 'Byt bundet');
  byt.onclick();
  assert.equal(hem.alla('#dagensVal [data-valt]').length, ANTAL_PASS);
  assert.equal(typeof $('dagensAvbryt').onclick, 'function', 'Avbryt bundet');
  $('dagensAvbryt').onclick();
  assert.equal($('dagensVal').innerHTML, '');
  nytt.onclick();
  assert.equal($('dNamn').textContent, 'Nelson');
});
