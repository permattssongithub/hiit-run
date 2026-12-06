/* js/lagring.js mot fake-indexeddb (dev-beroende, bara i tester). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna, begarBestandig, DB_NAMN } from '../js/lagring.js';

const P = (id, n = 1) => ({ id, namn: `Pass ${n}`, segment: [{ typ: 'fortime', ovningar: [{ id: 'burpees', mangd: n, enhet: 'reps' }] }] });
const post = (id, n = 1) => ({ id, pass: P(id, n), kalla: 'test', skapad: '2026-12-06T10:00:00.000Z' });

test('databasen hiitrun3 version 1 med lagren pass och meta', async () => {
  const idb = new IDBFactory();
  const l = await oppna(idb);
  assert.equal(DB_NAMN, 'hiitrun3');
  assert.equal(l.db.version, 1);
  assert.deepStrictEqual([...l.db.objectStoreNames].sort(), ['meta', 'pass']);
  l.stang();
  const l2 = await oppna(idb);
  assert.deepStrictEqual(await l2.dumpa(), { pass: [], meta: [] });
  l2.stang();
});

test('skriva och läsa pass och meta', async () => {
  const l = await oppna(new IDBFactory());
  await l.skrivAtomiskt({ pass: [post('b', 2), post('a', 1)], meta: [{ namn: 'export', varde: { tid: 't' } }] });
  assert.deepStrictEqual(await l.hamtaPass('a'), post('a', 1));
  assert.equal(await l.hamtaPass('x'), null);
  assert.deepStrictEqual((await l.allaPass()).map(p => p.id), ['a', 'b']);
  assert.deepStrictEqual(await l.hamtaMeta('export'), { tid: 't' });
  assert.equal(await l.hamtaMeta('migrering'), null);
  assert.deepStrictEqual(await l.dumpa(), { pass: [post('a', 1), post('b', 2)], meta: [{ namn: 'export', varde: { tid: 't' } }] });
  l.stang();
});

test('skrivAtomiskt är allt eller inget: fel i sista operationen lämnar databasen orörd', async () => {
  const l = await oppna(new IDBFactory());
  await l.skrivAtomiskt({ pass: [post('a', 1)], meta: [] });
  const fore = await l.dumpa();
  await assert.rejects(l.skrivAtomiskt({ pass: [post('a', 9), post('b', 2)], meta: [{ namn: 'm', varde: 1 }, { varde: 'utan nyckel' }] }));
  assert.deepStrictEqual(await l.dumpa(), fore);
  l.stang();
});

test('villkor: skrivs bara om passets nuvarande innehåll är det väntade (null = får inte finnas)', async () => {
  const l = await oppna(new IDBFactory());
  await l.skrivAtomiskt({ pass: [post('a', 1)], meta: [] });
  const fore = await l.dumpa();
  for (const villkor of [{ a: JSON.stringify(P('a', 2)) }, { a: null }, { b: JSON.stringify(P('b', 1)) }]) {
    const e = await l.skrivAtomiskt({ pass: [post('a', 5)], meta: [{ namn: 'm', varde: 1 }], villkor }).then(() => null, x => x);
    assert.equal(e?.kod, 'konflikt', JSON.stringify(villkor));
    assert.deepStrictEqual(await l.dumpa(), fore);
  }
  await l.skrivAtomiskt({ pass: [post('a', 5), post('b', 1)], meta: [], villkor: { a: JSON.stringify(P('a', 1)), b: null } });
  assert.deepStrictEqual((await l.allaPass()).map(p => p.pass.namn), ['Pass 5', 'Pass 1']);
  l.stang();
});

test('oppna utan IndexedDB förkastas (anroparen fångar det)', async () => {
  await assert.rejects(oppna(undefined));
});

test('begarBestandig: null utan stöd, true om redan beständig, annars persist()', async () => {
  let anrop = 0;
  const nav = (persisted, persist) => ({ storage: { persisted: async () => persisted, persist: async () => { anrop++; return persist(); } } });
  assert.equal(await begarBestandig(undefined), null);
  assert.equal(await begarBestandig({}), null);
  assert.equal(await begarBestandig({ storage: {} }), null);
  assert.equal(await begarBestandig(nav(true, () => false)), true);
  assert.equal(anrop, 0);
  assert.equal(await begarBestandig(nav(false, () => true)), true);
  assert.equal(await begarBestandig(nav(false, () => false)), false);
  assert.equal(await begarBestandig(nav(false, () => { throw new Error('nej'); })), false);
  assert.equal(anrop, 3);
});
