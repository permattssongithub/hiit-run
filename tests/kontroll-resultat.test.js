/* K6: js/kontroll-resultat.js – spegeln av mottagarens 13 regler i samma ordning (D26, D28).
   Per regel ett godkänt och ett fällt fall; första träff avgör. Bara syntetiska kuvert (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kontrolleraResultat as k } from '../js/kontroll-resultat.js';

const BAS = {
  format: 'suffr-resultat', formatversion: 1, korning_id: '9b2e4c1a-3d5f-4a6b-8c7d-0e1f2a3b4c5d', appversion: 'hiitrun-v11',
  start: '2027-05-02T04:30:00.000Z', slut: '2027-05-02T05:15:00.000Z', total_tid_s: 2580, avslut: 'klar', tempo_s_per_km: 318.4, paus_s: 120,
};
/* over: nya värden (undefined = fältet bort). raa: källtext för ett fält, t.ex. 1.0. */
function kuvert(over = {}, raa = {}) {
  const o = { ...BAS, ...over };
  const delar = [...new Set([...Object.keys(o), ...Object.keys(raa)])].filter(n => o[n] !== undefined || n in raa).map(n => `${JSON.stringify(n)}:${raa[n] ?? JSON.stringify(o[n])}`);
  return `{${delar.join(',')}}`;
}
const fall = (lista, kod) => { for (const x of lista) assert.equal(k(Array.isArray(x) ? kuvert(...x) : x), kod, JSON.stringify(x)); };
const godk = lista => fall(lista, null);
const djup = n => '['.repeat(n) + ']'.repeat(n);

test('fixturen: exempelkuvertet godkänns', () => {
  assert.equal(k(readFileSync(new URL('./fixtures/k6-kuvert-exempel.json', import.meta.url), 'utf8')), null);
});

test('regel 1 json: godkänt – nästlade extrafält och ändliga tal', () => {
  godk([[{}, { segment: `{"a":${djup(50)},"t":[1.5,-2,0]}` }], [{}, { tom: '[]' }]]);
});
test('regel 1 json: fällt – ogiltig JSON, NaN, Infinity, 1e400 i extrafält, ensam surrogat, för djupt', () => {
  fall(['', '{', '{"a":NaN}', '{"a":Infinity}', '{"a":-Infinity}', '\ud800{}', 7,
    [{}, { x: '1e400' }], [{}, { x: '-1e400' }], [{}, { x: '"\ud800"' }], [{}, { x: djup(1000) }]], 'json');
});

test('regel 2 kuvert: godkänt – objekt på toppnivån', () => { godk([[]]); });
test('regel 2 kuvert: fällt – lista, null, sträng, tal', () => { fall(['[]', 'null', '"x"', '1', 'true'], 'kuvert'); });

test('regel 3 format: godkänt – exakt "suffr-resultat"', () => { godk([[{ format: 'suffr-resultat' }]]); });
test('regel 3 format: fällt – annan text, saknas, fel typ', () => {
  fall([[{ format: 'Suffr-resultat' }], [{ format: 'suffr-resultat ' }], [{ format: undefined }], [{ format: 1 }]], 'falt:format');
});

test('regel 4 formatversion: godkänt – heltalet 1', () => { godk([[{ formatversion: 1 }]]); });
test('regel 4 formatversion: fällt – 1.0, 1e0, true, "1", 2, saknas', () => {
  fall([[{}, { formatversion: '1.0' }], [{}, { formatversion: '1e0' }], [{ formatversion: true }], [{ formatversion: '1' }], [{ formatversion: 2 }], [{ formatversion: undefined }]], 'falt:formatversion');
});

test('regel 5 korning_id: godkänt – crypto.randomUUID()', () => {
  godk([[{ korning_id: crypto.randomUUID() }], [{ korning_id: '00000000-0000-4000-8000-000000000000' }]]);
});
test('regel 5 korning_id: fällt – versaler, fel version, fel variant, för lång, saknas', () => {
  fall([[{ korning_id: '9B2E4C1A-3D5F-4A6B-8C7D-0E1F2A3B4C5D' }], [{ korning_id: '9b2e4c1a-3d5f-1a6b-8c7d-0e1f2a3b4c5d' }],
    [{ korning_id: '9b2e4c1a-3d5f-4a6b-cc7d-0e1f2a3b4c5d' }], [{ korning_id: '9b2e4c1a-3d5f-4a6b-8c7d-0e1f2a3b4c5d0' }],
    [{ korning_id: ' 9b2e4c1a-3d5f-4a6b-8c7d-0e1f2a3b4c5d' }], [{ korning_id: undefined }]], 'falt:korning_id');
});

test('regel 6 appversion: godkänt – 1 och 64 synliga ASCII-tecken', () => {
  godk([[{ appversion: '!' }], [{ appversion: '~'.repeat(64) }], [{ appversion: 'hiitrun-v11' }]]);
});
test('regel 6 appversion: fällt – tom, 65 tecken, blanksteg, å, tal', () => {
  fall([[{ appversion: '' }], [{ appversion: 'a'.repeat(65) }], [{ appversion: 'a b' }], [{ appversion: 'vå' }], [{ appversion: 11 }]], 'falt:appversion');
});

test('regel 7 start: godkänt – toISOString, offset ±hh:mm, utan sekunder', () => {
  godk([[{ start: new Date(Date.UTC(2027, 4, 2, 4, 30)).toISOString() }], [{ start: '2027-05-02T06:30:00+02:00' }], [{ start: '2027-05-02T04:30Z' }]]);
});
test('regel 7 start: fällt – utan offset, ogiltigt datum, över 64 tecken, fel typ', () => {
  fall([[{ start: '2027-05-02T04:30:00' }], [{ start: '2027-02-30T04:30:00Z' }], [{ start: '2027-05-02T24:00:00Z' }],
    [{ start: `2027-05-02T04:30:00.${'0'.repeat(50)}Z` }], [{ start: 1809657000000 }], [{ start: undefined }]], 'falt:start');
});

test('regel 8 slut: godkänt – slut = start', () => {
  godk([[{ slut: BAS.start, total_tid_s: 0, paus_s: 0 }]]);
});
test('regel 8 slut: fällt – före start, utan offset, saknas', () => {
  fall([[{ slut: '2027-05-02T04:29:59.999Z' }], [{ slut: '2027-05-02T05:15:00' }], [{ slut: undefined }]], 'falt:slut');
});

test('regel 9 total_tid_s: godkänt – heltal 0', () => { godk([[{ total_tid_s: 0 }]]); });
test('regel 9 total_tid_s: fällt – negativt, 2580.0, 2.58e3, bråk, bool, sträng, saknas', () => {
  fall([[{ total_tid_s: -1 }], [{}, { total_tid_s: '2580.0' }], [{}, { total_tid_s: '2.58e3' }], [{ total_tid_s: 2579.5 }],
    [{ total_tid_s: true }], [{ total_tid_s: '2580' }], [{ total_tid_s: undefined }]], 'falt:total_tid_s');
});

test('regel 10 avslut: godkänt – klar, avbruten, cap', () => {
  godk([[{ avslut: 'klar' }], [{ avslut: 'avbruten' }], [{ avslut: 'cap' }]]);
});
test('regel 10 avslut: fällt – annan text, saknas', () => {
  fall([[{ avslut: 'Klar' }], [{ avslut: 'hoppad' }], [{ avslut: undefined }]], 'falt:avslut');
});

test('regel 11 tempo_s_per_km: godkänt – null, en decimal, heltal', () => {
  godk([[{ tempo_s_per_km: null }], [{ tempo_s_per_km: 318.4 }], [{ tempo_s_per_km: 300 }], [{ tempo_s_per_km: 0.1 }]]);
});
test('regel 11 tempo_s_per_km: fällt – saknas (SUFFR), två decimaler, negativt, sträng, bool', () => {
  fall([[{ tempo_s_per_km: undefined }], [{ tempo_s_per_km: 318.45 }], [{ tempo_s_per_km: -0.1 }], [{ tempo_s_per_km: '318.4' }], [{ tempo_s_per_km: true }]], 'falt:tempo_s_per_km');
});

test('regel 12 paus_s: godkänt – 0, och största heltalet fälls inte av regel 12', () => {
  godk([[{ paus_s: 0 }]]);
  assert.equal(k(kuvert({ paus_s: 2147483647 })), 'g1');
});
test('regel 12 paus_s: fällt – null, saknas, negativt, bråk, 120.0, för stort, bool', () => {
  fall([[{ paus_s: null }], [{ paus_s: undefined }], [{ paus_s: -1 }], [{ paus_s: 1.5 }], [{}, { paus_s: '120.0' }],
    [{ paus_s: 2147483648 }], [{ paus_s: false }]], 'falt:paus_s');
});

test('regel 13 g1: godkänt – total + paus = vägg exakt, bråkdel, sommartid till vintertid', () => {
  godk([[{ total_tid_s: 2580, paus_s: 120 }], [{ slut: '2027-05-02T04:30:10.500Z', total_tid_s: 10, paus_s: 0 }],
    [{ start: '2027-10-31T02:30:00+02:00', slut: '2027-10-31T02:30:00+01:00', total_tid_s: 3500, paus_s: 100 }]]);
});
test('regel 13 g1: fällt – total ensam större än väggen', () => {
  fall([[{ total_tid_s: 2701, paus_s: 0 }], [{ start: '2027-10-31T02:30:00+02:00', slut: '2027-10-31T02:30:00+01:00', total_tid_s: 3601, paus_s: 0 }]], 'g1');
});

test('g1 (D26): total ensam ryms men total + paus gör det inte', () => {
  const slut = '2027-05-02T04:30:10.500Z';
  assert.equal(k(kuvert({ slut, total_tid_s: 10, paus_s: 0 })), null);
  assert.equal(k(kuvert({ slut, total_tid_s: 10, paus_s: 1 })), 'g1');
});

test('ordningen: när två regler fäller vinner den första', () => {
  assert.equal(k(kuvert({ korning_id: 'x' }, { formatversion: '1.0' })), 'falt:formatversion');
  assert.equal(k(kuvert({ avslut: 'x', total_tid_s: -1 })), 'falt:total_tid_s');
  assert.equal(k(kuvert({ avslut: 'x', total_tid_s: 99999 })), 'falt:avslut');
  assert.equal(k(kuvert({ tempo_s_per_km: undefined, paus_s: null })), 'falt:tempo_s_per_km');
  assert.equal(k(kuvert({ format: 'x' }, { y: '1e400' })), 'json');
  assert.equal(k(kuvert({ start: 'x', slut: 'y' })), 'falt:start');
});
