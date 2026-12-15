/* K6 D31/D32 i app.js (statiskt): enhetsbytet går via omrakna och tömmer oläsbar text, fore följer
   alltid select-värdet, platshållaren följer enheten (även vid förifyllning), lasVal läser med
   minnet och felmeddelandet visar sifferformen. Logiken testas i tempo-k6.test.js. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = las('js/app.js');
const sw = las('sw.js');

function kropp(namn) {
  const m = app.match(new RegExp(`\\n(?:async )?function ${namn}\\([^)]*\\) \\{\\n([\\s\\S]*?)\\n\\}\\n`));
  assert.ok(m, `funktionen ${namn} hittas inte`);
  return m[1];
}

test('bytEnhet: omrakna med minnet, texten och minnet skrivs, platshållaren och fore följer select', () => {
  const k = kropp('bytEnhet');
  assert.match(k, /const r = omrakna\(inp\.value, sel\.dataset\.fore, sel\.value, minneAv\(inp\)\);/);
  assert.match(k, /\n    inp\.value = r\.text;\n/, 'texten skrivs utan villkor (oläsbar text töms)');
  assert.match(k, /satMinne\(inp, r\.minne\);/);
  assert.match(k, /inp\.placeholder = TEMPO_PLATS\[sel\.value\];/);
  assert.match(k, /\n  sel\.dataset\.fore = sel\.value;$/, 'fore sätts sist och utan villkor');
  assert.doesNotMatch(app, /franMinKm|franKmh/, 'tolkningen sker bara i tempo.js');
});

test('minnet ligger i fältets dataset och läses tillbaka som tal', () => {
  assert.match(kropp('satMinne'), /inp\.dataset\.minneText = minne\.text;[\s\S]*inp\.dataset\.minneS = String\(minne\.s\);[\s\S]*delete inp\.dataset\.minneText;[\s\S]*delete inp\.dataset\.minneS;/);
  assert.match(app, /const minneAv = inp => \(inp\.dataset\.minneText !== undefined \? \{ text: inp\.dataset\.minneText, s: Number\(inp\.dataset\.minneS\) \} : null\);/);
});

test('passdetaljen: platshållaren ur TEMPO_PLATS, inte fast 5:00', () => {
  assert.doesNotMatch(app, /placeholder="5:00"/);
  assert.match(kropp('oppnaDetalj'), /placeholder="\$\{TEMPO_PLATS\.minkm\}"/);
});

test('fyllTempo: platshållaren efter sparad enhet och minnet för förslaget', () => {
  const k = kropp('fyllTempo');
  assert.match(k, /inp\.placeholder = TEMPO_PLATS\[enhet\];/);
  assert.match(k, /if \(inp\.value\) satMinne\(inp, \{ text: inp\.value, s: sparat\[id\] \}\);/);
});

test('lasVal läser med lasTempo och minnet; felmeddelandet visar 5:18 eller 518', () => {
  const k = kropp('lasVal');
  assert.match(k, /const s = lasTempo\(text, kmh \? 'kmh' : 'minkm', minneAv\(inp\)\);/);
  assert.match(k, /min\/km, t\.ex\. 5:18 eller 518/);
  assert.match(k, /km\/h, t\.ex\. 11,3/);
});

test('release: CACHE har formatet hiitrun-vNN (D43)', () => {
  assert.match(sw, /^const CACHE = 'hiitrun-v\d+';$/m);
});
