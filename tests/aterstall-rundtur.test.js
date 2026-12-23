/* K6R huvudtest (krav 4): export A → återställ i tom miljö → export B. B = A utom "skapad":
   hiitrun2_raw, hiitrun2_sha256, indexeddb, logg (strang byte för byte) och tempo. Exportmarkören
   (meta 'export') skrivs av exportera EFTER att filen byggts – rundturen blir ändå identisk.
   Syntetiska data (F8). (Krav 6, Klassisk vy läser hiitrun2 efteråt, föll bort i K9 10, D60.) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aterstall } from '../js/aterstall.js';
import { exportera } from '../js/k3.js';
import { miljo, fyll, RAW } from './hjalp/k6r.js';

const TID_A = new Date(Date.UTC(2027, 4, 2, 6, 0));
const TID_B = new Date(Date.UTC(2027, 4, 3, 7, 15));

async function exp(m, tid) {
  const delat = [];
  const r = await exportera({ lasKalla: m.lasKalla, lagring: m.lagring, tid, logglagring: m.logglagring, dela: async f => { delat.push(f); return true; } });
  assert.equal(r.ok, true);
  assert.equal(r.markor, true);
  return delat[0].text;
}
const utanSkapad = t => t.replace(/^ {2}"skapad": "[^"]*",$/m, '  "skapad": "-",');

async function rundtur(raw) {
  const gammal = await fyll(await miljo(), { raw });
  const a = await exp(gammal, TID_A);
  const ny = await miljo();
  const r = await aterstall({ text: a, lasKalla: ny.lasKalla, lagring: ny.lagring, logglagring: ny.logglagring, storage: ny.ls });
  assert.equal(r.ok, true, JSON.stringify(r));
  const b = await exp(ny, TID_B);
  return { gammal, ny, a, b, r };
}

test('rundtur med v2-data: export B är export A utom skapad, tecken för tecken', async () => {
  const { a, b } = await rundtur(RAW);
  assert.notEqual(a, b, 'skapad skiljer');
  assert.equal(utanSkapad(b), utanSkapad(a));
  const A = JSON.parse(a), B = JSON.parse(b);
  for (const k of ['format', 'version', 'hiitrun2_raw', 'hiitrun2_sha256', 'indexeddb', 'logg', 'tempo']) assert.deepStrictEqual(B[k], A[k], k);
  assert.equal(A.hiitrun2_raw, RAW);
  assert.equal(A.logg.length, 3);
  assert.equal(A.tempo.length, 4);
});

test('rundtur: varje loggposts strang är byte-identisk och sandning följer med', async () => {
  const { a, b } = await rundtur(RAW);
  const A = JSON.parse(a).logg, B = JSON.parse(b).logg;
  assert.deepStrictEqual(B.map(p => p.sandning.lage), ['vantar', 'ogiltig', 'klar']);
  A.forEach((p, i) => {
    assert.ok(Buffer.from(B[i].strang, 'utf8').equals(Buffer.from(p.strang, 'utf8')), p.korning_id);
    assert.deepStrictEqual(B[i], p);
  });
  assert.ok(A[1].strang.startsWith('{ '), 'icke-kanonisk sträng följer med');
});

test('rundtur utan v2-data: hiitrun2 skrivs inte och B = A utom skapad', async () => {
  const { ny, a, b } = await rundtur(null);
  assert.equal(JSON.parse(a).hiitrun2_raw, null);
  assert.equal(utanSkapad(b), utanSkapad(a));
  assert.deepStrictEqual(ny.ls.anrop.filter(([f]) => f !== 'getItem'), []);
});

test('exportmarkören: A innehåller den äldre markören, inte sin egen; efter B har båda appar sin egen', async () => {
  const { gammal, ny, a } = await rundtur(RAW);
  const iA = JSON.parse(a).indexeddb.meta.find(m => m.namn === 'export').varde;
  assert.equal(iA.tid, '2027-04-30T05:00:00.000Z', 'markören från exporten före A');
  const efterA = (await gammal.lagring.hamtaMeta('export'));
  const efterB = (await ny.lagring.hamtaMeta('export'));
  assert.equal(efterA.tid, TID_A.toISOString());
  assert.equal(efterB.tid, TID_B.toISOString());
  assert.equal(efterB.hiitrun2_sha256, efterA.hiitrun2_sha256);
});

test('återställningen skriver hiitrun2 exakt en gång, med exakt strängen', async () => {
  const { ny } = await rundtur(RAW);
  assert.deepStrictEqual(ny.ls.anrop.filter(([f]) => f !== 'getItem'), [['setItem', 'hiitrun2']]);
  assert.equal(ny.ls.data.get('hiitrun2'), RAW);
});

