/* K8 commit 3 (D46, D47): kön i synk.js. Bara falsk fetch – ingen riktig nätverkstrafik.
   Äldst först, en post i taget; första igen eller stopp avslutar körningen; en körning i taget,
   anrop under pågående körning ger exakt en körning till; ingen konfiguration ⇒ ingen körning. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { skapaKo } from '../js/synk.js';
import { post } from './hjalp/k6r.js';
import { miljoK8, falskFetch, VARDEN, tills } from './hjalp/k8.js';

const NU = Date.UTC(2027, 4, 10, 6, 0);
async function med(n, svar = [], opt = {}) {
  const m = await miljoK8();
  for (let i = 1; i <= n; i++) await m.loggDb.sparaKorning(post(i));
  const fetch = falskFetch(svar, opt);
  let t = NU;
  const ko = skapaKo({ loggDb: m.loggDb, konfigDb: m.konfigDb, fetch, nu: () => t });
  return { ...m, fetch, ko, satt: x => { t = x; } };
}
const lagen = async m => (await m.loggDb.allaKorningar()).map(p => p.sandning.lage);
const id = i => `0b5c6d7e-8f90-4a1b-9c2d-${String(i).padStart(12, '0')}`;

test('utan konfiguration startar kön inte: ingen fetch, inga ändrade poster (även efter Ta bort)', async () => {
  const m = await med(2);
  assert.deepStrictEqual(await m.ko.kor(), { korde: false, forsok: 0 });
  await m.konfigDb.spara(VARDEN);
  await m.konfigDb.taBort();
  assert.deepStrictEqual(await m.ko.kor({ tvinga: true }), { korde: false, forsok: 0 });
  assert.equal(m.fetch.anrop.length, 0);
  assert.deepStrictEqual(await lagen(m), ['vantar', 'vantar']);
});

test('anropet: POST till adressen, Bearer-token, redirect error, kroppen exakt strang; äldst först; klar sparas', async () => {
  const m = await med(3);
  const k = await m.konfigDb.spara(VARDEN);
  const poster = await m.loggDb.allaKorningar();
  assert.deepStrictEqual(await m.ko.kor(), { korde: true, forsok: 3 });
  assert.deepStrictEqual(m.fetch.anrop.map(a => a.init.body), poster.map(p => p.strang));
  for (const a of m.fetch.anrop) {
    assert.equal(a.url, VARDEN.adress);
    const { signal, ...init } = a.init;   // S8a (D69): tidsgräns
    assert.deepStrictEqual(init, { method: 'POST', headers: { Authorization: `Bearer ${VARDEN.token}`, 'Content-Type': 'application/json' }, redirect: 'error', body: a.init.body });
    assert.ok(signal instanceof AbortSignal);
    assert.ok(!a.url.includes(VARDEN.token));
  }
  const efter = await m.loggDb.allaKorningar();
  assert.deepStrictEqual(efter.map(p => p.sandning), poster.map(() => ({ lage: 'klar', http: 201, forsok: 1, senast: NU })));
  assert.deepStrictEqual(efter.map(p => p.strang), poster.map(p => p.strang));
  assert.equal(k.konfigId.length, 36);
  assert.deepStrictEqual(await m.ko.kor(), { korde: true, forsok: 0 });
  assert.equal(m.fetch.anrop.length, 3);
});

test('en post i taget: högsta samtidighet 1', { timeout: 5000 }, async () => {
  const m = await med(3, [], { vanta: true });
  await m.konfigDb.spara(VARDEN);
  const p = m.ko.kor();
  let klar = false;
  p.then(() => { klar = true; });
  assert.ok(await tills(() => klar, { fetch: m.fetch }), 'körningen blev klar');   // begränsad väntan: kan inte hänga
  await p;
  assert.equal(m.fetch.hogst(), 1);
  assert.equal(m.fetch.anrop.length, 3);
});

test('samtidiga anrop: exakt en körning till, varje post skickas en gång', { timeout: 5000 }, async () => {
  const m = await med(2, [], { vanta: true });
  await m.konfigDb.spara(VARDEN);
  let hamtningar = 0;
  const hamta = m.konfigDb.hamta;
  m.konfigDb.hamta = () => { hamtningar++; return hamta(); };
  const a = m.ko.kor(), b = m.ko.kor(), c = m.ko.kor();
  assert.equal(b, c, 'tredje anropet får samma extra körning');
  let klara = false;
  Promise.all([a, b, c]).then(() => { klara = true; });
  assert.ok(await tills(() => klara, { fetch: m.fetch }), 'körningarna blev klara');
  assert.deepStrictEqual(await a, { korde: true, forsok: 2 });
  assert.deepStrictEqual(await b, { korde: true, forsok: 0 });
  assert.equal(hamtningar, 2, 'två körningar');
  assert.equal(m.fetch.anrop.length, 2);
});

test('401 stoppar hela kön (D46) tills token ändras; därefter skickas alla', async () => {
  const m = await med(3, [401]);
  const k = await m.konfigDb.spara(VARDEN);
  assert.deepStrictEqual(await m.ko.kor(), { korde: true, forsok: 1 });
  assert.deepStrictEqual(await lagen(m), ['stopp', 'vantar', 'vantar']);
  assert.equal((await m.loggDb.hamtaKorning(id(1))).sandning.konfigId, k.konfigId);
  assert.deepStrictEqual(await m.ko.kor({ tvinga: true }), { korde: true, forsok: 0 });
  await m.konfigDb.spara({ ...VARDEN, token: 'syntetisk-token-ny' });
  assert.deepStrictEqual(await m.ko.kor(), { korde: true, forsok: 3 });
  assert.deepStrictEqual(await lagen(m), ['klar', 'klar', 'klar']);
  assert.equal(m.fetch.anrop[1].init.headers.Authorization, 'Bearer syntetisk-token-ny');
});

test('nätfel ger igen med nasta och avslutar körningen; ej förfallen hoppas över; tvinga eller tiden skickar', async () => {
  const m = await med(2, ['natfel']);
  await m.konfigDb.spara(VARDEN);
  assert.deepStrictEqual(await m.ko.kor(), { korde: true, forsok: 1 });
  assert.deepStrictEqual((await m.loggDb.hamtaKorning(id(1))).sandning, { lage: 'igen', http: null, forsok: 1, senast: NU, nasta: NU + 30000 });
  assert.deepStrictEqual(await lagen(m), ['igen', 'vantar']);
  assert.deepStrictEqual(await m.ko.kor(), { korde: true, forsok: 1 }, 'bara den väntande');
  assert.deepStrictEqual(await lagen(m), ['igen', 'klar']);
  assert.deepStrictEqual(await m.ko.kor({ tvinga: true }), { korde: true, forsok: 1 });
  assert.deepStrictEqual((await m.loggDb.hamtaKorning(id(1))).sandning, { lage: 'klar', http: 201, forsok: 2, senast: NU });
});

test('igen skickas när backoff löpt ut; 5xx ger igen och avslutar; 409 är slutgiltig och körningen fortsätter', async () => {
  const m = await med(3, [503, 409]);
  await m.konfigDb.spara(VARDEN);
  assert.deepStrictEqual(await m.ko.kor(), { korde: true, forsok: 1 });
  m.satt(NU + 29999);
  assert.deepStrictEqual(await m.ko.kor(), { korde: true, forsok: 2 }, '409 och nästa väntande');
  assert.deepStrictEqual(await lagen(m), ['igen', 'slutgiltig', 'klar']);
  m.satt(NU + 30000);
  assert.deepStrictEqual(await m.ko.kor(), { korde: true, forsok: 1 });
  assert.deepStrictEqual(await lagen(m), ['klar', 'slutgiltig', 'klar']);
});

test('ej, ogiltig, klar och slutgiltig skickas aldrig, inte heller med tvinga', async () => {
  const m = await med(4);
  await m.konfigDb.spara(VARDEN);
  const lagen0 = [{ lage: 'ej' }, { lage: 'ogiltig', fel: 'g1' }, { lage: 'klar', http: 201 }, { lage: 'slutgiltig', http: 409 }];
  for (let i = 0; i < 4; i++) await m.loggDb.satSandning(id(i + 1), lagen0[i]);
  assert.deepStrictEqual(await m.ko.kor({ tvinga: true }), { korde: true, forsok: 0 });
  assert.equal(m.fetch.anrop.length, 0);
});

test('synk.js: ingen console, ingen localStorage, ingen global fetch', () => {
  const kod = readFileSync(new URL('../js/synk.js', import.meta.url), 'utf8');
  for (const s of ['console', 'localStorage', 'globalThis', 'window', 'XMLHttpRequest']) assert.ok(!kod.includes(s), s);
});
