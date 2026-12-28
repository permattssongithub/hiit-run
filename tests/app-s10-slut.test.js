/* S10h (D78 "6", "7", tillägg 1–5): slutvyn i appen med falsk DOM – efter ett pass på minst 60 s visas alla set,
   utkastet är skrivet, ett tryck väljer ett set, − och + rättar det och skrivs i utkastet, Spara inte frågar
   ("Kasta passet? Det går inte att ångra.") med Behåll passet och Kasta passet, Spara pass sparar en post (även vid
   dubbeltryck) och tar bort utkastet. Felstart (under 60 s): vyn Klart med Tillbaka som förut. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dom, element, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { klockaIsar, medPass } from './hjalp/s9.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { oppna as oppnaUtkast, sparaVidStart } from '../js/utkastlagring.js';
import { IDBObjectStore } from 'fake-indexeddb';

const PASS = { id: 'egen-slut10', namn: 'Slut', segment: [{ typ: 'intervall', varv: 2, ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5 }, { id: 'pull-ups', mangd: 6, enhet: 'reps' }] }] };
const knapp = dataset => ({ target: { closest: () => ({ dataset, disabled: false }) } });

test('slutvyn: set, val, rättning i utkastet, Spara inte/Behåll/Kasta, Spara pass en gång; felstart som förut', { timeout: 30000 }, async () => {
  const idb = await medPass([PASS]);
  const d = dom();
  const kort = element('kort', { dataset: { k: `mina:${PASS.id}` } });
  d.reg.set('.kort', [kort]);
  miljo({ idb, d, fetch: repoFetch() });
  const ur = klockaIsar();
  const riktig = globalThis.setInterval;   // passets klocka får inte hålla processen vid liv när ett assert faller
  globalThis.setInterval = (...a) => { const x = riktig(...a); x.unref?.(); return x; };
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  await vanta(50);
  const $ = id => d.$(id);
  const lg = await oppnaLogg(idb), ut = await oppnaUtkast(idb);
  const korPass = (sek = 20) => { kort.onclick(); $('go').onclick(); for (let i = 0; i < 4; i++) { ur.fram(sek); $('next').onclick(); } };

  /* 1. Ett pass på 80 s: slutvyn med alla set; utkastet skrivet. */
  korPass();
  assert.equal(d.skarm(), 'done');
  assert.deepStrictEqual([$('slutLista').hidden, $('slutKnappar').hidden, $('slutHint').hidden, $('again').hidden, $('summary').hidden, $('kasta').hidden],
    [false, false, false, true, true, true]);
  assert.match($('slutLista').innerHTML, /<button class="setk" data-nr="0">5 × 77,5<\/button><button class="setk" data-nr="2">5 × 77,5<\/button>/);
  assert.match($('slutLista').innerHTML, /<button class="setk" data-nr="1">6 reps<\/button>/);
  const u1 = await vantaTills(async () => (await ut.hamta()).lage === 'ok');
  assert.ok(u1, 'utkastet skrivet vid slutet');
  const { utkast } = await ut.hamta();

  /* 2. Välj och rätta: bara det setet, skrivs i utkastet. */
  $('slutLista').onclick(knapp({ nr: '0' }));
  assert.match($('slutLista').innerHTML, /<button class="setk vald" data-nr="0">5 × 77,5<\/button>/);
  assert.match($('slutLista').innerHTML, /<span>77,5 kg<\/span>.*<span>5 reps<\/span>/);
  $('slutLista').onclick(knapp({ falt: 'mangd', steg: '-1' }));
  assert.match($('slutLista').innerHTML, /<button class="setk andrad vald" data-nr="0">4 × 77,5<\/button><button class="setk" data-nr="2">5 × 77,5<\/button>/);
  $('slutLista').onclick(knapp({ falt: 'kg', steg: '1' }));
  assert.match($('slutLista').innerHTML, /data-nr="0">4 × 80<\/button>/);
  assert.ok(await vantaTills(async () => { const r = await ut.hamta(); return r.utkast?.andrade?.includes(0) && r.utkast.s.faktiskt?.[0]?.kg === 80; }), 'rättningarna i utkastet, i turordning');
  const efter = (await ut.hamta()).utkast;
  assert.equal(efter.korning_id, utkast.korning_id, 'samma korning_id');
  assert.deepStrictEqual(efter.klamt, utkast.klamt, 'tiderna ändras inte');
  $('slutLista').onclick(knapp({ nr: '0' }));
  assert.ok(!$('slutLista').innerHTML.includes('vald'), 'nytt tryck avmarkerar');
  $('slutLista').onclick(knapp({ nr: '1' }));   // valt när passet sparas: nästa slutvy börjar utan val

  /* 3. Spara inte frågar; Behåll passet ändrar inget. */
  $('sparaInte').onclick();
  assert.deepStrictEqual([$('kasta').hidden, $('slutKnappar').hidden], [false, true]);
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /<p>Kasta passet\? Det går inte att ångra\.<\/p>/);
  $('behall').onclick();
  assert.deepStrictEqual([$('kasta').hidden, $('slutKnappar').hidden], [true, false]);
  assert.equal((await ut.hamta()).lage, 'ok');

  /* 4. Spara pass (dubbeltryck): en post med rättningen, utkastet borttaget, Hem. */
  await Promise.all([$('sparaPass').onclick(), $('sparaPass').onclick()]);
  assert.equal(d.skarm(), 'skal');
  const poster = await lg.allaKorningar();
  assert.equal(poster.length, 1, 'en post');
  assert.equal(poster[0].korning_id, utkast.korning_id);
  assert.deepStrictEqual(JSON.parse(poster[0].strang).ovningar[0].set[0], { varv: 0, mangd: 4, kg: 80, tid_s: 20, gjord: true });
  assert.equal((await ut.hamta()).lage, 'tom', 'utkastet borttaget');

  /* 5. Spara inte → Kasta passet: ingen post, utkastet borttaget. */
  korPass();
  assert.ok(!$('slutLista').innerHTML.includes('vald'), 'nytt pass: inget valt set');
  assert.ok(await vantaTills(async () => (await ut.hamta()).lage === 'ok'));
  $('sparaInte').onclick();
  await $('kastaPass').onclick();
  assert.equal(d.skarm(), 'skal');
  assert.equal((await lg.allaKorningar()).length, 1, 'ingen ny post');
  assert.equal((await ut.hamta()).lage, 'tom');

  /* 6. Felstart: under 60 s inget utkast, vyn Klart med sammanfattningen och Tillbaka. */
  korPass(5);
  assert.equal(d.skarm(), 'done');
  assert.deepStrictEqual([$('slutLista').hidden, $('slutKnappar').hidden, $('again').hidden, $('summary').hidden], [true, true, false, false]);
  assert.match($('summary').innerHTML, /Bänkpress/);
  await vanta(50);
  assert.equal((await ut.hamta()).lage, 'tom');
  await $('again').onclick();
  assert.equal(d.skarm(), 'skal');

  /* 7. Sparandet i loggen misslyckas: ingen post, men utkastet står kvar och sparas vid nästa start (granskningen 2026-12-28). */
  korPass();
  assert.ok(await vantaTills(async () => (await ut.hamta()).lage === 'ok'));
  const add = IDBObjectStore.prototype.add;
  IDBObjectStore.prototype.add = function (...x) { if (this.name === 'logg') throw new Error('fullt'); return add.apply(this, x); };
  try { await $('sparaPass').onclick(); } finally { IDBObjectStore.prototype.add = add; }
  assert.equal((await lg.allaKorningar()).length, 1, 'ingen ny post');
  const kvar = await ut.hamta();
  assert.equal(kvar.lage, 'ok', 'utkastet står kvar');
  const ovningar = JSON.parse(readFileSync(new URL('../pass/ovningar.json', import.meta.url), 'utf8')).ovningar;
  assert.deepStrictEqual(await sparaVidStart({ utkastlagring: ut, logglagring: lg, ovningar }), { lage: 'sparad' });
  assert.ok((await lg.allaKorningar()).some(p => p.korning_id === kvar.utkast.korning_id));
});

test('källtexten: reglaget rullas fram när ett set väljs långt ned i listan', () => {
  const k = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.ok(k.includes("if (slutVald !== null) $('#slutLista .reglage:last-child')?.scrollIntoView?.({ block: 'nearest' });"));
});

test('källtexten: slutvyns markup, knapparna längst ned och listan rullar', () => {
  const h = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const done = h.slice(h.indexOf('<section id="done"'), h.indexOf('</section>', h.indexOf('<section id="done"')));
  assert.ok(done.includes('<p class="sub" id="slutHint" hidden>Tryck på ett set för att rätta. Blå set är ändrade.</p>'));
  assert.ok(done.includes('<div class="slutlista" id="slutLista" hidden></div>'), 'listan finns');
  assert.ok(done.indexOf('id="slutLista"') < done.indexOf('id="slutKnappar"'), 'knapparna efter listan');
  assert.ok(done.includes('<button class="pill ghost" id="sparaInte">Spara inte</button><button class="start" id="sparaPass">Spara pass</button>'));
  assert.ok(done.includes('<button class="pill ghost" id="behall">Behåll passet</button><button class="start fara" id="kastaPass">Kasta passet</button>'));
  const stil = h.slice(h.indexOf('<style>'), h.indexOf('</style>'));
  assert.ok(stil.includes('\n.slutlista{flex:1 1 auto;min-height:0;overflow-y:auto;margin:12px 0}\n'));
  assert.ok(stil.includes('\n.slutknappar{flex:none;'));
  assert.match(stil, /\n\.setk\{min-height:44px;/);
  assert.ok(stil.includes('\n.slutlista[hidden],.slutknappar[hidden],.kasta[hidden],#slutHint[hidden],#again[hidden],#summary[hidden]{display:none}\n'));
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes("'./js/slutvy.js',"), 'den nya modulen i FILES');
});
