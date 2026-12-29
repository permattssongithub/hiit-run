/* S11 (D81, krav 3–4): app.js skriver det pågående passet i suffr-utkast vid start, vid varje knapptryck (även
   rättningen av förra setet), vid fasbyte, när sidan döljs (visibilitychange och pagehide, efter en tick) och högst
   var 15:e sekund. Vid passets slut skrivs aktuellt och tas det pågående bort; felstart och Spara inte lämnar inget
   kvar. Ett misslyckat skrivande stör aldrig passet. Falsk DOM och klocka (k9ui, s9); syntetiskt pass. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBObjectStore } from 'fake-indexeddb';
import { dom, element, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { klockaIsar, medPass } from './hjalp/s9.js';
import { PASS } from './hjalp/s11.js';
import { oppna as oppnaUtkast } from '../js/utkastlagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { APPVERSION } from '../js/version.js';

test('skrivtillfällena, slutet i samma transaktion, felstart, Spara inte och ett misslyckat skrivande', { timeout: 60000 }, async () => {
  const idb = await medPass([PASS]);
  const d = dom();
  const kort = element('kort', { dataset: { k: `mina:${PASS.id}` } });
  d.reg.set('.kort', [kort]);
  d.reg.get('.screen').push(element('fortsatt'));
  const fonster = [];
  globalThis.addEventListener = (typ, f) => fonster.push([typ, f]);
  const m = miljo({ idb, d, fetch: repoFetch() });
  const ur = klockaIsar();
  const riktig = globalThis.setInterval;
  let tyst = false;   // S11g: inga tickar, så att den första skrivningen bara kan komma ur starten
  globalThis.setInterval = (f, ms) => { const x = riktig(() => { if (!tyst) f(); }, ms); x.unref?.(); return x; };
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  await vanta(50);
  const $ = id => d.$(id);
  const ut = await oppnaUtkast(idb), lg = await oppnaLogg(idb);
  const pag = async () => (await ut.hamtaPagaende()).post ?? null;
  const vantaPost = async (villkor, namn) => assert.ok(await vantaTills(async () => { const p = await pag(); return p !== null && villkor(p); }), namn);
  const knapp = dataset => ({ target: { closest: () => ({ dataset, disabled: false }) } });

  /* Start: posten med allt som behövs utan passlistan. */
  const t0 = ur.nu();
  tyst = true;
  kort.onclick(); $('go').onclick();
  assert.equal(d.skarm(), 'run');
  await vantaPost(p => p.klockaS === 0, 'skriven vid start');
  const forsta = await pag();
  assert.deepStrictEqual([forsta.pass, forsta.passdata, forsta.startMs, forsta.sparadMs, forsta.appversion, forsta.paus],
    [{ kalla: 'mina', id: PASS.id, namn: PASS.namn }, PASS, t0, t0, APPVERSION, { pausMs: 0, sedan: null }]);
  assert.equal(typeof forsta.id, 'string');
  assert.equal(forsta.s.idx, 0);
  tyst = false;

  ur.fram(5); $('next').onclick();
  await vantaPost(p => p.klockaS === 5 && p.s.idx === 1, 'knapptryck (Klar)');
  ur.fram(2); $('forra').onclick(knapp({ falt: 'mangd', steg: '-1' }));
  await vantaPost(p => p.klockaS === 7, 'knapptryck (rättning av förra setet)');
  ur.fram(9);
  await vantaPost(p => p.klockaS === 16 && p.s.idx === 2, 'fasbyte när vilan tar slut');
  ur.fram(4); $('pause').onclick();
  await vantaPost(p => p.klockaS === 20 && p.s.pausad === true && p.paus.sedan === 20000, 'Paus');
  ur.fram(3); $('pause').onclick();
  await vantaPost(p => p.klockaS === 23 && p.s.pausad === false && p.paus.pausMs === 3000, 'Kör');
  ur.fram(14);
  await vanta(400);
  assert.equal((await pag()).klockaS, 23, 'inte före 15 s');
  ur.fram(2);
  await vantaPost(p => p.klockaS === 39, '15 s');
  ur.fram(2);
  d.document.hidden = true; d.document.dispatchEvent({ type: 'visibilitychange' });
  await vantaPost(p => p.klockaS === 41 && p.s.senast === 41, 'sidan döljs: efter en tick');
  d.document.hidden = false; d.document.dispatchEvent({ type: 'visibilitychange' });
  ur.fram(2);
  for (const [typ, f] of fonster) if (typ === 'pagehide') f({ type: 'pagehide' });
  await vantaPost(p => p.klockaS === 43 && p.s.senast === 43, 'pagehide: efter en tick');
  assert.equal((await pag()).id, forsta.id, 'samma körning hela tiden');

  /* Slutet: aktuellt skrivet och pagaende borttaget; inget skrivs efteråt. */
  ur.fram(30); $('next').onclick();
  assert.equal(d.skarm(), 'done');
  assert.ok(await vantaTills(async () => (await ut.hamta()).lage === 'ok' && (await ut.hamtaPagaende()).lage === 'tom'), 'aktuellt och ingen pagaende');
  ur.fram(20);
  await vanta(400);
  assert.deepStrictEqual(await ut.hamtaPagaende(), { lage: 'tom' }, 'inget skrivs efter slutet');
  await $('sparaPass').onclick();
  assert.equal((await lg.allaKorningar()).length, 1);
  assert.deepStrictEqual([await ut.hamta(), await ut.hamtaPagaende()], [{ lage: 'tom' }, { lage: 'tom' }]);

  /* Felstart (D16): inget kvar. */
  kort.onclick(); $('go').onclick();
  await vantaPost(p => p.id !== forsta.id, 'ny körning, nytt id');
  ur.fram(10); $('quit').onclick();
  assert.equal(d.skarm(), 'done');
  assert.ok(await vantaTills(async () => (await ut.hamtaPagaende()).lage === 'tom'), 'felstart: pagaende borttaget');
  assert.deepStrictEqual(await ut.hamta(), { lage: 'tom' });
  await $('again').onclick();

  /* Spara inte: inget kvar. */
  kort.onclick(); $('go').onclick();
  ur.fram(5); $('next').onclick(); ur.fram(11);
  await vantaPost(p => p.s.idx === 2, 'set 2');
  ur.fram(50); $('next').onclick();
  assert.ok(await vantaTills(async () => (await ut.hamta()).lage === 'ok' && (await ut.hamtaPagaende()).lage === 'tom'));
  $('sparaInte').onclick();
  await $('kastaPass').onclick();
  assert.deepStrictEqual([await ut.hamta(), await ut.hamtaPagaende()], [{ lage: 'tom' }, { lage: 'tom' }]);
  assert.equal((await lg.allaKorningar()).length, 1);

  /* Ett misslyckat skrivande stör aldrig passet. */
  const fel = [];
  const fanga = e => fel.push(e);
  process.on('unhandledRejection', fanga);
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (v, k) { if (k === 'pagaende') throw new Error('fullt'); return put.call(this, v, k); };
  try {
    kort.onclick(); $('go').onclick();
    ur.fram(5); $('next').onclick();
    ur.fram(11);
    await vanta(400);
    ur.fram(20);
    await vanta(400);
    d.document.hidden = true; d.document.dispatchEvent({ type: 'visibilitychange' });
    d.document.hidden = false;
    await vanta(100);
    assert.equal(d.skarm(), 'run', 'passet går vidare');
    ur.fram(40); $('next').onclick();
    assert.equal(d.skarm(), 'done');
    assert.ok(await vantaTills(async () => (await ut.hamta()).lage === 'ok'), 'slutet skrivs ändå');
  } finally {
    IDBObjectStore.prototype.put = put;
    process.off('unhandledRejection', fanga);
  }
  assert.deepStrictEqual(fel, []);
  assert.deepStrictEqual(m.rutor, [], 'ingen felruta');
  assert.deepStrictEqual(await ut.hamtaPagaende(), { lage: 'tom' });
  await $('sparaPass').onclick();
  assert.equal((await lg.allaKorningar()).length, 2);
});
