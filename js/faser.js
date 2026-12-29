/* Passmotorn, del 1: bygg(pass, val) → faser. Ren funktion: ingen DOM, ingen klocka.
   Semantiken följer CLAUDE.md:
   - fortime: listan i ordning, varv gånger; en fas per rad och varv. Rader i s räknar ned
     och går vidare själva, övriga räknar upp och avslutas med Klar.
   - amrap: en fas för hela segmentet; med tid_s nedräkning, utan tid_s öppen (avslutas av Per).
   - emom: en lucka à intervall_s per övning och varv; max = resten av luckan.
   - intervall: rader i s räknar ned, rader i m/reps/kcal räknar upp och avslutas med Klar.
   - vila_efter_s: en vilofas efter segmentet.
   Nedräkningar varar ⌈dur⌉ sekunder (D7: v2 räknar hela tick). */

export const STANDARDRESULTAT = { fortime: 'tid', amrap: 'varv', emom: 'ingen', intervall: 'ingen' };

/** Mängden för ett visst varv (0-baserat): tal, lista (stege; sista värdet för extra varv, som i amrap)
    eller {start, okning} (öppen stege). Den enda tolkningen av mängd per varv (S10b, D75). */
export function mangdFor(ov, varv) {
  const m = ov.mangd;
  if (Array.isArray(m)) return m[Math.min(varv, m.length - 1)];
  if (m !== null && typeof m === 'object') return m.start + m.okning * varv;
  return m;
}

function rad(ov, varv, val, { stege = true } = {}) {
  const ut = { ...ov, partner: ov.enhet === 'partner' };
  if ('mangd' in ov) ut.mangd = stege ? mangdFor(ov, varv) : structuredClone(ov.mangd);
  if ('kg' in ov) {
    const kg = typeof ov.kg === 'object' ? ov.kg[val.kon ?? 'herr'] : ov.kg;
    if (kg === undefined) delete ut.kg; else ut.kg = kg;
  }
  if (ov.tempo_s !== undefined) { ut.tempo_s = structuredClone(ov.tempo_s); ut.tempoKalla = 'pass'; }
  else if (val.tempo?.[ov.id] !== undefined) { ut.tempo_s = val.tempo[ov.id]; ut.tempoKalla = 'sparat'; }
  if (Array.isArray(ov.alternativ)) ut.alternativ = [...ov.alternativ];
  return ut;
}

/* Alternativval: val.alternativ = {"seg/rad": övnings-id}. Ett tillåtet byte ger nytt id och
   ursprung = det gamla; namn och tempo_s hörde till det gamla och följer inte med. */
function valjAlternativ(o, seg, r, val, fel) {
  const id = val.alternativ?.[`${seg}/${r}`];
  if (id === undefined || id === o.id) return o;
  if (!(o.alternativ ?? []).includes(id)) {
    fel.push({ kod: 'otillatet-alternativ', seg, rad: r, text: `segment ${seg + 1}, rad ${r + 1}: ${id} är inte ett tillåtet alternativ till ${o.id}` });
    return o;
  }
  const { namn, tempo_s, ...rest } = o;
  return { ...rest, id, ursprung: o.id };
}

/* S10c3 (D79 "3"): uppvärmning = passets första block när det är intervall eller fortime, 1 varv, alla rader i s,
   blocket inte slutar med vila (rad eller vila_efter_s), nästa block inte börjar med vila och det finns ett block efter. */
export function arUppvarmning(pass) {
  const [g, nasta] = pass.segment ?? [];
  const ov = g?.ovningar ?? [];
  return nasta !== undefined && (g.typ === 'intervall' || g.typ === 'fortime') && (g.varv ?? 1) === 1 && ov.length > 0
    && ov.every(o => o.enhet === 's') && ov.at(-1).id !== 'vila' && g.vila_efter_s === undefined
    && nasta.ovningar?.[0]?.id !== 'vila';
}

/** → {faser, fel}. val = {kon: 'herr'|'dam', tempo: {övnings-id: tempo}, alternativ: {"seg/rad": id}}. Vid fel är faser tom. */
export function bygg(pass, val = {}) {
  const faser = [], fel = [];
  const byte = arUppvarmning(pass);
  const ny = (f) => faser.push({ nr: faser.length, ...f });
  (pass.segment ?? []).forEach((s, seg) => {
    const gem = { seg, segTyp: s.typ, segNamn: s.namn, resultat: s.resultat ?? STANDARDRESULTAT[s.typ] };
    if (s.timecap_s !== undefined) gem.segCap_s = s.timecap_s;
    const varvAv = s.typ === 'amrap' ? null : (s.varv ?? 1);
    const ovs = (s.ovningar ?? []).map((o, r) => valjAlternativ(o, seg, r, val, fel));
    if (s.typ === 'amrap') {
      const f = { ...gem, varv: 0, varvAv, rad: null, typ: 'amrap', ovningar: ovs.map(o => rad(o, 0, val, { stege: false })) };
      if (s.tid_s !== undefined) f.dur_s = Math.ceil(s.tid_s);
      ny(f);
    } else if (s.typ === 'emom') {
      ovs.forEach((o, r) => {
        if (o.enhet !== 's') return;
        const storst = Math.max(...(Array.isArray(o.mangd) ? o.mangd : [o.mangd]));
        if (storst > s.intervall_s) fel.push({ kod: 'emom-s-over-lucka', seg, rad: r, text: `segment ${seg + 1}, rad ${r + 1}: ${storst} s är längre än luckan på ${s.intervall_s} s` });
      });
      for (let v = 0; v < varvAv; v++)
        ovs.forEach((o, r) => ny({ ...gem, varv: v, varvAv, rad: r, typ: 'lucka', dur_s: Math.ceil(s.intervall_s), ovningar: [rad(o, v, val)] }));
    } else {
      for (let v = 0; v < varvAv; v++)
        ovs.forEach((o, r) => {
          const ov = rad(o, v, val);
          const f = { ...gem, varv: v, varvAv, rad: r, typ: o.enhet === 's' ? 'nedrakning' : 'upprakning', ovningar: [ov] };
          if (o.enhet === 's') f.dur_s = Math.ceil(ov.mangd);
          ny(f);
        });
    }
    if (s.vila_efter_s !== undefined) ny({ ...gem, varv: null, varvAv, rad: null, typ: 'vila', dur_s: Math.ceil(s.vila_efter_s), ovningar: [] });
    /* S10c3: bytet efter uppvärmningen – vila utan längd som räknar upp och väntar på knappen. */
    if (seg === 0 && byte) ny({ ...gem, varv: null, varvAv, rad: null, typ: 'vila', byte: true, ovningar: [] });
  });
  for (const nyckel of Object.keys(val.alternativ ?? {})) {
    const [seg, r] = nyckel.split('/').map(Number);
    if (!pass.segment?.[seg]?.ovningar?.[r]) fel.push({ kod: 'otillatet-alternativ', seg, rad: r, text: `segment ${seg + 1}, rad ${r + 1}: finns inte` });
  }
  /* S10c2 (D79 "2"): vila sist i passet körs inte – avslutande vilofaser (rader med id vila och vila_efter_s,
     även flera i rad) stryks; består passet bara av vila står allt kvar. De strukna följer med som strukna,
     så att vilaraden står kvar i kuvertet med planens varv (resultat.js ovningarFalt). */
  let n = faser.length;
  while (n > 0 && vilaSist(faser[n - 1])) n--;
  const strukna = n > 0 && !fel.length ? faser.splice(n) : [];
  const ut = fel.length ? { faser: [], fel } : { faser, fel };
  if (strukna.length) ut.strukna = strukna;
  if (pass.timecap_s !== undefined) ut.timecap_s = pass.timecap_s;
  return ut;
}

/* Passmotorn, del 2: tillståndsmaskinen. Ren: tid (sekunder, monoton) kommer in med varje
   händelse, och förfluten tid räknas ur skillnaden mellan händelserna (D9). Tid bakåt flyttar
   inte klockan; pausad tid räknas inte. hantera() returnerar ett nytt tillstånd. Händelser:
   tick, klar, hoppa, varv, segmentKlar, summa, paus, fortsatt, avsluta, andra (S10c).
   klar på en nedräkning stänger den med avslut klar (D73). D10: i amrap stegar klar en övning (klar på sista ger varv+1), varv ger varv+1, och båda
   nollställer övningarna vid nytt varv; amrap avslutas av tiden, hoppa eller segmentKlar. */

const giltigTid = t => typeof t === 'number' && Number.isFinite(t);

/* S10c (D78): ändringar under passet och rättningar. Det faktiska värdet ligger i s.faktiskt[nr]
   ({kg, mangd, vila}); planen i faserna ändras aldrig. kg null = ingen vikt. */
const rund = v => Math.round(v * 100) / 100;
const KG_MAX = 1000, MANGD_MAX = 1e6, VILA_STEG = 15;
const arVila = f => f.typ === 'vila' || f.ovningar[0]?.id === 'vila';
const vilaSist = f => f.typ !== 'amrap' && arVila(f);
const utanReglage = f => f.typ === 'amrap' || f.ovningar[0]?.id === 'uppvarmning';

/** Nästa vikt efter ett steg (±1): skivstång 2,5 kg, övriga 1 kg; ≤ 0 ⇒ null (ingen vikt); högst 1000.
    Utan vikt ger + forsta (senast loggade), annars 20 kg för skivstång och 5 kg för övriga.
    undefined = ingen ändring (Kroppsvikt, eller − utan vikt). */
export function stegKg(redskap, nu, steg, forsta) {
  if (redskap === 'Kroppsvikt') return undefined;
  if (nu === null || nu === undefined) return steg > 0 ? forsta ?? (redskap === 'Skivstång' ? 20 : 5) : undefined;
  const v = rund(nu + steg * (redskap === 'Skivstång' ? 2.5 : 1));
  return v <= 0 ? null : Math.min(v, KG_MAX);
}

/** S11d (D82): raden har ingen vikt att ändra – Kroppsvikt, eller ergometer (redskap Maskin: rodd, skierg, cykel)
    utan vikt i passet. Har passet en vikt på en Maskin-rad gäller den som förut. */
export function utanVikt(s, ov) {
  const redskap = ov.redskap ?? s.redskap?.[ov.id];
  return redskap === 'Kroppsvikt' || (redskap === 'Maskin' && typeof ov.kg !== 'number');
}

/* Steget för en mängd: m 10 under 100 och annars 50, s 5 under 300 och annars 60 (nedåt räknas gränsen
   till det lägre steget: 100 − ⇒ 90, 100 + ⇒ 150). */
const STEG = { reps: () => 1, kcal: () => 1, m: (v, upp) => ((upp ? v < 100 : v <= 100) ? 10 : 50), s: (v, upp) => ((upp ? v < 300 : v <= 300) ? 5 : 60) };

/** Nästa mängd efter ett steg (±1), minst min (1 under passet, 0 vid rättning), högst 1 000 000.
    undefined = ingen ändring (max, partner, eller inget värde att utgå från). */
export function stegMangd(enhet, nu, steg, { min = 1 } = {}) {
  const f = STEG[enhet];
  if (!f || nu === null || nu === undefined) return undefined;
  return Math.min(Math.max(rund(nu + steg * f(nu, steg > 0)), min), MANGD_MAX);
}

/** Det som gäller för fasen nr: {kg, mangd, dur_s} – det faktiska om det finns, annars planen. */
export function aktuellt(s, nr) {
  const f = s.faser[nr], ov = f.ovningar[0] ?? {}, fa = s.faktiskt?.[nr] ?? {};
  return { kg: 'kg' in fa ? fa.kg : ov.kg ?? null, mangd: 'mangd' in fa ? fa.mangd : ov.mangd ?? null, dur_s: fa.vila ?? f.dur_s };
}

/** Första + på ett set utan mängd: planen; max i reps senast loggade antal, annars 10; annars null. */
export function forstaMangd(s, nr) {
  const ov = s.faser[nr].ovningar[0] ?? {};
  if (typeof ov.mangd === 'number') return ov.mangd;
  if (ov.enhet === 'max' && ov.max_enhet === 'reps') return s.senastLogg?.[ov.id]?.mangd ?? 10;
  return null;
}

const satt = (s, nrs, falt, v) => {
  const faktiskt = { ...s.faktiskt };
  for (const nr of nrs) faktiskt[nr] = { ...faktiskt[nr], [falt]: v };
  return { ...s, faktiskt };
};
/* Fasen och senare varv av samma rad (samma segment och rad). */
const radenFran = (s, g) => s.faser.filter(x => x.seg === g.seg && x.rad === g.rad && x.nr >= g.nr).map(x => x.nr);

function andraFas(s, falt, steg) {
  const f = s.faser[s.idx];
  if (f.byte) return s;   // S10c3: inga + och − under bytet
  if (falt === 'vila') {
    if (!arVila(f) || f.segTyp === 'emom') return s;
    const v = Math.max(0, aktuellt(s, f.nr).dur_s + steg * VILA_STEG);
    const ny = satt(s, f.typ === 'vila' ? [f.nr] : radenFran(s, f), 'vila', v);
    return v <= s.fasTid ? stang(ny, 'tid') : ny;
  }
  if (falt !== 'kg' && falt !== 'mangd') return s;
  const g = arVila(f) ? s.faser.slice(s.idx + 1).find(x => !arVila(x)) : f;
  if (!g || utanReglage(g)) return s;
  const ov = g.ovningar[0], nu = aktuellt(s, g.nr)[falt];
  const v = falt === 'kg'
    ? utanVikt(s, ov) ? undefined : stegKg(ov.redskap ?? s.redskap?.[ov.id], nu, steg, s.senastLogg?.[ov.id]?.kg)
    : ov.enhet === 's' ? undefined : stegMangd(ov.enhet, nu, steg);
  return v === undefined ? s : satt(s, radenFran(s, g), falt, v);
}

/** Rättning av ett stängt set (bara det setet), utanför hantera så att D12 står: även efter avslut.
    falt kg (null eller 0 < kg ≤ 1000, inte Kroppsvikt eller ergometer utan vikt i passet) eller mangd (null eller 0–1 000 000, inte partner).
    AMRAP och vila rättas inte. Ogiltigt ⇒ samma tillstånd. */
export function ratta(s, { nr, falt, varde }) {
  const f = s.faser[nr];
  if (!f || !s.logg.some(l => l.nr === nr) || f.typ === 'amrap' || arVila(f)) return s;
  const ov = f.ovningar[0];
  const tal = typeof varde === 'number' && Number.isFinite(varde);
  if (falt === 'kg') {
    if (utanVikt(s, ov)) return s;   // S11d: även ergometer utan vikt i passet
    if (varde !== null && !(tal && varde > 0 && varde <= KG_MAX)) return s;
  } else if (falt === 'mangd') {
    if (ov.enhet === 'partner') return s;
    if (varde !== null && !(tal && varde >= 0 && varde <= MANGD_MAX)) return s;
  } else return s;
  const ny = satt(s, [nr], falt, varde);
  /* S10d: en rättad mängd gäller setet även när det inte blev gjort (utfort.js); en ändring under passet gör det inte. */
  return falt === 'mangd' && !(s.rattade ?? []).includes(nr) ? { ...ny, rattade: [...(s.rattade ?? []), nr] } : ny;
}

function gaIn(s, idx) {
  const f = s.faser[idx];
  const sammaSeg = f && s.faser[s.idx] && f.seg === s.faser[s.idx].seg && idx !== s.idx;
  return { ...s, idx, fasTid: 0, segTid: sammaSeg ? s.segTid : 0, klart: !f, amrap: f?.typ === 'amrap' ? { varv: 0, ovningar: 0 } : null, utford: false };
}

function stang(s, avslut, nasta = s.idx + 1) {
  const f = s.faser[s.idx];
  const post = { nr: f.nr, seg: f.seg, typ: f.typ, varv: f.varv, rad: f.rad, tid_s: s.fasTid, avslut };
  if (f.typ === 'amrap') post.amrap = { ...s.amrap };
  if (f.typ === 'lucka') post.utford = s.utford;
  return gaIn({ ...s, logg: [...s.logg, post] }, nasta);
}

/* Segmentets timecap: resten av segmentet hoppas över, men segmentets vila_efter_s körs. */
function kapaSegment(s) {
  const seg = s.faser[s.idx].seg;
  let nasta = s.idx + 1;
  while (nasta < s.faser.length && s.faser[nasta].seg === seg && s.faser[nasta].typ !== 'vila') nasta++;
  return stang(s, 'cap', nasta);
}

/* Låter tiden gå fram till t: fyller nedräkningar och byter fas så många gånger som behövs. */
function framTill(s, t) {
  if (t <= s.senast) return s;
  let delta = s.pausad ? 0 : t - s.senast;
  s = { ...s, senast: t };
  while (delta > 0 && !s.klart) {
    const f = s.faser[s.idx];
    const vila = f.typ === 'vila';
    const dur = aktuellt(s, f.nr).dur_s;
    const fasRest = dur === undefined ? Infinity : dur - s.fasTid;
    const segRest = !vila && f.segCap_s !== undefined ? f.segCap_s - s.segTid : Infinity;
    const passRest = s.passCap_s !== undefined ? s.passCap_s - s.total : Infinity;
    const rest = Math.min(fasRest, segRest, passRest);
    const steg = Math.min(delta, rest);
    s = { ...s, fasTid: s.fasTid + steg, total: s.total + steg, segTid: s.segTid + (vila ? 0 : steg) };
    delta -= steg;
    if (steg < rest) break;
    if (rest === passRest) s = { ...stang(s, 'cap'), klart: true };
    else if (rest === segRest) s = kapaSegment(s);
    else s = stang(s, 'tid');
  }
  return s;
}

/** opt.timecap_s = passets timecap (bygg() lämnar den i sitt utdata). opt.senast = {övnings-id: {kg?, mangd?}}
    ur loggen, läst före passet; opt.redskap = {övnings-id: övningens standardredskap} (S10c). */
export function starta(faser, t, { timecap_s, senast = {}, redskap = {}, strukna = [] } = {}) {
  return gaIn({ faser, idx: 0, fasTid: 0, segTid: 0, total: 0, passCap_s: timecap_s, senast: t, pausad: false, klart: false, logg: [], summa: {}, amrap: null, utford: false, faktiskt: {}, senastLogg: senast, redskap, strukna }, 0);
}

export function hantera(s, h) {
  if (s.klart) return s;
  if (h.typ === 'summa') {
    const seg = h.seg ?? [...s.faser.slice(0, s.idx + 1)].reverse().find(f => f.resultat === 'summa')?.seg;
    const f = s.faser.find(x => x.seg === seg);
    if (!f || f.resultat !== 'summa' || !giltigTid(h.varde) || h.varde < 0) return s;
    return { ...s, summa: { ...s.summa, [seg]: h.varde } };
  }
  if (!giltigTid(h.t)) return s;
  if (h.typ === 'andra') {
    if (h.steg !== 1 && h.steg !== -1) return s;
    const fram = framTill(s, h.t);
    if (fram.klart || fram.pausad) return s;
    const ny = andraFas(fram, h.falt, h.steg);
    return ny === fram ? s : ny;   // en ändring som inte gör något är ingen händelse
  }
  s = framTill(s, h.t);
  if (s.klart) return s;
  if (h.typ === 'fortsatt') return s.pausad ? { ...s, pausad: false, senast: Math.max(s.senast, h.t) } : s;
  if (h.typ === 'avsluta') return { ...stang(s, 'avbruten'), klart: true };
  if (s.pausad) return s;
  const f = s.faser[s.idx];
  switch (h.typ) {
    case 'paus': return { ...s, pausad: true };
    case 'hoppa': return stang(s, 'hoppad');
    case 'klar':
      if (f.byte) return stang(s, 'klar');   // S10c3: Starta → efter bytet
      if (f.typ === 'upprakning' || f.typ === 'nedrakning') return stang(s, 'klar');
      if (f.typ === 'lucka') return { ...s, utford: true };
      if (f.typ === 'amrap') {
        const n = s.amrap.ovningar + 1;
        return { ...s, amrap: n >= f.ovningar.length ? { varv: s.amrap.varv + 1, ovningar: 0 } : { varv: s.amrap.varv, ovningar: n } };
      }
      return s;
    case 'varv': return f.typ === 'amrap' ? { ...s, amrap: { varv: s.amrap.varv + 1, ovningar: 0 } } : s;
    case 'segmentKlar': return f.typ === 'amrap' ? stang(s, 'segmentKlar') : s;
    default: return s;
  }
}

/** Resultat per segment: tid (summan av segmentets faser utom vila), varv ({varv, ovningar}), summa eller ingen. */
export function resultat(s) {
  const segment = [];
  for (const f of s.faser) {
    if (segment.some(x => x.seg === f.seg)) continue;
    const r = { seg: f.seg, resultat: f.resultat };
    const poster = s.logg.filter(l => l.seg === f.seg);
    if (f.resultat === 'tid') r.tid_s = poster.filter(l => l.typ !== 'vila').reduce((a, l) => a + l.tid_s, 0);
    if (f.resultat === 'varv') Object.assign(r, poster.findLast(l => l.amrap)?.amrap ?? { varv: 0, ovningar: 0 });
    if (f.resultat === 'summa') r.summa = s.summa[f.seg] ?? null;
    if (poster.some(l => l.avslut === 'cap')) r.cap = true;
    segment.push(r);
  }
  return { total_s: s.total, segment };
}
