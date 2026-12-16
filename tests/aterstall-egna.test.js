/* K7 c: egna pass som skapats, redigerats och raderats följer med export och återställning
   (K6R-formatet oförändrat, D37–D39). Syntetiska pass (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aterstall } from '../js/aterstall.js';
import { exportera } from '../js/k3.js';
import { kopieraForslag, nyPost } from '../js/redigera.js';
import { miljo } from './hjalp/k6r.js';

const FORSLAG = { id: 'syn-forslag', namn: 'Syntetiskt förslag', segment: [{ typ: 'fortime', ovningar: [{ id: 'rodd', enhet: 'm', mangd: 500, kg: { herr: 9, dam: 6 } }] }] };
const T = new Date(Date.UTC(2027, 4, 2, 6, 0));

async function exp(m, tid) {
  let text = null;
  const r = await exportera({ lasKalla: m.lasKalla, lagring: m.lagring, tid, logglagring: m.logglagring, dela: async f => { text = f.text; return true; } });
  assert.equal(r.ok, true);
  return text;
}
const utanSkapad = t => t.replace(/^ {2}"skapad": "[^"]*",$/m, '  "skapad": "-",');

test('skapa, redigera och radera egna pass → export → återställ i tom app → samma pass och tempo', async () => {
  const a = await miljo();
  const slump = (() => { let n = 0; return () => `0000000${++n}-0000-0000-0000-000000000000`; })();
  const kopia = kopieraForslag(FORSLAG, [], slump);
  const annan = kopieraForslag(FORSLAG, [kopia.id], slump);
  await a.lagring.skrivAtomiskt({ pass: [nyPost(kopia, T)], villkor: { [kopia.id]: null } });
  await a.lagring.skrivAtomiskt({ pass: [nyPost(annan, T)], villkor: { [annan.id]: null } });
  const redigerad = { ...kopia, namn: 'Redigerat – å' };
  await a.lagring.skrivAtomiskt({ pass: [{ ...(await a.lagring.hamtaPass(kopia.id)), pass: redigerad }], villkor: { [kopia.id]: JSON.stringify(kopia) } });
  await a.logglagring.sparaTempo(`mina:${kopia.id}`, { rodd: 110 });
  await a.logglagring.sparaTempo(`mina:${annan.id}`, { rodd: 120 });
  await a.lagring.skrivAtomiskt({ meta: [{ namn: 'senast', varde: [{ kalla: 'mina', id: annan.id }, { kalla: 'mina', id: kopia.id }] }] });
  assert.equal(await a.lagring.taBortPass(annan.id), true);
  await a.logglagring.taBortTempo(`mina:${annan.id}`);

  const textA = await exp(a, T);
  const A = JSON.parse(textA);
  assert.deepEqual(A.indexeddb.pass.map(p => p.pass), [redigerad]);
  assert.equal(A.indexeddb.pass[0].kalla, 'egen');
  assert.deepEqual(A.tempo, [{ nyckel: `mina:${kopia.id}`, tempo: { rodd: 110 } }]);

  const b = await miljo();
  const r = await aterstall({ text: textA, lasKalla: b.lasKalla, lagring: b.lagring, logglagring: b.logglagring, storage: b.ls });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual((await b.lagring.hamtaPass(kopia.id)).pass, redigerad);
  assert.equal(await b.lagring.hamtaPass(annan.id), null);
  assert.deepEqual(await b.lagring.hamtaMeta('senast'), [{ kalla: 'mina', id: kopia.id }]);
  assert.deepEqual(b.ls.anrop.filter(x => x[0] !== 'getItem'), []);
  assert.equal(utanSkapad(await exp(b, new Date(Date.UTC(2027, 4, 3, 7, 0)))), utanSkapad(textA));
});
