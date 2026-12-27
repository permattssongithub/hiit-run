/* S9c2 (Per 2026-12-27): tid i Nästa – hela minuter från 120 s skrivs i minuter ("SkiErg · 15 min" i stället
   för "SkiErg · 900 s"); övriga tider som förut ("40 s", "90 s", "150 s"). Gäller bara Nästa. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta } from '../js/faser.js';
import { visning, nastaText } from '../js/visning.js';

const OVN = JSON.parse(readFileSync(new URL('../pass/ovningar.json', import.meta.url), 'utf8')).ovningar;
const vilaFore = rad => {
  const pass = { id: 'egen-t', namn: 'T', segment: [{ typ: 'intervall', ovningar: [{ id: 'vila', mangd: 30, enhet: 's' }, rad] }] };
  const b = bygg(pass, {});
  return { s: starta(b.faser, 0, b), ctx: { pass, ovningar: OVN } };
};

test('Nästa: 40, 60, 90, 120, 150 och 900 s', () => {
  for (const [s, text] of [[40, '40 s'], [60, '60 s'], [90, '90 s'], [120, '2 min'], [150, '150 s'], [900, '15 min']]) {
    const v = vilaFore({ id: 'skierg', mangd: s, enhet: 's' });
    assert.equal(nastaText(v.s, v.ctx), `Nästa: SkiErg · ${text}`, `${s} s`);
  }
});

test('bara Nästa: minuterna gäller inte meter och inte körvyns egen rad', () => {
  const m = vilaFore({ id: 'rodd', mangd: 1200, enhet: 'm' });
  assert.equal(nastaText(m.s, m.ctx), 'Nästa: Rodd · 1200 m');
  const pass = { id: 'egen-t', namn: 'T', segment: [{ typ: 'intervall', ovningar: [{ id: 'skierg', mangd: 900, enhet: 's' }] }] };
  const b = bygg(pass, {});
  const v = visning(starta(b.faser, 0, b), { pass, ovningar: OVN });
  assert.equal(v.vad[0].fore, '900 s');
  assert.equal(v.nasta, null);
});
