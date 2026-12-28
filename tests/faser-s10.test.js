/* S10c (D78, D72 "1 a", "2 a", D73, D76): ändringar under passet och rättningar i motorn.
   - hantera(s, {typ: 'andra', t, falt: 'kg'|'mangd'|'vila', steg: ±1}) sparar det faktiska värdet i
     s.faktiskt[nr]; planen i faserna ändras aldrig. Under ett set gäller det setet och senare varv av samma
     rad; under vila närmaste följande fas som inte är vila (även i nästa segment) och senare varv av den
     raden. Vila ±15 s: vilan som pågår och senare vilor på samma rad; vila efter ett block bara sig själv;
     inte i EMOM; blir vilan kortare än den tid som gått tar den slut direkt (avslut tid).
   - Steg: skivstång 2,5 kg, övriga 1 kg; reps och kcal 1; m 10 under 100 m, annars 50 (100 − ⇒ 90,
     100 + ⇒ 150); s (bara i rättning) 5 under 300 s, annars 60. Vikt 0 ⇒ ingen vikt (null); mängd minst 1
     under passet, minst 0 vid rättning. Första + utan vikt: senast loggade vikt, annars 20 kg skivstång och
     5 kg övriga; Kroppsvikt får ingen vikt. Inga ± för mängd på tid (T4), max, partner, AMRAP och
     uppvärmning; inga ± alls i AMRAP och uppvärmning.
   - klar på en nedräkning stänger fasen med avslut klar (Klar →, D73).
   - ratta(s, {nr, falt, varde}) står utanför hantera (D12 står): bara ett stängt set, bara det setet,
     även efter avslut.
   - starta(faser, t, {timecap_s, senast, redskap}): senast = {övnings-id: {kg?, mangd?}} lästes före
     passet, redskap = {övnings-id: övningens standardredskap}. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bygg, starta, hantera, ratta, aktuellt, stegKg, stegMangd, forstaMangd } from '../js/faser.js';

const P = (...segment) => ({ id: 'p', namn: 'P', segment });
const REDSKAP = { bankpress: 'Skivstång', 'kb-swings': 'Kettlebell', 'pull-ups': 'Kroppsvikt', lopning: 'Kroppsvikt', rodd: 'Maskin' };
function kor(pass, opt = {}) {
  const b = bygg(pass);
  assert.deepStrictEqual(b.fel, []);
  return starta(b.faser, 0, { ...b, redskap: REDSKAP, ...opt });
}
const h = (s, typ, t, x = {}) => hantera(s, { typ, t, ...x });
const andra = (s, t, falt, steg) => h(s, 'andra', t, { falt, steg });
const klar = (s, t) => h(s, 'klar', t);

/* Bänkpress 4 × 5 reps à 77,5 kg med vila 150 s mellan, och en annan rad med kettlebell. */
const STYRKA = P(
  { typ: 'intervall', varv: 4, ovningar: [{ id: 'bankpress', enhet: 'reps', mangd: 5, kg: 77.5 }, { id: 'vila', enhet: 's', mangd: 150 }] },
  { typ: 'intervall', varv: 2, ovningar: [{ id: 'kb-swings', enhet: 'reps', mangd: 15, kg: 24 }] },
);

test('starta: faktiskt tomt, planen orörd, senast och redskap med i tillståndet', () => {
  const s = kor(STYRKA, { senast: { bankpress: { kg: 75 } } });
  assert.deepStrictEqual(s.faktiskt, {});
  assert.deepStrictEqual(s.senastLogg, { bankpress: { kg: 75 } });
  assert.equal(s.redskap.bankpress, 'Skivstång');
  assert.deepStrictEqual(kor(STYRKA).senastLogg, {});
});

test('kg + under ett set: setet och senare varv av samma rad; andra rader och planen orörda', () => {
  const b = bygg(STYRKA);
  const plan = structuredClone(b.faser);
  let s = kor(STYRKA);
  s = andra(andra(s, 1, 'kg', 1), 2, 'kg', 1);
  const bank = s.faser.filter(f => f.ovningar[0]?.id === 'bankpress').map(f => aktuellt(s, f.nr).kg);
  assert.deepStrictEqual(bank, [82.5, 82.5, 82.5, 82.5]);
  assert.equal(aktuellt(s, s.faser.find(f => f.ovningar[0]?.id === 'kb-swings').nr).kg, 24);
  assert.ok(Object.keys(s.faktiskt).every(nr => s.faser[nr].ovningar[0].id === 'bankpress'), 'vilan på samma segment orörd');
  assert.deepStrictEqual(s.faser, plan, 'faserna (planen) ändras inte');
  // varv 2: − gäller varv 2 och 3, inte varv 0 och 1
  s = klar(s, 30); s = h(s, 'hoppa', 31); s = klar(s, 60); s = h(s, 'hoppa', 61);
  assert.equal(s.faser[s.idx].varv, 2);
  s = andra(s, 62, 'kg', -1);
  assert.deepStrictEqual(s.faser.filter(f => f.ovningar[0]?.id === 'bankpress').map(f => aktuellt(s, f.nr).kg), [82.5, 82.5, 80, 80]);
});

test('ändring under vila gäller närmaste följande set som inte är vila, även i nästa segment', () => {
  let s = kor(STYRKA);
  s = klar(s, 30);                       // in i vilan efter bänkpress varv 0
  assert.equal(s.faser[s.idx].ovningar[0].id, 'vila');
  s = andra(s, 31, 'mangd', -1);
  assert.deepStrictEqual(s.faser.filter(f => f.ovningar[0]?.id === 'bankpress').map(f => aktuellt(s, f.nr).mangd), [5, 4, 4, 4]);
  // sista vilan i segment 0 → kettlebell i segment 1
  for (let v = 1; v < 4; v++) { s = h(s, 'hoppa', 32 + v * 2); s = klar(s, 33 + v * 2); }
  assert.equal(s.faser[s.idx].ovningar[0].id, 'vila');
  assert.equal(s.faser[s.idx].varv, 3);
  s = andra(s, 50, 'kg', -1);
  assert.deepStrictEqual(s.faser.filter(f => f.ovningar[0]?.id === 'kb-swings').map(f => aktuellt(s, f.nr).kg), [23, 23]);
});

test('kg: skivstång 2,5, övriga 1, radens eget redskap gäller före övningens; − till 0 tar bort vikten', () => {
  assert.equal(stegKg('Skivstång', 77.5, 1), 80);
  assert.equal(stegKg('Skivstång', 77.5, -1), 75);
  assert.equal(stegKg('Kettlebell', 24, 1), 25);
  assert.equal(stegKg('Hantlar', 1, -1), null);
  assert.equal(stegKg('Skivstång', 2.5, -1), null);
  assert.equal(stegKg('Kettlebell', 999.5, 1), 1000, 'högst 1000 kg');
  let s = kor(P({ typ: 'intervall', ovningar: [{ id: 'bankpress', enhet: 'reps', mangd: 5, kg: 40, redskap: 'Hantlar' }] }));
  assert.equal(aktuellt(andra(s, 1, 'kg', 1), 0).kg, 41, 'radens redskap Hantlar: 1 kg');
  s = kor(P({ typ: 'intervall', ovningar: [{ id: 'kb-swings', enhet: 'reps', mangd: 5, kg: 1 }] }));
  s = andra(s, 1, 'kg', -1);
  assert.equal(aktuellt(s, 0).kg, null);
  assert.deepStrictEqual(s.faktiskt[0], { kg: null });
  assert.equal(andra(s, 2, 'kg', -1), s, '− utan vikt: ingen ändring');
});

test('vikt med + på en övning utan vikt: senast loggade, annars 20 kg skivstång och 5 kg övriga; Kroppsvikt får ingen', () => {
  assert.equal(stegKg('Skivstång', null, 1), 20);
  assert.equal(stegKg('Kettlebell', null, 1), 5);
  assert.equal(stegKg(undefined, null, 1), 5, 'egen övning utan redskap räknas som övriga');
  assert.equal(stegKg('Skivstång', null, 1, 62.5), 62.5);
  assert.equal(stegKg('Skivstång', null, -1), undefined);
  assert.equal(stegKg('Kroppsvikt', null, 1), undefined);
  assert.equal(stegKg('Kroppsvikt', 5, 1), undefined);
  const pass = P({ typ: 'intervall', varv: 2, ovningar: [{ id: 'bankpress', enhet: 'reps', mangd: 5 }, { id: 'pull-ups', enhet: 'reps', mangd: 5 }] });
  assert.equal(aktuellt(andra(kor(pass), 1, 'kg', 1), 0).kg, 20);
  assert.equal(aktuellt(andra(kor(pass, { senast: { bankpress: { kg: 72.5 } } }), 1, 'kg', 1), 2).kg, 72.5);
  const s = klar(kor(pass), 10);
  assert.equal(andra(s, 11, 'kg', 1), s, 'Kroppsvikt: ingen vikt');
});

test('mängd: reps och kcal 1, minst 1 under passet; meter 10 under 100 och annars 50; tid 5 under 300 och annars 60', () => {
  assert.equal(stegMangd('reps', 5, 1), 6);
  assert.equal(stegMangd('reps', 1, -1), 1);
  assert.equal(stegMangd('reps', 1, -1, { min: 0 }), 0, 'rättning får ge 0');
  assert.equal(stegMangd('kcal', 12, -1), 11);
  assert.deepStrictEqual([[100, -1], [100, 1], [90, 1], [150, -1], [10, -1], [400, 1]].map(([v, st]) => stegMangd('m', v, st)), [90, 150, 100, 100, 1, 450]);
  assert.deepStrictEqual([[300, -1], [300, 1], [295, 1], [360, -1], [30, -1]].map(([v, st]) => stegMangd('s', v, st)), [295, 360, 300, 300, 25]);
  assert.equal(stegMangd('reps', 999999.5, 1), 1000000, 'högst 1 000 000');
  assert.equal(stegMangd('max', 5, 1), undefined);
  assert.equal(stegMangd('partner', 5, 1), undefined);
  assert.equal(stegMangd('reps', null, 1), undefined, 'utan värde: första + avgörs av forstaMangd');
});

test('inga ± för mängd på tid, max, partner; inga ± alls i AMRAP och uppvärmning', () => {
  const tid = kor(P({ typ: 'intervall', ovningar: [{ id: 'rodd', enhet: 's', mangd: 600 }] }));
  assert.equal(andra(tid, 1, 'mangd', 1), tid, 'T4: mängd på tid under passet');
  const max = kor(P({ typ: 'intervall', ovningar: [{ id: 'pull-ups', enhet: 'max', max_enhet: 'reps' }] }));
  assert.equal(andra(max, 1, 'mangd', 1), max);
  const partner = kor(P({ typ: 'intervall', ovningar: [{ id: 'kb-swings', enhet: 'partner', kg: 16 }] }));
  assert.equal(andra(partner, 1, 'mangd', 1), partner);
  assert.equal(aktuellt(andra(partner, 1, 'kg', 1), 0).kg, 17, 'partner har vikt');
  const amrap = kor(P({ typ: 'amrap', tid_s: 600, ovningar: [{ id: 'kb-swings', enhet: 'reps', mangd: 10, kg: 16 }] }));
  for (const f of ['kg', 'mangd', 'vila']) assert.equal(andra(amrap, 1, f, 1), amrap, f);
  const upp = kor(P({ typ: 'intervall', ovningar: [{ id: 'uppvarmning', enhet: 's', mangd: 300, kg: 10 }] }, { typ: 'intervall', ovningar: [{ id: 'kb-swings', enhet: 'reps', mangd: 5 }] }));
  assert.equal(andra(upp, 1, 'kg', 1), upp, 'uppvärmning');
});

test('EMOM: kg och mängd kan ändras i luckan; vilan i EMOM går inte att ändra', () => {
  let s = kor(P({ typ: 'emom', intervall_s: 60, varv: 2, ovningar: [{ id: 'kb-swings', enhet: 'reps', mangd: 15, kg: 24 }, { id: 'vila', enhet: 's', mangd: 60 }] }));
  s = andra(andra(s, 1, 'mangd', -1), 2, 'kg', -1);
  assert.deepStrictEqual([0, 2].map(nr => [aktuellt(s, nr).mangd, aktuellt(s, nr).kg]), [[14, 23], [14, 23]]);
  s = h(s, 'tick', 60);
  assert.equal(s.faser[s.idx].ovningar[0].id, 'vila');
  assert.equal(andra(s, 61, 'vila', 1), s);
});

test('vila ±15: den pågående och senare vilor på samma rad; kortare än den tid som gått tar slut direkt', () => {
  let s = kor(STYRKA);
  s = klar(s, 30);                                          // vila varv 0 (150 s) börjar vid 30
  s = andra(andra(s, 40, 'vila', -1), 41, 'vila', -1);     // 120
  const vilor = st => st.faser.filter(f => f.ovningar[0]?.id === 'vila').map(f => aktuellt(st, f.nr).dur_s);
  assert.deepStrictEqual(vilor(s), [120, 120, 120, 120]);
  assert.equal(s.faser[1].dur_s, 150, 'planen orörd');
  s = h(s, 'tick', 149);                                    // 119 s har gått
  assert.equal(s.faser[s.idx].ovningar[0].id, 'vila');
  s = h(s, 'tick', 150);                                    // 120 s: vilan slut på sin nya tid
  assert.deepStrictEqual(s.logg.at(-1), { nr: 1, seg: 0, typ: 'nedrakning', varv: 0, rad: 1, tid_s: 120, avslut: 'tid' });
  s = klar(s, 180);                                         // vila varv 1 börjar vid 180
  s = andra(s, 274.5, 'vila', -1);                          // 105 s, 94,5 har gått
  s = andra(s, 274.5, 'vila', -1);                          // 90 s < 94,5: slut direkt
  assert.deepStrictEqual(s.logg.at(-1), { nr: 3, seg: 0, typ: 'nedrakning', varv: 1, rad: 1, tid_s: 94.5, avslut: 'tid' });
  assert.equal(s.faser[s.idx].ovningar[0].id, 'bankpress');
  assert.deepStrictEqual(vilor(s).slice(2), [90, 90]);
  assert.equal(andra(s, 275, 'vila', 1), s, 'vila under ett set: ingen ändring');
});

test('vila efter ett helt block (vila_efter_s) ändrar bara sig själv och räknas med i klockan', () => {
  let s = kor(P({ typ: 'fortime', varv: 1, vila_efter_s: 60, ovningar: [{ id: 'kb-swings', enhet: 'reps', mangd: 5 }] },
    { typ: 'fortime', vila_efter_s: 60, ovningar: [{ id: 'kb-swings', enhet: 'reps', mangd: 5 }] },
    { typ: 'fortime', ovningar: [{ id: 'kb-swings', enhet: 'reps', mangd: 5 }] }));
  s = klar(s, 10);
  assert.equal(s.faser[s.idx].typ, 'vila');
  s = andra(s, 11, 'vila', 1);
  assert.deepStrictEqual([aktuellt(s, 1).dur_s, aktuellt(s, 3).dur_s], [75, 60]);
  s = h(s, 'tick', 84);
  assert.equal(s.faser[s.idx].typ, 'vila');
  s = h(s, 'tick', 85);
  assert.deepStrictEqual([s.idx, s.logg.at(-1).tid_s, s.logg.at(-1).avslut], [2, 75, 'tid']);
});

test('andra: ogiltigt steg, okänt fält, under paus och efter avslut ger ingen ändring', () => {
  const s = kor(STYRKA);
  for (const x of [{ falt: 'kg', steg: 2 }, { falt: 'kg', steg: 0 }, { falt: 'kg' }, { falt: 'not', steg: 1 }]) assert.equal(h(s, 'andra', 1, x), s, JSON.stringify(x));
  const p = h(s, 'paus', 1);
  assert.deepStrictEqual(andra(p, 2, 'kg', 1).faktiskt, {});
  const slut = h(s, 'avsluta', 2);
  assert.equal(andra(slut, 3, 'kg', 1), slut);
});

test('klar på en nedräkning stänger fasen med avslut klar och den tid som kördes (D73)', () => {
  let s = kor(P({ typ: 'intervall', ovningar: [{ id: 'skierg', enhet: 's', mangd: 900 }, { id: 'kb-swings', enhet: 'reps', mangd: 5 }] }));
  s = klar(s, 432.1);
  assert.deepStrictEqual(s.logg, [{ nr: 0, seg: 0, typ: 'nedrakning', varv: 0, rad: 0, tid_s: 432.1, avslut: 'klar' }]);
  assert.equal(s.idx, 1);
});

test('ratta: bara ett stängt set och bara det setet, även medan passet pågår och efter avslut', () => {
  let s = kor(STYRKA);
  assert.equal(ratta(s, { nr: 0, falt: 'mangd', varde: 4 }), s, 'setet pågår');
  s = klar(s, 30);
  const r = ratta(s, { nr: 0, falt: 'mangd', varde: 4 });
  assert.deepStrictEqual([0, 2].map(nr => aktuellt(r, nr).mangd), [4, 5]);
  assert.equal(r.idx, s.idx);
  assert.deepStrictEqual(r.logg, s.logg, 'loggen och tiden orörda');
  const r2 = ratta(r, { nr: 0, falt: 'kg', varde: 75 });
  assert.deepStrictEqual(r2.faktiskt[0], { mangd: 4, kg: 75 });
  assert.equal(aktuellt(ratta(r2, { nr: 0, falt: 'kg', varde: null }), 0).kg, null, 'vikten tas bort');
  assert.equal(aktuellt(ratta(r, { nr: 0, falt: 'mangd', varde: 0 }), 0).mangd, 0, 'rättning till 0');
  const slut = h(s, 'avsluta', 40);
  assert.equal(aktuellt(ratta(slut, { nr: 0, falt: 'mangd', varde: 3 }), 0).mangd, 3, 'efter avslut');
  assert.equal(aktuellt(ratta(slut, { nr: 1, falt: 'mangd', varde: 3 }), 1).mangd, 150, 'vila rättas inte');
});

test('ratta: ogiltiga värden, Kroppsvikt utan vikt, partner utan mängd och AMRAP ger ingen ändring', () => {
  let s = klar(kor(STYRKA), 30);
  for (const x of [{ falt: 'mangd', varde: -1 }, { falt: 'mangd', varde: 1000001 }, { falt: 'mangd', varde: '4' }, { falt: 'kg', varde: 0 },
    { falt: 'kg', varde: 1000.5 }, { falt: 'kg', varde: NaN }, { falt: 'vila', varde: 10 }]) assert.equal(ratta(s, { nr: 0, ...x }), s, JSON.stringify(x));
  assert.equal(ratta(s, { nr: 99, falt: 'mangd', varde: 4 }), s);
  s = klar(kor(P({ typ: 'intervall', ovningar: [{ id: 'pull-ups', enhet: 'reps', mangd: 5 }, { id: 'kb-swings', enhet: 'partner' }] })), 10);
  assert.equal(ratta(s, { nr: 0, falt: 'kg', varde: 5 }), s, 'Kroppsvikt');
  s = klar(s, 20);
  assert.equal(ratta(s, { nr: 1, falt: 'mangd', varde: 5 }), s, 'partner');
  s = h(kor(P({ typ: 'amrap', tid_s: 60, ovningar: [{ id: 'kb-swings', enhet: 'reps', mangd: 10 }] })), 'tick', 60);
  assert.equal(ratta(s, { nr: 0, falt: 'mangd', varde: 5 }), s, 'AMRAP');
});

test('forstaMangd: första + på ett set utan mängd ger planen, för max i reps senast loggade antal, annars 10', () => {
  const s = kor(P({ typ: 'intervall', ovningar: [{ id: 'kb-swings', enhet: 'reps', mangd: 15 }, { id: 'pull-ups', enhet: 'max', max_enhet: 'reps' }, { id: 'rodd', enhet: 'max', max_enhet: 's' }] }), { senast: { 'kb-swings': { mangd: 3 } } });
  assert.equal(forstaMangd(s, 0), 15);
  assert.equal(forstaMangd(s, 1), 10);
  assert.equal(forstaMangd({ ...s, senastLogg: { 'pull-ups': { mangd: 22 } } }, 1), 22);
  assert.equal(forstaMangd(s, 2), null, 'max på tid får den uppmätta tiden');
});
