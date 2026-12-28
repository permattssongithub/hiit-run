/* S10e (D78, D79): kuvertet och loggposten med det utförda. Raderna utom AMRAP får set sist, segmenten
   vila_tid_s sist (vilan efter blocket och bytet efter uppvärmningen), klara = antal gjorda set, löpsplittarna
   ur seten. Avslutet i två steg: utkastVidSlut (korning_id och tider en gång, felstart ⇒ null) och sparaUtkast
   (kuvertet ur utkastets tillstånd med rättningarna, en gång). Fäller kontrolleraSet blir posten ogiltig och
   skickas aldrig (T8, som D28). Loggposten får ovningar (samma rader som kuvertet) och vikter härleds ur dem.
   Mottagarens krav: total_tid_s + paus_s ≤ slut − start även med bytet, utan och med paus under bytet; paus
   under bytet räknas i paus_s, inte i vila_tid_s. Tillägg 8: alla bibliotekspass med ändringar och rättningar. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera, ratta } from '../js/faser.js';
import { avsluta, utkastVidSlut, sparaUtkast, vikter } from '../js/logg.js';
import { MAX_BYTE, ovningarFalt, segmentFalt, lopsplittar } from '../js/resultat.js';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';
import { kontrolleraSet } from '../js/kontroll-set.js';
import { utfort } from '../js/utfort.js';
import { OV, EXEMPEL, fixturText, start, kor, satt } from './hjalp/v23.js';

const BIB = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass;
const T0 = Date.UTC(2027, 1, 10, 6);
const ID = '4d5e6f7a-8b9c-4dae-8f1a-2b3c4d5e6f7a';
const P = (...segment) => ({ id: 'egen-t', namn: 'T', segment });
const REF = { kalla: 'mina', id: 'egen-t', namn: 'T' };
const uuid1 = () => { const f = () => { f.n++; return ID; }; f.n = 0; return f; };
const opt = (s, o = {}) => ({ slutMs: T0 + Math.ceil(s.total) * 1000, tMs: 0, uuid: uuid1(), appversion: 'syntetisk-v23', ovningar: OV, ...o });
const korning = (s, pausMs = 0, extra = {}) => ({ s, pass: REF, startMs: T0, paus: { pausMs, sedan: null }, ...extra });
const godkand = (strang, fall) => {
  assert.equal(kontrolleraResultat(strang), null, fall);
  assert.equal(kontrolleraSet(strang), null, fall);
};

test('de tre exemplen: avsluta ger en sträng byte-lik den godkända fixturen', () => {
  for (const [n, e] of Object.entries(EXEMPEL)) {
    const s = e.s();
    const { post } = avsluta({ s, pass: e.pass, startMs: e.startMs, paus: { pausMs: e.pausMs, sedan: null } },
      { slutMs: e.slutMs, tMs: 0, uuid: () => e.korning_id, appversion: 'syntetisk-v23', ovningar: OV });
    assert.equal(post.strang, fixturText(n), n);
    assert.deepStrictEqual(post.sandning, { lage: 'vantar' }, n);
  }
});

test('kuvertets delar: set sist på raderna utom AMRAP, vila_tid_s sist i segmentet, klara = gjorda set, löpsplittarna ur seten', () => {
  const s = EXEMPEL['emom-amrap'].s(), u = utfort(s, OV);
  const k = JSON.parse(avsluta(korning(s), opt(s)).post.strang);
  for (const r of k.ovningar) {
    if (r.varv === null) { assert.ok(!('set' in r), `${r.seg}/${r.rad} amrap`); continue; }
    assert.equal(Object.keys(r).at(-1), 'set', `${r.seg}/${r.rad}`);
    assert.deepStrictEqual(r.set, u.rader[`${r.seg}/${r.rad}`]?.set ?? [], `${r.seg}/${r.rad}`);
    assert.equal(r.klara, r.set.filter(x => x.gjord).length, `${r.seg}/${r.rad}`);
  }
  assert.equal(Object.keys(k.segment[0]).at(-1), 'vila_tid_s');
  assert.equal(k.segment[0].vila_tid_s, u.vila_tid_s[0]);
  assert.ok(!('vila_tid_s' in k.segment[1]) && !('vila_tid_s' in k.segment[2]));
  assert.deepStrictEqual(k.lopsplittar, u.lopsplittar);
  assert.deepStrictEqual(lopsplittar(s, OV), u.lopsplittar);
  assert.deepStrictEqual(ovningarFalt(s, OV), k.ovningar, 'utan utfort som argument räknas det ur s');
  assert.deepStrictEqual(segmentFalt(s), k.segment);
});

test('raden som aldrig påbörjades har set [] och klara 0; vila efter ett block som aldrig påbörjades ger ingen vila_tid_s', () => {
  const p = P({ typ: 'fortime', varv: 2, vila_efter_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] },
    { typ: 'fortime', ovningar: [{ id: 'kb-swings', mangd: 10, enhet: 'reps', kg: 24 }] });
  const s = kor(start(p), ['klar', 40], ['avsluta', 70]);
  const k = JSON.parse(avsluta(korning(s), opt(s)).post.strang);
  assert.deepStrictEqual(k.ovningar.map(r => [r.klara, r.set.length]), [[1, 2], [0, 0]]);
  assert.deepStrictEqual(k.ovningar[1].set, []);
  assert.ok(k.segment.every(g => !('vila_tid_s' in g)));
  godkand(JSON.stringify(k), 'aldrig påbörjad');
});

/* Uppvärmning 300 s, sedan bytet, sedan två varv burpees. */
const UPPV = P({ typ: 'intervall', namn: 'Uppvärmning', resultat: 'ingen', ovningar: [{ id: 'uppvarmning', mangd: 300, enhet: 's' }] },
  { typ: 'fortime', varv: 2, ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] });

test('bytet utan paus: vila_tid_s på uppvärmningens segment, total + paus = slut − start, g1 fäller inte', () => {
  const s = kor(start(UPPV), ['tick', 300], ['tick', 360], ['klar', 360], ['klar', 400], ['klar', 440]);
  assert.equal(s.klart, true);
  const { post } = avsluta(korning(s), opt(s, { slutMs: T0 + 440000 }));
  const k = JSON.parse(post.strang);
  assert.equal(k.segment[0].vila_tid_s, 60);
  assert.ok(!('vila_tid_s' in k.segment[1]));
  assert.deepStrictEqual([k.total_tid_s, k.paus_s], [440, 0]);
  assert.ok((k.total_tid_s + k.paus_s) * 1000 <= Date.parse(k.slut) - Date.parse(k.start));
  assert.ok(!k.ovningar.some(r => r.id === 'vila'), 'bytet ger ingen rad');
  godkand(post.strang, 'byte utan paus');
  assert.equal(post.sandning.lage, 'vantar');
});

test('bytet med paus under bytet: pausen räknas i paus_s, inte i vila_tid_s; g1 fäller inte', () => {
  const s = kor(start(UPPV), ['tick', 300], ['tick', 310], ['paus', 310], ['tick', 325], ['fortsatt', 330], ['tick', 360], ['klar', 360], ['klar', 400], ['klar', 440]);
  assert.equal(s.klart, true);
  assert.equal(s.total, 420);
  const { post } = avsluta(korning(s, 20000), opt(s, { slutMs: T0 + 440000 }));
  const k = JSON.parse(post.strang);
  assert.equal(k.segment[0].vila_tid_s, 40, 'bytets tid utan pausen');
  assert.deepStrictEqual([k.total_tid_s, k.paus_s], [420, 20]);
  assert.ok((k.total_tid_s + k.paus_s) * 1000 <= Date.parse(k.slut) - Date.parse(k.start));
  godkand(post.strang, 'byte med paus');
  assert.equal(post.sandning.lage, 'vantar');
});

test('utkastVidSlut: korning_id och tider en gång; felstart ger utkastet null; andra anropet är inte nytt', () => {
  const s = kor(start(UPPV), ['tick', 300], ['klar', 360]);
  const u = uuid1();
  const a = utkastVidSlut(korning(s, 5000), { slutMs: T0 + 370000, tMs: 0, uuid: u, appversion: 'syntetisk-v23' });
  assert.equal(a.ny, true);
  assert.deepStrictEqual(Object.keys(a.utkast), ['korning_id', 'klamt', 'appversion', 'pass', 's']);
  assert.deepStrictEqual([a.utkast.korning_id, a.utkast.klamt.total, a.utkast.klamt.paus, a.utkast.appversion], [ID, 360, 5, 'syntetisk-v23']);
  assert.equal(a.kor.utkast, a.utkast);
  const b = utkastVidSlut(a.kor, { slutMs: T0 + 999000, tMs: 0, uuid: u, appversion: 'annan' });
  assert.deepStrictEqual([b.ny, b.utkast, u.n], [false, a.utkast, 1]);
  const f = utkastVidSlut(korning(kor(start(UPPV), ['tick', 59])), { slutMs: T0 + 59000, tMs: 0, uuid: u, appversion: 'x' });
  assert.deepStrictEqual([f.utkast, f.kor.utkast, f.ny, u.n], [null, null, true, 1]);
  assert.equal(utkastVidSlut(f.kor, { slutMs: T0 + 600000, tMs: 0, uuid: u, appversion: 'x' }).ny, false, 'felstart står kvar');
  const sl = utkastVidSlut(korning(s, 0, { slumpade: [{ namn: 'Block 1', ovningar: [] }] }), { slutMs: T0 + 370000, tMs: 0, uuid: u, appversion: 'x' });
  assert.deepStrictEqual(sl.utkast.slumpade, [{ namn: 'Block 1', ovningar: [] }]);
});

test('sparaUtkast: kuvertet ur utkastets tillstånd med rättningar efter slutet, en gång (D27); felstart ger ingen post', () => {
  const p = P({ typ: 'fortime', varv: 2, ovningar: [{ id: 'kb-swings', mangd: 15, enhet: 'reps', kg: 24 }] });
  const s = kor(start(p), ['klar', 40], ['klar', 80]);
  const a = utkastVidSlut(korning(s), opt(s));
  const nr = a.utkast.s.faser.find(f => f.varv === 1).nr;
  const rattad = { ...a.kor, utkast: { ...a.utkast, s: ratta(a.utkast.s, { nr, falt: 'mangd', varde: 12 }) } };
  const b = sparaUtkast(rattad, { ovningar: OV });
  assert.equal(b.ny, true);
  assert.deepStrictEqual(JSON.parse(b.post.strang).ovningar[0].set.map(x => x.mangd), [15, 12]);
  assert.equal(b.post.korning_id, ID);
  const c = sparaUtkast({ ...b.kor, utkast: a.utkast }, { ovningar: OV });
  assert.deepStrictEqual([c.ny, c.post], [false, b.post], 'andra anropet bygger inget nytt');
  const f = sparaUtkast(utkastVidSlut(korning(kor(start(p), ['tick', 30])), opt(s)).kor, { ovningar: OV });
  assert.deepStrictEqual([f.post, f.ny, f.kor.avslut], [null, true, { post: null, felstart: true }]);
  const g = avsluta(korning(s), opt(s));
  assert.equal(g.post.strang, sparaUtkast(utkastVidSlut(korning(s), opt(s)).kor, opt(s)).post.strang, 'avsluta = båda stegen');
});

test('T8: fäller kontrolleraSet sparas posten som ogiltig med koden och skickas aldrig', () => {
  const p = P({ typ: 'fortime', varv: 2, ovningar: [{ id: 'kb-swings', mangd: 15, enhet: 'reps', kg: 24 }] });
  const s = kor(start(p), ['klar', 40], satt(0, 0, 1, 'kg', 2000), ['klar', 80]);
  const { post } = avsluta(korning(s), opt(s));
  assert.equal(kontrolleraResultat(post.strang), null, 'resten av kuvertet är godkänt');
  assert.equal(kontrolleraSet(post.strang), 'set:E14');
  assert.deepStrictEqual(post.sandning, { lage: 'ogiltig', fel: 'set:E14' });
});

test('loggposten: ovningar före vikter, samma rader som kuvertet; vikter ur raderna med vikt', () => {
  const s = EXEMPEL['andrad-vikt'].s();
  const { post } = avsluta(korning(s), opt(s));
  assert.deepStrictEqual(Object.keys(post), ['korning_id', 'start', 'slut', 'pass', 'total_tid_s', 'paus_s', 'avslut', 'segment', 'ovningar', 'vikter', 'lopsplittar', 'tempo_s_per_km', 'strang', 'sandning']);
  assert.deepStrictEqual(post.ovningar, JSON.parse(post.strang).ovningar);
  assert.deepStrictEqual(post.vikter, [
    { seg: 0, rad: 0, id: 'bankpress', kg: 77.5, antal: 1 },
    { seg: 1, rad: 0, id: 'hantelrodd-en-arm', kg: 30, antal: 1 },
  ]);
  assert.deepStrictEqual(vikter([{ seg: 2, rad: 1, id: 'farmers-carry', kg: 32, antal: 2 }, { seg: 2, rad: 2, id: 'burpees' }, { seg: 3, rad: 0, id: 'x', kg: null }]),
    [{ seg: 2, rad: 1, id: 'farmers-carry', kg: 32, antal: 2 }]);
  assert.deepStrictEqual(vikter(undefined), []);
});

/* Tillägg 8: varje pass × herr/dam körs med ändringar (kg +, mängd −, vila −), Klar, Hoppa över och tiden,
   i tre varianter: till slutet, avbrutet mitt i och med rättningar efteråt (mängd 0, ny mängd, kg). */
function korBib(pass, kon, variant) {
  const b = bygg(pass, { kon });
  assert.deepStrictEqual(b.fel, [], `${pass.id} ${kon}`);
  let s = starta(b.faser, 0, b), t = 0, steg = 0;
  const h = e => { s = hantera(s, e); };
  const grans = variant === 'avbruten' ? 40 : 20000;
  while (!s.klart && steg++ < 20000) {
    if (steg > grans) { h({ typ: 'avsluta', t }); break; }
    t += 3;
    h({ typ: 'tick', t });
    if (s.klart) break;
    const f = s.faser[s.idx];
    if (steg % 5 === 0) h({ typ: 'andra', t, falt: 'kg', steg: 1 });
    if (steg % 7 === 0) h({ typ: 'andra', t, falt: 'mangd', steg: -1 });
    if (steg % 11 === 0) h({ typ: 'andra', t, falt: 'vila', steg: -1 });
    if (s.klart || s.faser[s.idx] !== f) continue;
    if (f.resultat === 'summa' && !(f.seg in s.summa)) h({ typ: 'summa', varde: 7 });
    if (f.typ === 'amrap') { h({ typ: 'varv', t }); if (f.dur_s === undefined) h({ typ: 'segmentKlar', t }); }
    else if (f.typ === 'upprakning' || f.byte) { t += 30; h({ typ: steg % 4 === 0 ? 'hoppa' : 'klar', t }); }
    else if (f.typ === 'lucka' && steg % 2 === 0) h({ typ: 'klar', t });
    else if (f.typ === 'nedrakning' && steg % 3 === 0) h({ typ: 'klar', t });
  }
  assert.equal(s.klart, true, `${pass.id} ${kon} ${variant}: passet tar slut`);
  if (variant === 'rattad') {
    const stangda = [...new Set(s.logg.map(l => l.nr))];
    stangda.forEach((nr, i) => {
      if (i % 3 === 0) s = ratta(s, { nr, falt: 'mangd', varde: 0 });
      if (i % 3 === 1) s = ratta(s, { nr, falt: 'mangd', varde: 9 });
      if (i % 3 === 2) s = ratta(s, { nr, falt: 'kg', varde: 12.5 });
    });
  }
  return s;
}

test('alla pass i biblioteket × herr/dam × till slutet/avbrutet/rättat: kuvertet passerar båda kontrollerna och ryms', t => {
  let storst = 0, fall = 0;
  for (const p of BIB) for (const kon of ['herr', 'dam']) for (const variant of ['klar', 'avbruten', 'rattad']) {
    const s = korBib(p, kon, variant), namn = `${p.id} ${kon} ${variant}`;
    const { post } = avsluta(korning(s, 0, { pass: { kalla: 'bib', id: p.id, namn: p.namn } }), opt(s));
    if (post === null) continue;   // felstart: under 60 s
    fall++;
    godkand(post.strang, namn);
    assert.deepStrictEqual(post.sandning, { lage: 'vantar' }, namn);
    const k = JSON.parse(post.strang);
    assert.ok('ovningar' in k, `${namn}: övningarna kom med`);
    assert.ok(!/NaN|undefined/.test(post.strang), namn);
    const byte = new TextEncoder().encode(post.strang).length;
    assert.ok(byte <= MAX_BYTE, `${namn}: ${byte} byte`);
    storst = Math.max(storst, byte);
  }
  assert.ok(fall >= BIB.length * 4, `${fall} kuvert`);
  t.diagnostic(`största kuvertet ${storst} byte av ${MAX_BYTE}`);
});

/* Granskningen 2026-12-28: hela den planerade tiden kördes men fasen avslutades av en timecap, Sluta eller Hoppa över –
   tid_s blir lika med planen, och med gjord false fällde E6 hela kuvertet. */
test('nedräkning och vila som kördes hela tiden är gjorda även när timecap, Sluta eller Hoppa över avslutade', () => {
  const ned = (id, mangd) => ({ id, mangd, enhet: 's' });
  const fall = [
    ['passets timecap', { ...P({ typ: 'fortime', varv: 2, ovningar: [ned('burpees', 60)] }), timecap_s: 120 }, [['tick', 130]], [[true, true]]],
    ['segmentets timecap', P({ typ: 'fortime', varv: 2, timecap_s: 120, ovningar: [ned('burpees', 60)] }, { typ: 'fortime', ovningar: [ned('dead-hang', 30)] }), [['tick', 160]], [[true, true], [true]]],
    ['Sluta', P({ typ: 'fortime', ovningar: [ned('rodd', 300)] }), [['tick', 299.9], ['avsluta', 299.97]], [[true]]],
    ['Sluta före', P({ typ: 'fortime', ovningar: [ned('rodd', 300)] }), [['tick', 299], ['avsluta', 299.9]], [[false]]],
    ['vilan förlängd och hoppad vid planen', P({ typ: 'fortime', varv: 2, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }, ned('vila', 60)] }), [['klar', 40], ['andra', 41, { falt: 'vila', steg: 1 }], ['hoppa', 100], ['klar', 130]], [[true, true], [true]]],
    ['vilan sänkt till 0 gäller även nästa varv', P({ typ: 'fortime', varv: 3, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }, ned('vila', 30)] }), [['klar', 40], ['andra', 41, { falt: 'vila', steg: -1 }], ['andra', 42, { falt: 'vila', steg: -1 }], ['klar', 60], ['tick', 61], ['klar', 80]], [[true, true, true], [true, false]]],
    ['EMOM-vila avbruten vid planen', P({ typ: 'emom', intervall_s: 90, varv: 1, ovningar: [ned('vila', 60), ned('burpees', 30)] }), [['tick', 59], ['avsluta', 60]], [[true], []]],
  ];
  for (const [namn, pass, h, facit] of fall) {
    const s = kor(start(pass), ...h);
    assert.equal(s.klart, true, namn);
    const { post } = avsluta(korning(s), opt(s));
    godkand(post.strang, namn);
    assert.deepStrictEqual(post.ovningar.map(r => r.set.map(x => x.gjord)), facit, namn);
  }
});
