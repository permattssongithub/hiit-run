/* K6: avslut av en körning → loggpost med den färdiga kuvertsträngen. Ren modul: tider, uuid och
   appversion injiceras. avsluta är idempotent (D27): andra anropet bygger inget nytt kuvert, drar
   inget nytt korning_id och ger ingen ny post. Felstart (D16) ger ingen post och inget kuvert.
   Kuvertet kontrolleras före sparandet (D28): fäller kontrollen sparas posten som ogiltig. */
import { klam, byggKuvert, serialisera, lopsplittar } from './resultat.js';
import { kontrolleraResultat } from './kontroll-resultat.js';
import { tillMinKm, tillKmh } from './tempo.js';

export const FELSTART_S = 60;
export const arFelstart = totalS => totalS < FELSTART_S;

/** Vikterna som passet kördes med (efter könsval): en rad per segment och övningsrad. */
export function vikter(s) {
  const ut = new Map();
  for (const f of s.faser) {
    (f.ovningar ?? []).forEach((o, i) => {
      if (o.kg === undefined) return;
      const rad = f.rad ?? i, nyckel = `${f.seg}/${rad}`;
      if (!ut.has(nyckel)) ut.set(nyckel, { seg: f.seg, rad, id: o.id, kg: o.kg, antal: o.antal ?? 1 });
    });
  }
  return [...ut.values()];
}

/** kor = {s, pass: {kalla, id, namn}, startMs, paus: {pausMs, sedan}, avslut?}.
    → {kor, post, ny}: post = loggposten (null vid felstart), ny = false när avslutet redan gjorts. */
export function avsluta(kor, { slutMs, tMs, uuid, appversion, ovningar }) {
  if (kor.avslut) return { kor, post: kor.avslut.post, ny: false };
  const oppen = kor.paus?.sedan ?? null;
  const pausMs = (kor.paus?.pausMs ?? 0) + (oppen !== null && Number.isFinite(tMs) ? Math.max(0, tMs - oppen) : 0);
  const klamt = klam({ startMs: kor.startMs, slutMs, tickS: kor.s.total, pausMs });
  if (arFelstart(klamt.total)) return { kor: { ...kor, avslut: { post: null, felstart: true } }, post: null, ny: true };
  const kuvert = byggKuvert({ s: kor.s, ovningar, pass: kor.pass, klamt, korning_id: uuid(), appversion });
  const strang = serialisera(kuvert);
  const fel = kontrolleraResultat(strang);
  const post = {
    korning_id: kuvert.korning_id,
    start: kuvert.start,
    slut: kuvert.slut,
    pass: kuvert.pass,
    total_tid_s: kuvert.total_tid_s,
    paus_s: kuvert.paus_s,
    avslut: kuvert.avslut,
    segment: kuvert.segment,
    vikter: vikter(kor.s),
    lopsplittar: lopsplittar(kor.s, ovningar),
    tempo_s_per_km: kuvert.tempo_s_per_km,
    strang,
    sandning: fel === null ? { lage: 'vantar' } : { lage: 'ogiltig', fel },
    ...(kor.slumpade ? { slumpade: kor.slumpade } : {}),   // K9 (D61): bara lokalt, aldrig i strängen
  };
  return { kor: { ...kor, avslut: { post, felstart: false } }, post, ny: true };
}

/** Förslag till tempofältet ur sparat tempo (s/km per övnings-id) i vald enhet ('minkm' | 'kmh'). */
export function tempoForslag(sparat, id, enhet) {
  const s = sparat?.[id];
  if (typeof s !== 'number' || !Number.isFinite(s) || s <= 0) return '';
  return enhet === 'kmh' ? tillKmh(s) : tillMinKm(s);
}
