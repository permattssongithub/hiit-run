/* S7a (D67): exportformatet v1 är oförändrat; en äldre export med fast utan datum återställs utan fel,
   och en fästning med datum klarar export → återställ → export oförändrad (utom skapad). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aterstall } from '../js/aterstall.js';
import { exportera } from '../js/k3.js';
import { miljo } from './hjalp/k6r.js';

async function exp(m) {
  let text = null;
  await exportera({ lasKalla: m.lasKalla, lagring: m.lagring, tid: new Date(Date.UTC(2027, 4, 2, 6, 0)), logglagring: m.logglagring, dela: async f => { text = f.text; return true; } });
  return text;
}
const utanSkapad = t => t.replace(/^ {2}"skapad": "[^"]*",$/m, '  "skapad": "-",');

for (const [namn, varde] of [['utan datum (v19)', { kalla: 'bib', id: 'syn-forslag-1' }], ['med datum', { kalla: 'bib', id: 'syn-forslag-1', datum: '2027-05-02' }]]) {
  test(`fast ${namn}: export → återställ i tom app → samma post, exporten oförändrad`, async () => {
    const a = await miljo();
    await a.lagring.skrivAtomiskt({ meta: [{ namn: 'fast', varde }] });
    const text = await exp(a);
    const b = await miljo();
    const r = await aterstall({ text, lasKalla: b.lasKalla, lagring: b.lagring, logglagring: b.logglagring, storage: b.ls });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepStrictEqual(await b.lagring.hamtaMeta('fast'), varde);
    assert.equal(utanSkapad(await exp(b)), utanSkapad(text));
  });
}
