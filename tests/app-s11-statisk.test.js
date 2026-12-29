/* S11 (D81): vyn för frågan och raden under Mer i index.html, och den nya modulen i sw.js FILES (regel 6).
   Beteendet prövas i app-s11-*.test.js med falsk DOM; här låses markup och CSS. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const h = las('index.html');

test('vyn fortsatt: rubrik, texten och knapparna Avsluta och Fortsätt; en skärm som de andra', () => {
  const i = h.indexOf('<section id="fortsatt" class="screen">');
  assert.ok(i > h.indexOf('<section id="done" class="screen">'), 'efter Klart');
  const vy = h.slice(i, h.indexOf('</section>', i));
  assert.ok(vy.includes('<h1>Fortsätt passet?</h1>'));
  assert.ok(vy.includes('<p class="sub" id="fortsattText"></p>'));
  assert.ok(vy.includes('<div class="slutknappar fortsattknappar"><button class="pill ghost" id="avslutaKnapp">Avsluta</button><button class="start" id="fortsattKnapp">Fortsätt</button></div>'));
  const stil = h.slice(h.indexOf('<style>'), h.indexOf('</style>'));
  assert.ok(stil.includes('\n#fortsatt{padding:24px 18px;justify-content:center}\n'));
  assert.ok(stil.includes('\n.fortsattknappar{margin:24px 0 0}\n'));
});

test('raden under Mer efter utkastets rad', () => {
  assert.ok(h.includes('<p class="sub" id="utkastStatus" hidden></p>\n    <p class="sub" id="pagaendeStatus" hidden></p>\n'));
});

test('sw.js: pagaende.js i FILES', () => {
  assert.ok(las('sw.js').includes("  './js/pagaende.js',\n"));
});
