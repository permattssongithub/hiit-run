/* K9 enhet 3 (D61): rundtur – en loggpost med det lokala fältet slumpade följer med exporten och
   återställningen byte för byte; en äldre export utan fältet återställs oförändrad. aterstall.js
   ändras inte (loggOk kräver bara korning_id och strang). Syntetiska data (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aterstall } from '../js/aterstall.js';
import { exportera } from '../js/k3.js';
import { miljo, post, TID } from './hjalp/k6r.js';

const SLUMPADE = [{ namn: 'Block 1', ovningar: [{ id: 'goblet-squat', namn: 'Goblet squats', mangd: 10 }, { id: 'devil-press', namn: 'Devil’s press', mangd: 8 }] }];

async function rundtur(poster) {
  const gammal = await miljo();
  for (const p of poster) await gammal.logglagring.sparaKorning(p);
  let text;
  await exportera({ lasKalla: gammal.lasKalla, lagring: gammal.lagring, tid: TID, logglagring: gammal.logglagring, dela: async f => { text = f.text; return true; } });
  const ny = await miljo();
  const r = await aterstall({ text, lasKalla: ny.lasKalla, lagring: ny.lagring, logglagring: ny.logglagring, storage: ny.ls });
  assert.equal(r.ok, true, JSON.stringify(r));
  return { text, fore: await gammal.logglagring.allaKorningar(), efter: await ny.logglagring.allaKorningar() };
}

test('export → återställning bevarar slumpade; äldre poster utan fältet oförändrade', async () => {
  const slumpad = { ...post(1), slumpade: SLUMPADE };
  const { text, fore, efter } = await rundtur([slumpad, post(2)]);
  assert.deepStrictEqual(JSON.parse(text).logg.find(p => p.korning_id === slumpad.korning_id).slumpade, SLUMPADE);
  assert.deepStrictEqual(efter, fore);
  assert.deepStrictEqual(efter[0].slumpade, SLUMPADE);
  assert.ok(!('slumpade' in efter[1]));
});

test('äldre export utan något slumpade-fält återställs oförändrad', async () => {
  const { fore, efter } = await rundtur([post(1), post(2)]);
  assert.deepStrictEqual(efter, fore);
  assert.ok(efter.every(p => !('slumpade' in p)));
});
