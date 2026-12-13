/* K6R tillägg 1: första öppningen av SUFFR får inte göra appen icke-tom (D35). app.js startas i en
   fejkad DOM och diagnos.js i samma tomma fake-miljö; alla flikar öppnas (Mer sist). Därefter ska
   tomOrsak fortfarande ge null och localStorage bara ha lästs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { tomOrsak } from '../js/aterstall.js';
import { starta as startaDiagnos } from '../js/diagnos.js';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { fejkLs } from './hjalp/k6r.js';

const fil = u => readFileSync(new URL(`../${u}`, import.meta.url), 'utf8');
const hamta = async u => ({ ok: true, status: 200, json: async () => JSON.parse(fil(u)), text: async () => fil(u) });
const vanta = ms => new Promise(r => setTimeout(r, ms));

function element(id, extra = {}) {
  return {
    id, innerHTML: '', textContent: '', value: '', disabled: false, hidden: false, onclick: null, onchange: null,
    style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    addEventListener() {}, removeEventListener() {}, click() {}, querySelector: () => null, querySelectorAll: () => [],
    ...extra,
  };
}

/** Fejkad DOM för app.js (querySelector) och diagnos.js (getElementById). */
function dom() {
  const el = new Map();
  const hamtaEl = id => { if (!el.has(id)) el.set(id, element(id)); return el.get(id); };
  const flikar = ['hem', 'pass', 'logg', 'mer'].map(f => element(`flik-${f}`, { dataset: { flik: f } }));
  return {
    el, flikar,
    document: {
      hidden: false,
      querySelector: s => hamtaEl(s.startsWith('#') ? s.slice(1) : s),
      querySelectorAll: s => (s === '#flikar button' ? flikar : []),
      getElementById: id => hamtaEl(id),
      addEventListener() {},
      createElement: t => element(t),
      body: element('body', { appendChild() {} }),
    },
  };
}

test('första öppningen: start, alla flikar och Mer skriver ingenting – appen är fortfarande tom', async () => {
  const idb = new IDBFactory();
  const ls = fejkLs(null);
  const d = dom();
  const navigator = { storage: { persisted: async () => false, persist: async () => true } };
  Object.assign(globalThis, { document: d.document, indexedDB: idb, fetch: hamta });
  Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true, writable: true });

  await import('../js/app.js');
  for (let i = 0; i < 300 && !d.el.get('forslag')?.innerHTML; i++) await vanta(10);
  assert.ok(d.el.get('forslag')?.innerHTML.includes('kort'), 'app.js startade och ritade förslagen');

  await startaDiagnos({
    document: d.document, fetch: hamta, indexedDB: idb, localStorage: ls, navigator,
    dela: async () => true, confirm: () => true, alert: () => {},
  });
  assert.match(d.el.get('diag').textContent, /Egna pass: 0/);

  for (const b of d.flikar) { b.onclick(); await vanta(30); }   // Hem, Pass, Logg och sist Mer
  await vanta(50);

  const lagring = await oppnaH3(idb), logglagring = await oppnaLogg(idb);
  assert.equal(await tomOrsak({ lasKalla: () => ls.getItem('hiitrun2'), lagring, logglagring }), null);
  assert.deepStrictEqual(await lagring.dumpa(), { pass: [], meta: [] });
  assert.deepStrictEqual(await logglagring.dumpa(), { logg: [], tempo: [] });
  assert.deepStrictEqual(ls.anrop.filter(([f]) => f !== 'getItem'), [], 'localStorage bara läst');
});
