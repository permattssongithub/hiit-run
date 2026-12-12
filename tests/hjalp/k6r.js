/* K6R: syntetiska miljöer för återställningstesterna (F8). En miljö = egen fake-indexeddb-fabrik
   (hiitrun3 + suffr-logg) och en fejkad localStorage som loggar varje skrivning. */
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../../js/lagring.js';
import { oppna as oppnaLogg } from '../../js/logglagring.js';
import { byggExport } from '../../js/k3.js';
import { avsluta } from '../../js/logg.js';
import { bygg, starta, hantera } from '../../js/faser.js';
import { ddStations } from '../../js/v2/logik.js';

export const RAW = JSON.stringify({ mode: 'hiit', cfg: { warm: 5, laps: 2, amrap: 4, dist: 800 }, blocks: [[{ reps: 10, name: 'Burpees' }, { reps: 12, name: 'Utfall – å' }]], scfg: { warm: 5, journey: 'Löpning', dist: 400, div: 'm' }, stations: ddStations('m') });
export const TID = new Date(Date.UTC(2027, 4, 2, 6, 0));

const OV = [{ id: 'lopning', typ: 'kondition' }, { id: 'kettlebell-swing', typ: 'styrka' }];
const T0 = Date.UTC(2027, 4, 1, 4, 30);
const PASS = { id: 'syn-1', namn: 'Syntetiskt', segment: [{ typ: 'intervall', varv: 2, ovningar: [
  { id: 'lopning', mangd: 400, enhet: 'm' },
  { id: 'kettlebell-swing', mangd: 15, enhet: 'reps', kg: { herr: 24, dam: 16 } },
] }] };

/** En loggpost från en syntetisk körning (via logg.avsluta, som i appen). */
export function post(n, startMs = T0 + n * 86400000) {
  const b = bygg(PASS, {});
  let s = starta(b.faser, 0, b);
  for (const [typ, t] of [['klar', 120], ['klar', 170], ['klar', 290], ['klar', 340]]) s = hantera(s, { typ, t });
  const kor = { s, pass: { kalla: 'bib', id: PASS.id, namn: PASS.namn }, startMs, paus: { pausMs: 0, sedan: null } };
  const uuid = () => `0b5c6d7e-8f90-4a1b-9c2d-${String(n).padStart(12, '0')}`;
  return avsluta(kor, { slutMs: startMs + 400000, tMs: 0, uuid, appversion: 'hiitrun-v12', ovningar: OV }).post;
}

/** Tre poster: vantar, ogiltig (strängen fäller g1, D28) och klar; strängarna är medvetet icke-kanoniska. */
export function poster() {
  const a = post(1);
  const b = post(2);
  b.strang = b.strang.replace('"paus_s":0', '"paus_s" :  99999').replace('{', '{ ');
  b.sandning = { lage: 'ogiltig', fel: 'g1' };
  const c = post(3);
  c.strang = c.strang.replace('"avslut":"klar"', '"avslut": "klar"');
  c.sandning = { lage: 'klar', http: 201, forsok: 1, senast: '2027-05-04T05:00:00.000Z' };
  return [a, b, c];
}

/** Fejkad localStorage: getItem/setItem mot en Map; varje anrop loggas. kastar = fel vid setItem. */
export function fejkLs(raw = null, { kastar = null } = {}) {
  const data = new Map(raw === null ? [] : [['hiitrun2', raw]]);
  const anrop = [];
  return {
    data, anrop,
    getItem: k => { anrop.push(['getItem', k]); return data.has(k) ? data.get(k) : null; },
    setItem: (k, v) => { anrop.push(['setItem', k]); if (kastar) throw kastar; data.set(k, String(v)); },
    removeItem: k => { anrop.push(['removeItem', k]); data.delete(k); },
    clear: () => { anrop.push(['clear']); data.clear(); },
  };
}

/** Ny tom miljö. */
export async function miljo({ raw = null, idb = new IDBFactory(), ls = fejkLs(raw) } = {}) {
  const lagring = await oppnaH3(idb);
  const logglagring = await oppnaLogg(idb);
  return { idb, ls, lagring, logglagring, lasKalla: () => { try { return ls.getItem('hiitrun2'); } catch { return null; } } };
}

/** Fyller en miljö med syntetiskt innehåll i alla källor. */
export async function fyll(m, { raw = RAW } = {}) {
  if (raw !== null) m.ls.data.set('hiitrun2', raw);
  await m.lagring.skrivAtomiskt({
    pass: [
      { id: 'v2-hiit', pass: { id: 'v2-hiit', namn: 'HIIT&Run (från v2)', segment: [] }, kalla: 'v2', skapad: '2027-04-01T05:00:00.000Z' },
      { id: 'egen-1', pass: { id: 'egen-1', namn: 'Eget – ö', segment: [{ typ: 'amrap', tid_s: 600, ovningar: [] }] }, kalla: 'egen', skapad: '2027-04-02T05:00:00.000Z' },
    ],
    meta: [
      { namn: 'migrering', varde: { hiitrun2_sha256: 'a'.repeat(64), tid: '2027-04-01T05:00:00.000Z', pass_id: ['v2-hiit'], pass_sha256: {}, rapport: [] } },
      { namn: 'export', varde: { tid: '2027-04-30T05:00:00.000Z', hiitrun2_sha256: 'b'.repeat(64) } },
      { namn: 'senast', varde: [{ kalla: 'bib', id: 'syn-1' }, { kalla: 'mina', id: 'egen-1' }] },
    ],
  });
  for (const p of poster()) await m.logglagring.sparaKorning(p);
  await m.logglagring.sparaTempo('bib:syn-1', { lopning: 318 });
  await m.logglagring.sparaTempo('mina:egen-1', { lopning: 300.5 });
  await m.logglagring.sparaTempo('bib:syn-2', { lopning: 290, rodd: 110 });
  await m.logglagring.sparaEnhet('kmh');
  return m;
}

/** Exporttext (byggExport som i Mer) för en miljö. */
export async function exporttext(m, tid = TID) {
  return (await byggExport({ lasKalla: m.lasKalla, lagring: m.lagring, tid, logglagring: m.logglagring })).fil.text;
}

/** Allt som ligger i en miljö, för att jämföra före/efter. */
export async function allt(m) {
  return { ls: [...m.ls.data], h3: await m.lagring.dumpa(), logg: await m.logglagring.dumpa() };
}
