/* K6: resultatet av en körning som kuvert i formatet "suffr-resultat" v1. Ren modul: ingen DOM,
   ingen klocka – tider och id kommer in som argument. start/slut är samma ms-värden som klämningen
   använder, och kuvertets ISO-tider görs av exakt dessa (new Date(ms).toISOString()). */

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
