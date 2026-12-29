/* S10h (D78 "6", "7", tillägg 1): slutvyns visningsmodell, ren. slutvy(utkast, ctx, {vald}) →
   {sammanfattning, block}:
   - sammanfattning: dagens rader (resultatrader) bara för HIIT&Run och Deadly Dozen (v2-faser, D15), annars tom.
   - block per segment som kördes: AMRAP som egen ruta utan knappar ("12 min AMRAP · 5 varv + 2"; inte för v2,
     där sammanfattningen redan har blocken); övriga med rubrik, segmentets tid när resultatet är tid, och en rad
     per övning med ett set per knapp ("5 × 77,5", "4 reps", "40 s", "15 min", "400 m · 1:38", "ej gjort"). Vila och
     bytet visas inte. andrad = rättat i slutvyn (utkastets andrade), vald = det valda setet.
   - under den valda övningen − och + (reglageRader) för det valda setet: kg och mängd med rättningens steg
     (rattaSteg: tid 5 s under 300 s och annars 60 s, mängd ned till 0 = ej gjort, första + på ej gjort ger planen).
   slutHtml(modell) ger HTML:en; knapparna bär data-nr, reglaget data-falt och data-steg. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera, ratta } from '../js/faser.js';
import { slutvy, slutHtml } from '../js/slutvy.js';
import { rattaSteg } from '../js/utfort.js';
import { resultatrader } from '../js/visning.js';
import { OV, REDSKAP } from './hjalp/v23.js';

const BIB = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass;
const P = (...segment) => ({ id: 'egen-slut', namn: 'Slut', segment });
const kor = (s, ...h) => h.reduce((x, [typ, t, e]) => hantera(x, { typ, t, ...(e ?? {}) }), s);
function start(pass) {
  const b = bygg(pass, { kon: 'herr' });
  assert.deepStrictEqual(b.fel, []);
  return starta(b.faser, 0, { ...b, redskap: REDSKAP });
}
const utkast = (s, extra = {}) => ({ korning_id: 'k', klamt: { total: s.total }, appversion: 'x', pass: { kalla: 'mina', id: 'egen-slut', namn: 'Slut' }, s, ...extra });
const BANK = { id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5 };
const VILA = { id: 'vila', mangd: 90, enhet: 's' };
const STYRKA = P({ typ: 'intervall', varv: 3, ovningar: [BANK, VILA, { id: 'pull-ups', mangd: 6, enhet: 'reps' }, VILA] },
  { typ: 'fortime', namn: 'Avslutning', ovningar: [{ id: 'lopning', mangd: 400, enhet: 'm' }, { id: 'skierg', mangd: 900, enhet: 's' }, { id: 'dead-hang', enhet: 'max', max_enhet: 's' }] },
  { typ: 'amrap', tid_s: 720, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'push-ups', mangd: 10, enhet: 'reps' }, { id: 'kb-swings', mangd: 10, enhet: 'reps', kg: 16 }] });

function korStyrka() {
  let s = start(STYRKA), t = 0;
  const steg = (typ, dt = 30) => { t += dt; s = hantera(s, { typ, t }); };
  steg('klar'); steg('hoppa'); steg('klar'); steg('hoppa');   // varv 1: bänk, vila, pull-ups, vila
  s = hantera(s, { typ: 'andra', t, falt: 'mangd', steg: -1 }); steg('klar'); steg('hoppa'); steg('hoppa'); steg('hoppa');   // varv 2: 4 reps, pull-ups hoppad
  steg('klar'); steg('hoppa'); steg('klar');   // varv 3 (vilan sist i blocket: segmentets sista rad)
  if (s.faser[s.idx].ovningar[0]?.id === 'vila') steg('hoppa');
  steg('klar', 98); steg('klar', 40); steg('klar', 35);   // 400 m på 1:38, SkiErg 40 s, dead hang 35 s
  for (let i = 0; i < 5; i++) { t += 1; s = hantera(s, { typ: 'varv', t }); }
  t += 1; s = hantera(s, { typ: 'klar', t }); t += 1; s = hantera(s, { typ: 'klar', t });
  s = hantera(s, { typ: 'tick', t: t + 720 });
  assert.equal(s.klart, true);
  return s;
}

test('ett vanligt pass: block, rubrik, segmentets tid, setens texter, ej gjort, AMRAP som egen ruta; ingen sammanfattning, ingen vila', () => {
  const s = korStyrka();
  const m = slutvy(utkast(s), { pass: STYRKA, ovningar: OV });
  assert.deepStrictEqual(m.sammanfattning, []);
  assert.equal(m.block.length, 3);
  const [a, b, c] = m.block;
  assert.deepStrictEqual([a.rubrik, a.tid, a.amrap], ['Intervall', null, undefined]);
  assert.deepStrictEqual(a.ovningar.map(o => [o.namn, o.set.map(x => x.text), o.set.map(x => x.gjord), o.reglage]), [
    ['Bänkpress', ['5 × 77,5', '4 × 77,5', '4 × 77,5'], [true, true, true], null],   // − under varv 2 gäller resten av seten
    ['Pull-ups', ['6 reps', 'ej gjort', '6 reps'], [true, false, true], null],
  ]);
  assert.ok(a.ovningar.every(o => o.set.every(x => x.andrad === false && x.vald === false)));
  assert.equal(b.rubrik, 'Avslutning');
  assert.match(b.tid, /^\d+:\d\d$/, 'for time: segmentets tid');
  assert.deepStrictEqual(b.ovningar.map(o => o.set[0].text), ['400 m · 1:38', '40 s', '35 s']);
  assert.deepStrictEqual(c, { seg: 2, amrap: '12 min AMRAP · 5 varv + 2' });
  const nr = b.ovningar[0].set[0].nr;
  assert.equal(s.faser[nr].ovningar[0].id, 'lopning', 'nr pekar på fasen');
});

test('valt set: ljust, − och + under övningen; rättning med steget; ej gjort börjar på planen; tid steg 5 och 60 s', () => {
  let s = korStyrka();
  const ctx = { pass: STYRKA, ovningar: OV };
  const pull = slutvy(utkast(s), ctx).block[0].ovningar[1];
  const ejGjort = pull.set[1].nr;
  let m = slutvy(utkast(s), ctx, { vald: ejGjort });
  const o = m.block[0].ovningar[1];
  assert.deepStrictEqual(o.set.map(x => x.vald), [false, true, false]);
  assert.deepStrictEqual(o.reglage, [{ falt: 'mangd', text: 'ej gjort', minus: false, plus: true }], 'Kroppsvikt: ingen vikt');
  assert.ok(m.block.every((b, i) => i === 0 || !b.ovningar?.some(x => x.reglage)), 'bara under den valda övningen');
  assert.equal(rattaSteg(s, ejGjort, 'mangd', 1), 6, 'första + ger planen');
  s = ratta(s, { nr: ejGjort, falt: 'mangd', varde: 6 });
  m = slutvy(utkast(s, { andrade: [ejGjort] }), ctx, { vald: ejGjort });
  assert.deepStrictEqual(m.block[0].ovningar[1].set[1], { nr: ejGjort, text: '6 reps', gjord: true, andrad: true, vald: true });
  assert.deepStrictEqual(m.block[0].ovningar[1].reglage, [{ falt: 'mangd', text: '6 reps', minus: true, plus: true }]);
  const bank = m.block[0].ovningar[0].set[0].nr;
  assert.deepStrictEqual(slutvy(utkast(s), ctx, { vald: bank }).block[0].ovningar[0].reglage, [
    { falt: 'kg', text: '77,5 kg', minus: true, plus: true }, { falt: 'mangd', text: '5 reps', minus: true, plus: true }]);
  const ski = slutvy(utkast(s), ctx).block[1].ovningar[1].set[0].nr;
  assert.deepStrictEqual(slutvy(utkast(s), ctx, { vald: ski }).block[1].ovningar[1].reglage,
    [{ falt: 'mangd', text: '40 s', minus: true, plus: true }], 'tid rättas i slutvyn (T4 gäller bara under passet); SkiErg utan vikt: ingen kg-rad (S11d, D82)');   // förut även { falt: 'kg', text: 'Ingen vikt', minus: false, plus: true } först
  assert.equal(rattaSteg(s, ski, 'mangd', 1), 45);
  const lang = ratta(s, { nr: ski, falt: 'mangd', varde: 900 });
  assert.equal(slutvy(utkast(lang), ctx).block[1].ovningar[1].set[0].text, '15 min');
  assert.equal(rattaSteg(lang, ski, 'mangd', -1), 840);
  const udda = ratta(s, { nr: ski, falt: 'mangd', varde: 754 });
  assert.equal(slutvy(utkast(udda), ctx).block[1].ovningar[1].set[0].text, '12:34');
  assert.equal(slutvy(utkast(ratta(s, { nr: ski, falt: 'mangd', varde: 605 })), ctx).block[1].ovningar[1].set[0].text, '10:05');
  const noll = ratta(s, { nr: bank, falt: 'mangd', varde: 0 });
  assert.equal(slutvy(utkast(noll), ctx).block[0].ovningar[0].set[0].text, 'ej gjort', 'rättat till 0 = ej gjort (T1)');
  assert.deepStrictEqual(slutvy(utkast(s), ctx, { vald: 99999 }).block[0].ovningar[0].reglage, null, 'okänt nr: inget reglage');
});

test('max, partner, kcal, vikt på annat än reps och vikt med antal', () => {
  const p = P({ typ: 'fortime', ovningar: [
    { id: 'push-ups', enhet: 'max', max_enhet: 'reps' }, { id: 'burpees', enhet: 'partner' }, { id: 'rodd', mangd: 15, enhet: 'kcal' },
    { id: 'farmers-carry', mangd: 100, enhet: 'm', kg: 24, antal: 2 }, { id: 'bankpress', mangd: 1, enhet: 'reps', kg: 1000 }] });
  const s = kor(start(p), ['klar', 30], ['klar', 60], ['klar', 120], ['klar', 170], ['klar', 180]);
  const m = slutvy(utkast(s), { pass: p, ovningar: OV });
  assert.deepStrictEqual(m.block[0].ovningar.map(o => o.set[0].text), ['max', 'partner', '15 kcal', '100 m · 0:50 · 24 kg', '1 × 1000']);
  const nr = i => m.block[0].ovningar[i].set[0].nr;
  const r = i => slutvy(utkast(s), { pass: p, ovningar: OV }, { vald: nr(i) }).block[0].ovningar[i].reglage;
  assert.deepStrictEqual(r(0), [{ falt: 'mangd', text: 'max', minus: false, plus: true }]);
  assert.deepStrictEqual(r(1), [], 'partner: ingen mängd, Kroppsvikt');
  assert.deepStrictEqual(r(3), [{ falt: 'kg', text: '24 kg', minus: true, plus: true }, { falt: 'mangd', text: '100 m', minus: true, plus: true }]);
  assert.deepStrictEqual(r(4)[0], { falt: 'kg', text: '1000 kg', minus: true, plus: false }, 'högst 1000 kg');
});

test('HIIT&Run och Deadly Dozen: dagens sammanfattning överst, seten under, inga AMRAP-rutor; uppvärmningen syns, bytet inte', () => {
  for (const id of ['hiit-run', 'deadly-dozen']) {
    const pass = BIB.find(p => p.id === id);
    let s = start(pass), t = 0;
    for (let i = 0; i < 2000 && !s.klart; i++) {
      t += 10;
      const f = s.faser[s.idx];
      s = hantera(s, { typ: f.typ === 'amrap' ? 'tick' : 'klar', t: f.typ === 'amrap' ? t + f.dur_s : t });
      if (f.typ === 'amrap') t += f.dur_s;
    }
    assert.equal(s.klart, true, id);
    const ctx = { pass, ovningar: OV };
    const m = slutvy(utkast(s), ctx);
    assert.deepStrictEqual(m.sammanfattning, resultatrader(s, ctx), id);
    assert.ok(m.sammanfattning.length > 0);
    assert.ok(m.block.every(b => b.amrap === undefined), `${id}: inga AMRAP-rutor`);
    assert.ok(m.block.length > 0);
    const texter = m.block.flatMap(b => b.ovningar.flatMap(o => o.set.map(x => x.text)));
    assert.ok(!texter.some(x => /NaN|undefined/.test(x)), id);
    assert.equal(m.block[0].ovningar[0].namn, 'Uppvärmning');
  }
});

test('slutHtml: sammanfattningen, AMRAP-rutan, rubrik med tid, setknappar med klasser, reglaget; text escapad', () => {
  const m = {
    sammanfattning: [{ label: 'Block 1', val: '5 varv' }, { label: 'Löpning 1 · 800 m', val: '03:41', j: true }],
    block: [
      { seg: 0, amrap: '12 min AMRAP · 5 varv + 2' },
      { seg: 1, rubrik: 'For <time>', tid: '12:03', ovningar: [{ seg: 1, rad: 0, namn: 'A<b>', set: [
        { nr: 3, text: '5 × 77,5', gjord: true, andrad: false, vald: false },
        { nr: 4, text: 'ej gjort', gjord: false, andrad: true, vald: true }],
        reglage: [{ falt: 'mangd', text: 'ej gjort', minus: false, plus: true }] }] },
      { seg: 2, rubrik: 'Intervall', tid: null, ovningar: [{ seg: 2, rad: 1, namn: 'B', set: [{ nr: 9, text: '40 s', gjord: true, andrad: false, vald: false }], reglage: null }] },
    ],
  };
  assert.equal(slutHtml(m),
    '<table class="sum"><tr><td class="lbl">Block 1</td><td>5 varv</td></tr><tr class="j"><td class="lbl">Löpning 1 · 800 m</td><td>03:41</td></tr></table>'
    + '<div class="slutblock"><div class="slutamrap">12 min AMRAP · 5 varv + 2</div></div>'
    + '<div class="slutblock"><div class="slutrubrik">For &lt;time> · 12:03</div>'
    + '<div class="slutovning"><div class="slutnamn">A&lt;b></div><div class="slutset">'
    + '<button class="setk" data-nr="3">5 × 77,5</button><button class="setk ej andrad vald" data-nr="4">ej gjort</button></div>'
    + '<div class="reglage"><button class="steg" data-falt="mangd" data-steg="-1" disabled>−</button><span>ej gjort</span><button class="steg" data-falt="mangd" data-steg="1">+</button></div></div></div>'
    + '<div class="slutblock"><div class="slutrubrik">Intervall</div><div class="slutovning"><div class="slutnamn">B</div><div class="slutset"><button class="setk" data-nr="9">40 s</button></div></div></div>');
  assert.equal(slutHtml({ sammanfattning: [], block: [] }), '');
  const farlig = slutHtml({ sammanfattning: [], block: [{ seg: 0, rubrik: 'R', tid: null, ovningar: [{ seg: 0, rad: 0, namn: 'N', set: [{ nr: 0, text: '1<b>', gjord: true }], reglage: null }] }] });
  assert.ok(!farlig.includes('<b>'), 'setets text escapas');
});

test('alla bibliotekspass × avbrutet efter några set: modellen utan NaN och undefined, varje set går att välja', () => {
  for (const pass of BIB) {
    let s = start(pass), t = 0;
    for (let i = 0; i < 6 && !s.klart; i++) {
      t += 20;
      const f = s.faser[s.idx];
      s = hantera(s, { typ: f.typ === 'amrap' ? 'segmentKlar' : f.byte || f.typ === 'vila' ? 'klar' : 'klar', t });
    }
    if (!s.klart) s = hantera(s, { typ: 'avsluta', t: t + 1 });
    const ctx = { pass, ovningar: OV };
    const m = slutvy(utkast(s), ctx);
    const text = JSON.stringify(m) + slutHtml(m);
    assert.ok(!/NaN|undefined/.test(text), `${pass.id}: ${text.slice(0, 300)}`);
    assert.ok(m.block.every(b => b.amrap !== undefined || b.ovningar.length > 0), `${pass.id}: inga tomma block (segment som inte kördes)`);
    for (const b of m.block) for (const o of b.ovningar ?? []) for (const x of o.set) {
      const v = slutvy(utkast(s), ctx, { vald: x.nr });
      const rad = v.block.find(y => y.seg === b.seg).ovningar.find(y => y.rad === o.rad);
      assert.ok(Array.isArray(rad.reglage), `${pass.id} nr ${x.nr}`);
      assert.ok(!/NaN|undefined/.test(JSON.stringify(rad.reglage)));
    }
  }
});

/* Granskningen 2026-12-28: AMRAP-block med resultat ingen eller summa visade "undefined varv", och ett block som heter
   som sin enda övning visade namnet två gånger. */
test('AMRAP utan resultatet varv visar varven ur loggen; blockets namn upprepas inte när det är övningens', () => {
  const pass = { id: 'egen-g', namn: 'G', segment: [
    { typ: 'amrap', tid_s: 300, resultat: 'ingen', ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }, { id: 'pull-ups', mangd: 5, enhet: 'reps' }] },
    { typ: 'intervall', namn: 'Pull-ups', varv: 2, ovningar: [{ id: 'pull-ups', mangd: 5, enhet: 'reps' }] },
    { typ: 'fortime', namn: 'Burpees', ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] },
    { typ: 'intervall', namn: 'Pull-ups', ovningar: [{ id: 'pull-ups', mangd: 5, enhet: 'reps' }, { id: 'burpees', mangd: 10, enhet: 'reps' }] }] };
  let s = start(pass);
  for (const [typ, t] of [['varv', 60], ['klar', 100], ['segmentKlar', 300], ['klar', 320], ['klar', 340], ['klar', 400], ['klar', 420], ['klar', 440]]) s = hantera(s, { typ, t });
  const m = slutvy(utkast(s), { pass, ovningar: OV }), h = slutHtml(m);
  assert.equal(m.block[0].amrap, '5 min AMRAP · 1 varv + 1');
  assert.deepStrictEqual(m.block.slice(1).map(b => [b.rubrik, b.tid]), [[null, null], [null, '1:00'], ['Pull-ups', null]]);
  assert.ok(h.includes('<div class="slutblock"><div class="slutovning"><div class="slutnamn">Pull-ups</div>'));
  assert.ok(h.includes('<div class="slutblock"><div class="slutrubrik">1:00</div>'));
});
