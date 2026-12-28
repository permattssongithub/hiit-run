/* K6: avslut av en körning → loggpost med den färdiga kuvertsträngen. Ren modul: tider, uuid och
   appversion injiceras. S10e (D78): avslutet i två steg. utkastVidSlut drar korning_id och klämmer start,
   slut, total och paus en gång (felstart, D16, ger utkastet null); sparaUtkast bygger kuvertet ur utkastets
   tillstånd – med rättningarna – en gång och ger loggposten. Båda är idempotenta (D27): andra anropet drar
   inget nytt korning_id, bygger inget nytt kuvert och ger ingen ny post. avsluta = båda i följd.
   Kuvertet kontrolleras före sparandet (D28; seten E1–E14, T8): fäller en kontroll sparas posten som ogiltig. */
import { klam, byggKuvert, serialisera } from './resultat.js';
import { kontrolleraResultat } from './kontroll-resultat.js';
import { kontrolleraSet } from './kontroll-set.js';
import { tillMinKm, tillKmh } from './tempo.js';

export const FELSTART_S = 60;
export const arFelstart = totalS => totalS < FELSTART_S;

/** Vikterna ur kuvertets rader (D75, S10e): en rad per övningsrad med vikt (planerad, efter könsval). */
export function vikter(rader) {
  return (rader ?? []).filter(r => typeof r.kg === 'number').map(r => ({ seg: r.seg, rad: r.rad, id: r.id, kg: r.kg, antal: r.antal ?? 1 }));
}

/** kor = {s, pass: {kalla, id, namn}, startMs, paus: {pausMs, sedan}, slumpade?}. → {kor, utkast, ny}:
    utkast = {korning_id, klamt, appversion, pass, s, slumpade?}, null vid felstart; kor.utkast sätts. */
export function utkastVidSlut(kor, { slutMs, tMs, uuid, appversion }) {
  if (kor.utkast !== undefined) return { kor, utkast: kor.utkast, ny: false };
  const oppen = kor.paus?.sedan ?? null;
  const pausMs = (kor.paus?.pausMs ?? 0) + (oppen !== null && Number.isFinite(tMs) ? Math.max(0, tMs - oppen) : 0);
  const klamt = klam({ startMs: kor.startMs, slutMs, tickS: kor.s.total, pausMs });
  if (arFelstart(klamt.total)) return { kor: { ...kor, utkast: null }, utkast: null, ny: true };
  const utkast = { korning_id: uuid(), klamt, appversion, pass: kor.pass, s: kor.s, ...(kor.slumpade ? { slumpade: kor.slumpade } : {}) };
  return { kor: { ...kor, utkast }, utkast, ny: true };
}

/** kor med kor.utkast (utkastVidSlut; rättningarna i kor.utkast.s) → {kor, post, ny}: post = loggposten (null
    vid felstart), ny = false när posten redan gjorts. Posten får det lokala fältet ovningar (samma rader som
    kuvertets); vikter och lopsplittar kommer ur kuvertet. */
export function sparaUtkast(kor, { ovningar }) {
  if (kor.avslut) return { kor, post: kor.avslut.post, ny: false };
  const u = kor.utkast;
  if (!u) return { kor: { ...kor, avslut: { post: null, felstart: true } }, post: null, ny: true };
  const kuvert = byggKuvert({ s: u.s, ovningar, pass: u.pass, klamt: u.klamt, korning_id: u.korning_id, appversion: u.appversion });
  const strang = serialisera(kuvert);
  const fel = kontrolleraResultat(strang) ?? kontrolleraSet(strang);
  const post = {
    korning_id: kuvert.korning_id,
    start: kuvert.start,
    slut: kuvert.slut,
    pass: kuvert.pass,
    total_tid_s: kuvert.total_tid_s,
    paus_s: kuvert.paus_s,
    avslut: kuvert.avslut,
    segment: kuvert.segment,
    ovningar: kuvert.ovningar,
    vikter: vikter(kuvert.ovningar),
    lopsplittar: kuvert.lopsplittar,
    tempo_s_per_km: kuvert.tempo_s_per_km,
    strang,
    sandning: fel === null ? { lage: 'vantar' } : { lage: 'ogiltig', fel },
    ...(u.slumpade ? { slumpade: u.slumpade } : {}),   // K9 (D61): bara lokalt, aldrig i strängen
  };
  return { kor: { ...kor, avslut: { post, felstart: false } }, post, ny: true };
}

/** Avslutet i ett steg (som före S10e): utkastVidSlut och sparaUtkast i följd. Idempotent (D27). */
export function avsluta(kor, opt) {
  return sparaUtkast(utkastVidSlut(kor, opt).kor, opt);
}

/** Förslag till tempofältet ur sparat tempo (s/km per övnings-id) i vald enhet ('minkm' | 'kmh'). */
export function tempoForslag(sparat, id, enhet) {
  const s = sparat?.[id];
  if (typeof s !== 'number' || !Number.isFinite(s) || s <= 0) return '';
  return enhet === 'kmh' ? tillKmh(s) : tillMinKm(s);
}
