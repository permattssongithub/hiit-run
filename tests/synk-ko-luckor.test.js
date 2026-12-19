/* K8 commit 3: två luckor som mut-K8c visade (överlevande mutanter "konfigurerad räcker med adress"
   och "tvinga för extra körningen tappas"). Bara falsk fetch och syntetiska värden. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skapaKo } from '../js/synk.js';
import { post } from './hjalp/k6r.js';
import { miljoK8, falskFetch, VARDEN, tills } from './hjalp/k8.js';

const NU = Date.UTC(2027, 4, 10, 6, 0);

test('konfiguration med adress men utan token: kön startar inte, ingen fetch', async () => {
  const m = await miljoK8();
  await m.loggDb.sparaKorning(post(1));
  const konfigDb = { hamta: async () => ({ adress: VARDEN.adress, testadress: VARDEN.testadress, token: null, konfigId: '00000000-0000-4000-8000-000000000001' }) };
  const fetch = falskFetch();
  assert.deepStrictEqual(await skapaKo({ loggDb: m.loggDb, konfigDb, fetch, nu: () => NU }).kor(), { korde: false, forsok: 0 });
  assert.equal(fetch.anrop.length, 0);
  assert.equal((await m.loggDb.allaKorningar())[0].sandning.lage, 'vantar');
});

test('Skicka nu under pågående körning: den extra körningen tvingar och skickar en igen som inte är förfallen', { timeout: 5000 }, async () => {
  const m = await miljoK8();
  const a = post(1), b = post(2);
  await m.loggDb.sparaKorning(a);
  await m.loggDb.sparaKorning(b);
  await m.loggDb.satSandning(b.korning_id, { lage: 'igen', http: 503, forsok: 1, senast: NU, nasta: NU + 600000 });
  await m.konfigDb.spara(VARDEN);
  const fetch = falskFetch([], { vanta: true });
  const ko = skapaKo({ loggDb: m.loggDb, konfigDb: m.konfigDb, fetch, nu: () => NU });
  const forsta = ko.kor();
  assert.ok(await tills(() => fetch.anrop.length > 0), 'första sändningen startade');
  const tvingad = ko.kor({ tvinga: true });
  let klara = false;
  Promise.all([forsta, tvingad]).then(() => { klara = true; });
  assert.ok(await tills(() => klara, { fetch }), 'körningarna blev klara');
  assert.deepStrictEqual(await forsta, { korde: true, forsok: 1 });
  assert.deepStrictEqual(await tvingad, { korde: true, forsok: 1 });
  assert.deepStrictEqual(fetch.anrop.map(x => x.init.body), [a.strang, b.strang]);
  assert.equal((await m.loggDb.hamtaKorning(b.korning_id)).sandning.lage, 'klar');
});
