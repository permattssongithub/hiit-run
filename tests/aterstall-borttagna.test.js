/* K7 d: listan borttagna_forslag är vanlig meta och följer med export och återställning
   (K6R-formatet oförändrat, D37). Syntetiska id (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aterstall } from '../js/aterstall.js';
import { exportera } from '../js/k3.js';
import { BORTTAGNA, laggTillBorttagen } from '../js/lista.js';
import { miljo } from './hjalp/k6r.js';

async function exp(m, tid) {
  let text = null;
  await exportera({ lasKalla: m.lasKalla, lagring: m.lagring, tid, logglagring: m.logglagring, dela: async f => { text = f.text; return true; } });
  return text;
}
const utanSkapad = t => t.replace(/^ {2}"skapad": "[^"]*",$/m, '  "skapad": "-",');

test('borttagna förslag → export → återställ i tom app → samma lista, export B = A utom skapad', async () => {
  const a = await miljo();
  const lista = laggTillBorttagen(laggTillBorttagen([], 'syn-forslag-1'), 'syn-forslag-2');
  await a.lagring.skrivAtomiskt({ meta: [{ namn: BORTTAGNA, varde: lista }] });
  const textA = await exp(a, new Date(Date.UTC(2027, 4, 2, 6, 0)));
  assert.deepEqual(JSON.parse(textA).indexeddb.meta.find(m => m.namn === BORTTAGNA).varde, ['syn-forslag-1', 'syn-forslag-2']);
  const b = await miljo();
  const r = await aterstall({ text: textA, lasKalla: b.lasKalla, lagring: b.lagring, logglagring: b.logglagring, storage: b.ls });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(await b.lagring.hamtaMeta(BORTTAGNA), ['syn-forslag-1', 'syn-forslag-2']);
  assert.equal(utanSkapad(await exp(b, new Date(Date.UTC(2027, 4, 3, 7, 0)))), utanSkapad(textA));
});
