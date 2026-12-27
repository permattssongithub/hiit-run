/* Visningsmodell för körvyn (K5). Ren funktion av motorns tillstånd: ingen DOM, ingen klocka.
   Klockan flyttas av hantera(s, {typ:'tick', t}) i faser.js; visning(s, ctx) läser bara.
   - Nedräkning (fas med dur_s): ⌈dur_s − fasTid⌉, som v2:s heltalstick (D7). Uppräkning: ⌊fasTid⌋.
   - HIIT&Run och Deadly Dozen får v2:s texter och färger (D15): förslagen hiit-run / deadly-dozen och
     egna pass som härstammar från dem (forslagsId i lista.js: fran_forslag, annars V2_FORSLAG);
     övriga pass får generiska texter ur segment och övningar.
   ctx = {pass, ovningar: [övningar ur ovningar.json]}. */
import { fmt } from './v2/logik.js';
import { tillMinKm, tillMin500 } from './tempo.js';
import { forslagsId } from './lista.js';

const V2 = { hiit: 'hiit-run', dd: 'deadly-dozen' };
/** 'hiit' | 'dd' | null: vilket v2-läge passet visas som. */
const v2Lage = pass => (!pass ? null : forslagsId(pass) === V2.hiit ? 'hiit' : forslagsId(pass) === V2.dd ? 'dd' : null);
const TYPTEXT = { fortime: 'For time', amrap: 'AMRAP', emom: 'EMOM', intervall: 'Intervall' };
const JOURNEYNAMN = { lopning: 'Löpning', rodd: 'Rodd', skierg: 'Ski', cykel: 'Cykel' };
const ENHETTEXT = { reps: 'reps', m: 'm', kcal: 'kcal', s: 'sek' };
const tal = x => String(Number(Number(x).toFixed(2)));

const ovning = (ctx, id) => (ctx.ovningar ?? []).find(o => o.id === id);
const namnPa = (ctx, o) => o.namn ?? ovning(ctx, o.id)?.namn ?? o.id;

/** S2 (fel i hiitrun-v18: "NaN ×"): mängden i amrap för aktuellt varv (0-baserat). Lista: värdet för varvet,
    sista värdet för extra varv. Öppen stege: start + okning × varv. Tal: talet. */
export function amrapMangd(m, varv) {
  if (Array.isArray(m)) return m[Math.min(varv, m.length - 1)];
  if (m !== null && typeof m === 'object') return m.start + m.okning * varv;
  return m;
}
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
  return nedrakning(f) ? Math.max(0, tak(f.dur_s - s.fasTid)) : golv(s.fasTid);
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
    return { lap, fas: 'Löpning', vad: [{ fore: '', text: `${tal(o.mangd)} m` }], spec: '', hint: 'Tiden räknar upp', farg: 'run' };
  }
  const rader = pass.segment[f.seg].ovningar;
  const labour = rader.map((x, i) => [x, i]).filter(([x]) => x.namn !== undefined);
  const nr = labour.filter(([, i]) => i < f.rad).length;
  const lap = `Station ${Math.min(nr, labour.length - 1) + 1} av ${labour.length}`;
  if (typ === 'journey') {
    const nasta = labour[nr]?.[0];
    return { lap: `Station ${nr + 1} av ${labour.length}`, fas: 'Journey', vad: [{ fore: '', text: `${tal(o.mangd)} m ${JOURNEYNAMN[o.id] ?? namnPa(ctx, o)}` }],
      spec: nasta ? `Nästa: ${nasta.namn}` : '', hint: 'Tiden räknar upp', farg: 'run' };
  }
  const redskap = o.redskap ?? ovning(ctx, o.id)?.redskap ?? 'Annat';
  const bitar = [o.mangd === undefined ? 'max' : `${tal(o.mangd)} ${ENHETTEXT[o.enhet] ?? o.enhet}`];
  if (redskap === 'Kroppsvikt') bitar.push('Kroppsvikt');
  else { if (o.kg) bitar.push(vikt(o)); bitar.push(redskap); }
  return { lap, fas: 'Labour', vad: [{ fore: '', text: o.namn }], spec: bitar.join(' · '), hint: 'Tiden räknar upp', farg: 'amrap' };
}

function generisk(s, f, ctx) {
  if (f.typ === 'vila') return { lap: 'Vila', fas: 'Vila', vad: [], spec: '', hint: 'Vila', farg: 'warm' };
  const namn = f.segNamn ?? TYPTEXT[f.segTyp];
  const lap = f.varvAv > 1 ? `Varv ${f.varv + 1} av ${f.varvAv}` : namn;
  const fas = f.typ === 'amrap' && nedrakning(f) ? `${tal(f.dur_s / 60)} min AMRAP` : namn;
  const vad = f.ovningar.map(o => ({ fore: fore(f.typ === 'amrap' ? iVarv(s, o) : o), text: namnPa(ctx, o) }));
  const spec = f.typ === 'amrap' ? '' : [vikt(f.ovningar[0]), tempoText(ctx, f.ovningar[0])].filter(Boolean).join(' · ');
  const hint = f.typ === 'amrap' ? 'Så många varv du hinner'
    : f.typ === 'lucka' ? 'Utför – vila resten av luckan'
    : f.ovningar[0]?.partner ? 'Tills partnern är klar'
    : nedrakning(f) ? 'Tiden räknar ned' : 'Tiden räknar upp';
  return { lap, fas, vad, spec, hint, farg: fargFor(ctx, f) };
}

/* S9c (D72 "3 a"): Nästa under vila – fasen vila (vila_efter_s) och rader med övnings-id vila, i alla
   passtyper. Texten kommer från närmaste följande fas som inte är vila, även i nästa segment; mängd, vikt
   och varv är den fasens egna (bygg() har redan räknat dem per varv och kön). Decimalkomma. */
const arVila = f => f.typ === 'vila' || (f.typ !== 'amrap' && f.ovningar[0]?.id === 'vila');
const komma = x => tal(x).replace('.', ',');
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
  const o = n.ovningar[0];
  const bitar = [namnPa(ctx, o)];
  if (n.varvAv > 1) bitar.push(`varv ${n.varv + 1} av ${n.varvAv}`);
  bitar.push(mangdNasta(o));
  if (o.per_sida) bitar.push('per sida');
  if (viktNasta(o)) bitar.push(viktNasta(o));
  if (tempoText(ctx, o)) bitar.push(tempoText(ctx, o));
  return `Nästa: ${bitar.join(' · ')}`;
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
