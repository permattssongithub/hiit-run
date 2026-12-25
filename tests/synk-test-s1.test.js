/* S1 (D52, D64): Testa anslutning godtar även 200 – tjänsten svarar med Dagens pass på adressen för test.
   200 och 204 ger "Ansluten – token godtagen"; övriga 2xx är oväntade. Anropet och F6 oförändrade. Bara falsk fetch. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testaAnslutning } from '../js/synk.js';
import { miljoK8, falskFetch, VARDEN } from './hjalp/k8.js';

const FALL = [
  [200, 'Ansluten – token godtagen'], [204, 'Ansluten – token godtagen'],
  [201, 'Oväntat svar från tjänsten'], [206, 'Oväntat svar från tjänsten'], [299, 'Oväntat svar från tjänsten'],
];

test('S1: 200 och 204 är anslutna, andra 2xx oväntade; anropet oförändrat; inga värden i texten', async () => {
  for (const [svar, text] of FALL) {
    const m = await miljoK8();
    await m.konfigDb.spara(VARDEN);
    const fetch = falskFetch([svar]);
    assert.equal(await testaAnslutning({ konfigDb: m.konfigDb, fetch }), text, String(svar));
    assert.equal(fetch.anrop.length, 1);
    assert.equal(fetch.anrop[0].url, VARDEN.testadress);
    const { signal, ...init } = fetch.anrop[0].init;   // S8a (D69): tidsgräns
    assert.deepStrictEqual(init, { method: 'GET', headers: { Authorization: `Bearer ${VARDEN.token}` }, redirect: 'error', cache: 'no-store' });
    assert.ok(signal instanceof AbortSignal);
    for (const s of [VARDEN.adress, VARDEN.testadress, VARDEN.token, String(svar)]) assert.ok(!text.includes(s), s);
  }
});
