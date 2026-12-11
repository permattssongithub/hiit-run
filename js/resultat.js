/* K6: resultatet av en körning som kuvert i formatet "suffr-resultat" v1. Ren modul: ingen DOM,
   ingen klocka – tider och id kommer in som argument. start/slut är samma ms-värden som klämningen
   använder, och kuvertets ISO-tider görs av exakt dessa (new Date(ms).toISOString()). */
import { resultat } from './faser.js';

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

/** Paustid ur motorns övergångar fore → efter vid tMs (performance.now-ms).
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
const typAv = (ovningar, id) => (ovningar ?? []).find(o => o.id === id)?.typ;

/** Löpsplittar: faser med löpning (typ kondition) i meter som avslutats med Klar. */
export function lopsplittar(s, ovningar) {
  const ut = [];
  for (const post of s.logg) {
    const f = s.faser[post.nr], o = f?.ovningar?.[0];
    if (post.avslut !== 'klar' || !o || typAv(ovningar, o.id) !== 'kondition' || o.enhet !== 'm') continue;
    if (!(o.mangd > 0) || !(post.tid_s > 0)) continue;
    ut.push({ seg: f.seg, varv: f.varv, rad: f.rad, m: o.mangd, tid_s: tiondel(post.tid_s) });
  }
  return ut;
}

/** Uppmätt tempo i s/km (D21) med en decimal; null utan löpning. 0 skickas aldrig. */
export function lopTempo(splittar) {
  const m = splittar.reduce((a, x) => a + x.m, 0), t = splittar.reduce((a, x) => a + x.tid_s, 0);
  if (!(m > 0) || !(t > 0)) return null;
  const v = tiondel(t / m * 1000);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** Segmentfältet (D23): typ, resultat och tid_s/varv+ovningar/summa, cap när en timecap slog till. */
export function segmentFalt(s) {
  return resultat(s).segment.map(r => {
    const ut = { typ: s.faser.find(f => f.seg === r.seg).segTyp, resultat: r.resultat };
    if (r.resultat === 'tid') ut.tid_s = tiondel(r.tid_s);
    if (r.resultat === 'varv') { ut.varv = r.varv; ut.ovningar = r.ovningar; }
    if (r.resultat === 'summa') ut.summa = r.summa;
    if (r.cap) ut.cap = true;
    return ut;
  });
}

/** Kuvertet "suffr-resultat" v1. klamt = klam(...); pass = {kalla, id, namn}. Fältordning som i formatet,
    sedan de okända fälten segment och pass (D23). */
export function byggKuvert({ s, ovningar, pass, klamt, korning_id, appversion }) {
  return {
    format: 'suffr-resultat',
    formatversion: 1,
    korning_id,
    appversion,
    start: new Date(klamt.startMs).toISOString(),
    slut: new Date(klamt.slutMs).toISOString(),
    total_tid_s: klamt.total,
    avslut: avslutFran(s),
    tempo_s_per_km: lopTempo(lopsplittar(s, ovningar)),
    paus_s: klamt.paus,
    segment: segmentFalt(s),
    pass: { kalla: pass.kalla, id: pass.id, namn: pass.namn },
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
