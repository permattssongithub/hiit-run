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

/** Mängden för ett visst varv (0-baserat): tal, lista (stege) eller {start, okning} (öppen stege). */
export function mangdFor(ov, varv) {
  const m = ov.mangd;
  if (Array.isArray(m)) return m[varv];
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

/** → {faser, fel}. val = {kon: 'herr'|'dam', tempo: {övnings-id: tempo}}. Vid fel är faser tom. */
export function bygg(pass, val = {}) {
  const faser = [], fel = [];
  const ny = (f) => faser.push({ nr: faser.length, ...f });
  (pass.segment ?? []).forEach((s, seg) => {
    const gem = { seg, segTyp: s.typ, segNamn: s.namn, resultat: s.resultat ?? STANDARDRESULTAT[s.typ] };
    const varvAv = s.typ === 'amrap' ? null : (s.varv ?? 1);
    const ovs = s.ovningar ?? [];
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
  return fel.length ? { faser: [], fel } : { faser, fel };
}
