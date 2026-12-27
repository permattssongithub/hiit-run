/* S9f (D72 "b"): inställningen "Pip även i tyst läge". PÅ = som hiitrun-v21 (<audio>-klipp, playback);
   AV = inget <audio>-klipp, audioSession.type 'auto' och startpipet via Web Audio – då fortsätter musik
   från andra appar (mätt i Pers iPhone 2026-12-27). Byts läget skapas en ny AudioContext. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { startaLjud } from '../js/ljud.js';
import { PIP } from '../js/knappar.js';
import { oppna as oppnaLogg, PIP_NYCKEL } from '../js/logglagring.js';
import { ljudMiljo } from './hjalp/ljud.js';

const typer = env => env.logg.map(x => x[0]);

test("AV: inget <audio>, audioSession 'auto', AudioContext, resume och startpipet via Web Audio", () => {
  const env = ljudMiljo();
  env.navigator.audioSession.type = 'playback';
  const ac = startaLjud(env, PIP.start, null, { tystLage: false });
  assert.deepStrictEqual(typer(env), ['ac', 'resume', 'osc']);
  assert.equal(env.navigator.audioSession.type, 'auto');
  assert.equal(ac.oscs[0].frequency.value, PIP.start.frek);
});

test('PÅ uttryckligen = standardvärdet = som v21', () => {
  const a = ljudMiljo(), b = ljudMiljo();
  startaLjud(a, PIP.start);
  startaLjud(b, PIP.start, null, { tystLage: true });
  assert.deepStrictEqual(typer(a), ['blob', 'url', 'audio', 'play', 'ac', 'resume']);
  assert.deepStrictEqual(typer(b), typer(a));
  assert.equal(b.navigator.audioSession.type, 'playback');
});

test("PÅ, sedan AV: den gamla AudioContext stängs, en ny skapas, inget klipp och typen 'auto'", () => {
  const env = ljudMiljo();
  const ac1 = startaLjud(env, PIP.start, null, { tystLage: true });
  env.logg.length = 0;
  const ac2 = startaLjud(env, PIP.start, ac1, { tystLage: false });
  assert.notEqual(ac2, ac1);
  assert.equal(ac1.state, 'closed');
  assert.deepStrictEqual(typer(env), ['close', 'ac', 'resume', 'osc']);
  assert.equal(env.navigator.audioSession.type, 'auto');
});

test('AV, sedan PÅ: ny AudioContext och klippet; samma läge två gånger återanvänder kontexten', () => {
  const env = ljudMiljo();
  const ac1 = startaLjud(env, PIP.start, null, { tystLage: false });
  const ac2 = startaLjud(env, PIP.start, ac1, { tystLage: false });
  assert.equal(ac2, ac1);
  env.logg.length = 0;
  const ac3 = startaLjud(env, PIP.start, ac2, { tystLage: true });
  assert.notEqual(ac3, ac2);
  assert.deepStrictEqual(typer(env), ['blob', 'url', 'audio', 'play', 'close', 'ac', 'resume']);
  assert.equal(env.navigator.audioSession.type, 'playback');
});

test('AV utan AudioContext eller audioSession kraschar inte', () => {
  const env = ljudMiljo({ session: false });
  delete env.AudioContext;
  assert.doesNotThrow(() => startaLjud(env, PIP.start, null, { tystLage: false }));
  assert.doesNotThrow(() => startaLjud({}, PIP.start, null, { tystLage: false }));
});

test('lagringen: tomt lager och ogiltigt värde ger AV; sparaPip skriver global:pip; bara true/false godtas', async () => {
  const idb = new IDBFactory();
  const db = await oppnaLogg(idb);
  assert.equal(PIP_NYCKEL, 'global:pip');
  assert.equal(await db.hamtaPip(), false, 'tomt lager');
  await db.sparaPip(true);
  assert.equal(await db.hamtaPip(), true);
  assert.deepStrictEqual((await db.dumpa()).tempo, [{ nyckel: 'global:pip', pa: true }], 'följer exporten i fältet tempo');
  await db.sparaPip(false);
  assert.equal(await db.hamtaPip(), false);
  await assert.rejects(db.sparaPip('ja'));
  await assert.rejects(db.sparaTempo('global:pip', {}), 'passnyckeln kan inte skriva över inställningen');
  const tx = (await new Promise(ok => { const r = idb.open('suffr-logg'); r.onsuccess = () => ok(r.result); })).transaction('tempo', 'readwrite');
  tx.objectStore('tempo').put({ nyckel: 'global:pip', pa: 'ja' });
  await new Promise(ok => { tx.oncomplete = ok; });
  assert.equal(await db.hamtaPip(), false, 'ogiltigt värde');
});
