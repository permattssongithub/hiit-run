/* js/ovningar.js: normalisering (samma fall som Python i verktyg/test_kontrollera.py)
   och namnuppslag (underlag för migreringen i K3). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalisera, hittaOvning } from '../js/ovningar.js';
import { BANK, DD } from '../js/v2/data.js';

const { fall } = JSON.parse(readFileSync(new URL('./normalisering.json', import.meta.url), 'utf8'));
const ovningar = JSON.parse(readFileSync(new URL('../pass/ovningar.json', import.meta.url), 'utf8')).ovningar;

test('normalisera: gemensamma fall', () => {
  assert.ok(fall.length >= 13);
  for (const [in_, ut] of fall) assert.equal(normalisera(in_), ut, JSON.stringify(in_));
});

/* Tabell C i pass/import/k2_ovningar_forslag.md (granskad av Per). */
const C = {
  'Goblet squats': 'goblet-squat', 'Weighted lunges': 'lunges', 'Jump squats': 'jumping-squats',
  'Sandbag lunges': 'sandbag-lunges', 'Box step-ups': 'box-step-ups', 'Wall balls': 'wall-balls',
  'Gorilla rows': 'gorilla-rows', 'Bent-over rows': 'bent-over-rows', 'Renegade rows': 'renegade-rows',
  'Kettlebell swings': 'kb-swings', 'Deadlifts': 'marklyft', 'Upright rows': 'upright-rows',
  'Push-ups': 'push-ups', 'Thrusters': 'thrusters', 'Push press': 'push-press', 'Dips': 'dips',
  'Pike push-ups': 'pike-push-ups', 'Burpee box jumps': 'burpee-box-jumps', 'Burpees': 'burpees',
  'Devil’s press': 'devil-press', 'Man makers': 'man-makers', 'Box jumps': 'box-jumps', 'Sit-ups': 'sit-ups',
  'Russian twists': 'russian-twists', 'Mountain climbers': 'mountain-climbers',
  'Plank shoulder taps': 'plank-shoulder-taps', 'Hollow rocks': 'hollow-rocks', 'V-ups': 'v-ups',
  'Farmers carry': 'farmers-carry', 'Marklyft': 'marklyft', 'Lunges': 'lunges', 'Snatch (alt.)': 'db-snatch',
  'Burpee broad jump': 'burpee-broad-jumps', 'Goblet squat': 'goblet-squat', 'Front carry': 'front-carry',
  'Bear crawl': 'bear-crawl', 'Clean & press': 'clean-press', 'Overhead carry': 'overhead-carry',
  'Devil press': 'devil-press',
};

test('alla 28 BANK- och 12 DD-namn ger id enligt tabell C', () => {
  const namn = [...BANK.map(b => b[0]), ...DD.map(d => d[0])];
  assert.equal(namn.length, 40);
  for (const n of namn) assert.equal(hittaOvning(ovningar, n), C[n], n);
});

test('uppslag på id, namn och alias, utan hänsyn till versaler och diakritik', () => {
  assert.equal(hittaOvning(ovningar, 'lopning'), 'lopning');
  assert.equal(hittaOvning(ovningar, 'LÖPNING'), 'lopning');
  assert.equal(hittaOvning(ovningar, 'roddmaskin'), 'rodd');
  assert.equal(hittaOvning(ovningar, 'Uppvärmning'), 'uppvarmning');
});

test('okänt, tomt eller tvetydigt namn ger null', () => {
  assert.equal(hittaOvning(ovningar, 'flyga'), null);
  assert.equal(hittaOvning(ovningar, ''), null);
  assert.equal(hittaOvning(ovningar, '&'), null);
  assert.equal(hittaOvning(ovningar, 'rodd maskin'), null);   // exakt uppslag, inte delord
  const tvetydig = [{ id: 'a', namn: 'X', alias: ['y'] }, { id: 'b', namn: 'Y', alias: [] }];
  assert.equal(hittaOvning(tvetydig, 'y'), null);
  assert.equal(hittaOvning(tvetydig, 'x'), 'a');
  assert.equal(hittaOvning([{ id: 'c', namn: 'Z', alias: ['&'] }], ''), null);   // tomt matchar inte ett alias som normaliseras till tomt
});
