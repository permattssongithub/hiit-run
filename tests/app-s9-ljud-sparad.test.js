/* S9f (D72 "b"): en sparad inställning PÅ läses in vid start – kryssrutan är ikryssad och första passet
   spelar klippet som i v21. Egen fil, eftersom app.js laddas en gång per process. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dom, element, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { klockaIsar, medPass } from './hjalp/s9.js';
import { ljudMiljo } from './hjalp/ljud.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';

const PASS = { id: 'egen-pip', namn: 'Pip', segment: [{ typ: 'intervall', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }] };

test('sparad PÅ: kryssrutan ikryssad och klippet spelas vid första passet', { timeout: 30000 }, async () => {
  const idb = await medPass([PASS]);
  const db = await oppnaLogg(idb);
  await db.sparaPip(true);
  db.stang?.();
  const d = dom();
  const kort = element('kort', { dataset: { k: `mina:${PASS.id}` } });
  d.reg.set('.kort', [kort]);
  miljo({ idb, d, fetch: repoFetch() });
  const env = ljudMiljo();
  globalThis.window = env;
  const ur = klockaIsar();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  await vanta(50);
  assert.equal(d.$('pipTyst').checked, true);
  kort.onclick(); d.$('go').onclick();
  assert.deepStrictEqual(env.logg.map(x => x[0]), ['blob', 'url', 'audio', 'play', 'ac', 'resume']);
  assert.equal(env.navigator.audioSession.type, 'playback');
  ur.fram(1); d.$('next').onclick();
  assert.ok(await vantaTills(() => d.skarm() === 'done'));
});
