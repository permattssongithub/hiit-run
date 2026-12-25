/* S7a (D67): en fästning gäller bara den dag den gjordes; timern för midnatt räknar till nästa lokala
   midnatt (telefonens tid), även över månads- och årsskifte och sommartid. */
process.env.TZ = 'Europe/Stockholm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fastIdag, msTillMidnatt } from '../js/dagens.js';

test('fastIdag: bara en fästning med dagens datum gäller; utan datum eller annan dag = ej fäst', () => {
  const f = { kalla: 'bib', id: 'nelson', datum: '2026-12-23' };
  assert.deepStrictEqual(fastIdag(f, '2026-12-23'), f);
  assert.equal(fastIdag(f, '2026-12-24'), null);
  assert.equal(fastIdag({ kalla: 'bib', id: 'nelson' }, '2026-12-23'), null, 'v19 och äldre: utan datum');
  assert.equal(fastIdag(null, '2026-12-23'), null);
  assert.equal(fastIdag(undefined, '2026-12-23'), null);
});

test('msTillMidnatt: till nästa lokala midnatt', () => {
  const H = 3600000;
  assert.equal(msTillMidnatt(new Date(Date.UTC(2026, 11, 23, 6, 0))), 17 * H, '07:00 lokal tid (vinter, UTC+1)');
  assert.equal(msTillMidnatt(new Date(Date.UTC(2026, 11, 31, 22, 30))), 30 * 60000, 'årsskifte 23:30');
  assert.equal(msTillMidnatt(new Date(Date.UTC(2027, 1, 28, 22, 59, 59))), 1000, 'månadsskifte');
  assert.equal(msTillMidnatt(new Date(Date.UTC(2027, 5, 15, 20, 0))), 2 * H, 'sommartid UTC+2: 22:00');
  assert.equal(msTillMidnatt(new Date(Date.UTC(2027, 2, 27, 23, 0))), 23 * H, 'natten till sommartid: dygnet har 23 h');
  assert.equal(msTillMidnatt(new Date(Date.UTC(2026, 11, 22, 23, 0))), 24 * H, 'exakt midnatt: nästa midnatt');
});
