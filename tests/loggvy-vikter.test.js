/* V3 (D55): den utfällda loggposten visar kg per övning ur postens vikter (sparade sedan K6, efter
   könsval): "Vikter: Bänkpress 77,5 kg · Bulgarska utfall 2 × 14 kg". Namn ur ovningar.json, id som
   reserv; samma text en gång; bara kg som tal. En post utan segmentrader men med vikter går att fälla
   ut; utan båda en vanlig rad (F3). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loggRader, loggHtml } from '../js/loggvy.js';

const NU = new Date('2026-12-16T12:00:00Z');
const OV = [{ id: 'bankpress', namn: 'Bänkpress' }, { id: 'bulgarska-utfall', namn: 'Bulgarska utfall' }, { id: 'x', namn: '<X & Y>' }];
const post = (o = {}) => ({
  korning_id: 'id-1', start: '2026-12-15T06:12:00.000Z', pass: { namn: 'Vår27 B' }, total_tid_s: 1534, avslut: 'klar',
  segment: [{ typ: 'fortime', resultat: 'tid', tid_s: 754 }], ...o,
});
const V = [
  { seg: 0, rad: 0, id: 'bankpress', kg: 77.5, antal: 1 },
  { seg: 2, rad: 0, id: 'bulgarska-utfall', kg: 14, antal: 2 },
  { seg: 3, rad: 0, id: 'bankpress', kg: 77.5, antal: 1 },
  { seg: 4, rad: 1, id: 'okand', kg: 20 },
  { seg: 5, rad: 0, id: 'bankpress', kg: { herr: 80 }, antal: 1 },
];

test('loggRader: vikter som text med namn, antal och decimalkomma; samma text en gång; id som reserv', () => {
  const [r] = loggRader([post({ vikter: V })], NU, OV);
  assert.deepEqual(r.vikter, ['Bänkpress 77,5 kg', 'Bulgarska utfall 2 × 14 kg', 'okand 20 kg']);
  assert.deepEqual(loggRader([post({ vikter: V.slice(0, 2) })], NU)[0].vikter, ['bankpress 77,5 kg', 'bulgarska-utfall 2 × 14 kg']);
  assert.deepEqual(loggRader([post()], NU, OV)[0].vikter, []);
});

test('loggHtml: vikterna sist i den utfällda posten, escapade', () => {
  const h = loggHtml(loggRader([post({ vikter: [V[0], { seg: 1, rad: 0, id: 'x', kg: 5, antal: 1 }] })], NU, OV));
  assert.ok(h.startsWith('<details class="logg">'));
  assert.ok(h.endsWith('<div class="ex">For time 12:34</div><div class="ex">Vikter: Bänkpress 77,5 kg · &lt;X &amp; Y&gt; 5 kg</div></details>'), h);
});

test('utan segmentrader men med vikter: går att fälla ut; utan båda: vanlig rad', () => {
  const med = loggHtml(loggRader([post({ segment: [], vikter: [V[1]] })], NU, OV));
  assert.ok(med.startsWith('<details class="logg"><summary>'));
  assert.ok(med.endsWith('</summary><div class="ex">Vikter: Bulgarska utfall 2 × 14 kg</div></details>'), med);
  assert.ok(loggHtml(loggRader([post({ segment: [] })], NU, OV)).startsWith('<div class="logg">'));
});

test('app.js: ritaLogg ger loggRader bibliotekets övningar', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('lista.innerHTML = loggHtml(loggRader(await loggDb.allaKorningar(), new Date(), bib.ovningar));'));
});
