/* js/faser.js mot hela pass/bibliotek.json (K4g). Faserantalen är härledda för hand ur
   bibliotek.json (segment, varv, rader) innan testet kördes första gången. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg } from '../js/faser.js';

const frys = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(frys); Object.freeze(o); } return o; };
const bib = frys(JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')));
const hamta = id => bib.pass.find(p => p.id === id);

test('varje pass i bibliotek.json byggs utan fel, herr och dam', () => {
  assert.equal(bib.pass.length, 20);
  for (const p of bib.pass) for (const kon of ['herr', 'dam']) {
    const r = bygg(p, { kon });
    assert.deepStrictEqual(r.fel, [], `${p.id} ${kon}`);
    assert.ok(r.faser.length > 0, `${p.id} ${kon}`);
    assert.equal(r.timecap_s, p.timecap_s, `${p.id} timecap`);
    assert.deepStrictEqual([...new Set(r.faser.map(f => f.seg))], p.segment.map((_, i) => i), `${p.id} segmentordning`);
  }
});

test('no-way-out: 1 fortime × 4 varv × 4 rader = 16 faser, stege per varv, timecap 3600', () => {
  const { faser, timecap_s } = bygg(hamta('no-way-out'));
  assert.equal(faser.length, 16);
  assert.equal(timecap_s, 3600);
  const stege = [100, 75, 50, 25];
  assert.deepStrictEqual(faser.map(f => [f.varv, f.rad, f.typ, f.ovningar[0].id, f.ovningar[0].mangd]),
    stege.flatMap((m, v) => [[v, 0, 'upprakning', 'wall-balls', m], [v, 1, 'upprakning', 'push-ups', m], [v, 2, 'upprakning', 'air-squats', m], [v, 3, 'upprakning', 'rodd', 1000]]));
});

test('nelson: 1 emom × 6 varv × 5 rader = 30 luckor à 60 s, kg herr 9 / dam 6', () => {
  const herr = bygg(hamta('nelson')).faser, dam = bygg(hamta('nelson'), { kon: 'dam' }).faser;
  assert.equal(herr.length, 30);
  const id = ['wall-balls', 'burpee-broad-jumps', 'skierg', 'lunges', 'vila'];
  assert.deepStrictEqual(herr.map(f => [f.varv, f.rad, f.typ, f.dur_s, f.ovningar[0].id]),
    [0, 1, 2, 3, 4, 5].flatMap(v => id.map((x, r) => [v, r, 'lucka', 60, x])));
  assert.deepStrictEqual([herr[0].ovningar[0].kg, dam[0].ovningar[0].kg, herr[5].ovningar[0].kg], [9, 6, 9]);
});
