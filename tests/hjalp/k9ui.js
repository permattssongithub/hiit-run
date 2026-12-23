/* K9: fejkad DOM för app.js och diagnos.js med register för selektorer (kort, tempofält, skärmar),
   dispatchEvent, falsk klocka (Date och performance.now) och en fetch som bara läser repots filer.
   Inget går ut på nätet; alla väntan är begränsade (vantaTills). */
import { readFileSync } from 'node:fs';

const fil = u => readFileSync(new URL(`../../${u}`, import.meta.url), 'utf8');
export const vanta = ms => new Promise(r => setTimeout(r, ms));
/* Riktig tid även när klocka() har bytt ut Date och performance (annars blir väntan obegränsad). */
const riktigMs = () => Number(process.hrtime.bigint() / 1000000n);
export async function vantaTills(villkor, maxMs = 5000) {
  const t0 = riktigMs();
  while (!(await villkor()) && riktigMs() - t0 < maxMs) await vanta(10);
  return villkor();
}

export function element(id, extra = {}) {
  const klasser = new Set();
  const lyss = [];
  return {
    id, innerHTML: '', textContent: '', value: '', disabled: false, hidden: false, onclick: null, onchange: null, oninput: null,
    style: {}, dataset: {}, placeholder: '',
    classList: { toggle(c, pa) { if (pa ?? !klasser.has(c)) klasser.add(c); else klasser.delete(c); }, add: c => klasser.add(c), remove: c => klasser.delete(c), contains: c => klasser.has(c) },
    addEventListener: (t, f) => lyss.push([t, f]), removeEventListener() {}, click() {}, querySelector: () => null, querySelectorAll: () => [], lyss,
    ...extra,
  };
}

/** dom(): document med register. reg(selektor, element eller lista) styr querySelector/querySelectorAll. */
export function dom() {
  const el = new Map(), reg = new Map(), lyssnare = [];
  const hamtaEl = id => { if (!el.has(id)) el.set(id, element(id)); return el.get(id); };
  const flikar = ['hem', 'pass', 'logg', 'mer'].map(f => element(`flik-${f}`, { dataset: { flik: f } }));
  const skarmar = ['skal', 'detalj', 'redigera', 'run', 'done'].map(s => element(s));
  reg.set('#flikar button', flikar);
  reg.set('.screen', skarmar);
  const document = {
    hidden: false,
    querySelector: s => (reg.has(s) ? [].concat(reg.get(s))[0] ?? null : s.startsWith('#') ? hamtaEl(s.slice(1)) : null),
    querySelectorAll: s => [].concat(reg.get(s) ?? []),
    getElementById: id => hamtaEl(id),
    addEventListener: (typ, f) => lyssnare.push([typ, f]),
    removeEventListener() {},
    dispatchEvent: ev => { for (const [typ, f] of [...lyssnare]) if (typ === ev.type) f(ev); return true; },
    createElement: t => element(t),
    body: element('body', { appendChild() {} }),
  };
  return { el, reg, lyssnare, flikar, document, $: id => hamtaEl(id), skarm: () => skarmar.find(s => s.classList.contains('on'))?.id ?? null };
}

/** Falsk klocka: Date (utan argument) och performance.now följer T; fram(s) flyttar T. */
export function klocka(startMs = Date.UTC(2026, 11, 23, 6, 0)) {
  const Riktig = globalThis.Date;
  let T = startMs;
  class FalskDate extends Riktig {
    constructor(...a) { super(...(a.length ? a : [T])); }
    static now() { return T; }
  }
  globalThis.Date = FalskDate;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => T - startMs + 1000 }, configurable: true, writable: true });
  return { fram: s => { T += s * 1000; }, nu: () => T, riktigNu: () => Riktig.now() };
}

/** fetch som bara svarar på repots filer (relativa adresser); allt annat räknas och avvisas. */
export function repoFetch() {
  const ut = [];
  const f = async url => {
    if (/^[a-z]+:/i.test(String(url))) { ut.push(String(url)); throw new TypeError('inget nät i testerna'); }
    const u = String(url).replace(/^\.\//, '');
    return { ok: true, status: 200, json: async () => JSON.parse(fil(u)), text: async () => fil(u) };
  };
  f.ut = ut;
  return f;
}

/** Gemensam miljö för app.js: globala objekt, falsk klocka, confirm/alert som loggas. */
export function miljo({ idb, d, fetch, svarConfirm = () => true }) {
  const fragor = [], rutor = [];
  const navigator = { storage: { persisted: async () => false, persist: async () => true } };
  Object.assign(globalThis, {
    document: d.document, indexedDB: idb, fetch, window: {}, CSS: { escape: s => String(s) },
    alert: t => rutor.push(t), confirm: t => { fragor.push(t); return svarConfirm(t); },
  });
  Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true, writable: true });
  return { fragor, rutor, navigator };
}
