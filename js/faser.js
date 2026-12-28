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

/** → {faser, fel}. val = {kon: 'herr'|'dam', tempo: {övnings-id: tempo}, alternativ: {"seg/rad": id}}. Vid fel är faser tom. */
export function bygg(pass, val = {}) {
  const faser = [], fel = [];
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
  });
  for (const nyckel of Object.keys(val.alternativ ?? {})) {
    const [seg, r] = nyckel.split('/').map(Number);
    if (!pass.segment?.[seg]?.ovningar?.[r]) fel.push({ kod: 'otillatet-alternativ', seg, rad: r, text: `segment ${seg + 1}, rad ${r + 1}: finns inte` });
  }
  const ut = fel.length ? { faser: [], fel } : { faser, fel };
  if (pass.timecap_s !== undefined) ut.timecap_s = pass.timecap_s;
  return ut;
}

/* Passmotorn, del 2: tillståndsmaskinen. Ren: tid (sekunder, monoton) kommer in med varje
   händelse, och förfluten tid räknas ur skillnaden mellan händelserna (D9). Tid bakåt flyttar
   inte klockan; pausad tid räknas inte. hantera() returnerar ett nytt tillstånd. Händelser:
   tick, klar, hoppa, varv, segmentKlar, summa, paus, fortsatt, avsluta.
   D10: i amrap stegar klar en övning (klar på sista ger varv+1), varv ger varv+1, och båda
   nollställer övningarna vid nytt varv; amrap avslutas av tiden, hoppa eller segmentKlar. */

const giltigTid = t => typeof t === 'number' && Number.isFinite(t);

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
    const fasRest = f.dur_s === undefined ? Infinity : f.dur_s - s.fasTid;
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

/** opt.timecap_s = passets timecap (bygg() lämnar den i sitt utdata). */
export function starta(faser, t, { timecap_s } = {}) {
  return gaIn({ faser, idx: 0, fasTid: 0, segTid: 0, total: 0, passCap_s: timecap_s, senast: t, pausad: false, klart: false, logg: [], summa: {}, amrap: null, utford: false }, 0);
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
      if (f.typ === 'upprakning') return stang(s, 'klar');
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
