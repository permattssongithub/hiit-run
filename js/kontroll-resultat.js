/* K6: SUFFR:s egen kontroll av ett kuvert i formatet "suffr-resultat" v1, före sparande (D28).
   Speglar mottagarens 13 regler i samma ordning; första träff avgör. Ren modul: ingen DOM.
   Skärpt mot mottagaren: tempo_s_per_km måste finnas (null utan löpning) och paus_s är
   obligatoriskt heltal (D26: g1 räknar total_tid_s + paus_s).
   Regel 1 och 7 bygger på Pythons tolkning; spegeln täcker det SUFFR själv kan producera
   (JSON.stringify, toISOString) och en strikt delmängd av ISO 8601 med offset. */

export const FORMAT = 'suffr-resultat';
export const DJUP_MAX = 900;           // approximation av Pythons RecursionError (gräns ~1000)
const PAUS_MAX = 2147483647;
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const APPVERSION = /^[\x21-\x7E]{1,64}$/;
const AVSLUT = ['klar', 'avbruten', 'cap'];
const ISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?(Z|([+-])(\d{2}):(\d{2}))$/;

const arObjekt = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/* Djup och ändlighet: 1e400 blir Infinity i JS och inf i Python – båda avvisas. */
function granska(v, djup) {
  if (djup > DJUP_MAX) return false;
  if (typeof v === 'number') return Number.isFinite(v);
  if (v !== null && typeof v === 'object') return Object.values(v).every(x => granska(x, djup + 1));
  return true;
}

/* Tolkar med källtext per nyckel (där motorn stöder det), så att 1.0 och 2.58e3 kan skiljas från 1 och 2580. */
function tolka(text) {
  const kalla = new Map();
  const objekt = JSON.parse(text, function (nyckel, varde, ctx) {
    if (ctx && typeof ctx.source === 'string') {
      if (!kalla.has(this)) kalla.set(this, {});
      kalla.get(this)[nyckel] = ctx.source;
    }
    return varde;
  });
  return { objekt, kallaFor: k => kalla.get(objekt)?.[k] };
}

/* Heltal enligt Python: typen int, alltså JSON-talet utan decimaler och exponent. */
function heltal(v, kallText) {
  if (typeof v !== 'number' || !Number.isInteger(v)) return false;
  return kallText === undefined || /^-?\d+$/.test(kallText);
}

const DAGAR = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const skottar = a => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;

/** ISO-tid med offset → mikrosekunder sedan epok, eller null. Strikt delmängd av datetime.fromisoformat. */
export function isoMikro(v) {
  if (typeof v !== 'string' || v.length > 64) return null;
  const m = ISO.exec(v);
  if (!m) return null;
  const [ar, man, dag, tim, min] = [1, 2, 3, 4, 5].map(i => Number(m[i]));
  const sek = Number(m[6] ?? 0), frak = Number((m[7] ?? '').padEnd(6, '0') || 0);
  if (ar < 100 || man < 1 || man > 12 || dag < 1 || dag > DAGAR[man - 1] || (man === 2 && dag === 29 && !skottar(ar))) return null;
  if (tim > 23 || min > 59 || sek > 59) return null;
  let offMin = 0;
  if (m[8] !== 'Z') {
    const oh = Number(m[10]), om = Number(m[11]);
    if (oh > 23 || om > 59) return null;
    offMin = (m[9] === '-' ? -1 : 1) * (oh * 60 + om);
  }
  // år < 100 avvisas: Date.UTC tolkar 0–99 som 1900-tal, och SUFFR producerar aldrig sådana
  return (Date.UTC(ar, man - 1, dag, tim, min, sek) - offMin * 60000) * 1000 + frak;
}

/** Kontrollerar kuvertsträngen. → null (godkänt) eller felkoden för första regeln som fäller. */
export function kontrolleraResultat(text) {
  // 1 json
  if (typeof text !== 'string' || !text.isWellFormed()) return 'json';
  let t;
  try { t = tolka(text); } catch { return 'json'; }
  if (!granska(t.objekt, 0)) return 'json';
  const k = t.objekt;
  // 2 kuvert
  if (!arObjekt(k)) return 'kuvert';
  // 3–6
  if (k.format !== FORMAT) return 'falt:format';
  if (k.formatversion !== 1 || !heltal(k.formatversion, t.kallaFor('formatversion'))) return 'falt:formatversion';
  if (typeof k.korning_id !== 'string' || !UUID4.test(k.korning_id)) return 'falt:korning_id';
  if (typeof k.appversion !== 'string' || !APPVERSION.test(k.appversion)) return 'falt:appversion';
  // 7–8
  const start = isoMikro(k.start);
  if (start === null) return 'falt:start';
  const slut = isoMikro(k.slut);
  if (slut === null || slut < start) return 'falt:slut';
  // 9–10
  if (!heltal(k.total_tid_s, t.kallaFor('total_tid_s')) || k.total_tid_s < 0) return 'falt:total_tid_s';
  if (!AVSLUT.includes(k.avslut)) return 'falt:avslut';
  // 11 (SUFFR: fältet måste finnas)
  if (!('tempo_s_per_km' in k)) return 'falt:tempo_s_per_km';
  const tempo = k.tempo_s_per_km;
  if (tempo !== null && (typeof tempo !== 'number' || !Number.isFinite(tempo) || tempo < 0 || Math.round(tempo * 10) / 10 !== tempo)) return 'falt:tempo_s_per_km';
  // 12 (från K6 obligatoriskt)
  if (!heltal(k.paus_s, t.kallaFor('paus_s')) || k.paus_s < 0 || k.paus_s > PAUS_MAX) return 'falt:paus_s';
  // 13 g1: total + paus ≤ slut − start i verkliga sekunder (D26)
  if ((k.total_tid_s + k.paus_s) * 1e6 > slut - start) return 'g1';
  return null;
}
