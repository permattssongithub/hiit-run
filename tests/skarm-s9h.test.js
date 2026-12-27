/* S9h: skärmlåset. Nekas låset efter av() visas inte raden. Blir sidan synlig medan en begäran pågår,
   och den begäran sedan nekas, begärs låset en gång till – ingen loop, högst ett lås åt gången. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skapaSkarm } from '../js/skarm.js';
import { falsktLas, falsktDokument, tom } from './hjalp/las.js';

function upp() {
  const f = falsktLas();
  f.wakeLock.manuell = true;
  const document = falsktDokument();
  const lagen = [];
  const s = skapaSkarm({ navigator: { wakeLock: f.wakeLock }, document, nar: l => lagen.push(l) });
  return { ...f, document, lagen, s };
}

test('nekat efter av: raden visas inte och inget nytt försök', async () => {
  const u = upp();
  const a = u.s.pa();
  u.s.av();
  u.wakeLock.avvisa(); await a; await tom();
  assert.deepEqual(u.lagen, ['av']);
  assert.equal(u.begaran.length, 1);
});

test('nekat utan att sidan blivit synlig under begäran: raden visas, inget nytt försök', async () => {
  const u = upp();
  const a = u.s.pa();
  u.wakeLock.avvisa(); await a; await tom();
  assert.deepEqual(u.lagen, ['kan-slackas']);
  assert.equal(u.begaran.length, 1);
});

test('synlig under en begäran som nekas: en ny begäran; beviljas den blir det ett lås och ingen rad', async () => {
  const u = upp();
  u.s.pa();
  u.document.dolj(); u.document.visa();
  assert.equal(u.begaran.length, 1, 'den pågående begäran återanvänds');
  u.wakeLock.avvisa(); await tom(); await tom();
  assert.equal(u.begaran.length, 2, 'en begäran till');
  assert.deepEqual(u.lagen, [], 'raden visas inte medan det nya försöket pågår');
  u.wakeLock.svara(); await tom(); await tom();
  assert.equal(u.las.length, 1);
  assert.deepEqual(u.lagen, ['tand']);
});

test('synlig under en begäran som nekas, och det nya försöket nekas också: raden visas, ingen loop', async () => {
  const u = upp();
  u.s.pa();
  u.document.dolj(); u.document.visa();
  u.wakeLock.avvisa(); await tom(); await tom();
  u.wakeLock.avvisa(); await tom(); await tom();   // inte await på pa(): en loop skulle aldrig bli klar
  assert.equal(u.begaran.length, 2);
  assert.deepEqual(u.lagen, ['kan-slackas']);
  await tom(); await tom();
  assert.equal(u.begaran.length, 2, 'ingen loop');
  u.document.dolj(); u.document.visa(); await tom();
  assert.equal(u.begaran.length, 3, 'nästa synlig begär som förut');
});

test('synlig under en begäran som beviljas: inget nytt försök, och en senare nekad begäran ger raden', async () => {
  const u = upp();
  const a = u.s.pa();
  u.document.dolj(); u.document.visa();
  u.wakeLock.svara(); await a; await tom();
  assert.equal(u.begaran.length, 1);
  u.las[0].slapp(); await tom();
  assert.equal(u.begaran.length, 2, 'direktförsöket när låset släpps medan sidan är synlig');
  u.wakeLock.avvisa(); await tom(); await tom();
  assert.equal(u.begaran.length, 2, 'markeringen från förra begäran gäller inte');
  assert.equal(u.lagen.at(-1), 'kan-slackas');
});

test('synlig under en begäran som nekas medan sidan hunnit döljas igen: ingen ny begäran förrän nästa synlig', async () => {
  const u = upp();
  const a = u.s.pa();
  u.document.dolj(); u.document.visa(); u.document.dolj();
  u.wakeLock.avvisa(); await a; await tom();
  assert.equal(u.begaran.length, 1);
  assert.deepEqual(u.lagen, ['kan-slackas'], 'nekat medan sidan är dold: raden som förut');
  u.document.visa(); await tom();
  assert.equal(u.begaran.length, 2);
});

test('av under det nya försöket: låset som kommer släpps direkt och raden visas inte', async () => {
  const u = upp();
  u.s.pa();
  u.document.dolj(); u.document.visa();
  u.wakeLock.avvisa(); await tom(); await tom();
  u.s.av();
  u.wakeLock.svara(); await tom(); await tom();
  assert.equal(u.las[0].released, true);
  assert.deepEqual(u.lagen, ['av']);
});
