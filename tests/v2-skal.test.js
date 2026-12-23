/* Statiska kontroller av skalet: sw.js cachar allt som skalet laddar och ingen fil i js/ skriver
   localStorage (utom aterstall.js, D36). Kontrollerna av den gamla v2-sidan (klassisk.html) togs
   bort i K9 10 när Klassisk vy pensionerades (D60); sidan vidarebefordrar nu till ./ (k9-klassisk.test.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { FILER } from '../js/bibliotek.js';

const rot = new URL('../', import.meta.url);
const las = f => readFileSync(new URL(f, rot), 'utf8').replace(/\r\n/g, '\n');
const sw = las('sw.js');
const filer = [...sw.matchAll(/^\s*'(\.\/[^']*)',?$/gm)].map(m => m[1]);

test('alla moduler som skalet laddar, även indirekt, står i sw.js FILES', () => {
  const ko = ['./js/app.js', './js/diagnos.js'], sedda = new Set();
  while (ko.length) {
    const f = ko.shift();
    if (sedda.has(f)) continue;
    sedda.add(f);
    assert.ok(filer.includes(f), `${f} saknas i FILES`);
    const kod = las(f.slice(2));
    for (const [, imp] of kod.matchAll(/(?:\bfrom |\bimport\()'(\.{1,2}\/[^']+)'/g)) ko.push('./' + new URL(imp, new URL(f, 'http://x/')).pathname.slice(1));
  }
  assert.ok(sedda.size >= 10, [...sedda].join(', '));
  for (const f of ['./js/k3.js', './js/lagring.js', './js/migrering.js', './js/v2/logik.js', './js/v2/data.js']) assert.ok(sedda.has(f), `${f} laddas inte`);
});

test('datafilerna som biblioteket hämtar står i sw.js FILES', () => {
  for (const u of Object.values(FILER)) assert.ok(filer.includes(`./${u}`), u);
});

test('varje fil i FILES finns', () => {
  assert.ok(filer.length >= 8);
  for (const f of filer) if (f !== './') assert.ok(existsSync(new URL(f, rot)), `${f} saknas`);
});

test('CACHE är höjd till minst hiitrun-v6 (K3)', () => {
  const v = +(sw.match(/^const CACHE = 'hiitrun-v(\d+)';$/m) || [])[1];
  assert.ok(v >= 6, `CACHE-version ${v}`);
});

test('ingen fil i js/ skriver till eller raderar localStorage', () => {
  const jsfiler = readdirSync(new URL('js/', rot), { recursive: true }).filter(f => f.endsWith('.js'));
  assert.ok(jsfiler.length >= 10);
  for (const f of jsfiler) {
    if (f === 'aterstall.js') continue;   // D36: enda undantaget, låst i aterstall-kalla.test.js
    const kod = las(`js/${f.split(String.fromCharCode(92)).join('/')}`);
    for (const forbjudet of ['setItem', 'removeItem', 'localStorage.clear', 'sessionStorage'])
      assert.ok(!kod.includes(forbjudet), `${f}: ${forbjudet}`);
  }
});
