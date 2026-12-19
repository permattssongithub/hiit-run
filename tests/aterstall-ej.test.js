/* K8 commit 3 (D50): mätningen att återställningen godtar lage "ej". Rundtur: poster med ej
   (och övriga lägen) → export → återställning i en tom miljö → samma sandning, och kön skickar
   dem inte. Röd om återställningens validering vägrar ett okänt lage. Syntetiska data (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aterstall } from '../js/aterstall.js';
import { exportera } from '../js/k3.js';
import { skapaKo } from '../js/synk.js';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { miljo, post, TID } from './hjalp/k6r.js';
import { falskFetch, VARDEN } from './hjalp/k8.js';

test('rundtur: lage ej (och stopp, igen, klar) överlever export och återställning, och ej skickas aldrig', async () => {
  const gammal = await miljo();
  const lagen = [{ lage: 'ej' }, { lage: 'ej' }, { lage: 'stopp', http: 401, forsok: 1, senast: 1, konfigId: 'x' }, { lage: 'igen', http: null, forsok: 1, senast: 1, nasta: 2 }, { lage: 'klar', http: 201, forsok: 1, senast: 1 }];
  for (let i = 0; i < lagen.length; i++) {
    const p = post(i + 1);
    await gammal.logglagring.sparaKorning(p);
    await gammal.logglagring.satSandning(p.korning_id, lagen[i]);
  }
  let text;
  await exportera({ lasKalla: gammal.lasKalla, lagring: gammal.lagring, tid: TID, logglagring: gammal.logglagring, dela: async f => { text = f.text; return true; } });
  assert.equal(JSON.parse(text).logg.filter(p => p.sandning.lage === 'ej').length, 2);
  const ny = await miljo();
  const r = await aterstall({ text, lasKalla: ny.lasKalla, lagring: ny.lagring, logglagring: ny.logglagring, storage: ny.ls });
  assert.equal(r.ok, true, JSON.stringify(r));
  const efter = await ny.logglagring.allaKorningar();
  assert.deepStrictEqual(efter.map(p => p.sandning), lagen);
  assert.deepStrictEqual(efter.map(p => p.strang), (await gammal.logglagring.allaKorningar()).map(p => p.strang));
  const konfigDb = await oppnaKonfig(ny.idb);
  await konfigDb.spara(VARDEN);
  const fetch = falskFetch();
  await skapaKo({ loggDb: ny.logglagring, konfigDb, fetch, nu: () => 3 }).kor({ tvinga: true });
  // stopp hörde till en annan konfiguration och igen är förfallen: de två skickas; ej och klar aldrig
  assert.deepStrictEqual(fetch.anrop.map(a => JSON.parse(a.init.body).korning_id), [efter[2].korning_id, efter[3].korning_id]);
});
