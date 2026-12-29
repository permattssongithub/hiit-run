/* S10d (D78): det utförda passet set för set ur motorns tillstånd – det som kuvertets rader får i set
   (formatet låst med mottagaren 2026-12-28, regel E1–E14 i kontroll-set.js). Ren modul: ingen DOM, ingen klocka.
   Planen står kvar i faserna; ändringar under passet och rättningar efteråt ligger i s.faktiskt, och de rättade
   faserna i s.rattade (faser.js). Bara stängda faser (motorns logg) ger set; vila efter blocket och bytet efter
   uppvärmningen ger vila_tid_s på segmentet i stället för en rad. */
import { aktuellt, stegKg, stegMangd, forstaMangd, utanVikt } from './faser.js';

const tiondel = x => Math.round(x * 10) / 10;
const UTAN_MANGD = ['max', 'partner'];
const typAv = (ovningar, id) => (ovningar ?? []).find(o => o.id === id)?.typ;

/** Setet för en stängd fas (post i motorns logg): {varv, mangd, kg?, tid_s, gjord}. */
export function setFor(s, post) {
  const f = s.faser[post.nr], ov = f.ovningar[0];
  const tid_s = tiondel(post.tid_s);
  const avslutad = f.typ === 'lucka' ? post.avslut === 'tid' || post.utford === true : post.avslut === 'klar' || post.avslut === 'tid';
  /* Hela den planerade tiden kördes: gjort även när en timecap, Sluta eller Hoppa över avslutade fasen (E6). */
  const gjordNu = avslutad || ((f.typ === 'nedrakning' || ov.id === 'vila') && tid_s >= ov.mangd);
  /* Vilan sänkt till 0 är inte gjord (E5). */
  if (ov.id === 'vila') return { varv: f.varv, mangd: tid_s, tid_s, gjord: gjordNu && tid_s > 0 };
  const a = aktuellt(s, post.nr);
  const rattad = (s.rattade ?? []).includes(post.nr);
  const matt = f.typ === 'nedrakning' || (ov.enhet === 'max' && ov.max_enhet === 's' && f.typ !== 'lucka');
  let mangd = rattad ? a.mangd : matt ? tid_s : gjordNu ? a.mangd : null;
  let gjord = rattad ? gjordNu || mangd > 0 : gjordNu;
  if (mangd === 0 || (mangd === null && !UTAN_MANGD.includes(ov.enhet))) { mangd = null; gjord = false; }
  const set = { varv: f.varv, mangd };
  if (typeof a.kg === 'number' && a.kg > 0) set.kg = a.kg;
  return { ...set, tid_s, gjord };
}

/** → {rader: {"seg/rad": {klara, set}}, vila_tid_s: {seg: s}, lopsplittar}. rader bara för rader utom AMRAP som
    har en stängd fas, set i varvordning, klara = antal gjorda set. lopsplittar ur seten: löpning (typ kondition)
    i m med setets sträcka (E13; bara ett gjort set i m har en sträcka) och tid; EMOM-luckor räknas inte. */
export function utfort(s, ovningar) {
  const rader = {}, vila = {}, lopsplittar = [];
  for (const post of s.logg) {
    const f = s.faser[post.nr];
    if (f.typ === 'amrap') continue;
    if (f.typ === 'vila') { vila[f.seg] = (vila[f.seg] ?? 0) + post.tid_s; continue; }
    const set = setFor(s, post), nyckel = `${f.seg}/${f.rad}`;
    rader[nyckel] ??= { klara: 0, set: [] };
    rader[nyckel].set.push(set);
    if (set.gjord) rader[nyckel].klara++;
    const ov = f.ovningar[0];
    if (f.typ !== 'lucka' && ov.enhet === 'm' && typAv(ovningar, ov.id) === 'kondition' && set.mangd > 0 && set.tid_s > 0)
      lopsplittar.push({ seg: f.seg, varv: f.varv, rad: f.rad, m: set.mangd, tid_s: set.tid_s });
  }
  const vila_tid_s = Object.fromEntries(Object.entries(vila).map(([seg, t]) => [seg, tiondel(t)]));
  return { rader, vila_tid_s, lopsplittar };
}

/** S10g (D78): nästa värde när ett stängt set rättas (Förra setet under vilan, slutvyn); ratta i faser.js gör
    ändringen. Mängd ur setet (det uppmätta eller ifyllda) med motorns steg och minst 0; från tomt ger + planen
    (max i reps: senast loggade antal, annars 10). kg med viktsteg, ned till ingen vikt (null).
    undefined = inget steg: vila, AMRAP, partner, Kroppsvikt, ergometer utan vikt (S11d), okänt fält eller ett set som inte stängts. */
export function rattaSteg(s, nr, falt, steg) {
  const f = s.faser[nr], post = s.logg.findLast(l => l.nr === nr);
  if (!f || !post || f.typ === 'amrap' || f.typ === 'vila' || f.ovningar[0]?.id === 'vila') return undefined;
  const ov = f.ovningar[0];
  if (falt === 'kg') return utanVikt(s, ov) ? undefined : stegKg(ov.redskap ?? s.redskap?.[ov.id], aktuellt(s, nr).kg, steg, s.senastLogg?.[ov.id]?.kg);
  if (falt !== 'mangd' || ov.enhet === 'partner') return undefined;
  const nu = setFor(s, post).mangd;
  if (nu === null) return steg > 0 ? forstaMangd(s, nr) ?? undefined : undefined;
  return stegMangd(ov.enhet === 'max' ? ov.max_enhet : ov.enhet, nu, steg, { min: 0 });
}
