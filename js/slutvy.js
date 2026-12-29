/* S10h (D78 "6", "7", tillägg 1): slutvyn. Ren modul: visningsmodellen ur utkastet (logg.js utkastVidSlut, med
   rättningarna i utkast.s) och HTML:en. Alla set visas och kan rättas: ett set per knapp ("5 × 77,5", "4 reps",
   "40 s", "15 min", "400 m · 1:38"), set som inte är gjorda nedtonade "ej gjort", valt set ljust, rättat set blått
   (utkastets andrade, nr för set som rättats i slutvyn), − och + under den valda övningen. AMRAP som egen ruta
   utan knappar; vila och bytet visas inte. HIIT&Run och Deadly Dozen behåller dagens sammanfattning (D15) överst
   och seten under; deras AMRAP-block står redan i sammanfattningen. Rättningen själv: ratta (faser.js) med värdet
   ur rattaSteg (utfort.js); tiderna ändras aldrig. */
import { resultat, utanVikt } from './faser.js';
import { setFor, rattaSteg } from './utfort.js';
import { v2Fas, resultatrader, TYPTEXT, tal, namnPa, komma, kgText, radHtml } from './visning.js';
import { esc } from './v2/logik.js';

const arVila = f => f.typ === 'vila' || (f.typ !== 'amrap' && f.ovningar[0]?.id === 'vila');
const tva = x => String(Math.floor(x)).padStart(2, '0');
/** Tid som m:ss (1:38, 12:34). */
const mss = t => `${Math.floor(t / 60)}:${tva(t % 60)}`;
/** Tid i en knapp: under 2 min i sekunder, hela minuter som "15 min", annars m:ss. */
const tidText = t => (t < 120 ? `${komma(Math.round(t * 10) / 10)} s` : t % 60 === 0 ? `${t / 60} min` : mss(t));
const enhetAv = ov => (ov.enhet === 'max' ? ov.max_enhet : ov.enhet);
const mangdText = (enhet, m) => (enhet === 's' ? tidText(m) : `${komma(m)} ${enhet}`);

/** Texten på setets knapp. */
function setText(ov, set) {
  if (!set.gjord) return 'ej gjort';
  if (set.mangd === null) return ov.enhet === 'partner' ? 'partner' : 'max';
  const enhet = enhetAv(ov), kg = set.kg !== undefined ? komma(set.kg) : null;
  if (enhet === 'reps') return kg ? `${komma(set.mangd)} × ${kg}` : `${komma(set.mangd)} reps`;
  const bas = enhet === 'm' ? `${komma(set.mangd)} m · ${mss(set.tid_s)}` : mangdText(enhet, set.mangd);
  return kg ? `${bas} · ${kg} kg` : bas;
}

/** − och + för det valda setet nr: kg (inte Kroppsvikt eller ergometer utan vikt) och mängd (inte partner), med rättningens steg. */
function reglageRader(s, nr) {
  const post = s.logg.findLast(l => l.nr === nr);
  const ov = s.faser[nr].ovningar[0], set = setFor(s, post), rader = [];
  const andras = (falt, steg, nu) => { const v = rattaSteg(s, nr, falt, steg); return v !== undefined && v !== nu; };
  if (!utanVikt(s, ov)) {   // S11d (D82): inte Kroppsvikt, inte ergometer utan vikt i passet
    const kg = set.kg ?? null;
    rader.push({ falt: 'kg', text: kgText(kg), minus: andras('kg', -1, kg), plus: andras('kg', 1, kg) });
  }
  if (ov.enhet !== 'partner')
    rader.push({ falt: 'mangd', text: set.mangd === null ? (set.gjord ? 'max' : 'ej gjort') : mangdText(enhetAv(ov), set.mangd),
      minus: andras('mangd', -1, set.mangd), plus: andras('mangd', 1, set.mangd) });
  return rader;
}

/** utkast {s, andrade?}, ctx {pass, ovningar}, {vald: nr | null} → {sammanfattning, block}. */
export function slutvy(utkast, ctx = {}, { vald = null } = {}) {
  const s = utkast.s, andrade = new Set(utkast.andrade ?? []);
  const v2 = s.faser.some(f => v2Fas(ctx.pass, f) !== null);
  const block = [];
  for (const r of resultat(s).segment) {
    const poster = s.logg.filter(l => s.faser[l.nr].seg === r.seg);
    const f0 = s.faser.find(f => f.seg === r.seg);
    if (f0.typ === 'amrap') {
      if (!v2 && poster.length) {
        const rubrik = f0.dur_s !== undefined ? `${tal(f0.dur_s / 60)} min AMRAP` : 'AMRAP';
        const a = poster.findLast(l => l.amrap).amrap;   // ur loggen: resultat har varv bara när blockets resultat är varv
        block.push({ seg: r.seg, amrap: `${rubrik} · ${a.varv} varv${a.ovningar > 0 ? ` + ${a.ovningar}` : ''}` });
      }
      continue;
    }
    const rader = new Map();
    for (const post of poster) {
      const f = s.faser[post.nr];
      if (arVila(f)) continue;
      const ov = f.ovningar[0], set = setFor(s, post);
      if (!rader.has(f.rad)) rader.set(f.rad, { seg: r.seg, rad: f.rad, namn: namnPa(ctx, ov), set: [], reglage: null });
      const rad = rader.get(f.rad);
      rad.set.push({ nr: post.nr, text: setText(ov, set), gjord: set.gjord, andrad: andrade.has(post.nr), vald: post.nr === vald });
      if (post.nr === vald) rad.reglage = reglageRader(s, post.nr);
    }
    if (!rader.size) continue;
    const namn = f0.segNamn ?? TYPTEXT[f0.segTyp], ensam = rader.size === 1 && [...rader.values()][0].namn;
    const samma = ensam && ensam.toLowerCase() === namn.toLowerCase();   // blocket heter som sin enda övning: namnet en gång
    block.push({ seg: r.seg, rubrik: samma ? null : namn, tid: r.resultat === 'tid' ? mss(Math.floor(r.tid_s)) : null, ovningar: [...rader.values()] });
  }
  return { sammanfattning: v2 ? resultatrader(s, ctx) : [], block };
}

const sammanfattningHtml = rader => (rader.length
  ? `<table class="sum">${rader.map(r => `<tr${r.j ? ' class="j"' : ''}><td class="lbl">${esc(r.label)}</td><td>${esc(r.val)}</td></tr>`).join('')}</table>` : '');
const setKnapp = x => `<button class="setk${x.gjord ? '' : ' ej'}${x.andrad ? ' andrad' : ''}${x.vald ? ' vald' : ''}" data-nr="${x.nr}">${esc(x.text)}</button>`;
const ovningHtml = o => `<div class="slutovning"><div class="slutnamn">${esc(o.namn)}</div><div class="slutset">${o.set.map(setKnapp).join('')}</div>`
  + `${o.reglage ? o.reglage.map(radHtml).join('') : ''}</div>`;

/** Modellen → HTML för listan i slutvyn. */
export function slutHtml(m) {
  return sammanfattningHtml(m.sammanfattning) + m.block.map(b => (b.amrap !== undefined
    ? `<div class="slutblock"><div class="slutamrap">${esc(b.amrap)}</div></div>`
    : `<div class="slutblock">${b.rubrik || b.tid ? `<div class="slutrubrik">${[b.rubrik, b.tid].filter(Boolean).map(esc).join(' · ')}</div>` : ''}${b.ovningar.map(ovningHtml).join('')}</div>`)).join('');
}
