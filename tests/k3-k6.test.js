/* K6 (D20): exporten tar med logg och tempo från suffr-logg som nya toppfält; befintlig import
   (verktyg/provmigrera.mjs) tål och ignorerar dem; exporten fungerar även om suffr-logg inte
   går att öppna (Klassisk vy). Syntetiska data. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { byggExport } from '../js/k3.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { oppna as oppnaHiitrun3 } from '../js/lagring.js';
import { starta } from '../js/diagnos.js';
import { provmigrera } from '../verktyg/provmigrera.mjs';
import { ddStations } from '../js/v2/logik.js';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const RAW = JSON.stringify({ mode: 'hiit', cfg: { warm: 5, laps: 2, amrap: 4, dist: 800 }, blocks: [[{ reps: 10, name: 'Burpees' }]], scfg: { warm: 5, journey: 'Löpning', dist: 400, div: 'm' }, stations: ddStations('m') });
const TID = new Date(Date.UTC(2027, 4, 2, 5, 0));
const POST = { korning_id: '0b5c6d7e-8f90-4a1b-9c2d-000000000001', start: '2027-05-02T04:30:00.000Z', strang: '{"x":1}', sandning: { lage: 'vantar' } };

async function lagren() {
  const idb = new IDBFactory();
  const logg = await oppnaLogg(idb);
  await logg.sparaKorning(POST);
  await logg.sparaTempo('bib:p', { lopning: 300 });
  await logg.sparaEnhet('kmh');
  return { idb, logg, lagring: await oppnaHiitrun3(idb) };
}
const objekt = async o => JSON.parse((await byggExport({ lasKalla: () => RAW, tid: TID, ...o })).fil.text);

test('med logglagring: toppfälten logg och tempo efter indexeddb', async () => {
  const { logg, lagring } = await lagren();
  const o = await objekt({ lagring, logglagring: logg });
  assert.deepStrictEqual(Object.keys(o), ['format', 'version', 'skapad', 'hiitrun2_raw', 'hiitrun2_sha256', 'indexeddb', 'logg', 'tempo']);
  assert.deepStrictEqual(o.logg, [POST]);
  assert.deepStrictEqual(o.tempo, [{ nyckel: 'bib:p', tempo: { lopning: 300 } }, { nyckel: 'global:enhet', enhet: 'kmh' }]);
});

test('suffr-logg saknas eller kan inte läsas: logg och tempo blir null, inget kast', async () => {
  const { lagring } = await lagren();
  for (const logglagring of [null, { dumpa: async () => { throw new Error('läsfel'); } }]) {
    const o = await objekt({ lagring, logglagring });
    assert.equal(o.logg, null);
    assert.equal(o.tempo, null);
    assert.equal(o.hiitrun2_raw, RAW);
  }
});

test('utan logglagring är exporten som före K6, och indexeddb är detsamma med och utan', async () => {
  const { logg, lagring } = await lagren();
  const utan = await objekt({ lagring });
  const med = await objekt({ lagring, logglagring: logg });
  assert.deepStrictEqual(Object.keys(utan), ['format', 'version', 'skapad', 'hiitrun2_raw', 'hiitrun2_sha256', 'indexeddb']);
  assert.deepStrictEqual(med.indexeddb, utan.indexeddb);
  const { logg: _l, tempo: _t, ...rest } = med;
  assert.deepStrictEqual(rest, utan);
});

test('befintlig import (provmigrera) tål och ignorerar logg och tempo', async () => {
  const ctx = { schema: JSON.parse(las('pass/schema.json')), ovningar: JSON.parse(las('pass/ovningar.json')) };
  const { logg, lagring } = await lagren();
  const med = (await byggExport({ lasKalla: () => RAW, lagring, tid: TID, logglagring: logg })).fil.text;
  const utan = (await byggExport({ lasKalla: () => RAW, lagring, tid: TID })).fil.text;
  assert.ok(med.includes('"logg"') && !utan.includes('"logg"'));
  assert.deepStrictEqual(provmigrera(med, ctx), provmigrera(utan, ctx));
  assert.equal(provmigrera(med, ctx).kod, 0);
});

/* Fejkad miljö för diagnos.js (som i diagnos.test). */
function miljo(idb) {
  const el = Object.fromEntries(['diag', 'k3Export', 'k3Migrera'].map(id => [id, { id, textContent: '', disabled: false, onclick: null, style: {} }]));
  const delat = [], meddelanden = [];
  return {
    el, delat, meddelanden,
    env: {
      document: { getElementById: id => el[id] ?? null },
      fetch: async u => ({ ok: true, status: 200, json: async () => JSON.parse(las(u)) }),
      indexedDB: idb,
      localStorage: { getItem: k => (k === 'hiitrun2' ? RAW : null), setItem: () => { throw new Error('skrivning'); } },
      navigator: { storage: { persisted: async () => true, persist: async () => true } },
      dela: async f => { delat.push(f); return true; },
      confirm: () => false,
      alert: m => meddelanden.push(m),
    },
  };
}

test('Mer → Exportera data: loggen och tempot följer med', async () => {
  const { idb, logg, lagring } = await lagren();
  logg.stang(); lagring.stang();
  const m = miljo(idb);
  await starta(m.env);
  await m.el.k3Export.onclick();
  const o = JSON.parse(m.delat[0].text);
  assert.deepStrictEqual(o.logg, [POST]);
  assert.equal(o.tempo.length, 2);
  assert.deepStrictEqual(m.meddelanden, []);
});

test('Klassisk vy: går suffr-logg inte att öppna fungerar exporten ändå, med null', async () => {
  const idb = new IDBFactory();
  const vakt = { open: (namn, v) => { if (namn === 'suffr-logg') throw new Error('kan inte öppna'); return idb.open(namn, v); } };
  const m = miljo(vakt);
  await starta(m.env);
  await m.el.k3Export.onclick();
  assert.equal(m.delat.length, 1);
  const o = JSON.parse(m.delat[0].text);
  assert.equal(o.hiitrun2_raw, RAW);
  assert.deepStrictEqual([o.logg, o.tempo], [null, null]);
  assert.deepStrictEqual(m.meddelanden, []);
});
