/* S9a (D72, D9): passets klocka. Ren modul: källorna (performance.now och Date.now) injiceras.
   performance.now står still när telefonen är låst (mätt i Pers iPhone 2026-12-27: 125 s verklig tid,
   37 s performance). Per avläsning ökar tiden med performance-skillnaden; är Date-skillnaden större med
   mer än troskelMs har telefonen sovit, och då räknas Date-skillnaden. Klockan går aldrig bakåt: flyttas
   väggklockan bakåt räknas performance-skillnaden. */

export const TROSKEL_MS = 2000;

/** → {las()}: passets tid i sekunder sedan klockan skapades (startS vid första avläsningen). S11 (D81): startS är
    klockans sparade värde när ett pass fortsätter efter att appen stängts; annars 0. */
export function skapaKlocka({ perf = () => performance.now(), datum = () => Date.now(), troskelMs = TROSKEL_MS, startS = 0 } = {}) {
  let p = perf(), d = datum(), ms = startS * 1000;
  return {
    las() {
      const p2 = perf(), d2 = datum();
      const dp = p2 - p, dd = d2 - d;
      p = p2; d = d2;
      ms += dd > dp + troskelMs ? dd : Math.max(dp, 0);
      return ms / 1000;
    },
  };
}
