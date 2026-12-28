/* S10g2 (D79 "5"): ljudet i appen – två pass i rad ger två AudioContext (det första stängt, startpipet till det
   nya), ett knapptryck väcker ett AudioContext som inte går, raden under Mer visar senaste passets ljud och
   källtexten: ljudstyrningen skapas i klicket, varje knapp i körvyn väcker ljudet, slutet stänger efter slutpipet. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dom, element, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { klockaIsar, medPass } from './hjalp/s9.js';
import { ljudMiljo } from './hjalp/ljud.js';
import { PIP } from '../js/knappar.js';

const PASS = { id: 'egen-ljud10', namn: 'Ljud', segment: [{ typ: 'intervall', varv: 2, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }] };

test('två pass i rad, väckning vid knapptryck och raden under Mer', { timeout: 30000 }, async () => {
  const idb = await medPass([PASS]);
  const d = dom();
  const kort = element('kort', { dataset: { k: `mina:${PASS.id}` } });
  d.reg.set('.kort', [kort]);
  miljo({ idb, d, fetch: repoFetch() });
  const env = ljudMiljo();
  globalThis.window = env;
  const ur = klockaIsar();
  const riktig = globalThis.setInterval;   // passets klocka får inte hålla processen vid liv när ett assert faller
  globalThis.setInterval = (...a) => { const x = riktig(...a); x.unref?.(); return x; };
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  await vanta(50);
  const $ = id => d.$(id);
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /<p class="sub" id="ljudStatus" hidden><\/p>/, 'dold tills ett pass startats');

  kort.onclick(); $('go').onclick();
  const ac1 = env.kontexter.at(-1);
  assert.equal($('ljudStatus').hidden, false);
  assert.match($('ljudStatus').textContent, /^Senaste passets ljud: igång · 0 återstarter · senaste pip \d\d:\d\d:\d\d$/);
  ac1.state = 'interrupted';
  ac1.resume = () => { env.logg.push(['resume']); return Promise.resolve(); };   // som i iOS: inte running direkt
  env.logg.length = 0;
  ur.fram(1); $('next').onclick();   // knapptrycket väcker (resume) och fasens pip väcker igen i stället för att spelas
  assert.deepStrictEqual(env.logg.map(x => x[0]), ['resume', 'resume'], 'inget pip i efterhand');
  assert.match($('ljudStatus').textContent, /^Senaste passets ljud: avbrutet · 2 återstarter · /);
  ac1.state = 'running';
  ur.fram(1); $('next').onclick();   // sista setet: slutpipet, sedan stängs ljudet efter pipet
  assert.ok(await vantaTills(() => d.skarm() === 'done'));
  assert.equal(ac1.oscs.at(-1).frequency.value, PIP.slut.frek);
  assert.ok(await vantaTills(() => ac1.state === 'closed', 3000), 'stängt efter slutpipet');
  $('again').onclick(); await vanta(50);

  kort.onclick(); $('go').onclick();
  const ac2 = env.kontexter.at(-1);
  assert.notEqual(ac2, ac1);
  assert.deepStrictEqual(ac2.oscs.map(o => o.frequency.value), [PIP.start.frek], 'startpipet till det nya');
  assert.match($('ljudStatus').textContent, / · 0 återstarter · /, 'raden gäller det senaste passet');
  ur.fram(1); $('next').onclick();
  ur.fram(1); $('next').onclick();
  assert.ok(await vantaTills(() => d.skarm() === 'done'));
});

test('källtexten: ljudstyrningen i klicket, varje knapp i körvyn väcker ljudet, slutet stänger efter slutpipet, raden under Mer', () => {
  const k = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(k.includes('  ljud ??= ljudstyrning(window);\n  ljud.starta(PIP.start, { tystLage: pipTyst });\n'));
  assert.ok(k.includes("  if (kor.s.klart) { ljud.avsluta(PIP.slut); slut(); } else rita();\n"));
  assert.ok(k.includes('  const klick = f => (...a) => { ljud?.vakna(); return f(...a); };\n'));
  for (const id of ['next', 'tapvarv', 'pause', 'quit', 'vilaMinus', 'vilaPlus', 'ruta', 'forra'])
    assert.match(k, new RegExp(`\\$\\('#${id}'\\)\\.onclick = klick\\(`), `#${id} väcker ljudet`);
  assert.ok(k.includes('    ljud?.vakna();   // S9f: iOS avbryter vid appbyte; S10g2: via ljudstyrning\n'));
  assert.doesNotMatch(k, /\bac\b\s*=|let ac\b/, 'inget eget AudioContext i app.js');
  const h = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const mer = h.slice(h.indexOf('<div class="pane mer" id="mer">'), h.indexOf('<!-- ============ DETALJ'));
  assert.ok(mer.includes('Musik från andra appar stannar när passet startar.</p>\n      <p class="sub" id="ljudStatus" hidden></p>\n'));
});
