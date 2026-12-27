/* S4 (D64): Dagens pass från den externa tjänsten. Ren logik: konfigDb (synkkonfig), fetch och tiden
   injiceras; ingen DOM. Hämtningen använder samma anrop som Testa anslutning (D52): GET mot adressen för
   test, Bearer, ingen omdirigering, ingen cache, ingen kropp. Svaret valideras strikt; okända fält
   ignoreras och sparas aldrig; titeln är opålitlig text och escapas alltid. Adresser och token lämnar
   aldrig modulen (D48): resultatet är fasta lägen. */
import { konfigurerad } from './synkkonfig.js';
import { matchar } from './sok.js';

export const FORMAT = 'dagens-pass';
export const MAX_BYTE = 16384;
export const MAX_PASS = 20;
export const MAX_TITEL = 200;
export const MIN_MELLAN_MS = 15 * 60 * 1000;   // efter ett godkänt svar (pass eller tom)
export const FEL_MELLAN_MS = 30 * 1000;        // efter fel, ignorerat eller inaktuellt: nästa utlösare när nätet eller WG är tillbaka
export const SOK_FRAN = 10;                    // valistan får sökfält när den har fler pass än så
const PLAN = ['ok', 'gammal', 'saknas'];
const TID = /^([01]\d|2[0-3]):[0-5]\d$/;
const TIMEOUT_MS = 10000;

const tva = n => String(n).padStart(2, '0');
/** Telefonens lokala datum som ÅÅÅÅ-MM-DD. */
export const idagLokal = (d = new Date()) => `${d.getFullYear()}-${tva(d.getMonth() + 1)}-${tva(d.getDate())}`;

/** S7 (D67): en fästning gäller bara den dag den gjordes; utan datum (v19 och äldre) eller en annan dag = ej fäst. */
export const fastIdag = (fast, idag) => (fast?.datum === idag ? fast : null);

/** Millisekunder till nästa lokala midnatt (telefonens tid, även över sommartid). */
export function msTillMidnatt(nu = new Date()) {
  const midnatt = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() + 1);
  return midnatt.getTime() - nu.getTime();
}

/** HTML-escaping av opålitlig text (titlar från tjänsten, passnamn): & < > " ' blir entiteter. */
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const arObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/* JSON med källtexten för toppnivåns fält där motorn ger den, så att 1.0 kan skiljas från 1. */
function lasJson(text) {
  const kalla = new Map();
  const v = JSON.parse(text, function (nyckel, varde, ctx) {
    if (ctx && typeof ctx.source === 'string') { if (!kalla.has(this)) kalla.set(this, {}); kalla.get(this)[nyckel] = ctx.source; }
    return varde;
  });
  return { v, kalla: k => kalla.get(v)?.[k] };
}

function rad(p) {
  if (!arObj(p) || typeof p.titel !== 'string' || !Object.hasOwn(p, 'start')) return null;
  const titel = p.titel.trim();
  if (!titel || titel.length > MAX_TITEL) return null;
  if (p.start !== null && !(typeof p.start === 'string' && TID.test(p.start))) return null;
  return { titel, start: p.start };
}

/** Svarstexten → {datum, plan, pass: [{titel, start}]} sorterat på start (tidlösa sist), eller null. */
export function tolkaDagens(text, idag) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BYTE) return null;
  let j;
  try { j = lasJson(text); } catch { return null; }
  const o = j.v;
  if (!arObj(o) || o.format !== FORMAT) return null;
  if (o.formatversion !== 1 || (j.kalla('formatversion') !== undefined && j.kalla('formatversion') !== '1')) return null;
  if (o.datum !== idag || !PLAN.includes(o.plan)) return null;
  if (!Array.isArray(o.pass) || o.pass.length > MAX_PASS) return null;
  const pass = o.pass.map(rad);
  if (pass.includes(null)) return null;
  const ordnade = pass.map((p, i) => [p, i]).sort(([a, i], [b, j2]) =>
    (a.start === null) - (b.start === null) || (a.start ?? '').localeCompare(b.start ?? '') || i - j2).map(([p]) => p);
  return { datum: o.datum, plan: o.plan, pass: ordnade };
}

/** Hämtar och sparar Dagens pass. → {lage: 'pass'|'tom', svar} | {lage: 'fel'|'ignorerad'|'inaktuell'|'ej-konfig'}.
    Svaret sparas bara om konfigurationen är densamma som när hämtningen startade. */
export async function hamtaDagens({ konfigDb, fetch, idag }) {
  const k = await konfigDb.hamta();
  if (!konfigurerad(k) || !k.testadress) return { lage: 'ej-konfig' };
  const init = { method: 'GET', headers: { Authorization: `Bearer ${k.token}` }, redirect: 'error', cache: 'no-store' };
  const signal = globalThis.AbortSignal?.timeout?.(TIMEOUT_MS);
  if (signal) init.signal = signal;
  let svar;
  try {
    const r = await fetch(k.testadress, init);
    if (r.status === 204) svar = { datum: idag, plan: 'ok', pass: [] };
    else if (r.status === 200) svar = tolkaDagens(await r.text(), idag);
    else return { lage: 'fel' };
  } catch { return { lage: 'fel' }; }
  if (svar === null) return { lage: 'ignorerad' };
  if (!(await konfigDb.sparaDagens(svar, k.konfigId))) return { lage: 'inaktuell' };
  return { lage: svar.pass.length ? 'pass' : 'tom', svar };
}

/** Ska appen hämta nu? Vid start alltid; annars när dagen bytts sedan senaste försöket, eller efter
    MIN_MELLAN_MS efter ett godkänt svar (pass, tom) och FEL_MELLAN_MS efter fel, ignorerat eller inaktuellt. */
export function skaHamta({ forsok, nu, idag, start = false }) {
  if (start || !forsok) return true;
  const vanta = forsok.lage === 'pass' || forsok.lage === 'tom' ? MIN_MELLAN_MS : FEL_MELLAN_MS;
  return forsok.datum !== idag || nu - forsok.tid >= vanta;
}

const RAD = { gammal: 'Planen kan vara inaktuell', saknas: 'Ingen plan hittades', fel: 'Dagens pass kunde inte hämtas' };
/** S7b (D67): dagens svar är ok med tom lista (204 ger samma svar). */
export const RAD_TOM = 'Inget pass planerat i dag';

/** Vad Hem visar: rad (fast text eller tom) och kort (raderna, med det fästa passet under, D67) eller null = bara det fästa passet.
    forsok = läget för dagens senaste försök (fel och ignorerad syns bara utan sparat svar för i dag). */
export function hemVy({ svar, idag, forsok = null }) {
  if (svar?.datum !== idag) return { rad: forsok === 'fel' || forsok === 'ignorerad' ? RAD.fel : '', kort: null };
  if (svar.plan === 'saknas') return { rad: RAD.saknas, kort: null };
  const vy = { rad: svar.plan === 'gammal' ? RAD.gammal : '', kort: svar.pass.length ? svar.pass : null };
  if (svar.plan === 'ok' && !vy.kort) vy.rad = RAD_TOM;
  return vy;
}

const tidOch = r => (r.start ? `${r.start} · ` : '');

/** Korten för Dagens pass. kopplingar[i] = {lage: 'kopplad', kalla, id, namn} eller annat läge (okopplat). */
export function dagensHtml(rader, kopplingar) {
  return rader.map((r, i) => {
    const k = kopplingar[i];
    if (k?.lage === 'kopplad')
      return `<button class="kort" data-k="${esc(`${k.kalla}:${k.id}`)}"><b>${esc(tidOch(r) + r.titel)}</b><small>${esc(k.namn ?? '')}</small></button>`
        + `<button class="pill ghost" data-byt="${i}">Byt</button>`;
    return `<p class="sub"><b>${esc(tidOch(r) + r.titel)}</b> <button class="pill ghost" data-valj="${i}">Välj pass</button></p>`;
  }).join('');
}

/** S7c (D68): sökrutan i en ram med knappen som tömmer den (dold tills rutan har text). */
const sokram = (ruta, id) => (ruta ? `<div class="sokram">${ruta}<button class="sokrensa" id="${id}" type="button" aria-label="Rensa sökningen" hidden>×</button></div>` : '');

/** Valistan för en titel: rubrik, sökfält (fler än SOK_FRAN pass), Avbryt och en knapp per pass. */
export function valHtml(titel, lista) {
  return `<p class="sub">Välj pass för ${esc(titel)}</p>`
    + sokram(lista.length > SOK_FRAN ? '<input id="dagensSok" class="sok" type="search" placeholder="Sök pass" autocomplete="off">' : '', 'dagensSokRensa')
    + '<button class="pill ghost" id="dagensAvbryt">Avbryt</button>'
    + lista.map(k => `<button class="pill ghost" data-valt="${esc(`${k.kalla}:${k.pass.id}`)}">${esc(k.pass.namn)}</button>`).join('');
}

/** Vilka knappar i valistan som syns för sökfrågan (samma sökning som passlistan, D4). */
export const synligaVal = (lista, fraga, ovningar = []) => lista.map(k => matchar(k.pass, fraga, ovningar));
