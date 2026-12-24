/* js/diagnos.js: diagnosraden och exportknappen med fejkad DOM, fejkad fetch och
   fake-indexeddb. Fel här får aldrig kasta. Migreringsknappen togs bort i K9 9 (D60). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { starta } from '../js/diagnos.js';
import { ddStations } from '../js/v2/logik.js';

const KALLA = JSON.stringify({ mode: 'hiit', cfg: { warm: 5, laps: 2, amrap: 4, dist: 800 }, blocks: [[{ reps: 10, name: 'Burpees' }]], scfg: { warm: 5, journey: 'Löpning', dist: 400, div: 'm' }, stations: ddStations('m') });
const ANTAL = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass.length;   // S5: antalet räknas ur filen
const fil = u => readFileSync(new URL(`../${u}`, import.meta.url), 'utf8');

function miljo({ kalla = KALLA, idb = new IDBFactory(), persist = true, dela = async () => true, bekrafta = true, utanDiag = false, lsKastar = false } = {}) {
  const el = Object.fromEntries(['diag', 'k3Export', 'k3Migrera'].map(id => [id, { id, textContent: '', disabled: false, onclick: null, style: {} }]));
  if (utanDiag) delete el.diag;
  const skriv = [], delat = [], meddelanden = [];
  const data = new Map(kalla === null ? [] : [['hiitrun2', kalla]]);
  const localStorage = {
    getItem: k => { if (lsKastar) throw new Error('SecurityError'); return data.get(k) ?? null; },
    setItem: k => skriv.push(['setItem', k]), removeItem: k => skriv.push(['removeItem', k]), clear: () => skriv.push(['clear']),
  };
  return {
    el, skriv, delat, meddelanden, data,
    env: {
      document: { getElementById: id => el[id] ?? null },
      fetch: async u => ({ ok: true, status: 200, json: async () => JSON.parse(fil(u)) }),
      indexedDB: idb,
      localStorage,
      navigator: { storage: { persisted: async () => false, persist: async () => persist } },
      dela: async f => { delat.push(f); return dela(f); },
      confirm: () => bekrafta,
      alert: m => meddelanden.push(m),
    },
  };
}

test('startläge: biblioteket, egna pass 0, lagring beständig', async () => {
  const m = miljo();
  await starta(m.env);
  assert.equal(m.el.diag.textContent, `Bibliotek: ${ANTAL} pass · 0 fel · Egna pass: 0 · Lagring: beständig`);
  assert.equal(m.el.k3Export.disabled, false);
});

test('export → hiitrun2_raw i filen; hiitrun2 orörd och inget skrivs', async () => {
  const m = miljo({ persist: false });
  await starta(m.env);
  await m.el.k3Export.onclick();
  assert.equal(m.delat.length, 1);
  assert.equal(JSON.parse(m.delat[0].text).hiitrun2_raw, KALLA);
  assert.equal(m.el.diag.textContent, `Bibliotek: ${ANTAL} pass · 0 fel · Egna pass: 0 · Lagring: ej beständig`);
  assert.deepStrictEqual(m.skriv, []);
  assert.equal(m.data.get('hiitrun2'), KALLA);
});

test('utan IndexedDB: raden säger det, exporten fungerar ändå, inget kastar', async () => {
  const m = miljo({ idb: null });
  await starta(m.env);
  assert.equal(m.el.diag.textContent, `Bibliotek: ${ANTAL} pass · 0 fel · Egna pass: kunde inte läsas · Lagring: beständig`);
  await m.el.k3Export.onclick();
  assert.equal(JSON.parse(m.delat[0].text).hiitrun2_raw, KALLA);
  assert.equal(JSON.parse(m.delat[0].text).indexeddb, null);
});

test('IndexedDB som kastar vid öppning ger samma utfall', async () => {
  const m = miljo({ idb: { open: () => { throw new Error('InvalidStateError'); } } });
  await starta(m.env);
  assert.match(m.el.diag.textContent, /Egna pass: kunde inte läsas/);
});

test('ingen hiitrun2 och blockerad localStorage: raden visar Egna pass utan migreringsstatus', async () => {
  for (const o of [{ kalla: null }, { lsKastar: true }]) {
    const m = miljo(o);
    await starta(m.env);
    assert.match(m.el.diag.textContent, /Egna pass: 0 · Lagring/, JSON.stringify(o));
  }
});

test('utan diagnosrad gör starta ingenting och kastar inte', async () => {
  const m = miljo({ utanDiag: true });
  await starta(m.env);
  assert.equal(m.el.k3Export.onclick, null);
});
