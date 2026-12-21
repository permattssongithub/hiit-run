/* K7 b: loggvyn – ren formatering av loggposterna ur suffr-logg (nyast först, datum, pass, total tid,
   markering för avbrutet/tidstak och en rad per segment). Syntetiska poster; lokal tid Europe/Stockholm. */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { loggRader, loggHtml, tidText } from '../js/loggvy.js';

before(() => { process.env.TZ = 'Europe/Stockholm'; });

const NU = new Date('2026-12-16T12:00:00Z');
const post = (o = {}) => ({
  korning_id: 'id-1', start: '2026-12-15T06:12:00.000Z', slut: '2026-12-15T06:40:00.000Z',
  pass: { kalla: 'bib', id: 'p1', namn: 'Testpass' }, total_tid_s: 1534, avslut: 'klar',
  segment: [{ typ: 'fortime', resultat: 'tid', tid_s: 754.4 }], ...o,
});

test('en post: datum i lokal tid, pass, total tid, ingen markering', () => {
  const [r] = loggRader([post()], NU);
  assert.deepEqual(r, { id: 'id-1', datum: 'tis 15 dec 07:12', namn: 'Testpass', tid: '25:34', markering: '', segment: ['For time 12:34'], vikter: [], lage: 'Inte skickat ännu', tempo: '' });
});

test('nyast först, oavsett ordningen i lagret', () => {
  const p = [post({ korning_id: 'a', start: '2026-12-01T06:00:00.000Z' }), post({ korning_id: 'c', start: '2026-12-14T06:00:00.000Z' }), post({ korning_id: 'b', start: '2026-12-10T06:00:00.000Z' })];
  assert.deepEqual(loggRader(p, NU).map(r => r.id), ['c', 'b', 'a']);
});

test('annat år än nu: året står med', () => {
  assert.equal(loggRader([post({ start: '2025-01-05T17:03:00.000Z' })], NU)[0].datum, 'sön 5 jan 2025 18:03');
});

test('tid: m:ss under en timme, h:mm:ss från en timme, avrundat till hela sekunder', () => {
  assert.equal(tidText(0), '0:00');
  assert.equal(tidText(59.6), '1:00');
  assert.equal(tidText(605), '10:05');
  assert.equal(tidText(3599), '59:59');
  assert.equal(tidText(3600), '1:00:00');
  assert.equal(tidText(3725), '1:02:05');
});

test('markering: avbrutet, tidstak, annars tom', () => {
  assert.equal(loggRader([post({ avslut: 'avbruten' })], NU)[0].markering, 'avbrutet');
  assert.equal(loggRader([post({ avslut: 'cap' })], NU)[0].markering, 'tidstak');
  assert.equal(loggRader([post({ avslut: 'klar' })], NU)[0].markering, '');
});

test('segmentrader: tid (med tidstak), varv + övningar, summa; ingen hoppas över', () => {
  const segment = [
    { typ: 'fortime', resultat: 'tid', tid_s: 600, cap: true },
    { typ: 'amrap', resultat: 'varv', varv: 5, ovningar: 3 },
    { typ: 'amrap', resultat: 'varv', varv: 4, ovningar: 0 },
    { typ: 'emom', resultat: 'summa', summa: 120 },
    { typ: 'intervall', resultat: 'ingen' },
    { typ: 'intervall', resultat: 'tid', tid_s: 65 },
  ];
  assert.deepEqual(loggRader([post({ segment })], NU)[0].segment,
    ['For time 10:00 (tidstak)', 'AMRAP 5 varv + 3', 'AMRAP 4 varv', 'EMOM summa 120', 'Intervall 1:05']);
});

test('trasig post: saknat pass och segment ger "Okänt pass" och inga rader', () => {
  const [r] = loggRader([{ korning_id: 'x', start: '2026-12-15T06:12:00.000Z', total_tid_s: 61 }], NU);
  assert.equal(r.namn, 'Okänt pass');
  assert.deepEqual(r.segment, []);
});

test('html: tom logg ger texten, annars en <details> per post med escapat innehåll', () => {
  assert.equal(loggHtml([]), '<p class="sub">Inga pass loggade ännu.</p>');
  const h = loggHtml(loggRader([post({ pass: { namn: '<b>&"x' }, avslut: 'cap' })], NU));
  assert.equal((h.match(/<details class="logg">/g) ?? []).length, 1);
  assert.ok(h.includes('&lt;b&gt;&amp;&quot;x'));
  assert.ok(!h.includes('<b>&"x'));
  assert.ok(h.includes('tidstak'));
  assert.ok(h.includes('<div class="ex">For time 12:34</div>'));
});
