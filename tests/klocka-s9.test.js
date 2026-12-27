/* S9a (D72, D9): passets klocka räknar verklig tid även när telefonen sover. Mätt i Pers iPhone
   2026-12-27: telefonen låst 125 s verklig tid, performance.now 37 s. Källorna injiceras. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skapaKlocka, TROSKEL_MS } from '../js/klocka.js';

/** Två källor som styrs var för sig (ms). */
function kallor(p = 5000, d = Date.UTC(2026, 11, 27, 6, 0)) {
  const k = { p, d };
  return { k, perf: () => k.p, datum: () => k.d, bada: ms => { k.p += ms; k.d += ms; } };
}

test('tröskeln är 2 s', () => {
  assert.equal(TROSKEL_MS, 2000);
});

test('startar på 0 och följer performance vid vanlig körning', () => {
  const c = kallor();
  const kl = skapaKlocka({ perf: c.perf, datum: c.datum });
  assert.equal(kl.las(), 0);
  for (let i = 0; i < 40; i++) { c.bada(250); kl.las(); }
  assert.equal(kl.las(), 10);
});

test('telefonen sover (performance står still): Date-skillnaden räknas', () => {
  const c = kallor();
  const kl = skapaKlocka({ perf: c.perf, datum: c.datum });
  c.bada(1000); kl.las();
  c.k.d += 125000; c.k.p += 37000;   // Pers mätning: 125 s verklig tid, 37 s performance
  assert.equal(kl.las(), 126);
});

test('liten skillnad mellan källorna (under tröskeln) ger performance', () => {
  const c = kallor();
  const kl = skapaKlocka({ perf: c.perf, datum: c.datum });
  c.k.p += 1000; c.k.d += 2900;   // 1,9 s mer i Date: under 2 s
  assert.equal(kl.las(), 1);
  c.k.p += 1000; c.k.d += 3000;   // exakt 2 s mer: fortfarande performance
  assert.equal(kl.las(), 2);
  c.k.p += 1000; c.k.d += 3001;   // mer än 2 s: Date
  assert.equal(kl.las(), 5.001);
});

test('väggklockan bakåt: performance-skillnaden räknas, klockan går aldrig bakåt', () => {
  const c = kallor();
  const kl = skapaKlocka({ perf: c.perf, datum: c.datum });
  c.bada(100000); kl.las();
  c.k.d -= 50000; c.k.p += 10000;
  assert.equal(kl.las(), 110);
  c.bada(5000);
  assert.equal(kl.las(), 115);
});

test('performance bakåt (ska inte hända) flyttar inte klockan bakåt', () => {
  const c = kallor();
  const kl = skapaKlocka({ perf: c.perf, datum: c.datum });
  c.bada(3000); kl.las();
  c.k.p -= 1000;
  assert.equal(kl.las(), 3);
});

test('aldrig minskande över en blandad följd', () => {
  const c = kallor();
  const kl = skapaKlocka({ perf: c.perf, datum: c.datum });
  let fore = kl.las();
  const steg = [[250, 250], [250, -60000], [0, 480000], [250, 250], [-5, 0], [250, 3000]];
  for (const [dp, dd] of steg) {
    c.k.p += dp; c.k.d += dd;
    const t = kl.las();
    assert.ok(t >= fore, `${t} < ${fore}`);
    fore = t;
  }
});

test('standardkällorna är performance.now och Date.now', () => {
  const kl = skapaKlocka();
  const a = kl.las();
  assert.ok(a >= 0 && a < 1, String(a));
  assert.ok(kl.las() >= a);
});
