/* Visningsmodell för körvyn (K5). Ren funktion av motorns tillstånd: ingen DOM, ingen klocka.
   Klockan flyttas av hantera(s, {typ:'tick', t}) i faser.js; visning(s, ctx) läser bara.
   - Nedräkning (fas med dur_s): ⌈dur_s − fasTid⌉, som v2:s heltalstick (D7). Uppräkning: ⌊fasTid⌋.
   - HIIT&Run och Deadly Dozen får v2:s texter och färger (D15): förslagen hiit-run / deadly-dozen och
     egna pass som härstammar från dem (forslagsId i lista.js: fran_forslag, annars V2_FORSLAG);
     övriga pass får generiska texter ur segment och övningar.
   ctx = {pass, ovningar: [övningar ur ovningar.json]}. */
import { fmt, esc } from './v2/logik.js';
import { tillMinKm, tillMin500 } from './tempo.js';
import { forslagsId } from './lista.js';
import { mangdFor, aktuellt, stegKg, stegMangd, utanVikt } from './faser.js';
import { setFor, rattaSteg } from './utfort.js';

const V2 = { hiit: 'hiit-run', dd: 'deadly-dozen' };
/** 'hiit' | 'dd' | null: vilket v2-läge passet visas som. */
const v2Lage = pass => (!pass ? null : forslagsId(pass) === V2.hiit ? 'hiit' : forslagsId(pass) === V2.dd ? 'dd' : null);
export const TYPTEXT = { fortime: 'For time', amrap: 'AMRAP', emom: 'EMOM', intervall: 'Intervall' };
const JOURNEYNAMN = { lopning: 'Löpning', rodd: 'Rodd', skierg: 'Ski', cykel: 'Cykel' };
const ENHETTEXT = { reps: 'reps', m: 'm', kcal: 'kcal', s: 'sek' };
export const tal = x => String(Number(Number(x).toFixed(2)));

const ovning = (ctx, id) => (ctx.ovningar ?? []).find(o => o.id === id);
export const namnPa = (ctx, o) => o.namn ?? ovning(ctx, o.id)?.namn ?? o.id;

/** S2 (fel i hiitrun-v18: "NaN ×"): mängden i amrap för aktuellt varv (0-baserat). Tolkningen ligger i
    faser.js mangdFor (S10b, D75): lista med sista värdet för extra varv, öppen stege, tal. */
export const amrapMangd = (m, varv) => mangdFor({ mangd: m }, varv);
const iVarv = (s, o) => ({ ...o, mangd: amrapMangd(o.mangd, s.amrap?.varv ?? 0) });

function fore(o) {
  if (o.enhet === 'reps') return `${tal(o.mangd)} ×`;
  if (o.enhet === 'max') return `max ${o.max_enhet}`;
  if (o.enhet === 'partner') return 'partner';
  return `${tal(o.mangd)} ${o.enhet}`;
}

function tempoText(ctx, o) {
  if (o.tempo_s === undefined) return '';
  const typ = ovning(ctx, o.id)?.typ;
  const [a, b] = Array.isArray(o.tempo_s) ? o.tempo_s : [o.tempo_s];
  const f = typ === 'erg' ? tillMin500 : tillMinKm;
  return `${f(a)}${b !== undefined ? '–' + f(b) : ''} ${typ === 'erg' ? '/500 m' : '/km'}`;
}

function vikt(o) {
  if (o.kg === undefined) return '';
  return `${o.antal ?? 1} × ${tal(o.kg)} kg`;
}

/* Färg: v2:s fyra segmentfärger. Löpning/erg = run, vila och uppvärmning = warm, övrigt = amrap. */
function fargFor(ctx, f) {
  if (f.typ === 'vila') return 'warm';
  if (f.typ === 'amrap') return 'amrap';
  const typ = ovning(ctx, f.ovningar[0]?.id)?.typ;
  if (typ === 'uppvarmning' || typ === 'vila') return 'warm';
  if (typ === 'kondition' || typ === 'erg') return 'run';
  return 'amrap';
}

const nedrakning = f => f.dur_s !== undefined;
/* Tidsstämplar summeras i flyttal (10,4 + 5,6 = 15,999…): ⌊⌋ och ⌈⌉ med 1e-9 i marginal. */
const EPS = 1e-9;
const golv = x => Math.floor(x + EPS);
const tak = x => Math.ceil(x - EPS);

function klocka(s, f) {
  return nedrakning(f) ? Math.max(0, tak(aktuellt(s, f.nr).dur_s - s.fasTid)) : golv(s.fasTid);   // S10g: vilan kan vara ändrad med ±15
}

/* S9d (fynd 1): vilken v2-fas f är i passet, eller null. Bara v2:s egna faser får v2:s texter; allt annat i
   kopior av HIIT&Run och Deadly Dozen (vila efter, vilorader, tillagda rader, EMOM) går till generisk.
   HIIT&Run: uppvärmning; amrap med tid och bara reps; fortime med exakt en rad löpning i m.
   Deadly Dozen: uppvärmning; journey = rad utan namn, i m, med id i JOURNEYNAMN och en station (rad med
   namn) efter sig i segmentet; labour = rad med namn (även nedräknad, v2-stationer i s). Inte amrap och EMOM.
   Förloppsraden behöver inte v2Fas: v2:s löp- och journeyfaser (löpning, rodd, ski, cykel) är redan run i fargFor. */
export function v2Fas(pass, f) {
  const lage = v2Lage(pass);
  if (!lage || f.typ === 'vila') return null;
  const o = f.ovningar[0];
  if (f.segTyp === 'intervall' && o?.id === 'uppvarmning') return 'uppvarmning';
  if (lage === 'hiit') {
    if (f.typ === 'amrap') return nedrakning(f) && f.ovningar.every(x => x.enhet === 'reps') ? 'amrap' : null;
    const rader = pass.segment[f.seg].ovningar;
    return f.segTyp === 'fortime' && rader.length === 1 && o?.id === 'lopning' && o.enhet === 'm' ? 'lopning' : null;
  }
  if (f.typ === 'amrap' || f.typ === 'lucka') return null;
  if (o.namn !== undefined) return 'labour';
  const station = pass.segment[f.seg].ovningar.slice(f.rad + 1).some(x => x.namn !== undefined);
  return o.enhet === 'm' && Object.hasOwn(JOURNEYNAMN, o.id) && station ? 'journey' : null;
}

/* v2:s texter för de migrerade passen. Returnerar null för en fas som inte har en v2-motsvarighet (v2Fas). */
function v2Text(s, f, ctx) {
  const pass = ctx.pass;
  const typ = v2Fas(pass, f);
  if (!typ) return null;
  const o = f.ovningar[0];
  if (typ === 'uppvarmning')
    return { lap: 'Start', fas: 'Uppvärmning', vad: [{ fore: '', text: 'Uppvärmning' }], spec: '', hint: 'Rörlighet, lätt jogg, teknik', farg: 'warm' };
  if (typ === 'amrap' || typ === 'lopning') {
    const amrap = pass.segment.map((g, i) => [g, i]).filter(([g]) => g.typ === 'amrap').map(([, i]) => i);
    const block = amrap.filter(i => i <= f.seg).length - 1;
    const lap = `Varv ${block + 1} av ${amrap.length}`;
    if (typ === 'amrap')
      return { lap, fas: `${tal(f.dur_s / 60)} min AMRAP`, vad: f.ovningar.map(x => ({ fore: `${tal(iVarv(s, x).mangd)} ×`, text: namnPa(ctx, x) })), spec: '', hint: 'Så många varv du hinner', farg: 'amrap' };
    return { lap, fas: 'Löpning', vad: [{ fore: '', text: `${tal(o.mangd)} m` }], spec: '', hint: '', farg: 'run' };   // S10g3 (D79 "1"): v2:s "Tiden räknar upp" borta
  }
  const rader = pass.segment[f.seg].ovningar;
  const labour = rader.map((x, i) => [x, i]).filter(([x]) => x.namn !== undefined);
  const nr = labour.filter(([, i]) => i < f.rad).length;
  const lap = `Station ${Math.min(nr, labour.length - 1) + 1} av ${labour.length}`;
  if (typ === 'journey') {
    const nasta = labour[nr]?.[0];
    return { lap: `Station ${nr + 1} av ${labour.length}`, fas: 'Journey', vad: [{ fore: '', text: `${tal(o.mangd)} m ${JOURNEYNAMN[o.id] ?? namnPa(ctx, o)}` }],
      spec: nasta ? `Nästa: ${nasta.namn}` : '', hint: '', farg: 'run' };
  }
  const redskap = o.redskap ?? ovning(ctx, o.id)?.redskap ?? 'Annat';
  const bitar = [o.mangd === undefined ? 'max' : `${tal(o.mangd)} ${ENHETTEXT[o.enhet] ?? o.enhet}`];
  if (redskap === 'Kroppsvikt') bitar.push('Kroppsvikt');
  else { if (o.kg) bitar.push(vikt(o)); bitar.push(redskap); }
  return { lap, fas: 'Labour', vad: [{ fore: '', text: o.namn }], spec: bitar.join(' · '), hint: '', farg: 'amrap' };
}

/* S10g (D79 "3"): bytet efter uppvärmningen – vilans färg, klocka uppåt (ingen längd), Nästa och knappen Starta →. */
const BYTE = { lap: 'Byt plats', fas: 'Byt plats', vad: [], spec: '', hint: '', farg: 'warm' };

function generisk(s, f, ctx) {
  if (f.byte) return BYTE;
  if (f.typ === 'vila') return { lap: 'Vila', fas: 'Vila', vad: [], spec: '', hint: 'Vila', farg: 'warm' };
  const namn = f.segNamn ?? TYPTEXT[f.segTyp];
  const lap = f.varvAv > 1 ? `Varv ${f.varv + 1} av ${f.varvAv}` : namn;
  const fas = f.typ === 'amrap' && nedrakning(f) ? `${tal(f.dur_s / 60)} min AMRAP` : namn;
  const visad = o => (f.typ === 'amrap' ? iVarv(s, o) : f.typ === 'nedrakning' && o.id === 'vila' ? { ...o, mangd: aktuellt(s, f.nr).dur_s } : o);
  const vad = f.ovningar.map(o => ({ fore: fore(visad(o)), text: namnPa(ctx, o) }));
  const spec = f.typ === 'amrap' ? '' : [vikt(f.ovningar[0]), tempoText(ctx, f.ovningar[0])].filter(Boolean).join(' · ');
  const hint = f.typ === 'amrap' ? 'Så många varv du hinner'
    : f.typ === 'lucka' ? 'Utför – vila resten av luckan'
    : f.ovningar[0]?.partner ? 'Tills partnern är klar'
    : '';   // S10g (D79 "1"): "Tiden räknar ned/upp" borta, även i v2-texterna (S10g3); körvyn döljer raden
  return { lap, fas, vad, spec, hint, farg: fargFor(ctx, f) };
}

/* S9c (D72 "3 a"): Nästa under vila – fasen vila (vila_efter_s) och rader med övnings-id vila, i alla
   passtyper. Texten kommer från närmaste följande fas som inte är vila, även i nästa segment; mängd, vikt
   och varv är den fasens egna (bygg() har redan räknat dem per varv och kön). Decimalkomma. */
const arVila = f => f.typ === 'vila' || (f.typ !== 'amrap' && f.ovningar[0]?.id === 'vila');
export const komma = x => tal(x).replace('.', ',');
/* S9c2: hela minuter från 120 s skrivs i minuter ("15 min"), övriga tider som förut ("90 s"). Bara i Nästa. */
const minuter = o => o.enhet === 's' && o.mangd >= 120 && o.mangd % 60 === 0;
const mangdNasta = o => (o.enhet === 'max' || o.enhet === 'partner' ? fore(o) : minuter(o) ? `${o.mangd / 60} min` : `${komma(o.mangd)} ${o.enhet}`);
const viktNasta = o => (typeof o.kg === 'number' ? `${(o.antal ?? 1) > 1 ? `${o.antal} × ` : ''}${komma(o.kg)} kg` : '');

/** "Nästa: …" under vila, "Sista vilan" när ingen fas följer, annars null. */
export function nastaText(s, ctx = {}) {
  const f = s.faser[s.idx];
  if (!f || !arVila(f)) return null;
  const n = s.faser.slice(s.idx + 1).find(x => !arVila(x));
  if (!n) return 'Sista vilan';
  if (n.typ === 'amrap') {
    const rubrik = nedrakning(n) ? `${komma(n.dur_s / 60)} min AMRAP` : 'AMRAP';
    return [`Nästa: ${rubrik}`, ...n.ovningar.map(o => `${namnPa(ctx, o)} ${mangdNasta({ ...o, mangd: amrapMangd(o.mangd, 0) })}`)].join(' · ');
  }
  const a = aktuellt(s, n.nr);   // S10g: det som gäller nu, inte planen
  const o = { ...n.ovningar[0], kg: a.kg, mangd: a.mangd };
  const bitar = [namnPa(ctx, o)];
  if (n.varvAv > 1) bitar.push(`varv ${n.varv + 1} av ${n.varvAv}`);
  bitar.push(mangdNasta(o));
  if (o.per_sida) bitar.push('per sida');
  if (viktNasta(o)) bitar.push(viktNasta(o));
  if (tempoText(ctx, o)) bitar.push(tempoText(ctx, o));
  return `Nästa: ${bitar.join(' · ')}`;
}

/* S10g (D78, skissen B): reglagen i körvyn. Ändringarna går till motorn (hantera andra, faser.js); rättningen av
   förra setet går till ratta med värdet ur rattaSteg (utfort.js). Raderna följer motorns regler, så att en knapp
   som syns alltid gör något: kg inte för Kroppsvikt eller ergometer utan vikt i passet (S11d, D82), utan vikt bara +; mängd inte för partner, − och + bara för
   reps, m och kcal (T4: inte tid, max eller partner under passet). Inget reglage i AMRAP, uppvärmning och bytet. */
const utanReglage = f => f.typ === 'amrap' || f.ovningar[0]?.id === 'uppvarmning';
const UNDER_PASSET = ['reps', 'm', 'kcal'];
const matt = (enhet, m) => (enhet === 's' && m >= 120 && m % 60 === 0 ? `${m / 60} min` : `${komma(m)} ${enhet}`);
export const kgText = (kg, antal) => (kg === null || kg === undefined ? 'Ingen vikt' : `${(antal ?? 1) > 1 ? `${antal} × ` : ''}${komma(kg)} kg`);

function raderFor(s, g) {
  const ov = g.ovningar[0], a = aktuellt(s, g.nr), redskap = ov.redskap ?? s.redskap?.[ov.id], ut = [];
  if (!utanVikt(s, ov))   // S11d (D82): inte Kroppsvikt, inte ergometer utan vikt i passet
    ut.push({ falt: 'kg', text: kgText(a.kg, ov.antal), minus: stegKg(redskap, a.kg, -1) !== undefined, plus: stegKg(redskap, a.kg, 1, s.senastLogg?.[ov.id]?.kg) !== a.kg });
  if (ov.enhet !== 'partner') {
    const kan = UNDER_PASSET.includes(ov.enhet) && typeof a.mangd === 'number';
    ut.push({ falt: 'mangd', text: ov.enhet === 'max' ? `max ${ov.max_enhet}` : matt(ov.enhet, a.mangd),
      minus: kan && stegMangd(ov.enhet, a.mangd, -1) !== a.mangd, plus: kan && stegMangd(ov.enhet, a.mangd, 1) !== a.mangd });
  }
  return ut;
}

function rutaFor(s, ctx, g, underVila) {
  const ov = g.ovningar[0], rader = raderFor(s, g), senast = s.senastLogg?.[ov.id]?.kg;
  return {
    nr: g.nr,
    rubrik: underVila ? (g.varvAv > 1 ? `Nästa · varv ${g.varv + 1} av ${g.varvAv}` : 'Nästa') : null,
    namn: namnPa(ctx, ov),
    v2: v2Fas(ctx.pass, g) !== null,
    rader,
    senast: rader.some(r => r.falt === 'kg') && typeof senast === 'number' && senast > 0 ? `Senast: ${komma(senast)} kg` : null,
    galler: rader.some(r => r.minus || r.plus) ? (underVila ? 'Gäller resten av seten' : 'Gäller det här setet och resten') : null,
    extra: [ov.per_sida ? 'per sida' : '', tempoText(ctx, ov)].filter(Boolean).join(' · '),
  };
}

const setText = (ov, set) => {
  if (set.mangd === null) return !set.gjord ? 'ej gjort' : ov.enhet === 'partner' ? 'partner' : 'max';
  const enhet = ov.enhet === 'max' ? ov.max_enhet : ov.enhet;
  if (enhet === 'reps' && set.kg !== undefined) return `${komma(set.mangd)} × ${komma(set.kg)} kg`;
  return [matt(enhet, set.mangd), set.kg !== undefined ? `${komma(set.kg)} kg` : ''].filter(Boolean).join(' · ');
};

/* Förra setet: det senast stängda setet som inte är vila – inget när det var AMRAP eller uppvärmning. */
function forraFor(s) {
  const post = s.logg.findLast(l => !arVila(s.faser[l.nr]));
  if (!post || utanReglage(s.faser[post.nr])) return null;
  const nr = post.nr, ov = s.faser[nr].ovningar[0], set = setFor(s, post), rader = [];
  const andras = (falt, steg, nu) => { const v = rattaSteg(s, nr, falt, steg); return v !== undefined && v !== nu; };
  if (!utanVikt(s, ov)) {   // S11d (D82)
    const kg = set.kg ?? null;
    rader.push({ falt: 'kg', text: kgText(kg), minus: andras('kg', -1, kg), plus: andras('kg', 1, kg) });
  }
  if (ov.enhet !== 'partner') {
    const kan = (ov.enhet === 'max' ? ov.max_enhet : ov.enhet) !== 's';
    rader.push({ falt: 'mangd', text: set.mangd === null ? (set.gjord ? 'max' : 'ej gjort') : setText(ov, { mangd: set.mangd, gjord: true }),
      minus: kan && andras('mangd', -1, set.mangd), plus: kan && andras('mangd', 1, set.mangd) });
  }
  return { nr, text: `Förra setet: ${setText(ov, set)}`, rader };
}

/** → {vila: {minus, plus} | null, ruta, forra} för körvyn (skissen B); allt null när passet är slut. */
export function reglage(s, ctx = {}) {
  const tom = { vila: null, ruta: null, forra: null };
  if (s.klart) return tom;
  const f = s.faser[s.idx];
  if (arVila(f)) {
    const g = s.faser.slice(s.idx + 1).find(x => !arVila(x));
    return {
      vila: !f.byte && f.segTyp !== 'emom' ? { minus: true, plus: true } : null,
      ruta: !f.byte && g && !utanReglage(g) ? rutaFor(s, ctx, g, true) : null,
      forra: forraFor(s),
    };
  }
  if (utanReglage(f)) return tom;
  return { vila: null, ruta: rutaFor(s, ctx, f, false), forra: null };
}

const stegKnapp = (falt, steg, aktiv) => `<button class="steg" data-falt="${falt}" data-steg="${steg}"${aktiv ? '' : ' disabled'}>${steg < 0 ? '−' : '+'}</button>`;
export const radHtml = r => (r.minus || r.plus
  ? `<div class="reglage">${stegKnapp(r.falt, -1, r.minus)}<span>${esc(r.text)}</span>${stegKnapp(r.falt, 1, r.plus)}</div>`
  : `<div class="reglage"><span>${esc(r.text)}</span></div>`);
const info = t => (t ? `<div class="rutinfo">${esc(t)}</div>` : '');

/** Rutan: under vilan rubrik och namn överst; raderna; per sida och tempo (under setet står de i #spec), Senast och Gäller. */
export const rutaHtml = r => (r.rubrik ? `<div class="rutrubrik">${esc(r.rubrik)}</div><div class="rutnamn">${esc(r.namn)}</div>` : '')
  + r.rader.map(radHtml).join('') + info(r.rubrik ? r.extra : '') + info(r.senast) + info(r.galler);

/** Förra setet: raden med Ändra (Färdig när den är öppen) och, öppen, raderna. Utan något att ändra ingen knapp. */
export function forraHtml(f, oppen) {
  const kan = f.rader.some(r => r.minus || r.plus);
  return `<div class="forrarad"><span>${esc(f.text)}</span>${kan ? `<button class="andra" data-vaxla="1">${oppen ? 'Färdig' : 'Ändra'}</button>` : ''}</div>`
    + (oppen && kan ? f.rader.map(radHtml).join('') : '');
}

/** → visningsmodellen för körvyn, eller {klart, total, totText} när passet är slut. */
export function visning(s, ctx = {}) {
  const total = golv(s.total);
  if (s.klart) return { klart: true, total, totText: fmt(total) };
  const f = s.faser[s.idx];
  const text = v2Text(s, f, ctx) ?? generisk(s, f, ctx);
  const k = klocka(s, f);
  return {
    ...text,
    klocka: k,
    klockText: fmt(k),
    varning: nedrakning(f) && k <= 5 && k > 0,
    raknare: f.typ === 'amrap' ? { n: s.amrap.varv } : null,
    nasta: nastaText(s, ctx),
    total,
    totText: fmt(total),
    track: s.faser.map((x, i) => ({ run: fargFor(ctx, x) === 'run', status: i < s.idx ? 'done' : i === s.idx ? 'now' : '' })),
  };
}

/** Sammanfattningens rader efter passet: [{label, val, j?}] (j = journey/löpning, dämpad rad).
    v2-passen får v2:s rader (logRow); övriga pass en rad per avslutad fas utom vila. */
export function resultatrader(s, ctx = {}) {
  const pass = ctx.pass, ut = [];
  for (const post of s.logg) {
    const f = s.faser[post.nr];
    if (f.typ === 'vila') continue;
    const o = f.ovningar[0];
    const typ = v2Fas(pass, f);
    if (typ) {
      if (typ === 'uppvarmning') continue;
      if (typ === 'amrap' || typ === 'lopning') {
        const block = pass.segment.slice(0, f.seg + 1).filter(g => g.typ === 'amrap').length;
        if (typ === 'amrap') ut.push({ label: `Block ${block}`, val: `${post.amrap.varv} varv` });
        else ut.push({ label: `Löpning ${block} · ${tal(o.mangd)} m`, val: fmt(golv(post.tid_s)), j: true });
      } else {
        const nr = pass.segment[f.seg].ovningar.filter((x, i) => i < f.rad && x.namn !== undefined).length;
        if (typ === 'journey') ut.push({ label: `Journey ${nr + 1} · ${tal(o.mangd)} m`, val: fmt(golv(post.tid_s)), j: true });
        else ut.push({ label: `${nr + 1}. ${o.namn}`, val: fmt(golv(post.tid_s)) });
      }
      continue;
    }
    const namn = f.typ === 'amrap' ? (f.segNamn ?? TYPTEXT.amrap) : namnPa(ctx, o);
    const varv = f.varvAv > 1 ? ` · varv ${f.varv + 1}` : '';
    ut.push({ label: `${namn}${varv}`, val: f.typ === 'amrap' ? `${post.amrap.varv} varv` : fmt(golv(post.tid_s)) });
  }
  return ut;
}
