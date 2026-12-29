/* S11 (D81): det pågående passet i suffr-utkast. En egen post under nyckeln pagaende med eget fält version: 1, inte
   ett fält i aktuellt; databasversionen höjs inte. Skrivningarna görs i turordning, ett misslyckat försök stoppar
   inte nästa. Ett läsbart pagaende från en annan körning skrivs inte över (utom med ersatt) och tas inte bort av en
   annan körning; ett oläsbart skrivs över av nästa pass. Vid passets slut skrivs aktuellt och tas pagaende bort i
   samma transaktion. startPagaende: under 3 timmar frågan, äldre avslutas vid den sparade tiden och skrivs som
   aktuellt (korning_id en gång), under 60 s aktiv tid bara borttagning; kastar aldrig. Återställningen vägrar
   när ett pågående pass finns. Syntetiska pass och tider (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { oppna, sparaVidStart, startPagaende, PAGAENDE_TEXT } from '../js/utkastlagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { bygg, starta, hantera } from '../js/faser.js';
import { NY_PAUS } from '../js/resultat.js';
import { utkastVidSlut } from '../js/logg.js';
import { pagaendePost, GRANS_MS } from '../js/pagaende.js';
import { tomOrsak, aterstall, resultatText } from '../js/aterstall.js';
import { OV, REDSKAP } from './hjalp/v23.js';
import { exporttext, fyll, miljo as k6rMiljo } from './hjalp/k6r.js';

const T0 = Date.UTC(2027, 2, 1, 6);
const UUID = '7a8b9cad-0e1f-4a2b-8c3d-4e5f6a7b8c9d';
const PASS = { id: 'egen-s11b', namn: 'Syntetisk styrka', segment: [{ typ: 'intervall', varv: 3, resultat: 'ingen', ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5 }, { id: 'vila', mangd: 90, enhet: 's' }] }] };

/** Det pågående passet efter händelserna, sparat vid klockan klockaS (väggtid T0 + klockaS). */
function post({ id = 'kor-1', handelser = [['klar', 30], ['tick', 120]], klockaS = 140, sparadMs = T0 + klockaS * 1000 } = {}) {
  const b = bygg(PASS, { kon: 'herr' });
  let s = starta(b.faser, 0, { ...b, redskap: REDSKAP });
  for (const [typ, t] of handelser) s = hantera(s, { typ, t });
  const kor = { id, s, ctx: { pass: PASS, ovningar: OV }, pass: { kalla: 'mina', id: PASS.id, namn: PASS.namn }, startMs: T0, paus: NY_PAUS, appversion: 'syntetisk-v24' };
  return pagaendePost(kor, { klockaS, sparadMs });
}
const ra = (u, f) => new Promise((ok, fel) => {
  const tx = u.db.transaction('utkast', 'readwrite');
  const req = f(tx.objectStore('utkast'));
  tx.oncomplete = () => ok(req.result);
  tx.onabort = () => fel(tx.error);
});
const raPag = u => ra(u, s => s.get('pagaende'));
const raAkt = u => ra(u, s => s.get('aktuellt'));
const sattPag = (u, v) => ra(u, s => s.put(v, 'pagaende'));
const miljo = async () => {
  const idb = new IDBFactory();
  return { idb, u: await oppna(idb), logg: await oppnaLogg(idb) };
};
/** Ett avslutat pass (utkastet som slut() skriver). */
function utkast(id = '1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e') {
  const b = bygg(PASS, { kon: 'herr' });
  let s = starta(b.faser, 0, { ...b, redskap: REDSKAP });
  for (const [typ, t] of [['klar', 30], ['tick', 120], ['avsluta', 130]]) s = hantera(s, { typ, t });
  return utkastVidSlut({ s, pass: { kalla: 'mina', id: PASS.id, namn: PASS.namn }, startMs: T0, paus: NY_PAUS }, { slutMs: T0 + 130000, tMs: 130000, uuid: () => id, appversion: 'syntetisk-v24' }).utkast;
}
const start = (u, nuMs, extra = {}) => startPagaende({ utkastlagring: u, nuMs, uuid: () => UUID, ovningar: OV, ...extra });

test('egen post under pagaende med version 1 först; databasen version 1 med bara lagret utkast; aktuellt orört', async () => {
  const idb = new IDBFactory();
  let u = await oppna(idb);
  assert.deepStrictEqual(await u.hamtaPagaende(), { lage: 'tom' });
  const x = utkast();
  await u.skriv(x);
  const p = post();
  assert.equal(await u.skrivPagaende(p), true);
  const ratt = await raPag(u);
  assert.deepStrictEqual(Object.keys(ratt), ['version', ...Object.keys(p)]);
  assert.equal(ratt.version, 1);
  assert.deepStrictEqual([u.db.version, [...u.db.objectStoreNames]], [1, ['utkast']]);
  assert.deepStrictEqual(await ra(u, s => s.getAllKeys()), ['aktuellt', 'pagaende']);
  assert.deepStrictEqual(await u.hamta(), { lage: 'ok', utkast: x }, 'aktuellt orört');
  u.stang();
  u = await oppna(idb);
  assert.deepStrictEqual(await u.hamtaPagaende(), { lage: 'ok', post: p }, 'står kvar efter omstart, utan version');
});

test('oläsbart pagaende: okänd version, utan version, trasig post – står kvar; nästa pass skriver över det', async () => {
  const { u } = await miljo();
  const { ...p } = post();
  const fall = { 'version 2': { version: 2, ...p }, 'utan version': p, 'version text': { version: '1', ...p }, 'utan s': { version: 1, ...p, s: undefined },
    'utan klockaS': { version: 1, ...p, klockaS: undefined }, 'text': 'trasigt', 'lista': [p] };
  for (const [namn, x] of Object.entries(fall)) {
    await sattPag(u, x);
    assert.deepStrictEqual(await u.hamtaPagaende(), { lage: 'olasbar' }, namn);
    assert.deepStrictEqual(await raPag(u), x, `${namn}: står kvar`);
  }
  assert.equal(await u.skrivPagaende(post({ id: 'nytt' })), true, 'nästa startade pass skriver över');
  assert.equal((await u.hamtaPagaende()).post.id, 'nytt');
});

test('en annan körnings läsbara post skrivs inte över utan ersatt och tas inte bort; samma körning skriver över', async () => {
  const { u } = await miljo();
  const gammal = post({ id: 'gammal' });
  await u.skrivPagaende(gammal);
  assert.equal(await u.skrivPagaende(post({ id: 'ny' })), false);
  assert.deepStrictEqual((await u.hamtaPagaende()).post, gammal);
  await u.taBortPagaende('ny');
  assert.deepStrictEqual((await u.hamtaPagaende()).post, gammal, 'en annan körning tar inte bort den');
  await u.avsluta(utkast(), 'ny');
  assert.deepStrictEqual((await u.hamtaPagaende()).post, gammal, 'inte heller vid slutet');
  assert.equal((await u.hamta()).lage, 'ok');
  assert.equal(await u.skrivPagaende(post({ id: 'gammal', klockaS: 200 })), true, 'samma körning');
  assert.equal((await u.hamtaPagaende()).post.klockaS, 200);
  assert.equal(await u.skrivPagaende(post({ id: 'ny' }), { ersatt: true }), true, 'ersatt skriver över');
  assert.equal((await u.hamtaPagaende()).post.id, 'ny');
  await u.taBortPagaende('ny');
  assert.deepStrictEqual(await u.hamtaPagaende(), { lage: 'tom' });
});

test('turordning: den senaste skrivs sist; ett misslyckat skrivande stoppar inte nästa; hamtaPagaende väntar in skrivningarna', async () => {
  const { u } = await miljo();
  for (let i = 0; i < 20; i++) u.skrivPagaende(post({ klockaS: 140 + i }));
  assert.equal((await u.hamtaPagaende()).post.klockaS, 159);
  const p = post();
  const trasig = u.skrivPagaende({ ...p, s: { ...p.s, f: () => 1 } });   // går inte att spara (DataCloneError)
  const efter = u.skrivPagaende(post({ klockaS: 300 }));
  await assert.rejects(trasig);
  assert.equal(await efter, true);
  assert.equal((await u.hamtaPagaende()).post.klockaS, 300);
});

test('avsluta: aktuellt skrivs och pagaende tas bort i samma transaktion; misslyckas den ändras ingenting', async () => {
  const { u } = await miljo();
  const p = post({ id: 'kor-1' });
  await u.skrivPagaende(p);
  const x = utkast();
  await assert.rejects(u.avsluta({ ...x, f: () => 1 }, 'kor-1'));
  assert.deepStrictEqual([(await u.hamta()).lage, (await u.hamtaPagaende()).post], ['tom', p], 'båda som före');
  const del = IDBObjectStore.prototype.delete;
  IDBObjectStore.prototype.delete = function () { throw new Error('borttagningen misslyckas'); };
  try { await assert.rejects(u.avsluta(x, 'kor-1')); } finally { IDBObjectStore.prototype.delete = del; }
  assert.deepStrictEqual([(await u.hamta()).lage, (await u.hamtaPagaende()).lage], ['tom', 'ok'], 'aktuellt skrivs inte utan borttagningen');
  await u.avsluta(x, 'kor-1');
  assert.deepStrictEqual([await u.hamta(), await u.hamtaPagaende()], [{ lage: 'ok', utkast: x }, { lage: 'tom' }]);
  assert.equal((await raAkt(u)).version, 1);
});

test('taBortPagaende (felstart): den egna och ett oläsbart tas bort', async () => {
  const { u } = await miljo();
  await u.skrivPagaende(post({ id: 'kor-1' }));
  await u.taBortPagaende('kor-1');
  assert.deepStrictEqual(await u.hamtaPagaende(), { lage: 'tom' });
  await sattPag(u, { version: 7 });
  await u.taBortPagaende('kor-1');
  assert.deepStrictEqual(await u.hamtaPagaende(), { lage: 'tom' });
});

test('startPagaende: tom, oläsbar, frågan upp till 3 timmar (även exakt) och när väggklockan gått bakåt', async () => {
  const { u } = await miljo();
  assert.deepStrictEqual(await start(u, T0), { lage: 'tom' });
  await sattPag(u, { version: 2 });
  assert.deepStrictEqual(await start(u, T0), { lage: 'olasbar' });
  const p = post();
  await u.skrivPagaende(p);
  const fraga = { lage: 'fraga', post: p, text: 'Syntetisk styrka pågår – Bänkpress, varv 2 av 3' };
  assert.deepStrictEqual(await start(u, p.sparadMs + 60000), fraga);
  assert.deepStrictEqual(await start(u, p.sparadMs + GRANS_MS), fraga, 'exakt 3 timmar');
  assert.deepStrictEqual(await start(u, p.sparadMs - 10 * GRANS_MS), fraga, 'klockan bakåt: åldern 0');
  assert.deepStrictEqual(await u.hamtaPagaende(), { lage: 'ok', post: p }, 'frågan ändrar ingenting');
});

test('startPagaende över 3 timmar: avslutat vid den sparade tiden, skrivet som aktuellt i samma transaktion, korning_id en gång', async () => {
  const { u, logg } = await miljo();
  const p = post();
  await u.skrivPagaende(p);
  let n = 0;
  assert.deepStrictEqual(await start(u, p.sparadMs + GRANS_MS + 1, { uuid: () => { n++; return UUID; } }), { lage: 'avslutad' });
  assert.equal(n, 1);
  assert.deepStrictEqual(await u.hamtaPagaende(), { lage: 'tom' });
  const { utkast: x } = await u.hamta();
  assert.equal(x.korning_id, UUID);
  assert.deepStrictEqual([x.klamt.slutMs, x.klamt.total, x.klamt.paus, x.appversion], [p.sparadMs, 140, 0, 'syntetisk-v24']);
  assert.equal((await sparaVidStart({ utkastlagring: u, logglagring: logg, ovningar: OV })).lage, 'sparad');
  const [lp] = await logg.allaKorningar();
  assert.deepStrictEqual([lp.korning_id, lp.avslut, lp.total_tid_s, lp.sandning.lage], [UUID, 'avbruten', 140, 'vantar']);
  assert.deepStrictEqual(await start(u, p.sparadMs + GRANS_MS + 1), { lage: 'tom' });
  assert.equal((await logg.allaKorningar()).length, 1);
});

test('startPagaende över 3 timmar med under 60 s aktiv tid: borttaget utan post', async () => {
  const { u } = await miljo();
  await u.skrivPagaende(post({ handelser: [['klar', 30]], klockaS: 50 }));
  assert.deepStrictEqual(await start(u, T0 + 50000 + GRANS_MS + 1), { lage: 'borttagen' });
  assert.deepStrictEqual([await u.hamtaPagaende(), await u.hamta()], [{ lage: 'tom' }, { lage: 'tom' }]);
});

test('startPagaende över 3 timmar när aktuellt redan finns: båda står kvar (vantar)', async () => {
  const { u } = await miljo();
  const x = utkast(), p = post();
  await u.skriv(x);
  await u.skrivPagaende(p);
  assert.deepStrictEqual(await start(u, p.sparadMs + GRANS_MS + 1), { lage: 'vantar' });
  assert.deepStrictEqual([await u.hamta(), await u.hamtaPagaende()], [{ lage: 'ok', utkast: x }, { lage: 'ok', post: p }]);
  assert.equal(PAGAENDE_TEXT.vantar, 'Ett pågående pass väntar på att sparas – appen försöker igen nästa gång den öppnas.');
});

test('avbrott mitt i: transaktionen avbryts ⇒ inget ändrat, nästa start ger en enda post', async () => {
  const { u, logg } = await miljo();
  const p = post();
  await u.skrivPagaende(p);
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (v, k) { if (k === 'aktuellt') throw new Error('avbrott'); return put.call(this, v, k); };
  try { assert.deepStrictEqual(await start(u, p.sparadMs + GRANS_MS + 1), { lage: 'fel' }); } finally { IDBObjectStore.prototype.put = put; }
  assert.deepStrictEqual([await u.hamta(), (await u.hamtaPagaende()).post], [{ lage: 'tom' }, p]);
  const ny = '2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f';
  for (let i = 0; i < 2; i++) {   // appen stängs efter avslutet och öppnas igen: sparaVidStart sparar, inget nytt avslut
    await sparaVidStart({ utkastlagring: u, logglagring: logg, ovningar: OV });
    await start(u, p.sparadMs + GRANS_MS + 1, { uuid: () => ny });
  }
  await sparaVidStart({ utkastlagring: u, logglagring: logg, ovningar: OV });
  assert.deepStrictEqual((await logg.allaKorningar()).map(x => x.korning_id), [ny]);
});

test('ordningen vid start (Per): aktuellt och ett gammalt pagaende samtidigt ⇒ två poster efter en start', async () => {
  const { u, logg } = await miljo();
  const x = utkast(), p = post();
  await u.skriv(x);
  await u.skrivPagaende(p);
  assert.equal((await sparaVidStart({ utkastlagring: u, logglagring: logg, ovningar: OV })).lage, 'sparad');
  assert.equal((await start(u, p.sparadMs + GRANS_MS + 1)).lage, 'avslutad');
  assert.equal((await sparaVidStart({ utkastlagring: u, logglagring: logg, ovningar: OV })).lage, 'sparad');
  assert.deepStrictEqual((await logg.allaKorningar()).map(y => y.korning_id).sort(), [UUID, x.korning_id].sort());
  assert.deepStrictEqual([await u.hamta(), await u.hamtaPagaende()], [{ lage: 'tom' }, { lage: 'tom' }]);
});

test('avslutaGammal: har posten bytts sedan den lästes (ett nytt pass har startat) står den nya kvar', async () => {
  const { u } = await miljo();
  const gammal = post({ id: 'gammal' }), ny = post({ id: 'ny', klockaS: 5, sparadMs: T0 + 4 * GRANS_MS });
  await u.skrivPagaende(gammal);
  await u.skrivPagaende(ny, { ersatt: true });
  assert.equal(await u.avslutaGammal(gammal, utkast()), 'tom');
  assert.deepStrictEqual([await u.hamta(), (await u.hamtaPagaende()).post], [{ lage: 'tom' }, ny]);
  assert.equal(await u.avslutaGammal({ ...ny, sparadMs: 1 }, utkast()), 'tom', 'samma id men annan sparad tid');
  assert.equal(await u.avslutaGammal({ ...ny, id: 'annan' }, utkast()), 'tom', 'annat id men samma sparade tid');
  assert.equal((await u.hamtaPagaende()).post.id, 'ny');
});

test('startPagaende kastar aldrig: läsfel eller ingen lagring ⇒ fel', async () => {
  assert.deepStrictEqual(await start({ hamtaPagaende: async () => { throw new Error('x'); } }, T0), { lage: 'fel' });
  assert.deepStrictEqual(await start(null, T0), { lage: 'fel' });
  assert.equal(PAGAENDE_TEXT.olasbar, 'Ett pågående pass kunde inte läsas – det skrivs över när nästa pass startar.');
  assert.equal(PAGAENDE_TEXT.fel, 'Ett pågående pass kunde inte läsas in – appen försöker igen nästa gång den öppnas.');
  assert.deepStrictEqual(Object.keys(PAGAENDE_TEXT).sort(), ['fel', 'olasbar', 'vantar']);
});

test('återställningen vägrar när ett pågående pass finns, även oläsbart; läsfel vägrar', async () => {
  const idb = new IDBFactory();
  const lagring = await oppnaH3(idb), logglagring = await oppnaLogg(idb), u = await oppna(idb);
  const lasKalla = () => null;
  assert.equal(await tomOrsak({ lasKalla, lagring, logglagring, utkastlagring: u }), null);
  await sattPag(u, { version: 9 });
  assert.equal(await tomOrsak({ lasKalla, lagring, logglagring, utkastlagring: u }), 'pagaende');
  await u.skrivPagaende(post());
  assert.equal(await tomOrsak({ lasKalla, lagring, logglagring, utkastlagring: u }), 'pagaende');
  assert.equal(await tomOrsak({ lasKalla, lagring, logglagring, utkastlagring: { hamta: async () => ({ lage: 'tom' }), hamtaPagaende: async () => { throw new Error('x'); } } }), 'lagring');
  const text = await exporttext(await fyll(await k6rMiljo()));
  const r = await aterstall({ text, lasKalla, lagring, logglagring, utkastlagring: u, storage: { setItem: () => assert.fail('skrev hiitrun2') } });
  assert.deepStrictEqual(r, { ok: false, vagran: 'pagaende' });
  assert.equal(resultatText(r), 'Appen är inte tom: Ett pass pågår – öppna appen och fortsätt eller avsluta det. Inget har skrivits.');
  assert.deepStrictEqual([(await lagring.dumpa()).pass, (await logglagring.dumpa()).logg], [[], []]);
});
