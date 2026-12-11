/* K6 D: kuvertsträngens storlek (≤ 262144 byte UTF-8) och att den skapas en gång. Syntetiska kuvert. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serialisera, storlekOk, byteLangd, MAX_BYTE } from '../js/resultat.js';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';

const BAS = {
  format: 'suffr-resultat', formatversion: 1, korning_id: '0b5c6d7e-8f90-4a1b-9c2d-3e4f5a6b7c8d', appversion: 'hiitrun-v11',
  start: '2027-05-02T04:30:00.000Z', slut: '2027-05-02T05:15:00.000Z', total_tid_s: 2580, avslut: 'klar', tempo_s_per_km: null, paus_s: 120,
  segment: [{ typ: 'amrap', resultat: 'varv', varv: 7, ovningar: 2 }],
};
/* Kuvert vars sträng blir exakt n byte (namnet fylls ut med tecknet c). */
function medLangd(n, c = 'a') {
  const tom = JSON.stringify({ ...BAS, pass: { kalla: 'bib', id: 'p', namn: '' } });
  const per = byteLangd(c);
  const fyll = n - byteLangd(tom);
  assert.equal(fyll % per, 0);
  return { ...BAS, pass: { kalla: 'bib', id: 'p', namn: c.repeat(fyll / per) } };
}

test('exakt 262144 byte godkänns och extrafälten behålls', () => {
  assert.equal(MAX_BYTE, 262144);
  const k = medLangd(262144);
  const text = serialisera(k);
  assert.equal(byteLangd(text), 262144);
  assert.equal(storlekOk(text), true);
  assert.deepStrictEqual(JSON.parse(text), k);
});

test('262145 byte fälls', () => {
  assert.equal(storlekOk(JSON.stringify(medLangd(262145))), false);
  assert.equal(storlekOk('a'.repeat(262145)), false);
  assert.equal(storlekOk('a'.repeat(262144)), true);
});

test('byte räknas i UTF-8: å är 2 byte', () => {
  assert.equal(byteLangd('å'), 2);
  assert.equal(storlekOk('å'.repeat(131072)), true);
  assert.equal(storlekOk('å'.repeat(131072) + 'a'), false);
  assert.equal(storlekOk(JSON.stringify(medLangd(262145, 'å'))), false);
});

test('för stort kuvert: de okända fälten tas bort och kärnan passerar kontrollen', () => {
  const k = medLangd(262145);
  const text = serialisera(k);
  assert.ok(storlekOk(text));
  assert.deepStrictEqual(Object.keys(JSON.parse(text)), ['format', 'formatversion', 'korning_id', 'appversion', 'start', 'slut', 'total_tid_s', 'avslut', 'tempo_s_per_km', 'paus_s']);
  assert.equal(kontrolleraResultat(text), null);
});

test('strängen skapas en gång och är exakt stringify-utdata', () => {
  let n = 0;
  const räknad = o => { n++; return JSON.stringify(o); };
  const text = serialisera(BAS, räknad);
  assert.equal(n, 1);
  assert.equal(text, JSON.stringify(BAS));
});
