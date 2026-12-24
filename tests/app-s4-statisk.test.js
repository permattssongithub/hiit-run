/* S4 (D64): Hem har raden och valistan runt #dagens; dagens.js och koppling.js står i FILES (regel 6);
   adresser och token förekommer inte i de nya modulerna och inget console (D48). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('index.html: #dagensRad (dold från början) före #dagens och #dagensVal efter', () => {
  assert.ok(las('index.html').includes('    <p class="sub" id="dagensRad" style="display:none"></p>\n    <div id="dagens"></div>\n    <div id="dagensVal"></div>\n'));
});

test('dagens.js står i FILES', () => {
  assert.ok(las('sw.js').includes("  './js/dagens.js',\n"));
});

test('dagens.js och koppling.js: inget console, inga adresser', () => {
  for (const f of ['js/dagens.js', 'js/koppling.js']) {
    const t = las(f);
    assert.ok(!/console\./.test(t), f);
    assert.ok(!/https?:\/\//.test(t), f);
  }
});
