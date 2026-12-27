/* K7 e: sökfältet i fliken Pass (statiskt). Döljer kort i Mina pass och Förslag som inte matchar
   (sok.js) medan man skriver; ritaListor och Hem oförändrade (lista.test.js låst); sok.js i FILES. */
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

test('index.html: sökfältet står först i fliken Pass', () => {
  assert.match(index, /<div class="pane" id="pass">\n {4}<div class="sokram">\n {4}<input id="sok" class="sok" type="search" placeholder="Sök pass, övning eller tagg" autocomplete="off">\n {4}<button class="sokrensa" id="sokRensa" type="button" aria-label="Rensa sökningen" hidden>×<\/button>\n {4}<\/div>\n {4}<div class="rowhead"><h2>Mina pass<\/h2><\/div>/);   // S7c (D68): ramen och knappen
});

test('index.html: "Inga träffar." under Mina pass och Förslag, dolda från början', () => {
  assert.match(index, /<div id="mina"><\/div>\n {4}<p class="sub" id="minaTom" style="display:none">Inga träffar\.<\/p>\n/);
  assert.match(index, /<div id="forslag"><\/div>\n {4}<p class="sub" id="forslagTom" style="display:none">Inga träffar\.<\/p>\n/);
});

test('filtrera döljer korten i Mina pass och Förslag som inte matchar; Hem filtreras inte', () => {
  assert.match(app, /^import \{ matchar \} from '\.\/sok\.js';$/m);
  const k = kropp('filtrera');
  assert.match(k, /const q = \$\('#sok'\)\?\.value \?\? '';/);
  assert.match(k, /for \(const id of \['mina', 'forslag'\]\) \{/);
  assert.match(k, /const ja = !!t && matchar\(t\.pass, q, bib\.ovningar\);/);
  assert.match(k, /b\.style\.display = ja \? '' : 'none';/);
  assert.match(k, /\$\(`#\$\{id\}Tom`\)\.style\.display = kortet\.length && !syns && q\.trim\(\) \? '' : 'none';/);   // S9h: bara när rutan har text
  assert.ok(!/dagens|senast/.test(k));
});

test('ritaListor ritar som förut och filtrerar sist', () => {
  assert.match(kropp('ritaListor'), /\.forEach\(b => \{ b\.onclick = \(\) => oppnaDetalj\(b\.dataset\.k\); \}\);\n {2}filtrera\(\);$/);
});

test('sökfältet filtrerar medan man skriver', () => {
  assert.match(kropp('koppla'), /\$\('#sok'\)\.oninput = filtrera;/);
});

test('sw.js: sok.js i FILES', () => {
  const filer = [...sw.matchAll(/^\s*'(\.\/[^']*)',?$/gm)].map(m => m[1]);
  assert.ok(filer.includes('./js/sok.js'));
});
