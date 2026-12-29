/* S11 (D81 "2a"): klockan fortsätter från det sparade värdet när ett pass fortsätter efter att appen stängts.
   skapaKlocka får startvärdet startS; utan det börjar klockan på 0 som förut (klocka-s9). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skapaKlocka } from '../js/klocka.js';

function kallor(p = 5000, d = Date.UTC(2027, 2, 1, 6, 0)) {
  const k = { p, d };
  return { k, perf: () => k.p, datum: () => k.d, bada: ms => { k.p += ms; k.d += ms; } };
}

test('startS: första avläsningen ger startvärdet, sedan går klockan som förut', () => {
  const c = kallor();
  const kl = skapaKlocka({ perf: c.perf, datum: c.datum, startS: 125.5 });
  assert.equal(kl.las(), 125.5);
  c.bada(2500);
  assert.equal(kl.las(), 128);
  c.k.d += 60000; c.k.p += 1000;   // telefonen sover: Date-skillnaden räknas (S9a)
  assert.equal(kl.las(), 188);
});

test('startS: väggklockan bakåt flyttar inte klockan under startvärdet', () => {
  const c = kallor();
  const kl = skapaKlocka({ perf: c.perf, datum: c.datum, startS: 300 });
  c.k.d -= 50000; c.k.p += 1000;
  assert.equal(kl.las(), 301);
});

test('utan startS börjar klockan på 0 (oförändrat)', () => {
  const c = kallor();
  const kl = skapaKlocka({ perf: c.perf, datum: c.datum });
  assert.equal(kl.las(), 0);
  c.bada(1000);
  assert.equal(kl.las(), 1);
});
