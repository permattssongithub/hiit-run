/* S7c (D68): knappen som tömmer sökrutan, under Pass (#sok) och i valistan (#dagensSok). Syns bara när rutan
   har text – vid input, när listorna ritas och vid start (webbläsaren kan behålla text); mousedown får
   preventDefault (rutan behåller fokus och tangentbordet står kvar); tryck tömmer rutan, uppdaterar listan
   direkt utan omritning, döljer knappen och ger rutan fokus. Levande DOM, falsk fetch. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { dom, element, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { VARDEN } from './hjalp/k8.js';
import { s4Fetch, dagens, levandeHem, ANTAL_PASS } from './hjalp/s4.js';

const synliga = lista => lista.filter(b => b.style.display !== 'none').map(b => b.dataset.k ?? b.dataset.valt);
function tryck(knapp) {
  let hindrad = 0;
  knapp.onmousedown({ preventDefault: () => { hindrad++; } });
  knapp.onclick();
  return hindrad;
}

test('#sok och #dagensSok: knappen syns med text (även vid start), tömmer, uppdaterar direkt, behåller fokus', { timeout: 60000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  klocka(Date.UTC(2026, 11, 23, 6, 0));
  const idb = new IDBFactory();
  await (await oppnaKonfig(idb)).spara(VARDEN);
  const d = dom();
  const hem = levandeHem(d);
  const forslag = ['bib:nelson', 'bib:hiit-run'].map(k => element('kort', { dataset: { k }, style: {} }));
  d.$('forslag').querySelectorAll = () => forslag;
  const sok = d.$('sok'), rensa = d.$('sokRensa');
  let fokus = 0;
  sok.focus = () => { fokus++; };
  sok.value = 'nelson';   // webbläsaren behöll texten
  miljo({ idb, d, fetch: s4Fetch([dagens('ok', [{ titel: 'Syntetisk tävling', start: null }])]) });
  const $ = id => d.$(id);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('data-valj="0"')));
  await vanta(50);

  /* Pass: text kvar vid start ⇒ knappen syns och listan är filtrerad. */
  assert.equal(rensa.hidden, false, 'vid start med text i rutan');
  assert.deepStrictEqual(synliga(forslag), ['bib:nelson']);
  const fore = $('forslag').innerHTML;
  assert.equal(tryck(rensa), 1, 'mousedown får preventDefault');
  assert.equal(sok.value, '');
  assert.deepStrictEqual(synliga(forslag), ['bib:nelson', 'bib:hiit-run'], 'listan uppdateras direkt');
  assert.equal($('forslag').innerHTML, fore, 'ingen omritning');
  assert.equal(rensa.hidden, true);
  assert.equal(fokus, 1, 'rutan får fokus');
  sok.value = 'hiit';
  sok.oninput();
  assert.equal(rensa.hidden, false, 'vid input');
  sok.value = '';
  sok.oninput();
  assert.equal(rensa.hidden, true);
  sok.value = 'x';
  $('tillbaka').onclick();   // ritaListor
  assert.equal(rensa.hidden, false, 'när listorna ritas');
  sok.value = '';
  sok.oninput();

  /* Valistan. */
  hem.alla('#dagens [data-valj]')[0].onclick();
  const ds = $('dagensSok'), dr = $('dagensSokRensa');
  assert.ok(ds && dr, 'rutan och knappen finns');
  let dfokus = 0;
  ds.focus = () => { dfokus++; };
  const knappar = hem.alla('#dagensVal [data-valt]');
  assert.equal(knappar.length, ANTAL_PASS);
  assert.equal(dr.hidden, true, 'tom ruta: dold');
  ds.value = 'nelson';
  ds.oninput();
  assert.equal(dr.hidden, false);
  assert.deepStrictEqual(synliga(knappar), ['bib:nelson']);
  const html = $('dagensVal').innerHTML;
  assert.equal(tryck(dr), 1, 'mousedown får preventDefault');
  assert.equal(ds.value, '');
  assert.equal(synliga(knappar).length, ANTAL_PASS, 'listan uppdateras direkt');
  assert.equal($('dagensVal').innerHTML, html, 'ingen omritning');
  assert.equal($('dagensSok'), ds, 'samma ruta');
  assert.equal(dr.hidden, true);
  assert.equal(dfokus, 1, 'rutan får fokus');
});
