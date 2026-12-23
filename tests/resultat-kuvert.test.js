/* K6 A: kuvertet "suffr-resultat" v1 ur motorns tillstånd (D21–D23). Syntetiska pass och tider (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { klam, byggKuvert, avslutFran, lopsplittar, lopTempo } from '../js/resultat.js';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';
import { bygg, starta, hantera } from '../js/faser.js';

const OV = [{ id: 'lopning', typ: 'kondition' }, { id: 'rodd', typ: 'erg' }, { id: 'burpees', typ: 'styrka' }];
const T0 = Date.UTC(2027, 4, 2, 4, 30);
const ID = '0b5c6d7e-8f90-4a1b-9c2d-3e4f5a6b7c8d';
const PASSREF = { kalla: 'bib', id: 'syntetiskt-1', namn: 'Syntetiskt pass' };

/* Kör ett pass: handelser = [[typ, t]] (t i sekunder från start). */
function kor(pass, handelser) {
  const b = bygg(pass);
  let s = starta(b.faser, 0, b);
  for (const [typ, t] of handelser) s = hantera(s, { typ, t });
  return s;
}
const kuvert = (s, o = {}) => byggKuvert({
  s, ovningar: OV, pass: PASSREF, korning_id: ID, appversion: 'hiitrun-v11',
  klamt: klam({ startMs: T0, slutMs: T0 + (o.vaggS ?? Math.ceil(s.total) + (o.pausS ?? 0)) * 1000, tickS: s.total, pausMs: (o.pausS ?? 0) * 1000 }),
});

const LOP = { id: 'l', namn: 'Löp', segment: [{ typ: 'intervall', varv: 2, ovningar: [{ id: 'lopning', mangd: 400, enhet: 'm' }, { id: 'burpees', mangd: 10, enhet: 'reps' }] }] };
const lopKlar = [['klar', 127.37], ['klar', 160], ['klar', 287.37], ['klar', 320]];

test('kuvertet: fälten i formatets ordning, med rätt typer, och extrafälten sist', () => {
  const k = kuvert(kor(LOP, lopKlar));
  assert.deepStrictEqual(Object.keys(k), ['format', 'formatversion', 'korning_id', 'appversion', 'start', 'slut', 'total_tid_s', 'avslut', 'tempo_s_per_km', 'paus_s', 'segment', 'pass', 'ovningar', 'lopsplittar']);
  assert.equal(k.format, 'suffr-resultat');
  assert.equal(k.formatversion, 1);
  assert.equal(k.appversion, 'hiitrun-v11');
  assert.equal(k.total_tid_s, 320);
  assert.equal(k.paus_s, 0);
  assert.equal(k.avslut, 'klar');
});

test('kuvertet: korning_id är det injicerade värdet', () => {
  assert.equal(kuvert(kor(LOP, lopKlar)).korning_id, ID);
  const annat = byggKuvert({ s: kor(LOP, lopKlar), ovningar: OV, pass: PASSREF, korning_id: crypto.randomUUID(), appversion: 'x', klamt: klam({ startMs: T0, slutMs: T0, tickS: 0, pausMs: 0 }) });
  assert.match(annat.korning_id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('kuvertet: start och slut är toISOString av klämningens ms-värden (regel 7)', () => {
  const k = kuvert(kor(LOP, lopKlar), { vaggS: 400.75 });
  assert.equal(k.start, '2027-05-02T04:30:00.000Z');
  assert.equal(k.slut, new Date(T0 + 400750).toISOString());
  for (const t of [k.start, k.slut]) assert.match(t, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
});

test('kuvertet: bara ändliga tal, och JSON-tur och retur ger samma objekt (regel 1)', () => {
  const k = kuvert(kor(LOP, lopKlar), { pausS: 33 });
  const tal = [];
  const gå = v => { if (typeof v === 'number') tal.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(gå); };
  gå({ ...k, ovningar: [], lopsplittar: [] });
  assert.equal(tal.length, 4);   // formatversion, total, tempo, paus (utanför ovningar och lopsplittar, D65)
  gå(k);
  assert.ok(tal.every(Number.isFinite));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(k)), k);
});

test('tempo: null utan löpning, och hoppad löpning räknas inte', () => {
  const styrka = { id: 's', namn: 'S', segment: [{ typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 50, enhet: 'reps' }] }] };
  assert.equal(kuvert(kor(styrka, [['klar', 200]])).tempo_s_per_km, null);
  assert.equal(kuvert(kor(LOP, [['hoppa', 100], ['klar', 130], ['hoppa', 200], ['klar', 230]])).tempo_s_per_km, null);
  assert.ok('tempo_s_per_km' in kuvert(kor(styrka, [['klar', 200]])));
});

test('tempo: uppmätt ur löpsplittarna, avrundat till en decimal (Math.round(x*10)/10)', () => {
  const s = kor(LOP, lopKlar);
  assert.deepStrictEqual(lopsplittar(s, OV).map(x => [x.m, x.tid_s]), [[400, 127.4], [400, 127.4]]);
  assert.equal(kuvert(s).tempo_s_per_km, 318.5);
  assert.equal(lopTempo([{ m: 400, tid_s: 127.37 }]), 318.4);
  assert.equal(lopTempo([{ m: 1000, tid_s: 300 }, { m: 600, tid_s: 200 }]), 312.5);
});

test('tempo: aldrig 0 – försvinnande liten tid ger null', () => {
  assert.equal(lopTempo([{ m: 1000, tid_s: 0.04 }]), null);
  assert.equal(lopTempo([]), null);
  assert.equal(lopTempo([{ m: 0, tid_s: 10 }]), null);
});

test('tempo: erg (rodd) räknas inte som löpning', () => {
  const rodd = { id: 'r', namn: 'R', segment: [{ typ: 'intervall', ovningar: [{ id: 'rodd', mangd: 500, enhet: 'm' }] }] };
  const s = kor(rodd, [['klar', 110]]);
  assert.deepStrictEqual(lopsplittar(s, OV), []);
  assert.equal(kuvert(s).tempo_s_per_km, null);
});

test('avslut: klar när alla faser körts', () => {
  assert.equal(avslutFran(kor(LOP, lopKlar)), 'klar');
  assert.equal(avslutFran(kor(LOP, [['klar', 100]])), null);
});

test('avslut: avbruten när Per avslutar', () => {
  assert.equal(avslutFran(kor(LOP, [['klar', 100], ['avsluta', 150]])), 'avbruten');
});

test('avslut: cap när passets timecap slår till', () => {
  const s = kor({ ...LOP, timecap_s: 200 }, [['klar', 100], ['tick', 250]]);
  assert.equal(s.klart, true);
  assert.equal(avslutFran(s), 'cap');
});

test('avslut (D22): segment-cap på sista segmentet ger klar', () => {
  const p = { id: 'c', namn: 'C', segment: [{ typ: 'fortime', timecap_s: 120, ovningar: [{ id: 'burpees', mangd: 100, enhet: 'reps' }] }] };
  const s = kor(p, [['tick', 130]]);
  assert.equal(s.klart, true);
  assert.equal(s.logg.at(-1).avslut, 'cap');
  assert.equal(avslutFran(s), 'klar');
  assert.deepStrictEqual(kuvert(s).segment, [{ typ: 'fortime', resultat: 'tid', tid_s: 120, cap: true }]);
});

test('extrafälten (D23, D65): segment per typ och pass {kalla, id, namn}; löpsplittar som i loggen, inga vikter, kg bara i ovningar', () => {
  const p = { id: 'x', namn: 'X', segment: [
    { typ: 'amrap', tid_s: 60, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }, { id: 'burpees', mangd: 5, enhet: 'reps', kg: 20 }] },
    { typ: 'fortime', resultat: 'summa', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] },
    { typ: 'emom', intervall_s: 30, varv: 1, ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] },
  ] };
  let s = kor(p, [['varv', 10], ['klar', 20], ['tick', 60], ['klar', 70.04]]);
  s = hantera(s, { typ: 'summa', seg: 1, varde: 42 });
  s = hantera(s, { typ: 'tick', t: 100 });
  const k = kuvert(s);
  assert.deepStrictEqual(k.segment, [
    { typ: 'amrap', resultat: 'varv', varv: 1, ovningar: 1 },
    { typ: 'fortime', resultat: 'summa', summa: 42 },
    { typ: 'emom', resultat: 'ingen' },
  ]);
  assert.deepStrictEqual(k.pass, { kalla: 'bib', id: 'syntetiskt-1', namn: 'Syntetiskt pass' });
  assert.ok(!('vikter' in k));
  assert.deepStrictEqual(k.lopsplittar, lopsplittar(s, OV));
  assert.ok(!JSON.stringify({ ...k, ovningar: [] }).includes('"kg"'));
  assert.deepStrictEqual(k.ovningar.filter(r => 'kg' in r).map(r => [r.seg, r.rad, r.kg]), [[0, 1, 20]]);
});

test('matris av syntetiska körningar: varje kuvert passerar kontrollspegeln', () => {
  const pass = [LOP, { ...LOP, timecap_s: 200 }, { id: 'a', namn: 'A', segment: [{ typ: 'amrap', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }] }];
  const forlopp = [lopKlar, [['klar', 100], ['avsluta', 150]], [['tick', 999]], [['paus', 10], ['fortsatt', 70], ['segmentKlar', 90]], []];
  let n = 0;
  for (const p of pass) for (const h of forlopp) for (const [vaggS, pausS] of [[undefined, 0], [undefined, 45], [0, 0], [-3, 10], [12.5, 100]]) {
    const s = kor(p, h);
    const klamt = klam({ startMs: T0, slutMs: T0 + (vaggS ?? Math.ceil(s.total) + pausS) * 1000, tickS: s.total, pausMs: pausS * 1000 });
    const k = byggKuvert({ s: { ...s, klart: true }, ovningar: OV, pass: PASSREF, korning_id: crypto.randomUUID(), appversion: 'hiitrun-v11', klamt });
    assert.equal(kontrolleraResultat(JSON.stringify(k)), null, JSON.stringify({ p: p.id, h, vaggS, pausS }));
    n++;
  }
  assert.equal(n, 75);
});
