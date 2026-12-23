/* S2 punkt 7 (fel i hiitrun-v18): körvyn visade "NaN ×" för öppen stege och lista i amrap. Värdet för
   aktuellt varv (s.amrap.varv, 0-baserat): öppen stege start + okning × varv; lista värdet för varvet och
   sista värdet för extra varv. Ingen text i körvyn för något pass i biblioteket innehåller NaN. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { visning, resultatrader, amrapMangd } from '../js/visning.js';
import { bygg, starta, hantera } from '../js/faser.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const OV = las('ovningar.json').ovningar, BIB = las('bibliotek.json').pass;
const WB = BIB.find(p => p.id === 'wallballs-until-death');

function varvTill(pass, n) {
  const b = bygg(pass, { kon: 'herr' });
  let s = starta(b.faser, 0, b);
  for (let i = 0; i < n; i++) s = hantera(s, { typ: 'varv', t: 1 + i });
  return s;
}

test('Wall balls until death: varv 0 ger "10 ×", varv 1 "12 ×", varv 5 "20 ×"', () => {
  for (const [n, text] of [[0, '10 ×'], [1, '12 ×'], [5, '20 ×']]) {
    const v = visning(varvTill(WB, n), { pass: WB, ovningar: OV });
    assert.equal(v.vad[0].fore, text, `varv ${n}`);
  }
});

test('lista i amrap: värdet för varvet, sista värdet för extra varv', () => {
  const p = { id: 'p', namn: 'P', segment: [{ typ: 'amrap', tid_s: 600, varv: 3, ovningar: [{ id: 'burpees', mangd: [10, 8, 6], enhet: 'reps' }, { id: 'lopning', mangd: 200, enhet: 'm' }] }] };
  const texter = [0, 1, 2, 3, 7].map(n => visning(varvTill(p, n), { pass: p, ovningar: OV }).vad.map(x => x.fore));
  assert.deepStrictEqual(texter, [['10 ×', '200 m'], ['8 ×', '200 m'], ['6 ×', '200 m'], ['6 ×', '200 m'], ['6 ×', '200 m']]);
});

test('amrapMangd: tal, lista och öppen stege', () => {
  assert.equal(amrapMangd(7, 4), 7);
  assert.equal(amrapMangd([3, 2], 0), 3);
  assert.equal(amrapMangd([3, 2], 9), 2);
  assert.equal(amrapMangd({ start: 10, okning: 2 }, 0), 10);
  assert.equal(amrapMangd({ start: 10, okning: 2 }, 5), 20);
});

test('ingen text i körvyn eller sammanfattningen för något pass i biblioteket innehåller NaN', () => {
  for (const p of BIB) {
    const ctx = { pass: p, ovningar: OV };
    const b = bygg(p, { kon: 'herr' });
    let s = starta(b.faser, 0, b), t = 0;
    for (let steg = 0; steg < 2000 && !s.klart; steg++) {
      assert.ok(!JSON.stringify(visning(s, ctx)).includes('NaN'), `${p.id} fas ${s.idx}`);
      const f = s.faser[s.idx];
      if (f.typ === 'amrap' && s.amrap.varv < 6) s = hantera(s, { typ: 'varv', t: ++t });
      else s = hantera(s, { typ: 'hoppa', t: ++t });
    }
    assert.ok(s.klart, p.id);
    assert.ok(!JSON.stringify(resultatrader(s, ctx)).includes('NaN'), p.id);
  }
});

test('HIIT&Run-texter (D15): en egen kopia med öppen stege i amrap visar värdet för varvet', () => {
  const HR = BIB.find(p => p.id === 'hiit-run');
  const kopia = structuredClone(HR);
  kopia.id = 'egen-0a1b2c3d4e5f'; kopia.fran_forslag = 'hiit-run';
  const i = kopia.segment.findIndex(x => x.typ === 'amrap');
  kopia.segment[i].ovningar[0].mangd = { start: 10, okning: 2 };
  const b = bygg(kopia, { kon: 'herr' });
  let s = starta(b.faser, 0, b), t = 0;
  while (s.faser[s.idx].typ !== 'amrap') s = hantera(s, { typ: 'hoppa', t: ++t });
  for (let n = 0; n < 3; n++) s = hantera(s, { typ: 'varv', t: ++t });
  const v = visning(s, { pass: kopia, ovningar: OV });
  assert.equal(v.fas.endsWith('min AMRAP'), true);
  assert.equal(v.vad[0].fore, '16 ×');
});
