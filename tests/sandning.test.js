/* K6 E: js/sandning.js mot en fejkad fetch. Bara syntetiska adresser under .invalid och en
   ogenomskinlig syntetisk token (D29); inget nätverk. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skicka, skaSkickas, utfall, backoff } from '../js/sandning.js';

const ADRESS = 'https://exempel.invalid/';
const TOKEN = 'syntetisk-token-0000';
/* Medvetet icke-kanonisk (blanksteg, 1.50): en omserialisering skulle ändra bytes. */
const STRANG = '{ "format": "suffr-resultat", "namn": "Löp å ä ö", "tal": 1.50 }';
const post = (sandning) => ({ korning_id: 'k', strang: STRANG, ...(sandning ? { sandning } : {}) });
function fejk(svar) {
  const anrop = [];
  const fetch = async (url, init) => { anrop.push({ url, init }); if (svar instanceof Error) throw svar; return { status: svar }; };
  return { fetch, anrop };
}
const opt = (f, o = {}) => ({ fetch: f.fetch, adress: ADRESS, token: TOKEN, nu: 1000, konfigNr: 3, ...o });

test('tabell: varje HTTP-utfall och nätfel ger rätt läge', async () => {
  const tabell = [[201, 'klar'], [200, 'klar'], [401, 'stopp'], [400, 'stopp'], [403, 'stopp'], [404, 'stopp'], [405, 'stopp'],
    [409, 'slutgiltig'], [413, 'slutgiltig'], [422, 'slutgiltig'], [408, 'igen'], [429, 'igen'],
    [500, 'igen'], [502, 'igen'], [503, 'igen'], [599, 'igen'], [new TypeError('nätfel'), 'igen']];
  for (const [svar, lage] of tabell) {
    const f = fejk(svar);
    const s = await skicka(post(), opt(f));
    assert.equal(s.lage, lage, String(svar));
    assert.equal(s.http, svar instanceof Error ? null : svar);
    assert.equal(utfall(svar instanceof Error ? null : svar), lage);
    assert.equal(f.anrop.length, 1);
  }
});

test('anropet: POST till den injicerade adressen med Authorization exakt "Bearer <token>"', async () => {
  const f = fejk(201);
  await skicka(post(), opt(f));
  const { url, init } = f.anrop[0];
  assert.equal(url, ADRESS);
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.Authorization, 'Bearer syntetisk-token-0000');
});

test('sparat === skickat: kroppen är den sparade strängen, även vid omsändning', async () => {
  const f = fejk(503);
  const p = post();
  const s1 = await skicka(p, opt(f));
  await skicka({ ...p, sandning: s1 }, opt(f, { nu: s1.nasta }));
  assert.equal(f.anrop.length, 2);
  for (const a of f.anrop) assert.equal(a.init.body, STRANG);
  assert.ok(f.anrop.every(a => typeof a.init.body === 'string'));
});

test('skaSkickas: vantar ja; klar, slutgiltig och ogiltig aldrig', () => {
  const o = { nu: 1e12, konfigNr: 99 };
  assert.equal(skaSkickas(post(), o), true);
  assert.equal(skaSkickas(post({ lage: 'vantar' }), o), true);
  for (const lage of ['klar', 'slutgiltig', 'ogiltig']) assert.equal(skaSkickas(post({ lage }), o), false, lage);
});

test('stopp (401 och övriga 4xx): ingen omsändning förrän konfigNr (adress/token) ändrats; ingen token sparas', async () => {
  for (const status of [401, 404]) {
    const s = await skicka(post(), opt(fejk(status), { konfigNr: 3 }));
    assert.deepStrictEqual({ lage: s.lage, konfigNr: s.konfigNr }, { lage: 'stopp', konfigNr: 3 });
    assert.ok(!JSON.stringify(s).includes(TOKEN));
    assert.equal(skaSkickas(post(s), { nu: 1e12, konfigNr: 3 }), false);
    assert.equal(skaSkickas(post(s), { nu: 1e12, konfigNr: 4 }), true);
  }
});

test('igen: inte före nästa försökstid, men därefter', async () => {
  const s = await skicka(post(), opt(fejk(500), { nu: 1000 }));
  assert.equal(s.nasta, 1000 + 30000);
  assert.equal(skaSkickas(post(s), { nu: 30999, konfigNr: 3 }), false);
  assert.equal(skaSkickas(post(s), { nu: 31000, konfigNr: 3 }), true);
});

test('backoff: 30 s, fördubblas per försök, högst 1 h; försöken räknas', async () => {
  assert.deepStrictEqual([0, 1, 2, 3, 6, 7, 20].map(backoff), [30000, 60000, 120000, 240000, 1920000, 3600000, 3600000]);
  let s = await skicka(post(), opt(fejk(429), { nu: 0 }));
  s = await skicka(post(s), opt(fejk(429), { nu: s.nasta }));
  assert.equal(s.forsok, 2);
  assert.equal(s.nasta, 30000 + 60000);
});

test('ogiltig (D28): skickas aldrig, läget står kvar', async () => {
  const f = fejk(201);
  const fore = { lage: 'ogiltig', fel: 'falt:paus_s' };
  assert.deepStrictEqual(await skicka(post(fore), opt(f)), fore);
  assert.equal(f.anrop.length, 0);
});

test('klar och slutgiltig: posten ändras inte av skicka, utfallet kommer som nytt objekt', async () => {
  const p = post();
  const s = await skicka(p, opt(fejk(409)));
  assert.equal(s.lage, 'slutgiltig');
  assert.equal(p.sandning, undefined);
  assert.equal(skaSkickas(post(s), { nu: 1e12, konfigNr: 1e6 }), false);
});
