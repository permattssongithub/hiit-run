/* K6: resultatet av en körning som kuvert i formatet "suffr-resultat" v1. Ren modul: ingen DOM,
   ingen klocka – tider och id kommer in som argument. start/slut är samma ms-värden som klämningen
   använder, och kuvertets ISO-tider görs av exakt dessa (new Date(ms).toISOString()). */
import { resultat } from './faser.js';
import { utfort } from './utfort.js';

/** G1-klämning i hela sekunder (D26): total + paus ≤ slut − start.
    tickS = motorns aktiva tid (s.total, sekunder), pausMs = uppmätt paustid.
    Klockan ställd bakåt (slut < start) ⇒ slut = start. → {startMs, slutMs, vagg, total, paus} */
export function klam({ startMs, slutMs, tickS, pausMs }) {
  const slut = slutMs < startMs ? startMs : slutMs;
  const vagg = Math.floor((slut - startMs) / 1000);
  const tick = Number.isFinite(tickS) && tickS > 0 ? Math.floor(tickS) : 0;
  const total = Math.min(tick, vagg);
  const pausS = Number.isFinite(pausMs) && pausMs > 0 ? Math.floor(pausMs / 1000) : 0;
  return { startMs, slutMs: slut, vagg, total, paus: Math.min(pausS, vagg - total) };
}

export const NY_PAUS = Object.freeze({ pausMs: 0, sedan: null });

/** Paustid ur motorns övergångar fore → efter vid tMs (passets klocka i ms, klocka.js; S9a).
    Paus börjar när pausad slår till, slutar när den släpper eller när passet tar slut. */
export function pausRakna(acc, fore, efter, tMs) {
  const var_ = acc.sedan !== null;
  const nu = !!efter.pausad && !efter.klart;
  if (!var_ && nu) return { pausMs: acc.pausMs, sedan: tMs };
  if (var_ && !nu) return { pausMs: acc.pausMs + Math.max(0, tMs - acc.sedan), sedan: null };
  return acc;
}

/** Avslutsorsak (D22): avbruten om Per avslutade, cap bara för passets timecap, annars klar
    (även när sista segmentets egen timecap slog till). Ej klart pass ⇒ null. */
export function avslutFran(s) {
  if (!s.klart) return null;
  if (s.logg.at(-1)?.avslut === 'avbruten') return 'avbruten';
  if (s.passCap_s !== undefined && s.total >= s.passCap_s) return 'cap';
  return 'klar';
}

const tiondel = x => Math.round(x * 10) / 10;

/** Löpsplittar ur seten (S10e, D78; utfort.js): löpning (typ kondition) i meter med setets sträcka och tid. */
export function lopsplittar(s, ovningar) {
  return utfort(s, ovningar).lopsplittar;
}

/** Uppmätt tempo i s/km (D21) med en decimal; null utan löpning. 0 skickas aldrig. */
export function lopTempo(splittar) {
  const m = splittar.reduce((a, x) => a + x.m, 0), t = splittar.reduce((a, x) => a + x.tid_s, 0);
  if (!(m > 0) || !(t > 0)) return null;
  const v = tiondel(t / m * 1000);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** Segmentfältet (D23): typ, resultat och tid_s/varv+ovningar/summa, cap när en timecap slog till; S10e (D78, D79):
    vila_tid_s sist när vilan efter blocket eller bytet efter uppvärmningen har påbörjats. */
export function segmentFalt(s, u = utfort(s)) {
  return resultat(s).segment.map(r => {
    const ut = { typ: s.faser.find(f => f.seg === r.seg).segTyp, resultat: r.resultat };
    if (r.resultat === 'tid') ut.tid_s = tiondel(r.tid_s);
    if (r.resultat === 'varv') { ut.varv = r.varv; ut.ovningar = r.ovningar; }
    if (r.resultat === 'summa') ut.summa = r.summa;
    if (r.cap) ut.cap = true;
    if (r.seg in u.vila_tid_s) ut.vila_tid_s = u.vila_tid_s[r.seg];
    return ut;
  });
}

/* S2 (D65): fältet ovningar – en rad per övning i hela det planerade passet, ur motorns faser (kg efter
   könsval). mangd = planerad mängd per varv: alla varv lika ⇒ tal, annars lista; öppen stege {start, okning};
   null vid max och partner. varv = segmentets planerade varv, null för amrap. klara och set (S10e) ur det utförda. */
const ARAD = (f, o) => (f.typ === 'amrap' ? f.ovningar.indexOf(o) : f.rad);
const likaAlla = v => v.every(x => x === v[0]);
function planerad(f, varden) {
  if (f.typ === 'amrap') return Array.isArray(varden[0]) && likaAlla(varden[0]) ? varden[0][0] : (varden[0] ?? null);
  if (varden[0] === undefined) return null;
  return likaAlla(varden) ? varden[0] : varden;
}
/* Klara gånger för raden (D65, ändrad i S10e enligt D78): antal set med gjord true (utfort.js); amrap ur
   {varv, ovningar}: alla rader varv gånger, raderna före ovningar en gång till. */
function klaraFor(s, f, r, u) {
  if (f.typ === 'amrap') {
    const a = s.logg.findLast(l => l.seg === f.seg && l.amrap)?.amrap;
    return a ? a.varv + (r < a.ovningar ? 1 : 0) : 0;
  }
  return u.rader[`${f.seg}/${r}`]?.klara ?? 0;
}

export function ovningarFalt(s, ovningar, u = utfort(s, ovningar)) {
  const rader = new Map();
  /* S10c2: vila sist i passet som strukits (faser.js bygg) står kvar som rad med planens varv. */
  for (const f of [...s.faser, ...(s.strukna ?? [])]) {
    for (const o of f.ovningar ?? []) {
      const r = ARAD(f, o), nyckel = `${f.seg}/${r}`;
      if (!rader.has(nyckel)) rader.set(nyckel, { f, o, r, varden: [] });
      rader.get(nyckel).varden.push(o.mangd);
    }
  }
  return [...rader.values()].map(({ f, o, r, varden }) => {
    const std = (ovningar ?? []).find(x => x.id === o.id);
    const ut = { seg: f.seg, rad: r, id: o.id, namn: o.namn ?? std?.namn ?? o.id, mangd: planerad(f, varden), enhet: o.enhet };
    if (o.max_enhet !== undefined) ut.max_enhet = o.max_enhet;
    if (o.per_sida !== undefined) ut.per_sida = o.per_sida;
    ut.varv = f.typ === 'amrap' ? null : f.varvAv;
    ut.klara = klaraFor(s, f, r, u);
    const redskap = o.redskap ?? (o.id === 'egen' ? undefined : std?.redskap);
    if (redskap !== undefined) ut.redskap = redskap;
    if (o.antal !== undefined) ut.antal = o.antal;
    if (o.kg !== undefined) ut.kg = o.kg;
    if (f.typ !== 'amrap') ut.set = u.rader[`${f.seg}/${r}`]?.set ?? [];   // S10e (D78): det utförda sist; aldrig påbörjad = []
    return ut;
  });
}

/** Kuvertet "suffr-resultat" v1. klamt = klam(...); pass = {kalla, id, namn}. Fältordning som i formatet,
    sedan de okända fälten segment och pass (D23) och från S2 ovningar och lopsplittar (D65); från S10e set på
    raderna och vila_tid_s på segmenten (D78). Seten, vilan och löpsplittarna räknas en gång (utfort.js). */
export function byggKuvert({ s, ovningar, pass, klamt, korning_id, appversion }) {
  const u = utfort(s, ovningar);
  return {
    format: 'suffr-resultat',
    formatversion: 1,
    korning_id,
    appversion,
    start: new Date(klamt.startMs).toISOString(),
    slut: new Date(klamt.slutMs).toISOString(),
    total_tid_s: klamt.total,
    avslut: avslutFran(s),
    tempo_s_per_km: lopTempo(u.lopsplittar),
    paus_s: klamt.paus,
    segment: segmentFalt(s, u),
    pass: { kalla: pass.kalla, id: pass.id, namn: pass.namn },
    ovningar: ovningarFalt(s, ovningar, u),
    lopsplittar: u.lopsplittar,
  };
}

/** Största kuvertsträng i UTF-8-byte; exakt gränsen godtas. */
export const MAX_BYTE = 262144;
const KARNA = ['format', 'formatversion', 'korning_id', 'appversion', 'start', 'slut', 'total_tid_s', 'avslut', 'tempo_s_per_km', 'paus_s'];

export const byteLangd = text => new TextEncoder().encode(text).length;
export const storlekOk = text => byteLangd(text) <= MAX_BYTE;

/** Kuvertsträngen, skapad EN gång vid avslut och sedan sparad och skickad byte-identisk.
    Ryms den inte tas de okända fälten bort, så att kärnan alltid kommer fram. */
export function serialisera(kuvert, stringify = JSON.stringify) {
  const text = stringify(kuvert);
  if (storlekOk(text)) return text;
  return stringify(Object.fromEntries(KARNA.filter(n => n in kuvert).map(n => [n, kuvert[n]])));
}
