/* K8 commit 5: fejkad DOM och nät för app.js (som i aterstall-start.test.js) plus en fetch som loggar
   varje anrop. Repots filer läses från disk; allt annat svarar enligt svar(url, init) och går aldrig
   ut på nätet. Alla väntan är begränsade (vantaTills). */
import { readFileSync } from 'node:fs';

const fil = u => readFileSync(new URL(`../../${u}`, import.meta.url), 'utf8');
export const vanta = ms => new Promise(r => setTimeout(r, ms));

/** Väntar tills villkor() är sant, högst maxMs. → villkor() efteråt. */
export async function vantaTills(villkor, maxMs = 5000) {
  const t0 = Date.now();
  while (!villkor() && Date.now() - t0 < maxMs) await vanta(10);
  return villkor();
}

function element(id, extra = {}) {
  return {
    id, innerHTML: '', textContent: '', value: '', disabled: false, hidden: false, onclick: null, onchange: null,
    style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    addEventListener() {}, removeEventListener() {}, click() {}, querySelector: () => null, querySelectorAll: () => [],
    ...extra,
  };
}

export function dom() {
  const el = new Map();
  const hamtaEl = id => { if (!el.has(id)) el.set(id, element(id)); return el.get(id); };
  const flikar = ['hem', 'pass', 'logg', 'mer'].map(f => element(`flik-${f}`, { dataset: { flik: f } }));
  const lyssnare = [];
  return {
    el, flikar, lyssnare,
    document: {
      hidden: false,
      querySelector: s => hamtaEl(s.startsWith('#') ? s.slice(1) : s),
      querySelectorAll: s => (s === '#flikar button' ? flikar : []),
      getElementById: id => hamtaEl(id),
      addEventListener: (typ, f) => lyssnare.push([typ, f]),
      createElement: t => element(t),
      body: element('body', { appendChild() {} }),
    },
  };
}

/** fetch som loggar. Relativa adresser (repots filer) läses från disk; övriga får svar(url, init). */
export function spionFetch(svar = () => ({ status: 201 })) {
  const anrop = [];
  const f = async (url, init) => {
    anrop.push({ url: String(url), init });
    if (!/^[a-z]+:/i.test(String(url))) {
      const u = String(url).replace(/^\.\//, '');
      return { ok: true, status: 200, json: async () => JSON.parse(fil(u)), text: async () => fil(u) };
    }
    const s = svar(String(url), init);
    if (s === 'natfel') throw new TypeError('Failed to fetch');
    return s;
  };
  f.anrop = anrop;
  f.ut = () => anrop.filter(a => /^[a-z]+:/i.test(a.url));
  return f;
}
