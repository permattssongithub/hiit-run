/* S3 (D64): kopplingen titel → pass i js/koppling.js. Normalisering som sökningen, jämförelse på hela ord.
   Automatisk koppling bara vid sparat val, exakt namn eller när alla titelns ord finns i ett enda passnamn.
   Omvänd träff (passnamnets ord finns i titeln, titeln har fler ord) ger läget forslag. Provfallen går mot
   en fryst namnlista (tests/fixtures/passnamn-s3.json), så att importomgångar inte fäller testerna. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { titelNyckel, kandidater, koppla, valLista, sparaVal } from '../js/koppling.js';

const BIB = JSON.parse(readFileSync(new URL('./fixtures/passnamn-s3.json', import.meta.url), 'utf8')).map(p => ({ ...p, segment: [] }));
const K = kandidater([], BIB, []);
const id = r => (r.lage === 'kopplad' ? r.id : r.traffar?.map(x => x.pass.id));

test('provfallen mot den frysta namnlistan', () => {
  assert.equal(BIB.length, 29);
  const fall = [
    ['Vår27 A: Överkropp', 'kopplad', 'var27-a-overkropp'], ['Överkropp', 'kopplad', 'var27-a-overkropp'],
    ['Ben och bål', 'kopplad', 'var27-b-ben-och-bal'], ['Grepp, bär och handstående', 'kopplad', 'var27-c-grepp-bar-handstaende'],
    ['Långpass', 'kopplad', 'var27-e-langpass'],
  ];
  for (const [titel, lage, pass] of fall) {
    const r = koppla(titel, K, {});
    assert.equal(r.lage, lage, titel);
    assert.equal(r.id, pass, titel);
    assert.equal(r.kalla, 'bib', titel);
  }
  const vår = koppla('Vår27', K, {});
  assert.equal(vår.lage, 'flera');
  assert.equal(vår.traffar.length, 7);
  assert.ok(vår.traffar.every(x => x.pass.id.startsWith('var27-')));
  assert.deepStrictEqual(koppla('Kardiointervaller', K, {}), { lage: 'ingen' });
});

test('exakt namn vinner, även när ordträffar finns, och anges som genom namn', () => {
  const k = kandidater([], [{ id: 'a', namn: 'Ben', segment: [] }, { id: 'b', namn: 'Ben och bål', segment: [] }], []);
  assert.deepStrictEqual(koppla('BEN', k, {}), { lage: 'kopplad', kalla: 'bib', id: 'a', genom: 'namn' });
  const tva = kandidater([{ id: 'egen-1', namn: 'Ben', segment: [] }], [{ id: 'a', namn: 'ben!', segment: [] }], []);
  assert.deepStrictEqual(id(koppla('Ben', tva, {})), ['egen-1', 'a']);
  assert.equal(koppla('Ben', tva, {}).lage, 'flera');
});

test('hela ord: delord träffar inte', () => {
  assert.deepStrictEqual(koppla('Över', K, {}), { lage: 'ingen' });
  assert.deepStrictEqual(koppla('Lång', K, {}), { lage: 'ingen' });
});

test('omvänd träff kopplar inte automatiskt utan ger forslag', () => {
  const r = koppla('Hyrox 2025 syntetisk tävling', K, {});
  assert.equal(r.lage, 'forslag');
  assert.deepStrictEqual(id(r), ['hyrox-2025']);
  const k = kandidater([], [{ id: 'h', namn: 'Hyrox 2027', segment: [] }], []);
  assert.equal(koppla('Hyrox Paris 2027', k, {}).lage, 'forslag');
});

test('sparat val går före namnträff; val till ett pass som inte är kandidat ignoreras', () => {
  const val = sparaVal({}, 'Överkropp', { kalla: 'bib', id: 'nelson' });
  assert.deepStrictEqual(koppla('överkropp!', K, val), { lage: 'kopplad', kalla: 'bib', id: 'nelson', genom: 'val' });
  const borta = sparaVal({}, 'Överkropp', { kalla: 'mina', id: 'egen-raderat' });
  assert.deepStrictEqual(koppla('Överkropp', K, borta), { lage: 'kopplad', kalla: 'bib', id: 'var27-a-overkropp', genom: 'namn' });
  const borttagen = sparaVal({}, 'Kardiointervaller', { kalla: 'bib', id: 'nelson' });
  assert.deepStrictEqual(koppla('Kardiointervaller', kandidater([], BIB, ['nelson']), borttagen), { lage: 'ingen' });
});

test('sparaVal: normaliserad titel som nyckel, ändrar inte indata', () => {
  const fore = { 'a': { kalla: 'bib', id: 'x' } };
  const ny = sparaVal(fore, '  Vår27 A: Överkropp ', { kalla: 'mina', id: 'egen-1', extra: 1 });
  assert.deepStrictEqual(ny, { 'a': { kalla: 'bib', id: 'x' }, 'var27 a overkropp': { kalla: 'mina', id: 'egen-1' } });
  assert.deepStrictEqual(fore, { 'a': { kalla: 'bib', id: 'x' } });
  assert.equal(titelNyckel('Grepp, BÄR & handstående'), 'grepp bar handstaende');
});

test('kandidater: Mina pass först, förslag som syns i listan; borttagna och förslag med egen kopia är inte med', () => {
  const mina = [{ id: 'egen-1', namn: 'Min kopia', fran_forslag: 'nelson', segment: [] }];
  const k = kandidater(mina, BIB, ['andre']);
  assert.deepStrictEqual(k[0], { kalla: 'mina', pass: mina[0] });
  const bib = k.filter(x => x.kalla === 'bib').map(x => x.pass.id);
  assert.equal(bib.length, 27);
  assert.ok(!bib.includes('nelson') && !bib.includes('andre'));
  assert.equal(koppla('Nelson', k, {}).lage, 'ingen');
});

test('tom titel eller titel utan bokstäver och siffror kopplas aldrig', () => {
  for (const t of ['', '   ', '–', null, undefined, 42]) assert.equal(koppla(t, K, {}).lage, 'ingen', String(t));
  assert.deepStrictEqual(koppla('', K, { '': { kalla: 'bib', id: 'nelson' } }), { lage: 'ingen' });
});

test('valLista: flera ger träffarna, forslag träffarna först och sedan övriga, ingen och alla ger alla', () => {
  const vår = koppla('Vår27', K, {});
  assert.deepStrictEqual(valLista(vår, K).map(x => x.pass.id), vår.traffar.map(x => x.pass.id));
  const f = koppla('Hyrox 2025 syntetisk tävling', K, {});
  const l = valLista(f, K);
  assert.equal(l.length, K.length);
  assert.equal(l[0].pass.id, 'hyrox-2025');
  assert.equal(new Set(l).size, K.length);
  assert.deepStrictEqual(valLista({ lage: 'ingen' }, K), K);
  assert.deepStrictEqual(valLista(vår, K, { alla: true }), K);
});

test('js/koppling.js står i sw.js FILES (regel 6)', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes("  './js/koppling.js',\n") || sw.includes("  './js/koppling.js',\r\n"));
});
