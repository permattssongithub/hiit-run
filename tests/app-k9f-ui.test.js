/* K9 8 (D62) i en fejkad DOM med falsk klocka: tempofältet i min/km skrivs om till m:ss när det
   lämnas (change), inte vid input; km/h och oläsbar text orörda; minnet följer texten; byte till
   km/h efter omskrivning; Slumpa alla och Starta skriver om (Starta före tolkningen), varje fält
   efter sin egen enhet; tempot 10:05 sparas som 605 på ursprungets nyckel. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { dom, element, klocka, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';

test('D62: tempotexten skrivs om när fältet lämnas, vid Slumpa alla och vid Starta', { timeout: 60000 }, async () => {
  const idb = new IDBFactory();
  const lg = await oppnaLogg(idb);
  const d = dom();
  const kortBib = element('kortBib', { dataset: { k: 'bib:hiit-run' } });
  d.reg.set('.kort', [kortBib]);
  const inp = element('tempo', { dataset: { tempo: 'lopning' } }), sel = element('enhet', { dataset: { enhet: 'lopning' }, value: 'minkm' });
  const ett = () => { for (const [s, e] of [['[data-tempo]', inp], ['[data-tempo="lopning"]', inp], ['[data-enhet]', sel], ['[data-enhet="lopning"]', sel]]) d.reg.set(s, e); };
  ett();
  const fetch = repoFetch();
  const m = miljo({ idb, d, fetch });
  const ur = klocka();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kortBib.onclick), 'listan ritades');
  await vanta(50);
  const $ = id => d.$(id);
  const minne = () => [inp.dataset.minneText, inp.dataset.minneS];
  const satt = (text, mt, ms) => { inp.value = text; if (mt === undefined) { delete inp.dataset.minneText; delete inp.dataset.minneS; } else { inp.dataset.minneText = mt; inp.dataset.minneS = ms; } };

  kortBib.onclick();
  await vanta(50);
  assert.equal(sel.value, 'minkm');
  assert.equal(typeof inp.onchange, 'function');

  /* input skriver inte om; change gör det. */
  satt('501');
  inp.oninput?.();
  assert.equal(inp.value, '501', 'ingen omskrivning medan Per skriver');
  inp.onchange();
  assert.deepEqual([inp.value, ...minne()], ['5:01', '5:01', '301']);
  for (const [t, ut, s] of [['1005', '10:05', '605'], ['5,01', '5:01', '301'], [' 518 ', '5:18', '318']]) {
    satt(t); inp.onchange();
    assert.deepEqual([inp.value, ...minne()], [ut, ut, s], t);
  }

  /* Byte till km/h efter omskrivning räknar från det exakta värdet. */
  satt('501'); inp.onchange();
  sel.value = 'kmh'; sel.onchange();
  assert.deepEqual([inp.value, ...minne()], ['12,0', '12,0', '301']);

  /* km/h skrivs aldrig om. */
  satt('10,50', '12,0', '301'); inp.onchange();
  assert.deepEqual([inp.value, ...minne()], ['10,50', '12,0', '301']);
  sel.value = 'minkm'; sel.dataset.fore = 'minkm';

  /* Oläsbar text och minnet orörda. */
  satt('5:1x', '5:18', '318.4'); inp.onchange();
  assert.deepEqual([inp.value, ...minne()], ['5:1x', '5:18', '318.4']);
  satt('', '5:18', '318.4'); inp.onchange();
  assert.deepEqual([inp.value, ...minne()], ['', '5:18', '318.4']);

  /* Minnet: samma text behåller det exakta värdet, annan text ger nytt minne. */
  satt('5:18', '5:18', '318.4'); inp.onchange();
  assert.deepEqual([inp.value, ...minne()], ['5:18', '5:18', '318.4']);
  satt('5:20', '5:18', '318.4'); inp.onchange();
  assert.deepEqual([inp.value, ...minne()], ['5:20', '5:20', '320']);

  /* Två tempofält: varje fält efter sin egen enhet (det andra i km/h). */
  const inpX = element('tempoX', { dataset: { tempo: 'x' } }), selX = element('enhetX', { dataset: { enhet: 'x' }, value: 'kmh' });
  d.reg.set('[data-tempo]', [inp, inpX]); d.reg.set('[data-enhet]', [sel, selX]);
  d.reg.set('[data-tempo="x"]', inpX); d.reg.set('[data-enhet="x"]', selX);
  kortBib.onclick();
  await vanta(50);
  sel.value = 'minkm'; selX.value = 'kmh';
  satt('501'); inpX.value = '600';
  inpX.onchange(); inp.onchange();
  assert.deepEqual([inp.value, inpX.value], ['5:01', '600']);

  /* Slumpa alla skriver om fält som inte lämnats. */
  satt('501'); inpX.value = '600';
  $('dSlumpa').onclick();
  assert.equal($('dNamn').textContent, 'HIIT&Run (slumpad)');
  assert.deepEqual([inp.value, ...minne(), inpX.value], ['5:01', '5:01', '301', '600']);

  /* Starta skriver om före tolkningen: även när ett annat fält är oläsbart och starten avbryts. */
  satt('501'); inpX.value = '5:1x'; selX.value = 'minkm';
  $('go').onclick();
  assert.equal(m.rutor.length, 1, 'oläsbart tempo ger felruta');
  assert.notEqual(d.skarm(), 'run');
  assert.deepEqual([inp.value, inpX.value], ['5:01', '5:1x']);
  m.rutor.length = 0;

  /* Ett fält igen: Starta med 1005 ger 10:05 och 605 sparat på ursprungets nyckel. */
  ett();
  d.reg.delete('[data-tempo="x"]'); d.reg.delete('[data-enhet="x"]');
  kortBib.onclick();
  await vanta(50);
  sel.value = 'minkm';
  satt('1005');
  $('go').onclick();
  assert.deepEqual(m.rutor, []);
  assert.equal(d.skarm(), 'run');
  assert.deepEqual([inp.value, ...minne()], ['10:05', '10:05', '605']);
  ur.fram(61);
  await vanta(400);
  $('quit').onclick();
  await $('sparaPass').onclick();   // S10h (D78 "6"): posten sparas vid Spara pass (förut direkt när passet slutade)
  assert.ok(await vantaTills(async () => (await lg.allaKorningar()).length === 1), 'posten sparades');
  const tempo = (await lg.dumpa()).tempo.filter(t => !t.nyckel.startsWith('global:'));
  assert.deepEqual(tempo.map(t => [t.nyckel, t.tempo.lopning]), [['bib:hiit-run', 605]]);
  assert.deepEqual(fetch.ut, []);
});
