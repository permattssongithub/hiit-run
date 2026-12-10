/* js/diagnos.js: diagnosraden, exportknappen och migreringsknappen med fejkad DOM,
   fejkad fetch och fake-indexeddb. Fel här får aldrig kasta (v2 ska vara opåverkad). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { starta } from '../js/diagnos.js';
import { ddStations } from '../js/v2/logik.js';

const KALLA = JSON.stringify({ mode: 'hiit', cfg: { warm: 5, laps: 2, amrap: 4, dist: 800 }, blocks: [[{ reps: 10, name: 'Burpees' }]], scfg: { warm: 5, journey: 'Löpning', dist: 400, div: 'm' }, stations: ddStations('m') });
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

test('startläge: biblioteket, egna pass 0, migrering väntar, lagring beständig; Migrera inaktiv', async () => {
  const m = miljo();
  await starta(m.env);
  assert.equal(m.el.diag.textContent, 'Bibliotek: 22 pass · 0 fel · Egna pass: 0 · Migrering väntar · Lagring: beständig');
  assert.equal(m.el.k3Export.disabled, false);
  assert.equal(m.el.k3Migrera.disabled, true);
});

test('export → Migrera blir aktiv → migrering → 2 pass, Migrerat; hiitrun2 orörd', async () => {
  const m = miljo({ persist: false });
  await starta(m.env);
  await m.el.k3Export.onclick();
  assert.equal(m.delat.length, 1);
  assert.equal(JSON.parse(m.delat[0].text).hiitrun2_raw, KALLA);
  assert.equal(m.el.k3Migrera.disabled, false);
  await m.el.k3Migrera.onclick();
  assert.equal(m.el.diag.textContent, 'Bibliotek: 22 pass · 0 fel · Egna pass: 2 · Migrerat · Lagring: ej beständig');
  assert.equal(m.el.k3Migrera.disabled, true);
  assert.deepStrictEqual(m.skriv, []);
  assert.equal(m.data.get('hiitrun2'), KALLA);
});

test('avbruten export: Migrera förblir inaktiv', async () => {
  const m = miljo({ dela: async () => false });
  await starta(m.env);
  await m.el.k3Export.onclick();
  assert.equal(m.el.k3Migrera.disabled, true);
});

test('Migrera med Avbryt i bekräftelsen skriver inget', async () => {
  const m = miljo({ bekrafta: false });
  await starta(m.env);
  await m.el.k3Export.onclick();
  await m.el.k3Migrera.onclick();
  assert.match(m.el.diag.textContent, /Egna pass: 0 · Migrering väntar/);
  assert.equal(m.el.k3Migrera.disabled, false);
});

test('utan IndexedDB: raden säger det, exporten fungerar ändå, Migrera inaktiv, inget kastar', async () => {
  const m = miljo({ idb: null });
  await starta(m.env);
  assert.equal(m.el.diag.textContent, 'Bibliotek: 22 pass · 0 fel · Egna pass: kunde inte läsas · Lagring: beständig');
  await m.el.k3Export.onclick();
  assert.equal(JSON.parse(m.delat[0].text).hiitrun2_raw, KALLA);
  assert.equal(JSON.parse(m.delat[0].text).indexeddb, null);
  assert.equal(m.el.k3Migrera.disabled, true);
});

test('IndexedDB som kastar vid öppning ger samma utfall', async () => {
  const m = miljo({ idb: { open: () => { throw new Error('InvalidStateError'); } } });
  await starta(m.env);
  assert.match(m.el.diag.textContent, /Egna pass: kunde inte läsas/);
});

test('ingen hiitrun2 och blockerad localStorage: "Ingen v2-data"', async () => {
  for (const o of [{ kalla: null }, { lsKastar: true }]) {
    const m = miljo(o);
    await starta(m.env);
    assert.match(m.el.diag.textContent, /Egna pass: 0 · Ingen v2-data/, JSON.stringify(o));
    assert.equal(m.el.k3Migrera.disabled, true);
  }
});

test('utan diagnosrad gör starta ingenting och kastar inte', async () => {
  const m = miljo({ utanDiag: true });
  await starta(m.env);
  assert.equal(m.el.k3Export.onclick, null);
});

test('fel i migreringen visas på raden och i ett meddelande, kastar inte', async () => {
  const m = miljo();
  await starta(m.env);
  await m.el.k3Export.onclick();
  m.env.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await m.el.k3Migrera.onclick();
  assert.match(m.meddelanden.at(-1), /Migreringen misslyckades/);
  assert.match(m.el.diag.textContent, /Egna pass: 0 · Migrering väntar/);
});
