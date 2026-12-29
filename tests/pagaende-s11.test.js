/* S11 (D81 "1a"–"3a"): det pågående passet som ren logik (js/pagaende.js). Posten innehåller allt som behövs utan
   passlistan; Fortsätt låter klockan fortsätta från det sparade värdet och lägger tiden från sparandet till trycket i
   pausen; var passet pausat startar trycket ändå klockan (pausen före stängningen och den stängda tiden räknas var sin
   gång); Avsluta och passet äldre än 3 timmar avslutas vid den sparade tiden. Kuvertet efter Fortsätt ska vara som
   utan stängning, med pausen längre, och godkännas av båda kontrollerna (G1). Syntetiska pass och tider (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bygg, starta, hantera } from '../js/faser.js';
import { NY_PAUS, pausRakna } from '../js/resultat.js';
import { utkastVidSlut, sparaUtkast } from '../js/logg.js';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';
import { kontrolleraSet } from '../js/kontroll-set.js';
import { pagaendePost, lasbarPagaende, alder, fortsattKor, avslutaVidSparad, pagaendeText, skaSkrivas, GRANS_MS, SKRIV_MS } from '../js/pagaende.js';
import { OV, REDSKAP } from './hjalp/v23.js';

const T0 = Date.UTC(2027, 2, 1, 6);
const ID = '5e6f7a8b-9cad-4ebf-8a1b-2c3d4e5f6a7c';
const P = (namn, ...segment) => ({ id: 'egen-s11', namn, segment });
const STYRKA = P('Syntetisk styrka', { typ: 'intervall', varv: 3, resultat: 'ingen', ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5 }, { id: 'vila', mangd: 90, enhet: 's' }] });
const EMOM = P('Syntetisk EMOM', { typ: 'emom', intervall_s: 60, varv: 3, resultat: 'ingen', ovningar: [{ id: 'kb-swings', mangd: 15, enhet: 'reps', kg: 24 }] });
const AMRAP = P('Syntetisk AMRAP', { typ: 'amrap', tid_s: 300, resultat: 'varv', ovningar: [{ id: 'air-squats', mangd: 15, enhet: 'reps' }, { id: 'kb-swings', mangd: 10, enhet: 'reps', kg: 16 }] });
const BYTE = P('Syntetiskt byte',
  { typ: 'intervall', namn: 'Uppvärmning', resultat: 'ingen', ovningar: [{ id: 'uppvarmning', mangd: 120, enhet: 's' }] },
  { typ: 'fortime', varv: 2, ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] });

function nyKor(pass, extra = {}) {
  const b = bygg(pass, { kon: 'herr' });
  assert.deepStrictEqual(b.fel, []);
  return { id: 'kor-s11', s: starta(b.faser, 0, { ...b, redskap: REDSKAP }), ctx: { pass, ovningar: OV }, pass: { kalla: 'mina', id: pass.id, namn: pass.namn },
    startMs: T0, paus: NY_PAUS, appversion: 'syntetisk-v24', ...extra };
}
/* Händelser som i app.js steg: [typ, t] till motorn, pausen räknad med pausRakna i passets klocka.
   ['stang', vid, s]: appen stängs vid klockan vid (posten sparad då) och öppnas s sekunder senare; Fortsätt. */
function korLista(pass, lista, extra) {
  let kor = nyKor(pass, extra), gapMs = 0;
  for (const h of lista) {
    if (h[0] === 'stang') {
      const [, vid, stangdS] = h;
      const post = structuredClone(pagaendePost(kor, { klockaS: vid, sparadMs: T0 + vid * 1000 + gapMs }));
      assert.ok(lasbarPagaende(post));
      gapMs += stangdS * 1000;
      const r = fortsattKor(post, { nuMs: post.sparadMs + stangdS * 1000 });
      assert.equal(r.klockaS, vid);
      kor = { ...r.kor, ctx: kor.ctx };
    } else {
      const fore = kor.s, s = hantera(fore, { typ: h[0], t: h[1] });
      kor = { ...kor, s, paus: pausRakna(kor.paus, fore, s, h[1] * 1000) };
    }
  }
  return { kor, gapMs };
}
function avsluta(kor, tSlut, gapMs = 0) {
  const u = utkastVidSlut(kor, { slutMs: T0 + tSlut * 1000 + gapMs, tMs: tSlut * 1000, uuid: () => ID, appversion: 'annan-version' });
  return { post: sparaUtkast(u.kor, { ovningar: OV }).post, klamt: u.utkast.klamt };
}
const bara = lista => lista.filter(h => h[0] !== 'stang');

/** Samma händelser med och utan stängningar: kuvertet lika utom slut och paus; båda godkända; G1. */
function jamfor(pass, med, tSlut, { utan = bara(med), pausUtan = 0 } = {}) {
  const a = korLista(pass, utan), b = korLista(pass, med);
  assert.ok(a.kor.s.klart && b.kor.s.klart, 'passen är slut');
  const pa = avsluta(a.kor, tSlut), pb = avsluta(b.kor, tSlut, b.gapMs);
  for (const p of [pa, pb]) {
    assert.equal(kontrolleraResultat(p.post.strang), null);
    assert.equal(kontrolleraSet(p.post.strang), null);
    assert.equal(p.post.sandning.lage, 'vantar');
    const k = JSON.parse(p.post.strang);
    assert.ok((k.total_tid_s + k.paus_s) * 1000 <= p.klamt.slutMs - p.klamt.startMs, 'G1');
  }
  const ka = JSON.parse(pa.post.strang), kb = JSON.parse(pb.post.strang);
  assert.deepStrictEqual(kb.ovningar, ka.ovningar, 'seten som utan stängning');
  assert.deepStrictEqual(kb.segment, ka.segment);
  assert.deepStrictEqual([kb.start, kb.total_tid_s, kb.avslut, kb.appversion], [ka.start, ka.total_tid_s, ka.avslut, 'syntetisk-v24']);
  assert.equal(ka.paus_s, pausUtan);
  assert.equal(kb.paus_s, Math.floor(pausUtan + b.gapMs / 1000), 'den stängda tiden är paus (hela sekunder)');
  assert.equal(pb.klamt.slutMs, pa.klamt.slutMs + b.gapMs);
  return { ka, kb };
}

test('konstanterna: 3 timmar och 15 sekunder', () => {
  assert.equal(GRANS_MS, 10800000);
  assert.equal(SKRIV_MS, 15000);
});

test('posten: allt som behövs utan passlistan, även slumpat; tål strukturkloning; klockaS aldrig före motorns tid', () => {
  const slumpade = [{ namn: 'Block 1', ovningar: [{ id: 'burpees', namn: 'Burpees', mangd: 10 }] }];
  let kor = nyKor(STYRKA, { slumpade });
  kor = { ...kor, s: hantera(kor.s, { typ: 'klar', t: 30 }) };
  const p = pagaendePost(kor, { klockaS: 42.5, sparadMs: T0 + 42500 });
  assert.deepStrictEqual(Object.keys(p), ['id', 'pass', 'passdata', 's', 'startMs', 'paus', 'slumpade', 'klockaS', 'sparadMs', 'appversion']);
  assert.deepStrictEqual(p, { id: 'kor-s11', pass: { kalla: 'mina', id: 'egen-s11', namn: 'Syntetisk styrka' }, passdata: STYRKA, s: kor.s, startMs: T0,
    paus: NY_PAUS, slumpade, klockaS: 42.5, sparadMs: T0 + 42500, appversion: 'syntetisk-v24' });
  assert.deepStrictEqual(structuredClone(p), p);
  assert.ok(!('slumpade' in pagaendePost(nyKor(STYRKA), { klockaS: 0, sparadMs: T0 })), 'inget slumpat: inget fält');
  assert.equal(pagaendePost(kor, { klockaS: 10, sparadMs: T0 }).klockaS, 30, 'motorns senaste tid går före');
});

test('lasbarPagaende: posten läsbar; saknade eller felaktiga fält oläsbara', () => {
  const p = pagaendePost(nyKor(STYRKA), { klockaS: 5, sparadMs: T0 + 5000 });
  assert.equal(lasbarPagaende(p), true);
  const fall = {
    'utan id': { ...p, id: undefined }, 'id tomt': { ...p, id: '' }, 'pass null': { ...p, pass: null }, 'utan passdata': { ...p, passdata: undefined },
    's null': { ...p, s: null }, 'utan faser': { ...p, s: { ...p.s, faser: undefined } }, 'startMs text': { ...p, startMs: '0' },
    'utan paus': { ...p, paus: undefined }, 'pausMs NaN': { ...p, paus: { pausMs: NaN, sedan: null } }, 'utan klockaS': { ...p, klockaS: undefined },
    'sparadMs oändligt': { ...p, sparadMs: Infinity }, 'appversion tal': { ...p, appversion: 24 }, 'lista': [p], 'null': null, 'text': 'x',
  };
  for (const [namn, x] of Object.entries(fall)) assert.equal(lasbarPagaende(x), false, namn);
});

test('alder: tiden sedan sparandet; väggklockan bakåt ger 0', () => {
  const p = { sparadMs: T0 };
  assert.equal(alder(p, T0 + 5000), 5000);
  assert.equal(alder(p, T0 - 60000), 0);
  assert.equal(alder(p, T0), 0);
});

test('fortsattKor: den stängda tiden läggs i pausen; klockan bakåt lägger inget; s och fälten orörda', () => {
  const { kor } = korLista(STYRKA, [['klar', 30], ['tick', 60]]);
  const post = pagaendePost(kor, { klockaS: 70, sparadMs: T0 + 70000 });
  const r = fortsattKor(post, { nuMs: T0 + 70000 + 600000 });
  assert.deepStrictEqual(r, { klockaS: 70, kor: { id: 'kor-s11', s: post.s, pass: post.pass, startMs: T0, paus: { pausMs: 600000, sedan: null }, appversion: 'syntetisk-v24' } });
  assert.deepStrictEqual(fortsattKor(post, { nuMs: T0 }).kor.paus, { pausMs: 0, sedan: null }, 'klockan bakåt');
  const slump = pagaendePost({ ...kor, slumpade: [{ namn: 'Block 1', ovningar: [] }] }, { klockaS: 70, sparadMs: T0 + 70000 });
  assert.deepStrictEqual(fortsattKor(slump, { nuMs: T0 + 70000 }).kor.slumpade, [{ namn: 'Block 1', ovningar: [] }]);
});

test('fortsattKor i pausat läge: klockan startar ändå, pausen före stängningen och den stängda tiden var för sig', () => {
  const { kor } = korLista(STYRKA, [['klar', 30], ['paus', 40]]);
  assert.equal(kor.s.pausad, true);
  const post = pagaendePost(kor, { klockaS: 70, sparadMs: T0 + 70000 });
  const r = fortsattKor(post, { nuMs: T0 + 70000 + 600000 });
  assert.equal(r.kor.s.pausad, false, 'trycket startar klockan');
  assert.deepStrictEqual(r.kor.paus, { pausMs: 30000 + 600000, sedan: null });
});

test('Fortsätt mitt i ett set: kuvertet som utan stängning, pausen = den stängda tiden', () => {
  jamfor(STYRKA, [['klar', 30], ['tick', 120], ['stang', 140, 900], ['klar', 170], ['tick', 260], ['klar', 290]], 290);
});

test('Fortsätt under vila', () => {
  jamfor(STYRKA, [['klar', 30], ['stang', 60, 45.5], ['tick', 120], ['klar', 170], ['tick', 260], ['klar', 290]], 290);
});

test('Fortsätt i en EMOM-lucka efter Klar ✓', () => {
  const { kb } = jamfor(EMOM, [['klar', 20], ['stang', 30, 300], ['tick', 180]], 180);
  assert.equal(kb.ovningar[0].set.length, 3);
});

test('Fortsätt mitt i AMRAP', () => {
  const { kb } = jamfor(AMRAP, [['klar', 20], ['klar', 40], ['klar', 60], ['stang', 70, 120], ['klar', 90], ['tick', 300]], 300);
  assert.deepStrictEqual(kb.segment[0].varv, 2);
});

test('Fortsätt under Byt plats efter uppvärmningen', () => {
  const { kb } = jamfor(BYTE, [['tick', 120], ['stang', 150, 200], ['klar', 200], ['klar', 230], ['klar', 260]], 260);
  assert.equal(kb.segment[0].vila_tid_s, 80, 'bytet räknas som förut');
});

test('Fortsätt i pausat läge: som Kör vid stängningen', () => {
  const lista = [['klar', 30], ['paus', 40], ['stang', 70, 600], ['tick', 150], ['klar', 200], ['tick', 290], ['klar', 320]];
  jamfor(STYRKA, lista, 320, { utan: [['klar', 30], ['paus', 40], ['fortsatt', 70], ['tick', 150], ['klar', 200], ['tick', 290], ['klar', 320]], pausUtan: 30 });
});

test('två stängningar i samma pass', () => {
  jamfor(STYRKA, [['klar', 30], ['stang', 60, 100], ['tick', 120], ['klar', 170], ['stang', 200, 250], ['tick', 260], ['klar', 290]], 290);
});

test('avslutaVidSparad: avslutet vid den sparade tiden – samma kuvert som Sluta då', () => {
  const fore = [['klar', 30], ['tick', 120]];
  const utan = korLista(STYRKA, [...fore, ['avsluta', 140]]);
  const pa = avsluta(utan.kor, 140);
  const post = structuredClone(pagaendePost(korLista(STYRKA, fore).kor, { klockaS: 140, sparadMs: T0 + 140000 }));
  const a = avslutaVidSparad(post);
  assert.deepStrictEqual([a.slutMs, a.tMs], [T0 + 140000, 140000]);
  const u = utkastVidSlut(a.kor, { slutMs: a.slutMs, tMs: a.tMs, uuid: () => ID, appversion: 'annan-version' });
  const pb = sparaUtkast(u.kor, { ovningar: OV }).post;
  assert.equal(pb.strang, pa.post.strang);
  assert.equal(JSON.parse(pb.strang).avslut, 'avbruten');
  assert.equal(kontrolleraResultat(pb.strang), null);
  assert.equal(kontrolleraSet(pb.strang), null);
});

test('avslutaVidSparad i pausat läge: pausen stängs vid den sparade tiden', () => {
  const { kor } = korLista(STYRKA, [['klar', 30], ['tick', 120], ['paus', 130]]);
  const a = avslutaVidSparad(pagaendePost(kor, { klockaS: 160, sparadMs: T0 + 160000 }));
  assert.deepStrictEqual(a.kor.paus, { pausMs: 30000, sedan: null });
  const u = utkastVidSlut(a.kor, { slutMs: a.slutMs, tMs: a.tMs, uuid: () => ID, appversion: 'annan-version' });
  const k = JSON.parse(sparaUtkast(u.kor, { ovningar: OV }).post.strang);
  assert.deepStrictEqual([k.total_tid_s, k.paus_s, Date.parse(k.slut.replace(/\.\d+Z$/, 'Z'))], [130, 30, T0 + 160000]);
});

test('avslutaVidSparad under 60 s aktiv tid: felstart, inget utkast', () => {
  const { kor } = korLista(STYRKA, [['klar', 30]]);
  const a = avslutaVidSparad(pagaendePost(kor, { klockaS: 50, sparadMs: T0 + 50000 }));
  assert.equal(utkastVidSlut(a.kor, { slutMs: a.slutMs, tMs: a.tMs, uuid: () => ID, appversion: 'x' }).utkast, null);
});

test('utkastVidSlut: appversionen passet startades med går före', () => {
  const { kor } = korLista(STYRKA, [['klar', 30], ['tick', 120], ['avsluta', 130]]);
  const ga = k => utkastVidSlut(k, { slutMs: T0 + 130000, tMs: 130000, uuid: () => ID, appversion: 'hiitrun-v99' }).utkast.appversion;
  assert.equal(ga(kor), 'syntetisk-v24');
  const { appversion, ...utan } = kor;
  assert.equal(ga(utan), 'hiitrun-v99');
});

test('pagaendeText: namnet och var passet är; under vila och bytet nästa övning; AMRAP; ett varv utan varv', () => {
  const text = (pass, lista) => pagaendeText(pagaendePost(korLista(pass, lista).kor, { klockaS: 0, sparadMs: T0 }), OV);
  assert.equal(text(STYRKA, []), 'Syntetisk styrka pågår – Bänkpress, varv 1 av 3');
  assert.equal(text(STYRKA, [['klar', 30]]), 'Syntetisk styrka pågår – Bänkpress, varv 2 av 3', 'under vilan');
  assert.equal(text(STYRKA, [['klar', 30], ['tick', 120], ['klar', 150], ['tick', 240]]), 'Syntetisk styrka pågår – Bänkpress, varv 3 av 3');
  assert.equal(text(AMRAP, [['klar', 20]]), 'Syntetisk AMRAP pågår – 5 min AMRAP');
  assert.equal(text(BYTE, [['tick', 120]]), 'Syntetiskt byte pågår – Burpees, varv 1 av 2', 'under bytet');
  assert.equal(text(BYTE, []), 'Syntetiskt byte pågår – Uppvärmning');
  const egen = P('Eget', { typ: 'intervall', ovningar: [{ id: 'egen', namn: 'Syntetisk övning', mangd: 30, enhet: 's', redskap: 'Kroppsvikt' }] });
  assert.equal(text(egen, []), 'Eget pågår – Syntetisk övning');
});

test('skaSkrivas: knapptryck, fasbyte och 15 s; aldrig när passet är slut', () => {
  const a = { idx: 2, klart: false }, b = { idx: 3, klart: false }, slut = { idx: 3, klart: true };
  const t = { nuMs: T0 + 1000, senastMs: T0 };
  assert.equal(skaSkrivas(a, a, t), false);
  assert.equal(skaSkrivas(a, a, { ...t, tryck: true }), true);
  assert.equal(skaSkrivas(a, b, t), true);
  assert.equal(skaSkrivas(a, a, { nuMs: T0 + 14999, senastMs: T0 }), false);
  assert.equal(skaSkrivas(a, a, { nuMs: T0 + 15000, senastMs: T0 }), true);
  assert.equal(skaSkrivas(a, slut, { ...t, tryck: true }), false);
});
