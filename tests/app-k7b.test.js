/* K7 b: loggvyn inkopplad i app.js (DOM-delen, testas statiskt). Fliken Logg ritar loggen ur
   suffr-logg och skriver ingenting; K6-texten om nästa version är borta; loggvy.js i FILES. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = las('js/app.js');
const index = las('index.html');
const sw = las('sw.js');

function kropp(namn) {
  const m = app.match(new RegExp(`\\n(?:async )?function ${namn}\\([^)]*\\) \\{\\n([\\s\\S]*?)\\n\\}\\n`));
  assert.ok(m, `funktionen ${namn} hittas inte`);
  return m[1];
}

test('index.html: fliken Logg har #logglista och inte längre K6-texten', () => {
  assert.match(index, /<div class="pane" id="logg">\n {4}<div id="logglista"><p class="sub">Loggen läses …<\/p><\/div>\n {2}<\/div>/);
  assert.ok(!index.includes('Loggen kommer i nästa version'));
});

test('ritaLogg läser allaKorningar och ritar loggHtml(loggRader(...)); fel och saknad logg ger texten', () => {
  assert.match(app, /^import \{ loggRader, loggHtml \} from '\.\/loggvy\.js';$/m);
  const k = kropp('ritaLogg');
  assert.match(k, /if \(!loggDb\) \{ lista\.innerHTML = KAN_INTE_LASA; return; \}/);
  assert.match(k, /lista\.innerHTML = loggHtml\(loggRader\(await loggDb\.allaKorningar\(\), new Date\(\), bib\.ovningar\)\);/);
  assert.match(k, /catch \{ lista\.innerHTML = KAN_INTE_LASA; \}/);
  assert.match(app, /^const KAN_INTE_LASA = '<p class="sub">Loggen kunde inte läsas\.<\/p>';$/m);
});

test('ritaLogg bara läser: inga skrivningar i suffr-logg, hiitrun3 eller localStorage', () => {
  const k = kropp('ritaLogg');
  for (const ord of ['sparaKorning', 'satSandning', 'sparaTempo', 'sparaEnhet', 'skrivAtomiskt', 'localStorage', '.put(', '.add(', '.delete('])
    assert.ok(!k.includes(ord), `ritaLogg innehåller ${ord}`);
});

test('fliken Logg ritar loggen när den öppnas', () => {
  const k = kropp('koppla');
  assert.match(k, /if \(b\.dataset\.flik === 'logg'\) ritaLogg\(\);/);
});

test('sw.js: loggvy.js i FILES', () => {
  const filer = [...sw.matchAll(/^\s*'(\.\/[^']*)',?$/gm)].map(m => m[1]);
  assert.ok(filer.includes('./js/loggvy.js'));
});
