/* S8a (D69): tidsgräns för sändningen. POST får AbortSignal.timeout(20000), Testa anslutning
   AbortSignal.timeout(10000), som hamtaDagens. Tidsgräns = nätfel: POST ger igen med backoff och kön blir
   klar (nästa utlösare skickar strängen byte-identiskt); Testa ger nätfelstexten. Saknas
   AbortSignal.timeout körs anropet utan gräns, som förut. Signalen styrs av testet, ingen verklig väntan. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skapaKo, testaAnslutning } from '../js/synk.js';
import { post } from './hjalp/k6r.js';
import { miljoK8, VARDEN } from './hjalp/k8.js';

const NU = Date.UTC(2027, 4, 10, 6, 0);
const NATFEL = 'Nås inte – är WG eller hemmets wifi på?';

/* AbortSignal.timeout ersatt: fångar ms och ger en signal som testet avbryter med gransen(). */
function styrdTid() {
  const orig = AbortSignal.timeout, ms = [], ctl = [];
  AbortSignal.timeout = t => { ms.push(t); const c = new AbortController(); ctl.push(c); return c.signal; };
  return { ms, gransen: () => ctl.forEach(c => c.abort(new DOMException('tidsgräns', 'TimeoutError'))), aterstall: () => { AbortSignal.timeout = orig; } };
}
/* Svarar aldrig, men lyder signalen; svar[] används när listan inte är tom. */
function hangandeFetch(svar = []) {
  const anrop = [];
  const f = (url, init) => {
    anrop.push({ url, init });
    if (svar.length) return Promise.resolve({ status: svar.shift() });
    return new Promise((_, fel) => init?.signal?.addEventListener('abort', () => fel(init.signal.reason)));
  };
  f.anrop = anrop;
  return f;
}

test('POST: tidsgräns 20 s; tidsgräns ger igen med backoff, kön blir klar; nästa utlösare skickar samma sträng', async () => {
  const tid = styrdTid();
  try {
    const m = await miljoK8();
    await m.loggDb.sparaKorning(post(1));
    await m.loggDb.sparaKorning(post(2));
    await m.konfigDb.spara(VARDEN);
    const fetch = hangandeFetch();
    let t = NU;
    const ko = skapaKo({ loggDb: m.loggDb, konfigDb: m.konfigDb, fetch, nu: () => t });
    const k1 = ko.kor();
    await new Promise(r => setTimeout(r, 30));
    assert.equal(fetch.anrop.length, 1);
    assert.deepStrictEqual(tid.ms, [20000]);
    assert.ok(fetch.anrop[0].init.signal instanceof AbortSignal);
    const k2 = ko.kor();   // under det hängande anropet: exakt en körning till
    tid.gransen();
    assert.deepStrictEqual(await k1, { korde: true, forsok: 1 });
    let [a, b] = await m.loggDb.allaKorningar();
    assert.deepStrictEqual(a.sandning, { lage: 'igen', http: null, forsok: 1, senast: NU, nasta: NU + 30000 });
    assert.equal(b.sandning?.lage ?? 'vantar', 'vantar', 'första igen avslutar körningen (D47)');
    /* Körningen till: a är inte förfallen, b skickas och hänger också; dess gräns ger igen. */
    assert.ok(await (async () => { for (let i = 0; i < 100 && fetch.anrop.length < 2; i++) await new Promise(r => setTimeout(r, 10)); return fetch.anrop.length === 2; })());
    assert.deepStrictEqual(tid.ms, [20000, 20000]);
    tid.gransen();
    assert.deepStrictEqual(await k2, { korde: true, forsok: 1 });
    [a, b] = await m.loggDb.allaKorningar();
    assert.equal(b.sandning.lage, 'igen');
    assert.equal(fetch.anrop.length, 2);

    /* Nästa utlösare efter backoff: samma sträng, byte-identisk, nu med svar. */
    const svarande = hangandeFetch([201, 201]);
    t = NU + 30000;
    const ko2 = skapaKo({ loggDb: m.loggDb, konfigDb: m.konfigDb, fetch: svarande, nu: () => t });
    assert.deepStrictEqual(await ko2.kor(), { korde: true, forsok: 2 });
    assert.equal(svarande.anrop[0].init.body, a.strang);
    assert.equal(svarande.anrop[0].init.body, fetch.anrop[0].init.body);
    assert.deepStrictEqual((await m.loggDb.allaKorningar()).map(p => p.sandning.lage), ['klar', 'klar']);
  } finally { tid.aterstall(); }
});

test('Testa anslutning: tidsgräns 10 s; tidsgräns ger nätfelstexten', async () => {
  const tid = styrdTid();
  try {
    const m = await miljoK8();
    await m.konfigDb.spara(VARDEN);
    const fetch = hangandeFetch();
    const svar = testaAnslutning({ konfigDb: m.konfigDb, fetch });
    await new Promise(r => setTimeout(r, 30));
    assert.deepStrictEqual(tid.ms, [10000]);
    assert.ok(fetch.anrop[0].init.signal instanceof AbortSignal);
    tid.gransen();
    assert.equal(await svar, NATFEL);
  } finally { tid.aterstall(); }
});

test('utan AbortSignal.timeout: POST och Testa utan signal, som förut', async () => {
  const orig = AbortSignal.timeout;
  AbortSignal.timeout = undefined;
  try {
    const m = await miljoK8();
    await m.loggDb.sparaKorning(post(1));
    await m.konfigDb.spara(VARDEN);
    const fetch = hangandeFetch([201, 204]);
    const ko = skapaKo({ loggDb: m.loggDb, konfigDb: m.konfigDb, fetch, nu: () => NU });
    assert.deepStrictEqual(await ko.kor(), { korde: true, forsok: 1 });
    assert.equal(await testaAnslutning({ konfigDb: m.konfigDb, fetch }), 'Ansluten – token godtagen');
    for (const a of fetch.anrop) assert.ok(!('signal' in a.init), a.init.method);
  } finally { AbortSignal.timeout = orig; }
});
