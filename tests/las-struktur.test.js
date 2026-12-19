/* K8 commit 4 (D49): kanAndraStruktur, kanAndraBelastning, strukturAndrad och kopieraEget.
   Öppet på ett låst pass: mängd, kg, not, tempo_s, segmentens varv och passets taggar; allt annat
   (namn, tidstak, segmentens antal/ordning/typ, tid, intervall, vila efter, resultat, övningarnas
   antal/ordning/id/enhet, max_enhet, alternativ …) är struktur. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kanAndraStruktur, kanAndraBelastning, strukturAndrad, kopieraEget } from '../js/redigera.js';

const PASS = () => ({
  id: 'egen-0123456789ab', namn: 'Eget A', taggar: ['styrka'], timecap_s: 1800, fran_forslag: 'var27-a-overkropp',
  segment: [
    { typ: 'intervall', namn: 'Bänk', varv: 5, resultat: 'ingen', ovningar: [
      { id: 'bankpress', mangd: 5, enhet: 'reps', kg: 75, not: '2 rep kvar' },
      { id: 'vila', mangd: 150, enhet: 's' },
    ] },
    { typ: 'emom', varv: 6, intervall_s: 60, vila_efter_s: 30, ovningar: [
      { id: 'dead-hang', enhet: 'max', max_enhet: 's', alternativ: ['vila'] },
      { id: 'lopning', mangd: 400, enhet: 'm', tempo_s: 245, kg: { herr: 10, dam: 6 } },
    ] },
  ],
});
const med = f => { const p = PASS(); f(p); return p; };

test('kanAndraStruktur: utan skickade true (K7-beteendet), med Set beroende på id, null (loggen oläsbar) false; kanAndraBelastning alltid true', () => {
  const p = PASS();
  assert.equal(kanAndraStruktur(p), true);
  assert.equal(kanAndraStruktur(p, new Set()), true);
  assert.equal(kanAndraStruktur(p, new Set(['annat'])), true);
  assert.equal(kanAndraStruktur(p, new Set([p.id])), false);
  assert.equal(kanAndraStruktur(p, null), false);
  for (const s of [undefined, new Set([p.id]), null]) assert.equal(kanAndraBelastning(p, s), true);
});

test('strukturAndrad: varje öppet fält för sig ändrar inte strukturen', () => {
  const oppna = {
    'mängd': p => { p.segment[0].ovningar[0].mangd = [5, 5, 4, 4, 3]; },
    'mängd borttagen': p => { delete p.segment[1].ovningar[1].mangd; },
    'kg': p => { p.segment[0].ovningar[0].kg = 77.5; },
    'kg per kön': p => { p.segment[1].ovningar[1].kg = { herr: 12, dam: 6 }; },
    'kg tillagt': p => { p.segment[0].ovningar[1].kg = 4; },
    'not': p => { p.segment[0].ovningar[0].not = '1 rep kvar'; },
    'not tillagd': p => { p.segment[0].ovningar[1].not = 'lugnt'; },
    'tempo_s': p => { p.segment[1].ovningar[1].tempo_s = 240; },
    'varv': p => { p.segment[0].varv = 6; },
    'varv borttaget': p => { delete p.segment[1].varv; },
    'taggar': p => { p.taggar = ['styrka', 'vår2027']; },
    'taggar borttagna': p => { delete p.taggar; },
  };
  for (const [namn, f] of Object.entries(oppna)) assert.equal(strukturAndrad(PASS(), med(f)), false, namn);
  assert.equal(strukturAndrad(PASS(), PASS()), false);
});

test('strukturAndrad: varje låst fält för sig ändrar strukturen', () => {
  const lasta = {
    'namn': p => { p.namn = 'Eget B'; },
    'tidstak': p => { p.timecap_s = 1500; },
    'tidstak borttaget': p => { delete p.timecap_s; },
    'segment tillagt': p => { p.segment.push({ typ: 'fortime', ovningar: [] }); },
    'segment borttaget': p => { p.segment.pop(); },
    'segment flyttat': p => { p.segment.reverse(); },
    'segmentets typ': p => { p.segment[0].typ = 'fortime'; },
    'segmentets namn': p => { p.segment[0].namn = 'Press'; },
    'tid': p => { p.segment[0].tid_s = 600; },
    'intervall': p => { p.segment[1].intervall_s = 90; },
    'vila efter': p => { p.segment[1].vila_efter_s = 60; },
    'resultat': p => { p.segment[0].resultat = 'tid'; },
    'övning tillagd': p => { p.segment[0].ovningar.push({ id: 'vila', mangd: 60, enhet: 's' }); },
    'övning borttagen': p => { p.segment[0].ovningar.pop(); },
    'övning flyttad': p => { p.segment[0].ovningar.reverse(); },
    'övningens id': p => { p.segment[0].ovningar[0].id = 'hantelrodd-en-arm'; },
    'enhet': p => { p.segment[1].ovningar[1].enhet = 's'; },
    'max_enhet': p => { p.segment[1].ovningar[0].max_enhet = 'reps'; },
    'alternativ': p => { p.segment[1].ovningar[0].alternativ = []; },
    'fran_forslag': p => { delete p.fran_forslag; },
  };
  for (const [namn, f] of Object.entries(lasta)) assert.equal(strukturAndrad(PASS(), med(f)), true, namn);
});

test('strukturAndrad: nyckelordningen spelar ingen roll (editorn flyttar nycklar)', () => {
  const p = PASS();
  const omkastad = { segment: p.segment.map(s => Object.fromEntries(Object.entries({ ...s, ovningar: s.ovningar.map(o => Object.fromEntries(Object.entries(o).reverse())) }).reverse())), ...p };
  assert.equal(strukturAndrad(PASS(), omkastad), false);
  const { varv, ...utan } = p.segment[0];
  assert.equal(strukturAndrad(PASS(), { ...p, segment: [{ ...utan, varv: 7 }, p.segment[1]] }), false);
});

test('kopieraEget: nytt id, namnet + (kopia), fran_forslag följer med (eller saknas), originalet orört', () => {
  const orig = PASS();
  const fore = JSON.stringify(orig);
  const k = kopieraEget(orig, [orig.id, 'var27-a-overkropp'], () => 'abcdef01-2345-6789-abcd-ef0123456789');
  assert.equal(k.id, 'egen-abcdef012345');
  assert.equal(k.namn, 'Eget A (kopia)');
  assert.equal(k.fran_forslag, 'var27-a-overkropp');
  assert.deepStrictEqual({ ...k, id: orig.id, namn: orig.namn }, orig);
  assert.equal(JSON.stringify(orig), fore);
  k.segment[0].ovningar[0].kg = 1;
  assert.equal(JSON.stringify(orig), fore, 'djup kopia');
  const { fran_forslag, ...utan } = PASS();
  assert.equal('fran_forslag' in kopieraEget(utan, [], () => '11111111-2222-3333-4444-555555555555'), false);
});
