/* K9 C5 (D61): efter en slumpning ska detaljvyn för nästa pass visa alla knappar i rätt läge igen –
   "Fäst som dagens pass" syns alltid, och Ta bort, Redigera, Ta bort förslaget och Redigera som kopia
   följer passets typ (eget olåst, eget låst, förslag). Tre vägar: ett annat pass öppnas direkt, via
   Tillbaka och efter en avslutad körning (≥ 60 s). Fejkad DOM, falsk klocka. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { nyPost } from '../js/redigera.js';
import { post } from './hjalp/k6r.js';
import { dom, element, klocka, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';

const HR = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass.find(p => p.id === 'hiit-run');
const OLAST = { ...structuredClone(HR), id: 'egen-olast000000', namn: 'Olåst', fran_forslag: 'hiit-run' };
const LAST = { ...structuredClone(HR), id: 'egen-last0000000', namn: 'Låst', fran_forslag: 'hiit-run' };
const VANTAT = {
  olast: { dFast: '', dTaBort: '', dRedigera: '', dTaBortForslag: 'none', dKopia: 'none' },
  last: { dFast: '', dTaBort: '', dRedigera: '', dTaBortForslag: 'none', dKopia: '' },
  forslag: { dFast: '', dTaBort: 'none', dRedigera: '', dTaBortForslag: '', dKopia: 'none' },
};

test('efter en slumpning: Fäst och de fyra knapparna i rätt läge – direkt, via Tillbaka och efter avslut', { timeout: 60000 }, async () => {
  const idb = new IDBFactory();
  const h3 = await oppnaH3(idb), lg = await oppnaLogg(idb);
  await h3.skrivAtomiskt({ pass: [nyPost(OLAST), nyPost(LAST)] });
  await lg.sparaKorning({ ...post(1), pass: { kalla: 'mina', id: LAST.id, namn: LAST.namn }, sandning: { lage: 'klar', http: 201 } });
  const d = dom();
  const kort = { forslag: element('k1', { dataset: { k: 'bib:hiit-run' } }), olast: element('k2', { dataset: { k: `mina:${OLAST.id}` } }), last: element('k3', { dataset: { k: `mina:${LAST.id}` } }) };
  d.reg.set('.kort', Object.values(kort));
  miljo({ idb, d, fetch: repoFetch() });
  const ur = klocka();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => Object.values(kort).every(k => k.onclick)));
  await vanta(50);
  const $ = id => d.$(id);
  const kontrollera = vag => {
    for (const typ of ['olast', 'last', 'forslag']) {
      kort[typ].onclick();
      for (const [id, varde] of Object.entries(VANTAT[typ])) assert.equal($(id).style.display, varde, `${vag} · ${typ} · ${id}`);
    }
  };
  const slumpa = typ => {
    kort[typ].onclick();
    $('dSlumpa').onclick();
    assert.equal($('dFast').style.display, 'none', 'slumpat pass: Fäst dold');
  };

  slumpa('forslag');
  kontrollera('direkt');

  slumpa('olast');
  $('tillbaka').onclick();
  kontrollera('via Tillbaka');

  slumpa('last');
  $('go').onclick();
  ur.fram(61);
  await vanta(400);
  $('quit').onclick();
  await $('sparaPass').onclick();   // S10h (D78 "6"): posten sparas vid Spara pass (förut direkt när passet slutade)
  assert.ok(await vantaTills(async () => (await lg.allaKorningar()).length === 2), 'körningen loggades');
  await $('again').onclick();
  kontrollera('efter avslut');
});
