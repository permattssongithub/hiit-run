/* S4 (D64): sparade val för Dagens pass (meta dagens_val) följer med export och återställning som
   vanlig meta; en export utan dagens_val återställs som förut; det hämtade svaret (suffr-synk) finns
   aldrig i exporten och räknas inte i tomkontrollen (D35). Syntetiska titlar och id (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aterstall, tomOrsak } from '../js/aterstall.js';
import { exportera } from '../js/k3.js';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { sparaVal } from '../js/koppling.js';
import { miljo } from './hjalp/k6r.js';
import { VARDEN } from './hjalp/k8.js';

async function exp(m) {
  let text = null;
  await exportera({ lasKalla: m.lasKalla, lagring: m.lagring, tid: new Date(Date.UTC(2027, 4, 2, 6, 0)), logglagring: m.logglagring, dela: async f => { text = f.text; return true; } });
  return text;
}

test('dagens_val → export → återställ i tom app → samma val; svaret i suffr-synk exporteras inte', async () => {
  const a = await miljo();
  const val = sparaVal({}, 'Syntetisk titel A', { kalla: 'bib', id: 'syn-forslag-1' });
  await a.lagring.skrivAtomiskt({ meta: [{ namn: 'dagens_val', varde: val }] });
  const kdb = await oppnaKonfig(a.idb);
  const k = await kdb.spara(VARDEN);
  assert.equal(await kdb.sparaDagens({ datum: '2027-05-02', plan: 'ok', pass: [{ titel: 'Syntetisk hämtad titel', start: '06:30' }] }, k.konfigId), true);
  const text = await exp(a);
  assert.deepStrictEqual(JSON.parse(text).indexeddb.meta.find(m => m.namn === 'dagens_val').varde, { 'syntetisk titel a': { kalla: 'bib', id: 'syn-forslag-1' } });
  assert.ok(!text.includes('Syntetisk hämtad titel') && !text.includes('06:30'));
  const b = await miljo();
  const r = await aterstall({ text, lasKalla: b.lasKalla, lagring: b.lagring, logglagring: b.logglagring, storage: b.ls });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepStrictEqual(await b.lagring.hamtaMeta('dagens_val'), val);
});

test('export utan dagens_val återställs som förut; ett sparat svar i suffr-synk gör inte appen icke-tom', async () => {
  const a = await miljo();
  await a.lagring.skrivAtomiskt({ meta: [{ namn: 'senast', varde: [] }] });
  const text = await exp(a);
  assert.ok(!text.includes('dagens_val'));
  const b = await miljo();
  const kdb = await oppnaKonfig(b.idb);
  const k = await kdb.spara(VARDEN);
  await kdb.sparaDagens({ datum: '2027-05-02', plan: 'ok', pass: [] }, k.konfigId);
  assert.equal(await tomOrsak({ lasKalla: b.lasKalla, lagring: b.lagring, logglagring: b.logglagring }), null);
  const r = await aterstall({ text, lasKalla: b.lasKalla, lagring: b.lagring, logglagring: b.logglagring, storage: b.ls });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(await b.lagring.hamtaMeta('dagens_val'), null);
});
