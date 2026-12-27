/* S9h 3, 4 och 6 i appen (fejkad DOM). 3: Avbryt efter + Nytt pass går till passlistan, även när ett pass
   nyss var öppet; Avbryt efter Redigera och Redigera som kopia går till passet som förut. 4: misslyckas
   Ta bort i Synk ändras ingenting – Hem, det sparade svaret och minnet står kvar. 6: "Inga träffar." visas
   bara när sökrutan har text. Egen fil, eftersom app.js laddas en gång per process. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBObjectStore } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { BORTTAGNA } from '../js/lista.js';
import { dom, element, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { medPass } from './hjalp/s9.js';
import { VARDEN } from './hjalp/k8.js';
import { s4Fetch, dagens } from './hjalp/s4.js';

const PASS = { id: 'egen-s9h', namn: 'Eget', segment: [{ typ: 'intervall', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }] };

test('Avbryt efter Nytt pass, Redigera och kopia; Ta bort som misslyckas; Inga träffar bara med text', { timeout: 30000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  const idb = await medPass([PASS]);
  const h3 = await oppnaH3(idb);
  await h3.skrivAtomiskt({ meta: [{ namn: BORTTAGNA, varde: ['nelson'] }] });
  h3.stang();
  const kdb = await oppnaKonfig(idb);
  await kdb.spara(VARDEN);
  const d = dom();
  const kort = element('kort', { dataset: { k: `mina:${PASS.id}` } });
  const borttaget = element('kort', { dataset: { k: 'bib:nelson' } });
  d.reg.set('.kort', [kort]);
  d.el.set('mina', element('mina', { querySelectorAll: () => [] }));
  d.el.set('forslag', element('forslag', { querySelectorAll: () => [borttaget] }));
  const fetch = s4Fetch([dagens('ok', [{ titel: 'Långpass', start: '07:30' }])]);
  const m = miljo({ idb, d, fetch });
  klocka(Date.UTC(2026, 11, 23, 6, 0));
  const $ = id => d.$(id);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('07:30 · Långpass')));

  /* 6: tom sökruta ⇒ ingen rad, fast inget förslag syns; text utan träff ⇒ raden. */
  assert.equal(borttaget.style.display, 'none');
  assert.equal($('forslagTom').style.display, 'none', 'tom sökruta: ingen rad');
  $('sok').value = 'zzz'; $('sok').oninput();
  assert.equal($('forslagTom').style.display, '', 'text utan träff: Inga träffar.');
  $('sok').value = '   '; $('sok').oninput();
  assert.equal($('forslagTom').style.display, 'none', 'bara blanksteg räknas inte som text');
  $('sok').value = ''; $('sok').oninput();
  assert.equal($('forslagTom').style.display, 'none');

  /* 3: Avbryt. */
  kort.onclick();
  assert.equal(d.skarm(), 'detalj');
  $('tillbaka').onclick();
  $('nyttPass').onclick();
  assert.equal(d.skarm(), 'redigera');
  assert.equal($('rRubrik').textContent, 'Nytt pass');
  $('rAvbryt').onclick();
  assert.equal(d.skarm(), 'skal', 'Nytt pass → Avbryt: passlistan, inte det senast öppnade passet');
  kort.onclick(); $('dRedigera').onclick();
  assert.equal(d.skarm(), 'redigera');
  $('rAvbryt').onclick();
  assert.equal(d.skarm(), 'detalj', 'Redigera → Avbryt: passet');
  assert.equal($('dNamn').textContent, 'Eget');
  $('dKopia').onclick();
  assert.equal(d.skarm(), 'redigera');
  $('rAvbryt').onclick();
  assert.equal(d.skarm(), 'detalj', 'Redigera som kopia → Avbryt: passet');
  $('tillbaka').onclick();

  /* 4: Ta bort misslyckas ⇒ ingenting ändras. */
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = () => { throw new Error('syntetiskt skrivfel'); };
  let p;
  try { p = $('synkTaBort').onclick(); } finally { IDBObjectStore.prototype.put = put; }
  await p;
  assert.equal(m.rutor.at(-1), 'Konfigurationen kunde inte tas bort.');
  assert.ok($('dagens').innerHTML.includes('07:30 · Långpass'), 'Hem orört');
  assert.equal((await kdb.hamta()).adress, VARDEN.adress);
  assert.notEqual(await kdb.hamtaDagens(), null, 'det sparade svaret står kvar');
  d.flikar[0].onclick();   // Hem ritas om ur minnet
  await vanta(50);
  assert.ok($('dagens').innerHTML.includes('07:30 · Långpass'), 'minnet orört');
  assert.equal(fetch.test.length, 1, 'ingen ny hämtning');
});
