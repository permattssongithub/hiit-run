/* K6R D36: undantaget från regel 7 är så smalt som möjligt. Bara js/aterstall.js får skriva
   localStorage, och bara som ett enda setItem('hiitrun2', …); removeItem, clear och sessionStorage
   förekommer aldrig. Alla andra filer under js/ har samma skydd som v2-skal.test.js gav förut. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const rot = new URL('../', import.meta.url);
const las = f => readFileSync(new URL(f, rot), 'utf8');
const UNDANTAG = 'aterstall.js';

test('js/aterstall.js: högst ett setItem och det gäller hiitrun2; aldrig removeItem, clear eller sessionStorage', () => {
  const kod = las(`js/${UNDANTAG}`);
  const alla = kod.split('setItem').length - 1;
  const hiitrun2 = kod.split("setItem('hiitrun2', ").length - 1;
  assert.ok(alla <= 1, `setItem ${alla} gånger`);
  assert.equal(alla, hiitrun2, 'setItem bara med nyckeln hiitrun2');
  for (const forbjudet of ['removeItem', 'localStorage.clear', '.clear(', 'sessionStorage', 'deleteDatabase'])
    assert.ok(!kod.includes(forbjudet), forbjudet);
});

test('ingen annan fil i js/ skriver till eller raderar localStorage', () => {
  const jsfiler = readdirSync(new URL('js/', rot), { recursive: true }).filter(f => f.endsWith('.js'))
    .map(f => f.split(String.fromCharCode(92)).join('/'));
  assert.ok(jsfiler.includes(UNDANTAG));
  for (const f of jsfiler.filter(x => x !== UNDANTAG)) {
    const kod = las(`js/${f}`);
    for (const forbjudet of ['setItem', 'removeItem', 'localStorage.clear', 'sessionStorage'])
      assert.ok(!kod.includes(forbjudet), `${f}: ${forbjudet}`);
  }
});
