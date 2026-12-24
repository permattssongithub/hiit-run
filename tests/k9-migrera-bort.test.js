/* K9 9 (D60): knappen Migrera v2-data är borta. index.html har ingen knapp, diagnos.js ingen
   hanterare och diagnosraden visar bara "Egna pass: n" utan migreringsläge – annars kunde den säga
   "Migrering väntar" utan att någon knapp finns. korMigrering, status och statusText står kvar i
   k3.js (exporten använder k3.js). hiitrun2 läses men skrivs aldrig. Syntetiska data. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { IDBFactory } from 'fake-indexeddb';
import { starta } from '../js/diagnos.js';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { RAW } from './hjalp/k6r.js';

const fil = u => readFileSync(new URL(`../${u}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ANTAL = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass.length;   // S5: antalet räknas ur filen
const RAD = `Bibliotek: ${ANTAL} pass · 0 fel · Egna pass: 0 · Lagring: beständig`;

function miljo({ kalla = RAW, idb = new IDBFactory(), lsKastar = false } = {}) {
  const el = Object.fromEntries(['diag', 'k3Export', 'k3Migrera'].map(id => [id, { id, textContent: '', disabled: 'orört', onclick: null, style: {} }]));
  const skriv = [], delat = [];
  const data = new Map(kalla === null ? [] : [['hiitrun2', kalla]]);
  const localStorage = {
    getItem: k => { if (lsKastar) throw new Error('SecurityError'); return data.get(k) ?? null; },
    setItem: k => skriv.push(['setItem', k]), removeItem: k => skriv.push(['removeItem', k]), clear: () => skriv.push(['clear']),
  };
  return {
    el, skriv, delat, data, idb,
    env: {
      document: { getElementById: id => el[id] ?? null },
      fetch: async u => ({ ok: true, status: 200, json: async () => JSON.parse(fil(u)) }),
      indexedDB: idb, localStorage,
      navigator: { storage: { persisted: async () => false, persist: async () => true } },
      dela: async f => { delat.push(f); return true; },
      confirm: () => true, alert: () => {},
    },
  };
}

test('index.html har ingen Migrera-knapp; diagnos.js ingen migrering', () => {
  const index = fil('index.html'), diagnos = fil('js/diagnos.js');
  for (const t of ['k3Migrera', 'Migrera v2-data']) assert.ok(!index.includes(t), `index.html: ${t}`);
  for (const t of ['k3Migrera', 'korMigrering', 'kanMigrera', 'statusText', 'k3.status']) assert.ok(!diagnos.includes(t), `diagnos.js: ${t}`);
  const k3 = fil('js/k3.js');
  for (const t of ['export async function korMigrering(', 'export async function status(', 'export function statusText(']) assert.ok(k3.includes(t), `k3.js behåller ${t}`);
});

test('ett kvarglömt k3Migrera-element får ingen hanterare och lämnas orört', async () => {
  const m = miljo();
  await starta(m.env);
  await m.el.k3Export.onclick();
  assert.equal(m.el.k3Migrera.onclick, null);
  assert.equal(m.el.k3Migrera.disabled, 'orört');
  assert.deepEqual(m.el.k3Migrera.style, {});
});

test('diagnosraden: bara Egna pass: n i alla lägen, ingen migreringsstatus; hiitrun2 orörd', async () => {
  const kontroll = (m, lage) => {
    assert.equal(m.el.diag.textContent, RAD, lage);
    assert.doesNotMatch(m.el.diag.textContent, /Migrer|v2-data|Ingen v2/, lage);
  };
  const a = miljo();
  await starta(a.env);
  kontroll(a, 'hiitrun2 utan export');
  await a.el.k3Export.onclick();
  kontroll(a, 'efter export');
  assert.equal(a.delat.length, 1);
  assert.equal(JSON.parse(a.delat[0].text).hiitrun2_raw, RAW);
  assert.deepStrictEqual(a.skriv, []);
  assert.equal(a.data.get('hiitrun2'), RAW);

  const idb = new IDBFactory();
  const h3 = await oppnaH3(idb);
  const sha = createHash('sha256').update(RAW, 'utf8').digest('hex');
  await h3.skrivAtomiskt({ meta: [{ namn: 'migrering', varde: { hiitrun2_sha256: sha, tid: '2026-12-01T06:00:00.000Z' } }] });
  h3.stang();
  const b = miljo({ idb });
  await starta(b.env);
  kontroll(b, 'migreringsmeta finns');

  for (const o of [{ kalla: null }, { lsKastar: true }]) {
    const c = miljo(o);
    await starta(c.env);
    kontroll(c, JSON.stringify(o));
    assert.deepStrictEqual(c.skriv, []);
  }
});
