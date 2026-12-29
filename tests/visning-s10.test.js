/* S10g (D78, D79, skissen B): körvyns reglage som ren visningsmodell. reglage(s, ctx) → {vila, ruta, forra}:
   - vila: −15/+15 vid klockan under en vila som går att ändra (vilorad eller vila efter ett block; inte EMOM, inte bytet).
   - ruta: under ett set det setet ("Gäller det här setet och resten"), under vila närmaste följande set som inte är
     vila ("Nästa · varv 3 av 4", namnet, "Gäller resten av seten"). Rader kg (inte Kroppsvikt; utan vikt "Ingen vikt"
     med bara +) och mängd (inte partner; − och + bara för reps, m och kcal, T4), "Senast: 75 kg", per sida och tempo.
     Ingen ruta i AMRAP, uppvärmning och bytet, eller när nästa fas är sådan.
   - forra: under vila och bytet det senaste setet som inte är vila, AMRAP eller uppvärmning: "Förra setet: 5 × 77,5 kg"
     med rättning (ratta, bara det setet; mängd till 0, inte på tid under passet, T4).
   Decimalkomma. Hinttexterna "Tiden räknar ned/upp" borta, även i v2-texterna (S10g3, D79 "1", avsteg från D15).
   Bytet: "Byt plats", vilans färg, klocka uppåt, Nästa, knappen "Starta →". senastUrLoggen: "Senast" ur loggen (T7, T10). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera, ratta } from '../js/faser.js';
import { visning, reglage, rutaHtml, forraHtml } from '../js/visning.js';
import { rattaSteg } from '../js/utfort.js';
import { senastUrLoggen } from '../js/logg.js';
import { knappar, tryck } from '../js/knappar.js';
import { OV, REDSKAP, EXEMPEL, fixturText } from './hjalp/v23.js';

const BIB = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass;
const P = (...segment) => ({ id: 'egen-t', namn: 'T', segment });
const kor = (s, ...h) => h.reduce((x, [typ, t, e]) => hantera(x, { typ, t, ...(e ?? {}) }), s);
function start(pass, senast = {}) {
  const b = bygg(pass, { kon: 'herr' });
  assert.deepStrictEqual(b.fel, []);
  return { s: starta(b.faser, 0, { ...b, senast, redskap: REDSKAP }), ctx: { pass, ovningar: OV } };
}
const BANK = { id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5 };
const VILA = { id: 'vila', mangd: 150, enhet: 's' };
const STYRKA = P({ typ: 'intervall', varv: 4, ovningar: [BANK, VILA] }, { typ: 'intervall', varv: 2, ovningar: [{ id: 'pull-ups', mangd: 6, enhet: 'reps' }] });

test('under setet: rutan med kg och reps, Senast, "Gäller det här setet och resten"; ingen vila och inget förra set', () => {
  const { s, ctx } = start(STYRKA, { bankpress: { kg: 72.5 } });
  const r = reglage(s, ctx);
  assert.deepStrictEqual(r, {
    vila: null,
    ruta: { nr: 0, rubrik: null, namn: 'Bänkpress', v2: false, rader: [
      { falt: 'kg', text: '77,5 kg', minus: true, plus: true },
      { falt: 'mangd', text: '5 reps', minus: true, plus: true },
    ], senast: 'Senast: 72,5 kg', galler: 'Gäller det här setet och resten', extra: '' },
    forra: null,
  });
  const tak = start(P({ typ: 'fortime', ovningar: [{ id: 'bankpress', mangd: 1, enhet: 'reps', kg: 1000 }] }));
  assert.deepStrictEqual(reglage(tak.s, tak.ctx).ruta.rader[0], { falt: 'kg', text: '1000 kg', minus: true, plus: false }, 'högst 1000 kg');
  const upp = kor(s, ['andra', 1, { falt: 'kg', steg: 1 }], ['andra', 2, { falt: 'mangd', steg: -1 }]);
  assert.deepStrictEqual(reglage(upp, ctx).ruta.rader.map(x => x.text), ['80 kg', '4 reps']);
  const ett = kor(s, ...Array.from({ length: 4 }, (_, i) => ['andra', i, { falt: 'mangd', steg: -1 }]));
  assert.deepStrictEqual(reglage(ett, ctx).ruta.rader[1], { falt: 'mangd', text: '1 reps', minus: false, plus: true }, 'minst 1 under passet');
  assert.equal(reglage(start(STYRKA).s, ctx).ruta.senast, null, 'ingen Senast utan loggad vikt');
});

test('under vilan: −15/+15, rutan för nästa set med varv, "Gäller resten av seten", förra setet; Nästa på en rad när det öppnas', () => {
  const { s: s0, ctx } = start(STYRKA, { bankpress: { kg: 75 } });
  const s = kor(s0, ['andra', 1, { falt: 'kg', steg: -1 }], ['klar', 30]);
  const r = reglage(s, ctx);
  assert.deepStrictEqual(r.vila, { minus: true, plus: true });
  assert.deepStrictEqual(r.ruta, { nr: 2, rubrik: 'Nästa · varv 2 av 4', namn: 'Bänkpress', v2: false, rader: [
    { falt: 'kg', text: '75 kg', minus: true, plus: true },
    { falt: 'mangd', text: '5 reps', minus: true, plus: true },
  ], senast: 'Senast: 75 kg', galler: 'Gäller resten av seten', extra: '' });
  assert.deepStrictEqual(r.forra, { nr: 0, text: 'Förra setet: 5 × 75 kg', rader: [
    { falt: 'kg', text: '75 kg', minus: true, plus: true },
    { falt: 'mangd', text: '5 reps', minus: true, plus: true },
  ] });
  const ratt = ratta(s, { nr: 0, falt: 'mangd', varde: rattaSteg(s, 0, 'mangd', -1) });
  assert.equal(reglage(ratt, ctx).forra.text, 'Förra setet: 4 × 75 kg');
  assert.equal(reglage(ratt, ctx).ruta.rader[1].text, '5 reps', 'rättningen gäller bara det setet');
  const andrad = kor(s, ['andra', 31, { falt: 'mangd', steg: 1 }]);
  assert.equal(reglage(andrad, ctx).ruta.rader[1].text, '6 reps', 'under vilan ändras nästa set');
  assert.equal(reglage(andrad, ctx).forra.text, 'Förra setet: 5 × 75 kg', 'förra setet orört');
  assert.equal(reglage(kor(andrad, ['hoppa', 40]), ctx).forra, null, 'under setet inget förra set');
});

test('Kroppsvikt: ingen kg-rad och ingen Senast; utan vikt med annat redskap: "Ingen vikt" med bara +, första + ger Senast eller 5/20 kg', () => {
  const p = P({ typ: 'intervall', varv: 2, ovningar: [{ id: 'pull-ups', mangd: 6, enhet: 'reps' }, { id: 'hantelrodd-en-arm', mangd: 8, enhet: 'reps', per_sida: true }, { id: 'egen', namn: 'Stång', mangd: 5, enhet: 'reps', redskap: 'Skivstång' }] });
  const { s, ctx } = start(p, { 'pull-ups': { kg: 10 }, 'hantelrodd-en-arm': { kg: 22 } });
  assert.deepStrictEqual(reglage(s, ctx).ruta.rader, [{ falt: 'mangd', text: '6 reps', minus: true, plus: true }]);
  assert.equal(reglage(s, ctx).ruta.senast, null);
  const h = kor(s, ['klar', 10]);
  assert.deepStrictEqual(reglage(h, ctx).ruta.rader[0], { falt: 'kg', text: 'Ingen vikt', minus: false, plus: true });
  assert.equal(reglage(h, ctx).ruta.senast, 'Senast: 22 kg');
  assert.equal(reglage(h, ctx).ruta.extra, 'per sida');
  assert.equal(reglage(kor(h, ['andra', 11, { falt: 'kg', steg: 1 }]), ctx).ruta.rader[0].text, '22 kg');
  const stang = kor(h, ['klar', 20]);
  assert.equal(reglage(kor(stang, ['andra', 21, { falt: 'kg', steg: 1 }]), ctx).ruta.rader[0].text, '20 kg');
  assert.equal(rattaSteg(stang, 1, 'kg', 1), 22, 'rättning från ingen vikt: Senast');
  assert.equal(reglage(kor(stang, ['andra', 21, { falt: 'kg', steg: 1 }], ['andra', 22, { falt: 'kg', steg: -1 }]), ctx).ruta.rader[0].text, '17,5 kg');
});

test('mängd: m och kcal med steg, tid, max och partner utan − och + (T4); partner utan mängdrad; tempo i extra', () => {
  const p = P({ typ: 'fortime', ovningar: [
    { id: 'lopning', mangd: 400, enhet: 'm', tempo_s: 245 }, { id: 'rodd', mangd: 15, enhet: 'kcal' }, { id: 'skierg', mangd: 900, enhet: 's' },
    { id: 'push-ups', enhet: 'max', max_enhet: 'reps' }, { id: 'dead-hang', enhet: 'max', max_enhet: 's' }, { id: 'burpees', enhet: 'partner' }] });
  const { s, ctx } = start(p);
  const rad = x => reglage(x, ctx).ruta.rader.filter(r => r.falt === 'mangd');
  assert.deepStrictEqual(rad(s), [{ falt: 'mangd', text: '400 m', minus: true, plus: true }]);
  assert.equal(reglage(s, ctx).ruta.extra, '4:05 /km');
  assert.deepStrictEqual(rad(kor(s, ['andra', 1, { falt: 'mangd', steg: 1 }])).map(r => r.text), ['450 m']);
  const s1 = kor(s, ['klar', 100]);
  assert.deepStrictEqual(rad(s1), [{ falt: 'mangd', text: '15 kcal', minus: true, plus: true }]);
  assert.deepStrictEqual(reglage(s1, ctx).ruta.rader.map(r => r.falt), ['mangd'], 'Maskin utan vikt i passet: ingen kg-rad (S11d, D82)');   // förut ['kg', 'mangd'], 'Maskin: kg-raden finns (Ingen vikt)'
  const s2 = kor(s1, ['klar', 150]);
  assert.deepStrictEqual(rad(s2), [{ falt: 'mangd', text: '15 min', minus: false, plus: false }]);
  const s3 = kor(s2, ['klar', 300]);
  assert.deepStrictEqual(rad(s3), [{ falt: 'mangd', text: 'max reps', minus: false, plus: false }]);
  assert.equal(reglage(s3, ctx).ruta.galler, null, 'inget går att ändra');
  const s4 = kor(s3, ['klar', 330]);
  assert.deepStrictEqual(rad(s4), [{ falt: 'mangd', text: 'max s', minus: false, plus: false }]);
  const s5 = kor(s4, ['klar', 360]);
  assert.deepStrictEqual(reglage(s5, ctx).ruta.rader, [], 'partner: ingen mängd, Kroppsvikt: ingen vikt');
  assert.equal(reglage(s5, ctx).ruta.galler, null);
});

test('ingen ruta i AMRAP, uppvärmning och bytet, eller under vila före AMRAP; EMOM: ingen ±15 men nästa lucka och förra setet', () => {
  const p = P({ typ: 'intervall', ovningar: [{ id: 'uppvarmning', mangd: 300, enhet: 's' }] },
    { typ: 'emom', intervall_s: 60, varv: 2, ovningar: [{ id: 'kb-swings', mangd: 15, enhet: 'reps', kg: 24 }, { id: 'vila', mangd: 60, enhet: 's' }] },
    { typ: 'fortime', vila_efter_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] },
    { typ: 'amrap', tid_s: 300, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] });
  const { s, ctx } = start(p);
  const tom = { vila: null, ruta: null, forra: null };
  assert.deepStrictEqual(reglage(s, ctx), tom, 'uppvärmning');
  const byte = kor(s, ['tick', 300]);
  assert.equal(byte.faser[byte.idx].byte, true);
  assert.deepStrictEqual(reglage(byte, ctx), tom, 'bytet: inga + och −, förra setet är uppvärmningen');
  const lucka = kor(byte, ['klar', 310]);
  assert.equal(reglage(lucka, ctx).ruta.rader[0].text, '24 kg');
  const emomVila = kor(lucka, ['tick', 370]);
  assert.equal(emomVila.faser[emomVila.idx].ovningar[0].id, 'vila');
  const r = reglage(emomVila, ctx);
  assert.equal(r.vila, null, 'EMOM: klockan styr');
  assert.equal(r.ruta.rubrik, 'Nästa · varv 2 av 2');
  assert.equal(r.forra.text, 'Förra setet: 15 × 24 kg');
  const efter = kor(emomVila, ['tick', 550], ['klar', 560]);
  assert.equal(efter.faser[efter.idx].typ, 'vila');
  assert.deepStrictEqual(reglage(efter, ctx).vila, { minus: true, plus: true }, 'vila efter ett block');
  assert.equal(reglage(efter, ctx).ruta, null, 'nästa är AMRAP');
  assert.deepStrictEqual(reglage(kor(efter, ['tick', 620]), ctx), tom, 'AMRAP');
});

test('förra setet: tid, mätt tid i minuter, ej gjort, max; rättning med steg, till 0 och från tomt (T1, T7); inte på tid under passet', () => {
  const p = P({ typ: 'intervall', varv: 2, ovningar: [{ id: 'skierg', mangd: 900, enhet: 's' }, VILA, { id: 'push-ups', enhet: 'max', max_enhet: 'reps' }, VILA, { id: 'lopning', mangd: 400, enhet: 'm' }, VILA] });
  const { s, ctx } = start(p, { 'push-ups': { mangd: 18 } });
  const a = kor(s, ['klar', 720]);
  assert.deepStrictEqual(reglage(a, ctx).forra, { nr: 0, text: 'Förra setet: 12 min', rader: [{ falt: 'mangd', text: '12 min', minus: false, plus: false }] });   // S11d (D82): förut även { falt: 'kg', text: 'Ingen vikt', minus: false, plus: true } först
  const b = kor(a, ['tick', 870], ['klar', 900]);
  assert.deepStrictEqual(reglage(b, ctx).forra.rader[0], { falt: 'mangd', text: 'max', minus: false, plus: true }, 'max reps utan antal');
  assert.equal(reglage(b, ctx).forra.text, 'Förra setet: max');
  assert.equal(rattaSteg(b, 2, 'mangd', 1), 18, 'T7: senast loggade antal');
  assert.equal(rattaSteg(kor(start(p).s, ['klar', 10], ['tick', 160], ['klar', 170]), 2, 'mangd', 1), 10, 'annars 10');
  const c = ratta(b, { nr: 2, falt: 'mangd', varde: 18 });
  assert.equal(reglage(c, ctx).forra.text, 'Förra setet: 18 reps');
  const e = kor(c, ['tick', 1050], ['klar', 1100]);
  assert.equal(reglage(e, ctx).forra.text, 'Förra setet: 400 m');
  assert.equal(rattaSteg(e, 4, 'mangd', -1), 350);
  assert.equal(rattaSteg(ratta(e, { nr: 4, falt: 'mangd', varde: 10 }), 4, 'mangd', -1), 0, 'rättning får bli 0');
  const noll = ratta(e, { nr: 4, falt: 'mangd', varde: 0 });
  assert.equal(reglage(noll, ctx).forra.text, 'Förra setet: ej gjort');
  assert.deepStrictEqual(reglage(noll, ctx).forra.rader.find(r => r.falt === 'mangd'), { falt: 'mangd', text: 'ej gjort', minus: false, plus: true });
  assert.equal(rattaSteg(noll, 4, 'mangd', 1), 400, 'första + ger planen');
  assert.equal(rattaSteg(e, 4, 'kg', -1), undefined, 'Kroppsvikt');
  assert.equal(rattaSteg(e, 0, 'mangd', 1), 780, 'tid: steg 60 s från 300 s (för slutvyn)');
  assert.equal(rattaSteg(e, 1, 'mangd', 1), undefined, 'vila rättas inte');
  assert.equal(rattaSteg(e, 99, 'mangd', 1), undefined, 'okänd fas');
  assert.equal(rattaSteg(e, 4, 'tid', 1), undefined, 'okänt fält');
});

test('förra setet med vikt: steg 2,5/1 kg, ned till ingen vikt; reps utan vikt; bara stängda set', () => {
  const p = P({ typ: 'intervall', varv: 2, ovningar: [BANK, VILA, { id: 'kb-swings', mangd: 10, enhet: 'reps', kg: 1 }, VILA, { id: 'burpees', mangd: 10, enhet: 'reps' }, VILA] });
  const { s, ctx } = start(p);
  const a = kor(s, ['klar', 30]);
  assert.equal(rattaSteg(a, 0, 'kg', 1), 80);
  assert.equal(rattaSteg(a, 0, 'kg', -1), 75);
  assert.equal(rattaSteg(a, 2, 'kg', 1), undefined, 'inte stängt');
  const b = kor(a, ['tick', 180], ['klar', 200]);
  assert.equal(rattaSteg(b, 2, 'kg', -1), null, '1 kg − ⇒ ingen vikt');
  const utan = ratta(b, { nr: 2, falt: 'kg', varde: null });
  assert.equal(reglage(utan, ctx).forra.text, 'Förra setet: 10 reps');
  assert.deepStrictEqual(reglage(utan, ctx).forra.rader[0], { falt: 'kg', text: 'Ingen vikt', minus: false, plus: true });
  const c = kor(b, ['tick', 350], ['klar', 380]);
  assert.equal(reglage(c, ctx).forra.text, 'Förra setet: 10 reps');
  const blockvila = start(P({ typ: 'intervall', vila_efter_s: 60, ovningar: [BANK, VILA] }, { typ: 'fortime', ovningar: [BANK] }));
  const bv = kor(blockvila.s, ['klar', 30], ['tick', 180]);
  assert.equal(bv.faser[bv.idx].typ, 'vila', 'vilan efter blocket, efter vilaraden');
  assert.equal(reglage(bv, ctx).forra.text, 'Förra setet: 5 × 77,5 kg', 'vilaraden är inget förra set');
});

test('hinten "Tiden räknar ned/upp" borta, även i v2-texterna (S10g3); övriga hinttexter kvar', () => {
  const p = P({ typ: 'intervall', ovningar: [{ id: 'skierg', mangd: 60, enhet: 's' }, { id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'burpees', enhet: 'partner' }] },
    { typ: 'emom', intervall_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }, { typ: 'fortime', vila_efter_s: 30, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }, { typ: 'amrap', tid_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] });
  const { s, ctx } = start(p);
  const hint = x => visning(x, ctx).hint;
  const a = kor(s, ['klar', 10]), b = kor(a, ['klar', 20]), c = kor(b, ['klar', 30]), d = kor(c, ['tick', 90]), e = kor(d, ['klar', 100]);
  assert.deepStrictEqual([hint(s), hint(a), hint(b), hint(c), hint(d), hint(e)], ['', '', 'Tills partnern är klar', 'Utför – vila resten av luckan', '', 'Vila']);
  assert.equal(hint(kor(e, ['tick', 140])), 'Så många varv du hinner');
  const hiit = BIB.find(x => x.id === 'hiit-run');
  const h = start(hiit);
  const lop = kor(h.s, ['tick', hiit.segment[0].ovningar[0].mangd], ['klar', 400], ['tick', 1000]);
  const v = visning(lop, h.ctx);
  assert.deepStrictEqual([v.fas, v.hint], ['Löpning', ''], 'S10g3: v2-löpningen utan "Tiden räknar upp" (förut kvar enligt D15)');
});

test('bytet efter uppvärmningen: "Byt plats", vilans färg, klocka uppåt, Nästa, knappen "Starta →" som skickar klar', () => {
  const hiit = BIB.find(x => x.id === 'hiit-run');
  const { s, ctx } = start(hiit);
  const b = kor(s, ['tick', hiit.segment[0].ovningar[0].mangd], ['tick', hiit.segment[0].ovningar[0].mangd + 42.7]);
  assert.equal(b.faser[b.idx].byte, true);
  const v = visning(b, ctx);
  assert.deepStrictEqual([v.lap, v.fas, v.vad, v.spec, v.hint, v.farg, v.klocka], ['Byt plats', 'Byt plats', [], '', '', 'warm', 42]);
  assert.match(v.nasta, /^Nästa: /);
  assert.deepStrictEqual(knappar(b).nasta, { text: 'Starta →', aktiv: true, handelse: 'klar' });
  const efter = tryck(b, 'nasta', hiit.segment[0].ovningar[0].mangd + 43);
  assert.deepStrictEqual(efter.logg.at(-1).avslut, 'klar');
  assert.equal(efter.idx, b.idx + 1);
  const vanlig = kor(start(P({ typ: 'fortime', vila_efter_s: 30, ovningar: [BANK] }, { typ: 'fortime', ovningar: [BANK] })).s, ['klar', 10]);
  assert.deepStrictEqual(knappar(vanlig).nasta, { text: 'Hoppa över', aktiv: true, handelse: 'hoppa' }, 'vila efter ett block oförändrad');
  assert.equal(visning(vanlig, ctx).fas, 'Vila');
});

test('v2-pass: − och + på HIIT&Runs löpning och Deadly Dozens stationer (T9), med v2-flaggan; texterna orörda', () => {
  const hiit = BIB.find(x => x.id === 'hiit-run'), dd = BIB.find(x => x.id === 'deadly-dozen');
  const h = start(hiit);
  const t0 = hiit.segment[0].ovningar[0].mangd;
  const lop = kor(h.s, ['tick', t0], ['klar', t0 + 1], ['tick', t0 + 1000]);
  const r = reglage(lop, h.ctx);
  assert.equal(r.ruta.v2, true);
  assert.equal(r.ruta.rader.find(x => x.falt === 'mangd').text, `${hiit.segment[2].ovningar[0].mangd} m`);
  const d = start(dd);
  const st = kor(d.s, ['tick', dd.segment[0].ovningar[0].mangd], ['klar', dd.segment[0].ovningar[0].mangd + 1]);
  assert.equal(reglage(st, d.ctx).ruta.v2, true);
  assert.ok(reglage(st, d.ctx).ruta.rader.length > 0);
});

test('alla bibliotekspass: reglaget i varje fas utan NaN och undefined, och med samma mål som motorns andra', () => {
  for (const p of BIB) {
    const { s: s0, ctx } = start(p);
    let s = s0, t = 0;
    for (let i = 0; i < 400 && !s.klart; i++) {
      const r = reglage(s, ctx);
      const text = JSON.stringify(r);
      assert.ok(!/NaN|undefined/.test(text), `${p.id} fas ${s.idx}: ${text}`);
      if (r.ruta) {
        const kg = r.ruta.rader.find(x => x.falt === 'kg');
        const efter = hantera(s, { typ: 'andra', t, falt: 'kg', steg: 1 });
        if (kg?.plus) assert.notEqual(efter, s, `${p.id} fas ${s.idx}: + kg ändrar`);
        else assert.equal(efter, s, `${p.id} fas ${s.idx}: + kg ändrar inget`);
      } else for (const falt of ['kg', 'mangd']) assert.equal(hantera(s, { typ: 'andra', t, falt, steg: 1 }), s, `${p.id} fas ${s.idx}: utan ruta ändrar + inget (${falt})`);
      t += 5;
      const f = s.faser[s.idx];
      s = hantera(s, { typ: f.typ === 'amrap' ? (f.dur_s === undefined ? 'segmentKlar' : 'hoppa') : f.typ === 'vila' && !f.byte ? 'hoppa' : 'klar', t });
      if (!s.klart && s.faser[s.idx] === f && f.typ === 'lucka') s = hantera(s, { typ: 'tick', t: t + f.dur_s });
    }
  }
});

test('rutaHtml och forraHtml: knappar med data-falt och data-steg, avstängda när steget saknas, text escapad; Ändra och Färdig', () => {
  const ruta = { nr: 2, rubrik: 'Nästa · varv 2 av 4', namn: 'A<b>', v2: false, rader: [{ falt: 'kg', text: 'Ingen vikt', minus: false, plus: true }, { falt: 'mangd', text: '15 min', minus: false, plus: false }], senast: 'Senast: 75 kg', galler: 'Gäller resten av seten', extra: 'per sida' };
  assert.equal(rutaHtml(ruta),
    '<div class="rutrubrik">Nästa · varv 2 av 4</div><div class="rutnamn">A&lt;b></div>'
    + '<div class="reglage"><button class="steg" data-falt="kg" data-steg="-1" disabled>−</button><span>Ingen vikt</span><button class="steg" data-falt="kg" data-steg="1">+</button></div>'
    + '<div class="reglage"><span>15 min</span></div>'
    + '<div class="rutinfo">per sida</div><div class="rutinfo">Senast: 75 kg</div><div class="rutinfo">Gäller resten av seten</div>');
  assert.equal(rutaHtml({ ...ruta, rubrik: null, senast: null, galler: null, extra: '' }),
    '<div class="reglage"><button class="steg" data-falt="kg" data-steg="-1" disabled>−</button><span>Ingen vikt</span><button class="steg" data-falt="kg" data-steg="1">+</button></div><div class="reglage"><span>15 min</span></div>');
  const farlig = { ...ruta, rader: [{ falt: 'kg', text: '1<b>', minus: true, plus: true }, { falt: 'mangd', text: '2<i>', minus: false, plus: false }] };
  assert.ok(!/<b>|<i>/.test(rutaHtml(farlig)), 'radernas text escapas');
  const forra = { nr: 0, text: 'Förra setet: 5 × 75 kg', rader: [{ falt: 'kg', text: '75 kg', minus: true, plus: true }] };
  assert.equal(forraHtml(forra, false), '<div class="forrarad"><span>Förra setet: 5 × 75 kg</span><button class="andra" data-vaxla="1">Ändra</button></div>');
  assert.equal(forraHtml(forra, true), '<div class="forrarad"><span>Förra setet: 5 × 75 kg</span><button class="andra" data-vaxla="1">Färdig</button></div>'
    + '<div class="reglage"><button class="steg" data-falt="kg" data-steg="-1">−</button><span>75 kg</span><button class="steg" data-falt="kg" data-steg="1">+</button></div>');
  assert.equal(forraHtml({ ...forra, rader: [{ falt: 'mangd', text: '12 min', minus: false, plus: false }] }, false), '<div class="forrarad"><span>Förra setet: 5 × 75 kg</span></div>', 'inget att ändra: ingen Ändra');
});

test('senastUrLoggen: det senaste passet med övningen, sista gjorda setets kg och mängd; äldre poster ur vikter (T7, T10)', () => {
  const ny = JSON.parse(fixturText('andrad-vikt'));
  const post = (start, ovningar, vikter) => ({ start, ...(ovningar ? { ovningar } : {}), vikter: vikter ?? [] });
  const nyast = post('2027-03-02T06:00:00.000Z', [
    { id: 'bankpress', set: [{ varv: 0, mangd: 5, kg: 80, gjord: true }, { varv: 1, mangd: 3, kg: 82.5, gjord: false }] },
    { id: 'pull-ups', set: [{ varv: 0, mangd: 6, gjord: true }] },
    { id: 'push-ups', set: [] },
    { id: 'kb-swings', varv: null, klara: 3, kg: 16 },
  ]);
  const aldre = post('2027-03-01T06:00:00.000Z', ny.ovningar);
  const gammal = post('2026-12-01T06:00:00.000Z', null, [{ seg: 0, rad: 0, id: 'hantelrodd-en-arm', kg: 26, antal: 1 }, { seg: 0, rad: 1, id: 'egen', kg: 30, antal: 1 }]);
  assert.deepStrictEqual(senastUrLoggen([gammal, nyast, aldre]), {
    bankpress: { kg: 80, mangd: 5 },
    'pull-ups': { mangd: 6 },
    'push-ups': {},
    'kb-swings': { kg: 16 },
    vila: { mangd: 94.6 },
    'hantelrodd-en-arm': { kg: 32, mangd: 7 },
    egen: { kg: 42.5, mangd: 5 },
  });
  assert.deepStrictEqual(senastUrLoggen([gammal]), { 'hantelrodd-en-arm': { kg: 26 }, egen: { kg: 30 } });
  assert.deepStrictEqual(senastUrLoggen([]), {});
  assert.deepStrictEqual(senastUrLoggen(undefined), {});
  assert.deepStrictEqual(senastUrLoggen([{ start: 'x', ovningar: [{ id: 'a', set: [{ varv: 0, mangd: 0, kg: 0, gjord: true }] }] }]), { a: {} }, 'bara tal större än 0');
  assert.deepStrictEqual(senastUrLoggen([{ start: 'x', ovningar: [{ id: 'bankpress', varv: null, klara: 0, kg: 50 }] }]), { bankpress: {} }, 'AMRAP utan klara rader');
});

test('exempel 1: reglaget efter den sista ändringen visar det som skickades (77,5 → 75 kg)', () => {
  const s = EXEMPEL['andrad-vikt'].s();
  assert.equal(s.klart, true);
  assert.deepStrictEqual(reglage(s, { pass: P(), ovningar: OV }), { vila: null, ruta: null, forra: null }, 'klart pass: inget reglage');
});

/* Granskningen 2026-12-28: klockan, vilans text och raden Nästa läste planen, inte det som ändrats under passet. */
test('ändringar under vilan syns: klockan och texten följer ±15, Nästa följer vikt och mängd; tempot står bara en gång', () => {
  const pass = { id: 'egen-g', namn: 'G', segment: [{ typ: 'intervall', varv: 3, ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5 }, { id: 'vila', mangd: 150, enhet: 's' }] },
    { typ: 'fortime', ovningar: [{ id: 'lopning', mangd: 1000, enhet: 'm', tempo_s: 245 }] }] };
  const ctx = { pass, ovningar: OV }, b = bygg(pass, {});
  let s = starta(b.faser, 0, { ...b, redskap: REDSKAP });
  const h = (typ, t, falt, steg) => { s = hantera(s, { typ, t, falt, steg }); };
  h('klar', 10);
  assert.equal(visning(s, ctx).klockText, '02:30');
  h('andra', 10, 'vila', 1); h('andra', 10, 'kg', 1); h('andra', 10, 'mangd', -1);
  const v = visning(s, ctx);
  assert.deepStrictEqual([v.klockText, v.vad[0].fore, v.nasta], ['02:45', '165 s', 'Nästa: Bänkpress · varv 2 av 3 · 4 reps · 80 kg']);
  while (s.faser[s.idx].seg === 0) h('hoppa', s.senast + 1);
  assert.equal(visning(s, ctx).spec, '4:05 /km');
  assert.ok(!rutaHtml(reglage(s, ctx).ruta).includes('4:05'), 'tempot står i #spec');
});
