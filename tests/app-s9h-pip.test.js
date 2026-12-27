/* S9h (D35): i appen (app.js och diagnos.js tillsammans). PÅ under Mer gör att återställningen vägrar
   med texten om Pip; AV igen gör appen tom, och återställningen går igenom. En återställd inställning
   PÅ gäller direkt: kryssrutan ikryssad och klippet spelas vid nästa start av pass, utan omstart.
   Egen fil, eftersom app.js laddas en gång per process. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { dom, element, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { klockaIsar } from './hjalp/s9.js';
import { ljudMiljo } from './hjalp/ljud.js';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { byggExport } from '../js/k3.js';
import { nyPost } from '../js/redigera.js';

const PASS = { id: 'egen-pip', namn: 'Pip', segment: [{ typ: 'intervall', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }] };

async function exporttext() {
  const idb = new IDBFactory();
  const h3 = await oppnaH3(idb), lg = await oppnaLogg(idb);
  await h3.skrivAtomiskt({ pass: [nyPost(PASS, new Date(Date.UTC(2026, 11, 1)))] });
  await lg.sparaPip(true);
  return (await byggExport({ lasKalla: () => null, lagring: h3, logglagring: lg })).fil.text;
}

test('Pip PÅ ger vägran, AV gör appen tom; återställd PÅ gäller direkt i kryssrutan och vid nästa pass', { timeout: 30000 }, async () => {
  const text = await exporttext();
  const idb = new IDBFactory();
  const d = dom();
  const kort = element('kort', { dataset: { k: `mina:${PASS.id}` } });
  d.reg.set('.kort', [kort]);
  const m = miljo({ idb, d, fetch: repoFetch() });
  const env = ljudMiljo();
  globalThis.window = env;
  const ur = klockaIsar();
  const $ = id => d.$(id);
  $('k3Fil').files = [{ name: 'syntetisk.json', text: async () => text }];
  await import('../js/app.js');
  await import('../js/diagnos.js');
  assert.ok(await vantaTills(() => typeof $('k3Fil').onchange === 'function'));
  await vanta(50);
  assert.equal($('pipTyst').checked, false);

  $('pipTyst').checked = true; await $('pipTyst').onchange();
  await $('k3Fil').onchange();
  assert.equal(m.rutor.at(-1), 'Appen är inte tom: Pip även i tyst läge är på (tempo) – stäng av den under Mer och försök igen. Inget har skrivits.');

  $('pipTyst').checked = false; await $('pipTyst').onchange();
  assert.deepStrictEqual((await (await oppnaLogg(idb)).dumpa()).tempo, [], 'AV: posten borttagen');
  await $('k3Fil').onchange();
  assert.match(m.rutor.at(-1), /^Återställt: 1 pass, 0 loggposter, 1 tempoposter/);
  assert.ok(await vantaTills(() => $('pipTyst').checked === true), 'kryssrutan följer den återställda inställningen');

  d.flikar[1].onclick();   // Pass: listan läses om
  await vanta(50);
  env.logg.length = 0;
  kort.onclick(); $('go').onclick();
  assert.equal(d.skarm(), 'run');
  assert.deepStrictEqual(env.logg.map(x => x[0]).slice(0, 4), ['blob', 'url', 'audio', 'play'], 'PÅ: klippet som v21');
  assert.equal(env.navigator.audioSession.type, 'playback');
  ur.fram(1); $('next').onclick();
  assert.ok(await vantaTills(() => d.skarm() === 'done'));
});
