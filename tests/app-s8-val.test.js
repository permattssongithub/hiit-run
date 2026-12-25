/* S8b (D69, fynd 2–3): den öppna valistan minns titeln, inte radens nummer. En ny rad före den valda
   ändrar inte listan; en omritning av Hem (hämtning, fästning) rör inte en oförändrad lista – samma ruta,
   texten, filtret och fokus står kvar. Ändras listan (Per: titeln som den visas och kalla, id och namn
   för varje pass – här byter ett eget pass namn i editorn medan listan är öppen) ritas den om med texten,
   filtret och fokus kvar och det nya namnet. Valet sparas på den minda titeln; försvinner titeln ur svaret
   stängs listan. Knapparna går att trycka på efter varje omritning. Levande DOM, falsk fetch (D29). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { nyPost } from '../js/redigera.js';
import { titelNyckel } from '../js/koppling.js';
import { dom, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { VARDEN } from './hjalp/k8.js';
import { s4Fetch, dagens, levandeHem, ANTAL_PASS } from './hjalp/s4.js';

const BIB = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass;
const EGET = { ...structuredClone(BIB.find(p => p.id === 'hiit-run')), id: 'egen-s8val0000000', namn: 'Mitt syntetiska pass' };
delete EGET.fran_forslag;
const TAV = 'Syntetisk tävling', MORGON = 'Syntetisk morgon';

test('valistan: titeln, ingen omritning när listan är oförändrad, omritning med text, filter och fokus när den ändras', { timeout: 60000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  const ur = klocka(Date.UTC(2026, 11, 23, 6, 0));
  const idb = new IDBFactory();
  const h3 = await oppnaH3(idb);
  await h3.skrivAtomiskt({ pass: [nyPost(EGET, new Date(Date.UTC(2026, 11, 1)))] });
  await (await oppnaKonfig(idb)).spara(VARDEN);
  const d = dom();
  const hem = levandeHem(d, { lista: ['bib:nelson', `mina:${EGET.id}`] });
  const fetch = s4Fetch([
    dagens('ok', [{ titel: TAV, start: '08:00' }]),
    dagens('ok', [{ titel: MORGON, start: '06:00' }, { titel: TAV, start: '08:00' }]),
    dagens('ok', [{ titel: MORGON, start: '06:00' }]),
  ]);
  miljo({ idb, d, fetch });
  const $ = id => d.$(id);
  const knappar = () => hem.alla('#dagensVal [data-valt]');
  const synliga = () => knappar().filter(b => b.style.display !== 'none').map(b => b.dataset.valt);
  const nasta = async n => { ur.fram(15 * 60); d.document.dispatchEvent({ type: 'visibilitychange' }); assert.ok(await vantaTills(() => fetch.test.length === n), `hämtning ${n}`); await vanta(40); };
  await import('../js/app.js');
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('data-valj="0"')));
  await vanta(50);

  /* Listan öppen för titeln; skriv i sökrutan med fokus. */
  hem.alla('#dagens [data-valj]')[0].onclick();
  const ds = $('dagensSok');
  assert.ok($('dagensVal').innerHTML.startsWith(`<p class="sub">Välj pass för ${TAV}</p>`));
  assert.equal(knappar().length, ANTAL_PASS + 1);
  ds.focus();
  ds.value = 'syntetiska';
  ds.oninput();
  assert.deepStrictEqual(synliga(), [`mina:${EGET.id}`]);
  const html = $('dagensVal').innerHTML;
  const fore = ds.fokus;

  /* Ny rad före den valda: samma titel, ingen omritning. */
  await nasta(2);
  assert.ok($('dagens').innerHTML.includes('data-valj="1"'), 'två rader');
  assert.equal($('dagensSok'), ds, 'samma ruta');
  assert.equal($('dagensVal').innerHTML, html);
  assert.equal(ds.value, 'syntetiska');
  assert.deepStrictEqual(synliga(), [`mina:${EGET.id}`]);
  assert.equal(ds.fokus, fore, 'fokus inte flyttat');
  assert.equal($('dagensSokRensa').hidden, false);

  /* Fästning ritar om Hem: listan orörd. */
  hem.lista('bib:nelson').onclick();
  await $('dFast').onclick();
  $('tillbaka').onclick();
  assert.equal($('dagensSok'), ds, 'samma ruta efter fästning');
  assert.equal(ds.value, 'syntetiska');
  assert.deepStrictEqual(synliga(), [`mina:${EGET.id}`]);

  /* Eget pass byter namn i editorn medan listan är öppen: listan ritas om med texten, filtret och fokus. */
  hem.lista(`mina:${EGET.id}`).onclick();
  $('dRedigera').onclick();
  const el = { dataset: { h: 'pass', falt: 'namn' }, value: 'Mitt syntetiska pass två', tagName: 'INPUT' };
  for (const [t, f] of $('rForm').lyss) if (t === 'change') f({ target: { closest: () => el } });
  await $('rSpara').onclick();
  assert.equal(d.skarm(), 'detalj');
  $('tillbaka').onclick();
  const ny = $('dagensSok');
  assert.notEqual(ny, ds, 'listan ritades om');
  assert.ok($('dagensVal').innerHTML.includes('Mitt syntetiska pass två</button>'), 'det nya namnet');
  assert.ok(!$('dagensVal').innerHTML.includes('Mitt syntetiska pass</button>'), 'inte det gamla');
  assert.ok($('dagensVal').innerHTML.startsWith(`<p class="sub">Välj pass för ${TAV}</p>`));
  assert.equal(ny.value, 'syntetiska', 'texten kvar');
  assert.deepStrictEqual(synliga(), [`mina:${EGET.id}`], 'filtret kvar');
  assert.equal($('dagensSokRensa').hidden, false);
  assert.ok(ny.fokus >= 1 && d.document.activeElement === ny, 'fokus kvar');

  /* Valet efter omritningen: sparas på den minda titeln. */
  knappar().find(b => b.dataset.valt === `mina:${EGET.id}`).onclick();
  assert.ok(await vantaTills(async () => !!(await h3.hamtaMeta('dagens_val'))?.[titelNyckel(TAV)]));
  assert.deepStrictEqual(await h3.hamtaMeta('dagens_val'), { [titelNyckel(TAV)]: { kalla: 'mina', id: EGET.id } });
  assert.equal($('dagensVal').innerHTML, '', 'listan stängd efter valet');

  /* Byt öppnar listan igen; titeln försvinner ur svaret: listan stängs. */
  const byt = hem.alla('#dagens [data-byt]');
  assert.equal(byt.length, 1);
  byt[0].onclick();
  assert.ok($('dagensVal').innerHTML.startsWith(`<p class="sub">Välj pass för ${TAV}</p>`));
  await nasta(3);
  assert.equal($('dagensVal').innerHTML, '', 'titeln saknas: listan stängd');
  assert.equal(d.el.has('dagensSok'), false, 'ingen sökruta');
});
