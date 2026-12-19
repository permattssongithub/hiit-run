/* K8 commit 3 (D50): första gången synken konfigureras frågar appen en gång "Skicka även n äldre
   pass?" om väntande poster med slut före aktiveringen. Nej ⇒ lage "ej", skickas aldrig; Ja ⇒ de
   väntar. Frågan ställs före sparandet, så kön kan inte skicka innan svaret finns, och bara när
   ingen konfigurationspost finns (Ta bort lämnar posten kvar) – även efter omstart.
   Efterliknar telefonen: tre väntande poster, två från 2026-12-12 och en från 2026-12-19 med vikter. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aktivera, aldreAttFraga, fragaText, skapaKo } from '../js/synk.js';
import { post } from './hjalp/k6r.js';
import { miljoK8, falskFetch, VARDEN } from './hjalp/k8.js';

const AKTIVERING = Date.UTC(2026, 11, 19, 18, 0);
async function telefonen(idb) {
  const m = await miljoK8(idb);
  const poster = [post(1, Date.UTC(2026, 11, 12, 6, 0)), post(2, Date.UTC(2026, 11, 12, 17, 0)), post(3, Date.UTC(2026, 11, 19, 6, 0))];
  poster[0].vikter = []; poster[1].vikter = [];
  for (const p of poster) await m.loggDb.sparaKorning(p);
  return m;
}
const svar = ja => { const f = async text => { f.fragor.push(text); return ja; }; f.fragor = []; return f; };
const lagen = async m => (await m.loggDb.allaKorningar()).map(p => p.sandning.lage);

test('tre väntande före aktiveringen, Nej: frågan visar 3, alla tre får ej och skickas aldrig', async () => {
  const m = await telefonen();
  assert.ok((await m.loggDb.allaKorningar())[2].vikter.length > 0, 'posten från 2026-12-19 har vikter');
  const fraga = svar(false);
  const k = await aktivera({ ...m, varden: VARDEN, fraga, nu: () => AKTIVERING });
  assert.deepStrictEqual(fraga.fragor, ['Skicka även 3 äldre pass?']);
  assert.equal(k.adress, VARDEN.adress);
  assert.deepStrictEqual(await lagen(m), ['ej', 'ej', 'ej']);
  const fetch = falskFetch();
  assert.deepStrictEqual(await skapaKo({ ...m, fetch, nu: () => AKTIVERING + 86400000 }).kor({ tvinga: true }), { korde: true, forsok: 0 });
  assert.equal(fetch.anrop.length, 0);
});

test('Ja: de tre väntar kvar och skickas äldst först', async () => {
  const m = await telefonen();
  const fraga = svar(true);
  await aktivera({ ...m, varden: VARDEN, fraga, nu: () => AKTIVERING });
  assert.deepStrictEqual(fraga.fragor, ['Skicka även 3 äldre pass?']);
  assert.deepStrictEqual(await lagen(m), ['vantar', 'vantar', 'vantar']);
  const fetch = falskFetch();
  assert.deepStrictEqual(await skapaKo({ ...m, fetch, nu: () => AKTIVERING }).kor(), { korde: true, forsok: 3 });
  assert.deepStrictEqual(fetch.anrop.map(a => JSON.parse(a.init.body).korning_id), (await m.loggDb.allaKorningar()).map(p => p.korning_id));
});

test('frågan ställs bara en gång, även efter omstart, ändrad token och Ta bort', async () => {
  const m = await telefonen();
  const fraga = svar(true);
  await aktivera({ ...m, varden: VARDEN, fraga, nu: () => AKTIVERING });
  m.loggDb.stang(); m.konfigDb.stang();
  const om = await miljoK8(m.idb);
  await om.loggDb.sparaKorning(post(4, AKTIVERING + 3600000));
  await aktivera({ ...om, varden: { ...VARDEN, token: 'syntetisk-token-ny' }, fraga, nu: () => AKTIVERING + 86400000 });
  await om.konfigDb.taBort();
  await aktivera({ ...om, varden: VARDEN, fraga, nu: () => AKTIVERING + 2 * 86400000 });
  assert.equal(fraga.fragor.length, 1);
  assert.deepStrictEqual(await lagen(om), ['vantar', 'vantar', 'vantar', 'vantar']);
});

test('ingen fråga utan äldre väntande poster; ogiltiga värden ger ingen fråga och sparar inget', async () => {
  const tom = await miljoK8();
  const fraga = svar(false);
  await aktivera({ ...tom, varden: VARDEN, fraga, nu: () => AKTIVERING });
  assert.equal(fraga.fragor.length, 0);
  const m = await telefonen();
  await assert.rejects(aktivera({ ...m, varden: { ...VARDEN, adress: 'http://resultat.exempel.invalid/a' }, fraga, nu: () => AKTIVERING }), /https-adress/);
  await assert.rejects(aktivera({ ...m, varden: { ...VARDEN, testadress: '' }, fraga, nu: () => AKTIVERING }), /https-adress/);
  await assert.rejects(aktivera({ ...m, varden: { ...VARDEN, token: ' ' }, fraga, nu: () => AKTIVERING }), /Token saknas/);
  assert.equal(fraga.fragor.length, 0);
  assert.equal(await m.konfigDb.hamta(), null);
  assert.deepStrictEqual(await lagen(m), ['vantar', 'vantar', 'vantar']);
});

test('aldreAttFraga: bara väntande (även utan sandning) med slut före aktiveringen', () => {
  const p = (lage, slut) => ({ korning_id: `${lage}-${slut}`, slut, ...(lage ? { sandning: { lage } } : {}) });
  const fore = '2026-12-19T17:59:59.999Z', efter = '2026-12-19T18:00:00.000Z';
  const lista = [p('vantar', fore), p(null, fore), p('vantar', efter), p('igen', fore), p('stopp', fore), p('klar', fore), p('ogiltig', fore), p('ej', fore)];
  assert.deepStrictEqual(aldreAttFraga(lista, AKTIVERING).map(x => x.korning_id), [`vantar-${fore}`, `null-${fore}`]);
  assert.equal(fragaText(1), 'Skicka även 1 äldre pass?');
});

test('frågan ställs före sparandet: under frågan finns ingen konfiguration och kön skickar ingenting', async () => {
  const m = await telefonen();
  const fetch = falskFetch();
  const ko = skapaKo({ ...m, fetch, nu: () => AKTIVERING });
  const under = [];
  const fraga = async () => { under.push(await m.konfigDb.hamta(), await ko.kor()); return true; };
  await aktivera({ ...m, varden: VARDEN, fraga, nu: () => AKTIVERING });
  assert.deepStrictEqual(under, [null, { korde: false, forsok: 0 }]);
  assert.equal(fetch.anrop.length, 0);
});
