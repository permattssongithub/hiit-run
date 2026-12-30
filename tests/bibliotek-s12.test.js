/* S12 (D84): importomgång 8. Facit för de två nya passen, skrivet som egna värden (inte läst ur importfilen). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const BIB = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass;
const hitta = id => BIB.find(p => p.id === id);

test('S12: de två nya passen ligger sist, i ordningen hyrox-day-229, wall-balls-of-pain', () => {
  assert.deepStrictEqual(BIB.slice(-2).map(p => p.id), ['hyrox-day-229', 'wall-balls-of-pain']);
});

test('S12: hyrox-day-229 – timecap 3600 s, ett fortime-segment, löpning och stationer i ordning', () => {
  const p = hitta('hyrox-day-229');
  assert.equal(p.timecap_s, 3600);
  assert.equal(p.segment.length, 1);
  const seg = p.segment[0];
  assert.equal(seg.typ, 'fortime');
  assert.ok(seg.varv === undefined || seg.varv === 1, 'ett varv');
  assert.deepStrictEqual(seg.ovningar.map(o => [o.id, o.mangd, o.enhet]), [
    ['lopning', 1000, 'm'],
    ['wall-balls', 100, 'reps'],
    ['lopning', 2000, 'm'],
    ['burpee-broad-jumps', 100, 'm'],
    ['lopning', 3000, 'm'],
    ['sandbag-lunges', 100, 'm'],
  ]);
});

test('S12: wall-balls-of-pain – fortime 10 varv, wall balls 10–100 (6/4 kg), 10 burpees varje varv', () => {
  const p = hitta('wall-balls-of-pain');
  assert.equal(p.segment.length, 1);
  const seg = p.segment[0];
  assert.equal(seg.typ, 'fortime');
  assert.equal(seg.varv, 10);
  assert.equal(seg.ovningar.length, 2);
  const [wb, bu] = seg.ovningar;
  assert.equal(wb.id, 'wall-balls');
  assert.equal(wb.enhet, 'reps');
  assert.deepStrictEqual(wb.mangd, [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  assert.deepStrictEqual(wb.kg, { herr: 6, dam: 4 });
  assert.equal(bu.id, 'burpees');
  assert.equal(bu.enhet, 'reps');
  const burpees = Array.from({ length: seg.varv }, (_, v) => Array.isArray(bu.mangd) ? bu.mangd[v] : bu.mangd);
  assert.deepStrictEqual(burpees, Array(10).fill(10), 'även det sista varvet');
  assert.equal(wb.mangd.reduce((a, b) => a + b, 0), 550);
  assert.equal(burpees.reduce((a, b) => a + b, 0), 100);
});
