/* V2 (D55, D56): 7 förslag för vårplanen 2027 via importomgång 3. Facit skrivet för hand ur Pers
   specifikation (vecka 52) innan importen: styrkeblock = intervall med varv = set och raderna övning +
   vila; vila styrka 150 s, pull-ups 120 s, bål/grepp 90 s, handstående 60 s, wall walks 90 s; kg som tal,
   antal 2 för två redskap; "2 rep kvar" på de sju styrkeraderna; bara taggen vår2027. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kontrollera } from '../js/kontroll.js';
import { bygg } from '../js/faser.js';
import { tillMinKm } from '../js/tempo.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const BIB = las('bibliotek.json');

const vila = s => ({ id: 'vila', mangd: s, enhet: 's' });
const block = (namn, ovning, varv, s) => ({ typ: 'intervall', namn, varv, resultat: 'ingen', ovningar: [ovning, vila(s)] });
const ett = (namn, ovning) => ({ typ: 'intervall', namn, resultat: 'ingen', ovningar: [ovning] });
const KVAR = '2 rep kvar';
const pass = (id, namn, segment) => ({ id, namn, taggar: ['vår2027'], segment });

const GREPP = [
  block('Farmers carry', { id: 'farmers-carry', mangd: 40, enhet: 'm', kg: 32, antal: 2 }, 5, 90),
  block('Handstående mot vägg', { id: 'handstaende-mot-vagg', mangd: 25, enhet: 's' }, 5, 60),
  block('Wall walks', { id: 'wall-walks', mangd: 3, enhet: 'reps' }, 3, 90),
  block('Dead hang', { id: 'dead-hang', enhet: 'max', max_enhet: 's' }, 2, 90),
];

const FACIT = [
  pass('var27-a-overkropp', 'Vår27 A: Överkropp', [
    block('Pull-ups', { id: 'pull-ups', mangd: 4, enhet: 'reps', not: KVAR }, 5, 120),
    block('Bänkpress', { id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5, not: KVAR }, 4, 150),
    block('Hantelrodd en arm', { id: 'hantelrodd-en-arm', mangd: 8, enhet: 'reps', kg: 30, per_sida: true, not: KVAR }, 4, 150),
    block('Dead hang', { id: 'dead-hang', mangd: 40, enhet: 's' }, 3, 90),
    ett('SkiErg', { id: 'skierg', mangd: 900, enhet: 's', not: 'zon 2' }),
  ]),
  pass('var27-b-ben-och-bal', 'Vår27 B: Ben och bål', [
    block('Box pistols', { id: 'box-pistols', mangd: 5, enhet: 'reps', per_sida: true, not: `ner till 40 cm låda; ${KVAR}` }, 3, 150),
    block('Pistols med stöd', { id: 'pistols-med-stod', mangd: 5, enhet: 'reps', per_sida: true, not: KVAR }, 2, 150),
    block('Bulgarska utfall', { id: 'bulgarska-utfall', mangd: 8, enhet: 'reps', kg: 14, antal: 2, per_sida: true, not: KVAR }, 3, 150),
    block('Rumänsk marklyft', { id: 'rumansk-marklyft', mangd: 8, enhet: 'reps', kg: 60, not: KVAR }, 3, 150),
    block('Toes-to-bar', { id: 'toes-to-bar', mangd: 2, enhet: 'reps' }, 5, 90),
    block('Hängande knälyft', { id: 'hangande-knalyft', mangd: 10, enhet: 'reps' }, 3, 90),
  ]),
  pass('var27-c-grepp-bar-handstaende', 'Vår27 C: Grepp, bär och handstående', [
    ...GREPP,
    { typ: 'emom', namn: 'EMOM 12 min', intervall_s: 60, varv: 4, resultat: 'ingen', ovningar: [
      { id: 'rodd', mangd: 12, enhet: 'kcal' },
      { id: 'kb-swings', mangd: 15, enhet: 'reps', kg: 24 },
      { id: 'burpees', mangd: 10, enhet: 'reps' },
    ] },
  ]),
  pass('var27-c-fran-v3', 'Vår27 C från v3', [
    block('Farmers carry', { id: 'farmers-carry', mangd: 60, enhet: 'm', kg: 32, antal: 2 }, 3, 90),
    ...GREPP.slice(1),
    { typ: 'fortime', namn: 'Rodd och bär', varv: 2, resultat: 'tid', ovningar: [
      { id: 'rodd', mangd: 500, enhet: 'm', not: '2:05/500 m' },
      { id: 'farmers-carry', mangd: 100, enhet: 'm', kg: 24, antal: 2 },
    ] },
  ]),
  pass('var27-d-lopintervaller', 'Vår27 D: Löpintervaller', [
    ett('Uppvärmning', { id: 'uppvarmning', mangd: 600, enhet: 's' }),
    { typ: 'intervall', namn: '6 × 1000 m', varv: 6, resultat: 'ingen', ovningar: [{ id: 'lopning', mangd: 1000, enhet: 'm', tempo_s: 245 }, vila(90)] },
    block('Pull-ups', { id: 'pull-ups', mangd: 3, enhet: 'reps', not: KVAR }, 3, 120),
  ]),
  pass('var27-e-langpass', 'Vår27 E: Långpass', [
    ett('Långpass', { id: 'lopning', mangd: 3600, enhet: 's', not: 'zon 2, 60–75 min; skidor räknas' }),
  ]),
  pass('var27-daglig-5-min', 'Vår27 Daglig 5 min', [
    ett('Handstående mot vägg', { id: 'handstaende-mot-vagg', mangd: 300, enhet: 's', not: 'eller dead hang, aldrig till utmattning' }),
  ]),
];

const hamta = id => BIB.pass.find(p => p.id === id);

test('de 7 vårpassen på plats 22–28 i bibliotek.json, exakt enligt facit', () => {
  assert.deepEqual(BIB.pass.slice(22, 29).map(p => p.id), FACIT.map(p => p.id));
  for (const f of FACIT) assert.deepEqual(hamta(f.id), f, f.id);
});

test('faserna: antal räknat för hand, inga fel för herr och dam', () => {
  // S10c2 (D79 "2"): vilan sist i passet stryks – var27-b 38 → 37, var27-d 19 → 18; S10c3: bytet efter uppvärmningen, var27-d 18 → 19
  const ANTAL = { 'var27-a-overkropp': 33, 'var27-b-ben-och-bal': 37, 'var27-c-grepp-bar-handstaende': 42,
    'var27-c-fran-v3': 30, 'var27-d-lopintervaller': 19, 'var27-e-langpass': 1, 'var27-daglig-5-min': 1 };
  for (const [id, n] of Object.entries(ANTAL)) for (const kon of ['herr', 'dam']) {
    const r = bygg(hamta(id), { kon });
    assert.deepEqual(r.fel, [], `${id} ${kon}`);
    assert.equal(r.faser.length, n, `${id} ${kon}`);
  }
});

test('EMOM 12 min = 720 s; löptempot 245 s/km visas 4:05; dead hang max räknar upp', () => {
  const emom = bygg(hamta('var27-c-grepp-bar-handstaende')).faser.filter(f => f.typ === 'lucka');
  assert.equal(emom.reduce((s, f) => s + f.dur_s, 0), 720);
  assert.equal(tillMinKm(hamta('var27-d-lopintervaller').segment[1].ovningar[0].tempo_s), '4:05');
  const hang = bygg(hamta('var27-c-grepp-bar-handstaende')).faser.filter(f => f.ovningar[0]?.id === 'dead-hang');
  assert.equal(hang.length, 2);
  assert.ok(hang.every(f => f.typ === 'upprakning' && f.dur_s === undefined));
});

test('hela biblioteket passerar kontrollen (0 fel)', () => {
  assert.deepEqual(kontrollera(BIB, las('schema.json'), las('ovningar.json')), []);
});
