/* K9 enhet 2 (D61): Slumpa alla i en fejkad DOM med falsk klocka. Ett eget låst pass (kopia av
   HIIT&Run med en skickad post) och förslaget hiit-run. Slumpa alla visar det slumpade passet i
   detaljvyn, döljer knapparna och behåller tempofälten; Tillbaka och avslut sätter valt = null;
   två körningar ≥ 60 s loggas med pass {kalla mina, nytt id, HIIT&Run (slumpad)}, tempot sparas på
   ursprungets nyckel och hiitrun3 (pass, meta) är identiskt före och efter; ursprunget låses inte. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { nyPost, skickadePass } from '../js/redigera.js';
import { post } from './hjalp/k6r.js';
import { dom, element, klocka, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';

const BIB = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass;
const HR = BIB.find(p => p.id === 'hiit-run');
const EGET = { ...structuredClone(HR), id: 'egen-lastpass0000', namn: 'Mitt HIIT&Run', fran_forslag: 'hiit-run' };
const DOLDA = ['dFast', 'dRedigera', 'dKopia', 'dTaBort', 'dTaBortForslag'];

test('Slumpa alla: detaljvy, tempofält, Tillbaka, två körningar, inget i hiitrun3, ursprunget olåst', { timeout: 60000 }, async () => {
  const idb = new IDBFactory();
  const h3 = await oppnaH3(idb), lg = await oppnaLogg(idb);
  await h3.skrivAtomiskt({ pass: [nyPost(EGET, new Date(Date.UTC(2026, 11, 1)))] });
  const skickad = { ...post(1), pass: { kalla: 'mina', id: EGET.id, namn: EGET.namn }, sandning: { lage: 'klar', http: 201 } };
  await lg.sparaKorning(skickad);

  const d = dom();
  const kortBib = element('kortBib', { dataset: { k: 'bib:hiit-run' } }), kortEget = element('kortEget', { dataset: { k: `mina:${EGET.id}` } });
  d.reg.set('.kort', [kortBib, kortEget]);
  const inp = element('tempo', { dataset: { tempo: 'lopning' } }), sel = element('enhet', { dataset: { enhet: 'lopning' }, value: 'minkm' });
  for (const [s, e] of [['[data-tempo]', inp], ['[data-tempo="lopning"]', inp], ['[data-enhet]', sel], ['[data-enhet="lopning"]', sel]]) d.reg.set(s, e);
  const fetch = repoFetch();
  miljo({ idb, d, fetch });
  const ur = klocka();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kortBib.onclick && kortEget.onclick), 'listorna ritades');
  await vanta(50);
  const h3fore = await h3.dumpa();
  const $ = id => d.$(id);

  /* Låst eget pass: Slumpa alla syns och fungerar. */
  kortEget.onclick();
  assert.equal($('dSlumpa').style.display, '');
  assert.equal($('dKopia').style.display, '', 'passet är låst (D49)');
  $('dSegment').innerHTML = '';
  $('dSlumpa').onclick();
  assert.equal($('dNamn').textContent, 'HIIT&Run (slumpad)');
  assert.equal($('dInfo').textContent, 'Slumpat pass – sparas inte i Mina pass');
  for (const id of DOLDA) assert.equal($(id).style.display, 'none', id);
  assert.ok($('dSegment').innerHTML.includes('Block 1'), 'segmenten ritas om med det slumpade passet');

  /* Förslaget: nytt tryck behåller tempofälten, enhetsvalet och minnet; #dVal ritas inte om. */
  kortBib.onclick();
  assert.equal($('dSlumpa').style.display, '');
  assert.equal($('dNamn').textContent, 'HIIT&Run');
  inp.value = '5:1x'; sel.value = 'kmh'; inp.dataset.minneText = '5:18'; inp.dataset.minneS = '318';
  const dValFore = $('dVal').innerHTML;
  $('dSlumpa').onclick();
  $('dSlumpa').onclick();
  assert.deepEqual([inp.value, sel.value, inp.dataset.minneText, inp.dataset.minneS, $('dVal').innerHTML], ['5:1x', 'kmh', '5:18', '318', dValFore]);
  assert.equal($('dNamn').textContent, 'HIIT&Run (slumpad)');

  /* Tillbaka kastar slumpningen: Nytt pass → Avbryt ger skalet, aldrig detaljvyn. */
  $('tillbaka').onclick();
  $('nyttPass').onclick();
  assert.equal(d.skarm(), 'redigera');
  $('rAvbryt').onclick();
  assert.equal(d.skarm(), 'skal');

  /* Två körningar ≥ 60 s. */
  const kor = async n => {
    kortBib.onclick();
    $('dSlumpa').onclick();
    inp.value = '5:00'; sel.value = 'minkm'; delete inp.dataset.minneText; delete inp.dataset.minneS;
    $('go').onclick();
    assert.equal(d.skarm(), 'run');
    ur.fram(61);
    await vanta(400);
    $('quit').onclick();
    assert.equal(d.skarm(), 'done');   // S10h: före Spara pass (förut efter att posten sparats)
    await $('sparaPass').onclick();   // S10h (D78 "6"): posten sparas vid Spara pass (förut direkt när passet slutade)
    assert.ok(await vantaTills(async () => (await lg.allaKorningar()).length === n + 1), `post ${n}`);
    await $('again').onclick();
    $('nyttPass').onclick();
    $('rAvbryt').onclick();
    assert.equal(d.skarm(), 'skal', 'valt = null efter avslut');
  };
  await kor(1);
  await kor(2);

  const poster = (await lg.allaKorningar()).filter(p => p.korning_id !== skickad.korning_id);
  assert.equal(poster.length, 2);
  for (const p of poster) {
    assert.match(p.pass.id, /^egen-[0-9a-f]{12}$/);
    assert.deepEqual(p.pass, { kalla: 'mina', id: p.pass.id, namn: 'HIIT&Run (slumpad)' });
    assert.deepEqual(JSON.parse(p.strang).pass, p.pass);
    assert.notEqual(p.pass.id, 'hiit-run');
  }
  assert.notEqual(poster[0].pass.id, poster[1].pass.id, 'två körningar ger olika pass-id');

  const tempo = (await lg.dumpa()).tempo.filter(t => !t.nyckel.startsWith('global:'));
  assert.deepEqual(tempo.map(t => t.nyckel), ['bib:hiit-run'], 'tempot på ursprungets nyckel');
  assert.equal(tempo[0].tempo.lopning, 300);

  assert.deepStrictEqual(await h3.dumpa(), h3fore, 'hiitrun3: pass och meta orörda');

  for (const p of poster) await lg.satSandning(p.korning_id, { lage: 'klar', http: 201 });
  const last = skickadePass(await lg.allaKorningar());
  assert.ok(!last.has('hiit-run'), 'ursprunget låses inte');
  assert.deepEqual([...last].sort(), [EGET.id, ...poster.map(p => p.pass.id)].sort());
  assert.deepEqual(fetch.ut, []);
});
