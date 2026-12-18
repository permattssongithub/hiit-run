/* K8 commit 1 (D45–D48): kölogik i sandning.js. konfigId är en sträng (UUID) och jämförs strikt.
   401 och övriga stopp-4xx stoppar hela kön; äldst först; ej förfallna hoppas över; Skicka nu
   (tvinga) räknar igen som förfallen men inte stopp. Syntetiska adresser under .invalid (D29). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skicka, skaSkickas, utfall, koStoppad, attSkicka } from '../js/sandning.js';

const A = '0b6f3c1e-8a52-4d1f-9c7e-2f4a1b3c5d6e';
const B = 'e7d9a2b4-1c3f-4e5a-8b6d-9f0a1c2e3b4d';
const ADRESS = 'https://exempel.invalid/resultat';
const TOKEN = 'syntetisk-token-k8a';
const post = (id, start, sandning) => ({ korning_id: id, start, strang: `{"k":"${id}"}`, ...(sandning ? { sandning } : {}) });

test('konfigId som UUID: samma id håller stoppet, ett annat släpper; jämförelsen är strikt', () => {
  const p = post('a', '2027-01-01T06:00:00Z', { lage: 'stopp', konfigId: A });
  assert.equal(skaSkickas(p, { nu: 1e12, konfigId: A }), false);
  assert.equal(skaSkickas(p, { nu: 1e12, konfigId: `${A}` }), false);
  assert.equal(skaSkickas(p, { nu: 1e12, konfigId: B }), true);
  const etta = post('b', '2027-01-01T06:00:00Z', { lage: 'stopp', konfigId: '1' });
  assert.equal(skaSkickas(etta, { nu: 1e12, konfigId: 1 }), true);
});

test('skicka: stopp sparar konfigId (401, 403, 404); 3xx ger igen', async () => {
  for (const status of [401, 403, 404]) {
    const s = await skicka(post('a', 'x'), { fetch: async () => ({ status }), adress: ADRESS, token: TOKEN, nu: 5, konfigId: A });
    assert.deepEqual({ lage: s.lage, konfigId: s.konfigId }, { lage: 'stopp', konfigId: A });
  }
  for (const status of [301, 302, 307]) assert.equal(utfall(status), 'igen');
});

test('skicka: exakt adressen (ingen token i URL eller query), redirect error, kroppen = strang', async () => {
  const anrop = [];
  await skicka(post('a', 'x'), { fetch: async (url, init) => { anrop.push([url, init]); return { status: 201 }; }, adress: ADRESS, token: TOKEN, nu: 5, konfigId: A });
  const [[url, init]] = anrop;
  assert.equal(url, ADRESS);
  assert.ok(!url.includes(TOKEN));
  assert.equal(init.redirect, 'error');
  assert.equal(init.body, '{"k":"a"}');
});

test('koStoppad: bara stopp med nuvarande konfigId stoppar kön', () => {
  const stopp = post('s', '2027-01-01T06:00:00Z', { lage: 'stopp', konfigId: A });
  assert.equal(koStoppad([post('v', 'x'), stopp], A), true);
  assert.equal(koStoppad([post('v', 'x'), stopp], B), false);
  assert.equal(koStoppad([post('v', 'x', { lage: 'igen', nasta: 0 })], A), false);
});

test('attSkicka: äldst först, väntande och förfallna igen; aldrig klar, slutgiltig, ogiltig eller ej', () => {
  const poster = [
    post('c', '2027-01-03T06:00:00Z'),
    post('a', '2027-01-01T06:00:00Z', { lage: 'vantar' }),
    post('b', '2027-01-02T06:00:00Z', { lage: 'igen', nasta: 100 }),
    post('d', '2027-01-04T06:00:00Z', { lage: 'igen', nasta: 999 }),
    post('k', '2027-01-00T06:00:00Z', { lage: 'klar' }),
    post('f', '2027-01-05T06:00:00Z', { lage: 'slutgiltig', http: 409 }),
    post('o', '2027-01-06T06:00:00Z', { lage: 'ogiltig', fel: 'g1' }),
    post('e', '2027-01-07T06:00:00Z', { lage: 'ej' }),
    post('g', '2027-01-08T06:00:00Z', { lage: 'stopp', konfigId: B }),
  ];
  const ord = poster.map(p => p.korning_id);
  assert.deepEqual(attSkicka(poster, { nu: 500, konfigId: A }).map(p => p.korning_id), ['a', 'b', 'c', 'g']);
  assert.deepEqual(poster.map(p => p.korning_id), ord);
});

test('attSkicka: tvinga (Skicka nu) tar med igen som inte förfallit, men inte stopp', () => {
  const poster = [post('d', '2027-01-04T06:00:00Z', { lage: 'igen', nasta: 999 }), post('a', '2027-01-01T06:00:00Z')];
  assert.deepEqual(attSkicka(poster, { nu: 500, konfigId: A }).map(p => p.korning_id), ['a']);
  assert.deepEqual(attSkicka(poster, { nu: 500, konfigId: A, tvinga: true }).map(p => p.korning_id), ['a', 'd']);
  const stoppad = [...poster, post('s', '2027-01-09T06:00:00Z', { lage: 'stopp', konfigId: A })];
  assert.deepEqual(attSkicka(stoppad, { nu: 500, konfigId: A, tvinga: true }), []);
  assert.deepEqual(attSkicka([post('s', 'x', { lage: 'stopp', konfigId: A })], { nu: 500, konfigId: A, tvinga: true }), []);
});
