/* K8 commit 5 (D52, D46): testaAnslutning och nastaForsok i synk.js. Bara falsk fetch.
   Testa anslutning: GET mot adressen för test, Bearer-token, redirect error, cache no-store, ingen kropp;
   fasta texter utan HTTP-status; varken adress eller token i texterna; ändrar aldrig någon post. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testaAnslutning, nastaForsok, antalSkickaNu } from '../js/synk.js';
import { post } from './hjalp/k6r.js';
import { miljoK8, falskFetch, VARDEN } from './hjalp/k8.js';

const FALL = [
  [204, 'Ansluten – token godtagen'], [401, 'Token avvisad'], [403, 'Adressen eller appens ursprung avvisas'],
  [405, 'Fel adress för test'], ['natfel', 'Nås inte – är WG eller hemmets wifi på?'],
  [200, 'Ansluten – token godtagen'], [500, 'Oväntat svar från tjänsten'], [302, 'Oväntat svar från tjänsten'], [404, 'Oväntat svar från tjänsten'],
];

test('testaAnslutning: varje svar ger sin fasta text; anropet är exakt GET mot testadressen; inga värden i texten', async () => {
  for (const [svar, text] of FALL) {
    const m = await miljoK8();
    await m.loggDb.sparaKorning(post(1));
    await m.konfigDb.spara(VARDEN);
    const fetch = falskFetch([svar]);
    const fore = await m.loggDb.allaKorningar();
    assert.equal(await testaAnslutning({ konfigDb: m.konfigDb, fetch }), text, String(svar));
    assert.equal(fetch.anrop.length, 1);
    assert.equal(fetch.anrop[0].url, VARDEN.testadress);
    const { signal, ...init } = fetch.anrop[0].init;   // S8a (D69): tidsgräns
    assert.deepStrictEqual(init, { method: 'GET', headers: { Authorization: `Bearer ${VARDEN.token}` }, redirect: 'error', cache: 'no-store' });
    assert.ok(signal instanceof AbortSignal);
    for (const s of [VARDEN.adress, VARDEN.testadress, VARDEN.token, String(svar)]) assert.ok(!text.includes(s), s);
    assert.deepStrictEqual(await m.loggDb.allaKorningar(), fore, 'testet ändrar ingen post');
  }
});

test('testaAnslutning utan konfiguration (även efter Ta bort): fast text och ingen fetch', async () => {
  const m = await miljoK8();
  const fetch = falskFetch();
  assert.equal(await testaAnslutning({ konfigDb: m.konfigDb, fetch }), 'Synken är inte konfigurerad.');
  await m.konfigDb.spara(VARDEN);
  await m.konfigDb.taBort();
  assert.equal(await testaAnslutning({ konfigDb: m.konfigDb, fetch }), 'Synken är inte konfigurerad.');
  assert.equal(fetch.anrop.length, 0);
});

test('nastaForsok: tidigaste nasta bland igen; null utan igen eller när kön är stoppad med nuvarande konfigId', () => {
  const p = (lage, extra = {}) => ({ sandning: { lage, ...extra } });
  assert.equal(nastaForsok([], 'k'), null);
  assert.equal(nastaForsok([p('vantar'), p('klar'), p('ej')], 'k'), null);
  assert.equal(nastaForsok([p('igen', { nasta: 5000 }), p('igen', { nasta: 3000 }), p('vantar'), p('stopp', { konfigId: 'gammal' })], 'k'), 3000);
  assert.equal(nastaForsok([p('igen', { nasta: 3000 }), p('stopp', { konfigId: 'k' })], 'k'), null);
  assert.equal(nastaForsok([p('igen'), p('igen', { nasta: 7000 })], 'k'), 7000, 'igen utan nasta räknas inte');
  assert.equal(nastaForsok([p('klar', { nasta: 1000 }), p('igen', { nasta: 7000 })], 'k'), 7000, 'konstruerat: bara igen räknas');
});

test('antalSkickaNu: väntande och igen (även ej förfallen) räknas; stoppad kö ger 0; övriga lägen aldrig', () => {
  const p = (start, sandning) => ({ start, sandning });
  const lista = [p('a', { lage: 'vantar' }), p('b', { lage: 'igen', nasta: 9e15 }), p('c', { lage: 'klar' }), p('d', { lage: 'ej' }), p('e', { lage: 'ogiltig' }), p('f', { lage: 'slutgiltig' })];
  assert.equal(antalSkickaNu(lista, { nu: 0, konfigId: 'k' }), 2);
  assert.equal(antalSkickaNu([...lista, p('g', { lage: 'stopp', konfigId: 'k' })], { nu: 0, konfigId: 'k' }), 0);
  assert.equal(antalSkickaNu([...lista, p('g', { lage: 'stopp', konfigId: 'gammal' })], { nu: 0, konfigId: 'k' }), 3);
});
