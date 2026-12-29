/* S11 (D81): det pågående passet, så att det går att fortsätta när iOS har stängt appen. Ren modul: posten byggs
   ur körningen, och fortsättningen och avslutet räknas ur posten – utan passlistan. Lagringen (en egen post i
   suffr-utkast) ligger i utkastlagring.js och vyn i app.js.
   Posten: {id, pass: {kalla, id, namn}, passdata (hela passet, även slumpat eller senare redigerat), s, startMs,
   paus, slumpade?, klockaS (passets klocka vid sparandet), sparadMs (väggtiden för sparandet), appversion (den
   passet startades med)}.
   Fortsätt: klockan fortsätter från klockaS; tiden från sparandet till trycket läggs i pausen (D81 "2a"). Var passet
   pausat startar trycket ändå klockan: pausen före stängningen stängs vid klockaS och den stängda tiden räknas
   för sig. Avsluta och passet som är äldre än 3 timmar (D81 "3a"): avslutas vid klockaS och sparadMs, inte nu. */
import { hantera } from './faser.js';
import { pausRakna } from './resultat.js';
import { namnPa, komma } from './visning.js';

export const GRANS_MS = 3 * 60 * 60 * 1000;   // D81 "3a": det går att fortsätta i 3 timmar
export const SKRIV_MS = 15000;                // högst var 15:e sekund mellan knapptryck och fasbyten

const arObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const arTal = v => typeof v === 'number' && Number.isFinite(v);

/** Körningen (app.js) → posten. klockaS är klockans värde nu; aldrig före motorns senaste tid. */
export function pagaendePost(kor, { klockaS, sparadMs }) {
  return {
    id: kor.id,
    pass: kor.pass,
    passdata: kor.ctx.pass,
    s: kor.s,
    startMs: kor.startMs,
    paus: kor.paus,
    ...(kor.slumpade ? { slumpade: kor.slumpade } : {}),
    klockaS: Math.max(klockaS, kor.s.senast),
    sparadMs,
    appversion: kor.appversion,
  };
}

/** Allt som fortsättningen och avslutet behöver (utan versionsfältet, som lagringen kontrollerar). */
export const lasbarPagaende = p => arObj(p) && typeof p.id === 'string' && p.id !== '' && arObj(p.pass) && arObj(p.passdata)
  && arObj(p.s) && Array.isArray(p.s.faser) && arTal(p.startMs) && arObj(p.paus) && arTal(p.paus.pausMs)
  && arTal(p.klockaS) && arTal(p.sparadMs) && typeof p.appversion === 'string';

/** Tiden sedan sparandet i ms; går väggklockan bakåt är den 0. */
export const alder = (post, nuMs) => Math.max(0, nuMs - post.sparadMs);

const korDelar = (post, s, paus) => ({
  id: post.id, s, pass: post.pass, startMs: post.startMs, paus, appversion: post.appversion,
  ...(post.slumpade ? { slumpade: post.slumpade } : {}),
});

/** Fortsätt vid väggtiden nuMs → {kor (utan klocka, ctx och timer), klockaS}. Klockan ska starta på klockaS. */
export function fortsattKor(post, { nuMs }) {
  const t = post.klockaS;
  let s = post.s, paus = post.paus;
  if (s.pausad) {
    s = hantera(s, { typ: 'fortsatt', t });
    paus = pausRakna(paus, post.s, s, t * 1000);
  }
  paus = { ...paus, pausMs: paus.pausMs + alder(post, nuMs) };
  return { kor: korDelar(post, s, paus), klockaS: t };
}

/** Avslutet vid sparandet → {kor, slutMs, tMs} för utkastVidSlut (logg.js). */
export function avslutaVidSparad(post) {
  const t = post.klockaS;
  const s = hantera(post.s, { typ: 'avsluta', t });
  return { kor: korDelar(post, s, pausRakna(post.paus, post.s, s, t * 1000)), slutMs: post.sparadMs, tMs: t * 1000 };
}

/* Var passet är: fasen nu, eller nästa fas som inte är vila under vilan och bytet. */
const arVila = f => f.typ === 'vila' || (f.typ !== 'amrap' && f.ovningar[0]?.id === 'vila');
function plats(post, ovningar) {
  const s = post.s, f = s.faser.slice(s.idx).find(x => !arVila(x));
  if (!f) return null;
  if (f.typ === 'amrap') return arTal(f.dur_s) ? `${komma(f.dur_s / 60)} min AMRAP` : 'AMRAP';
  const namn = namnPa({ pass: post.passdata, ovningar }, f.ovningar[0]);
  return f.varvAv > 1 ? `${namn}, varv ${f.varv + 1} av ${f.varvAv}` : namn;
}

/** Frågan vid start: "Vår27 A pågår – Bänkpress, varv 3 av 4". */
export function pagaendeText(post, ovningar) {
  const p = plats(post, ovningar);
  return p ? `${post.pass.namn} pågår – ${p}` : `${post.pass.namn} pågår`;
}

/** Ska posten skrivas efter övergången fore → efter? Vid knapptryck, fasbyte och när SKRIV_MS gått; aldrig efter slutet. */
export function skaSkrivas(fore, efter, { tryck = false, nuMs, senastMs }) {
  if (efter.klart) return false;
  return tryck || fore.idx !== efter.idx || nuMs - senastMs >= SKRIV_MS;
}
