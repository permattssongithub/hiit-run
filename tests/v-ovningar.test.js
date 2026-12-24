/* V1 (D55): 12 nya övningar för vårplanen 2027 via importomgång 3. Namn, redskap, typ och alias
   enligt planen; sökningen hittar dem på alias; hela biblioteket passerar kontrollen. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kontrollera } from '../js/kontroll.js';
import { sokOvning } from '../js/editor.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const OVJ = las('ovningar.json');
const OV = Object.fromEntries(OVJ.ovningar.map(o => [o.id, o]));

const NYA = {
  'pull-ups': ['Pull-ups', 'Kroppsvikt', 'drag', ['chins', 'chin-ups', 'räckhäv']],
  bankpress: ['Bänkpress', 'Skivstång', 'tryck', ['bench press', 'bänk']],
  'hantelrodd-en-arm': ['Hantelrodd en arm', 'Hantlar', 'drag', ['one-arm row', 'enarmsrodd']],
  'dead-hang': ['Dead hang', 'Kroppsvikt', 'drag', ['häng', 'passive hang']],
  'box-pistols': ['Box pistols', 'Annat', 'ben', ['box pistol']],
  'pistols-med-stod': ['Pistols med stöd', 'Kroppsvikt', 'ben', ['assisted pistols']],
  'bulgarska-utfall': ['Bulgarska utfall', 'Hantlar', 'ben', ['bulgarian split squat', 'bss']],
  'rumansk-marklyft': ['Rumänsk marklyft', 'Skivstång', 'drag', ['rdl', 'romanian deadlift']],
  'toes-to-bar': ['Toes-to-bar', 'Kroppsvikt', 'core', ['ttb', 't2b']],
  'hangande-knalyft': ['Hängande knälyft', 'Kroppsvikt', 'core', ['hanging knee raises', 'knälyft']],
  'handstaende-mot-vagg': ['Handstående mot vägg', 'Kroppsvikt', 'tryck', ['wall handstand', 'handstående']],
  'wall-walks': ['Wall walks', 'Kroppsvikt', 'tryck', ['wall walk']],
};

test('de 12 nya övningarna på plats 54–65 i ovningar.json, med namn, redskap, typ och alias', () => {
  assert.deepEqual(OVJ.ovningar.slice(54, 66).map(o => o.id), Object.keys(NYA));
  for (const [id, [namn, redskap, typ, alias]] of Object.entries(NYA)) {
    assert.deepEqual([OV[id]?.namn, OV[id]?.redskap, OV[id]?.typ], [namn, redskap, typ], id);
    for (const a of alias) assert.ok(OV[id].alias.includes(a), `${id}: ${a}`);
  }
});

test('sökningen hittar dem på alias och delord', () => {
  const traff = q => sokOvning(OVJ.ovningar, q, 99).map(o => o.id);
  assert.ok(traff('chins').includes('pull-ups'));
  assert.ok(traff('rdl').includes('rumansk-marklyft'));
  assert.ok(traff('bänk').includes('bankpress'));
  assert.ok(traff('t2b').includes('toes-to-bar'));
  assert.ok(traff('handstå').includes('handstaende-mot-vagg'));
});

test('hela biblioteket med de nya övningarna passerar kontrollen (0 fel)', () => {
  assert.deepEqual(kontrollera(las('bibliotek.json'), las('schema.json'), OVJ), []);
});
