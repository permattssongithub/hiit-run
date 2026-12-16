/* K7 c lagring (D39): ett eget pass raderas på riktigt, och fast/senast som pekar på det rensas i
   samma transaktion. Tempominnet för passet raderas i suffr-logg. Nytt och redigerat pass sparas
   med skrivAtomiskt och villkor (konfliktskydd). Loggposter rörs inte. fake-indexeddb, syntetiska pass. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna } from '../js/lagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { nyPost } from '../js/redigera.js';

const pass = id => ({ id, namn: `Pass ${id}`, segment: [{ typ: 'fortime', ovningar: [{ id: 'rodd', enhet: 'm', mangd: 500 }] }] });
const T = new Date('2026-12-16T08:00:00Z');

async function fylld() {
  const l = await oppna(new IDBFactory());
  await l.skrivAtomiskt({
    pass: [nyPost(pass('egen-a'), T), nyPost(pass('egen-b'), T)],
    meta: [
      { namn: 'fast', varde: { kalla: 'mina', id: 'egen-a' } },
      { namn: 'senast', varde: [{ kalla: 'bib', id: 'x' }, { kalla: 'mina', id: 'egen-a' }, { kalla: 'mina', id: 'egen-b' }] },
      { namn: 'export', varde: { tid: 't', hiitrun2_sha256: null } },
    ],
  });
  return l;
}
const meta = async (l, namn) => l.hamtaMeta(namn);

test('taBortPass: passet raderas, andra pass står kvar; svaret är true', async () => {
  const l = await fylld();
  assert.equal(await l.taBortPass('egen-a'), true);
  assert.equal(await l.hamtaPass('egen-a'), null);
  assert.deepEqual((await l.allaPass()).map(p => p.id), ['egen-b']);
});

test('taBortPass: fast som pekar på passet tas bort; senast utan passet, i samma ordning; annan meta orörd', async () => {
  const l = await fylld();
  await l.taBortPass('egen-a');
  assert.equal(await meta(l, 'fast'), null);
  assert.deepEqual(await meta(l, 'senast'), [{ kalla: 'bib', id: 'x' }, { kalla: 'mina', id: 'egen-b' }]);
  assert.deepEqual(await meta(l, 'export'), { tid: 't', hiitrun2_sha256: null });
});

test('taBortPass: fast och senast som pekar på annat står kvar; förslag med samma id rörs inte', async () => {
  const l = await fylld();
  await l.skrivAtomiskt({ meta: [{ namn: 'fast', varde: { kalla: 'bib', id: 'egen-b' } }] });
  await l.taBortPass('egen-b');
  assert.deepEqual(await meta(l, 'fast'), { kalla: 'bib', id: 'egen-b' });
  assert.deepEqual(await meta(l, 'senast'), [{ kalla: 'bib', id: 'x' }, { kalla: 'mina', id: 'egen-a' }]);
});

test('taBortPass på ett id som inte finns: false och ingenting ändras', async () => {
  const l = await fylld();
  const fore = await l.dumpa();
  assert.equal(await l.taBortPass('finns-inte'), false);
  assert.deepEqual(await l.dumpa(), fore);
});

test('taBortPass är EN transaktion över pass och meta (allt eller inget)', async () => {
  const l = await fylld();
  const anrop = [];
  const orig = l.db.transaction.bind(l.db);
  l.db.transaction = (lager, lage) => { anrop.push([lager, lage]); return orig(lager, lage); };
  await l.taBortPass('egen-a');
  l.db.transaction = orig;
  assert.deepEqual(anrop, [[['pass', 'meta'], 'readwrite']]);
});

test('spara: nytt pass med villkor null, redigerat med gamla JSON; föråldrat villkor ⇒ konflikt', async () => {
  const l = await oppna(new IDBFactory());
  const p = pass('egen-c');
  await l.skrivAtomiskt({ pass: [nyPost(p, T)], villkor: { 'egen-c': null } });
  await assert.rejects(l.skrivAtomiskt({ pass: [nyPost(p, T)], villkor: { 'egen-c': null } }), e => e.kod === 'konflikt');
  const ny = { ...p, namn: 'Nytt namn' };
  await l.skrivAtomiskt({ pass: [{ ...(await l.hamtaPass('egen-c')), pass: ny }], villkor: { 'egen-c': JSON.stringify(p) } });
  assert.equal((await l.hamtaPass('egen-c')).pass.namn, 'Nytt namn');
  await assert.rejects(l.skrivAtomiskt({ pass: [nyPost(p, T)], villkor: { 'egen-c': JSON.stringify(p) } }), e => e.kod === 'konflikt');
});

test('taBortTempo: bara passets nyckel raderas; enhetsvalet och andra pass står kvar', async () => {
  const lg = await oppnaLogg(new IDBFactory());
  await lg.sparaTempo('mina:egen-a', { lopning: 318 });
  await lg.sparaTempo('mina:egen-b', { lopning: 300 });
  await lg.sparaEnhet('kmh');
  await lg.taBortTempo('mina:egen-a');
  assert.equal(await lg.hamtaTempo('mina:egen-a'), null);
  assert.deepEqual(await lg.hamtaTempo('mina:egen-b'), { lopning: 300 });
  assert.equal(await lg.hamtaEnhet(), 'kmh');
  await lg.taBortTempo('mina:finns-inte');
});

test('taBortTempo vägrar global:-nycklar och annat än text', async () => {
  const lg = await oppnaLogg(new IDBFactory());
  await lg.sparaEnhet('kmh');
  await assert.rejects(lg.taBortTempo('global:enhet'), /ogiltig passnyckel/);
  await assert.rejects(lg.taBortTempo(7), /ogiltig passnyckel/);
  assert.equal(await lg.hamtaEnhet(), 'kmh');
});

test('taBortPass och taBortTempo rör inte loggen', async () => {
  const lg = await oppnaLogg(new IDBFactory());
  const post = { korning_id: 'k1', start: 's', strang: '{"korning_id":"k1"}', pass: { kalla: 'mina', id: 'egen-a', namn: 'Pass egen-a' } };
  await lg.sparaKorning(post);
  await lg.taBortTempo('mina:egen-a');
  assert.deepEqual(await lg.allaKorningar(), [post]);
});
