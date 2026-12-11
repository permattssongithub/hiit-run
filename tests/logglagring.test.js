/* K6 F2: js/logglagring.js mot fake-indexeddb – egen databas suffr-logg (D19); hiitrun3 rörs inte. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna, DB_NAMN, ENHET_NYCKEL } from '../js/logglagring.js';
import { oppna as oppnaHiitrun3 } from '../js/lagring.js';

const post = (n, start = `2027-05-0${n}T04:30:00.000Z`) => ({
  korning_id: `0b5c6d7e-8f90-4a1b-9c2d-00000000000${n}`, start, pass: { kalla: 'bib', id: 'p', namn: 'P' },
  strang: `{"n":${n}}`, sandning: { lage: 'vantar' },
});

test('suffr-logg version 1 med exakt lagren logg och tempo', async () => {
  const l = await oppna(new IDBFactory());
  assert.equal(DB_NAMN, 'suffr-logg');
  assert.equal(l.db.name, 'suffr-logg');
  assert.equal(l.db.version, 1);
  assert.deepStrictEqual([...l.db.objectStoreNames].sort(), ['logg', 'tempo']);
  l.stang();
});

test('hiitrun3 rörs inte: samma innehåll, version och lager före och efter', async () => {
  const idb = new IDBFactory();
  const h = await oppnaHiitrun3(idb);
  await h.skrivAtomiskt({ pass: [{ id: 'a', pass: { id: 'a', namn: 'A' }, kalla: 'test', skapad: '2027-05-01T00:00:00.000Z' }], meta: [{ namn: 'fast', varde: { kalla: 'mina', id: 'a' } }] });
  const fore = await h.dumpa();
  h.stang();
  const l = await oppna(idb);
  await l.sparaKorning(post(1));
  await l.sparaTempo('mina:a', { lopning: 300 });
  l.stang();
  const h2 = await oppnaHiitrun3(idb);
  assert.deepStrictEqual(await h2.dumpa(), fore);
  assert.equal(h2.db.version, 1);
  assert.deepStrictEqual([...h2.db.objectStoreNames].sort(), ['meta', 'pass']);
  h2.stang();
  assert.deepStrictEqual((await idb.databases()).map(d => d.name).sort(), ['hiitrun3', 'suffr-logg']);
});

test('sparaKorning: samma korning_id två gånger förkastas och den första står kvar', async () => {
  const l = await oppna(new IDBFactory());
  await l.sparaKorning(post(1));
  await assert.rejects(l.sparaKorning({ ...post(1), strang: 'annan' }));
  assert.deepStrictEqual(await l.allaKorningar(), [post(1)]);
  l.stang();
});

test('satSandning byter bara sandning; okänd körning förkastas', async () => {
  const l = await oppna(new IDBFactory());
  await l.sparaKorning(post(1));
  await l.satSandning(post(1).korning_id, { lage: 'klar', http: 201, forsok: 1, senast: 5 });
  assert.deepStrictEqual(await l.hamtaKorning(post(1).korning_id), { ...post(1), sandning: { lage: 'klar', http: 201, forsok: 1, senast: 5 } });
  await assert.rejects(l.satSandning('finns-inte', { lage: 'klar' }));
  assert.equal(await l.hamtaKorning('finns-inte'), null);
  l.stang();
});

test('tempo sparas per pass och påverkar inte andra pass', async () => {
  const l = await oppna(new IDBFactory());
  assert.equal(await l.hamtaTempo('bib:a'), null);
  await l.sparaTempo('bib:a', { lopning: 318.4 });
  await l.sparaTempo('mina:a', { lopning: 280 });
  await l.sparaTempo('bib:a', { lopning: 300.1 });
  assert.deepStrictEqual(await l.hamtaTempo('bib:a'), { lopning: 300.1 });
  assert.deepStrictEqual(await l.hamtaTempo('mina:a'), { lopning: 280 });
  l.stang();
});

test('enhetsvalet är globalt: min/km som standard, km/h sparas; global-nyckeln är inte ett pass', async () => {
  const l = await oppna(new IDBFactory());
  assert.equal(await l.hamtaEnhet(), 'minkm');
  await l.sparaEnhet('kmh');
  assert.equal(await l.hamtaEnhet(), 'kmh');
  await assert.rejects(l.sparaEnhet('mph'));
  await assert.rejects(l.sparaTempo(ENHET_NYCKEL, { lopning: 1 }));
  assert.equal(await l.hamtaEnhet(), 'kmh');
  assert.equal(await l.hamtaTempo(ENHET_NYCKEL), null);
  l.stang();
});

test('allaKorningar äldst först och dumpa ger logg och tempo', async () => {
  const l = await oppna(new IDBFactory());
  // nyckelordningen (korning_id) är den omvända mot starttiderna
  await l.sparaKorning(post(3, '2027-05-01T04:30:00.000Z'));
  await l.sparaKorning(post(1, '2027-05-03T04:30:00.000Z'));
  await l.sparaKorning(post(2, '2027-05-02T04:30:00.000Z'));
  await l.sparaTempo('bib:a', { lopning: 300 });
  assert.deepStrictEqual((await l.allaKorningar()).map(p => p.korning_id.slice(-1)), ['3', '2', '1']);
  const d = await l.dumpa();
  assert.deepStrictEqual(Object.keys(d), ['logg', 'tempo']);
  assert.equal(d.logg.length, 3);
  assert.deepStrictEqual(d.tempo, [{ nyckel: 'bib:a', tempo: { lopning: 300 } }]);
  l.stang();
});
