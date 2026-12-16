/* K7 d (D37, D39, D40): förslag tas bort ur listan i telefonen (statiskt). hitta() hoppar över
   borttagna förslag (Förslag, Dagens pass, Senast valda); ritaListor oförändrad (lista.test.js låst).
   Ta bort förslaget i passdetaljen, Visa borttagna förslag igen (n) under Mer, och frågan
   "Ta även bort förslaget ur listan?" när en kopia av ett förslag tas bort. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = las('js/app.js');
const index = las('index.html');

function kropp(namn) {
  const m = app.match(new RegExp(`\\n(?:async )?function ${namn}\\([^)]*\\) \\{\\n([\\s\\S]*?)\\n\\}\\n`));
  assert.ok(m, `funktionen ${namn} hittas inte`);
  return m[1];
}

test('index.html: Ta bort förslaget i passdetaljen och Visa borttagna förslag igen under Mer', () => {
  assert.match(index, /id="dTaBort">Ta bort<\/button>\n {2}<button class="pill ghost" id="dTaBortForslag">Ta bort förslaget<\/button>\n/);
  assert.match(index, /<div class="pane mer" id="mer">[\s\S]*<button class="pill ghost" id="visaForslag" style="margin:10px 0 0" disabled>Visa borttagna förslag igen \(0\)<\/button>\n {2}<\/div>/);
});

test('importen och tillståndet: borttagna läses ur meta borttagna_forslag i lasMina', () => {
  assert.match(app, /^import \{ BORTTAGNA, laggTillBorttagen, forslagAvEget \} from '\.\/lista\.js';$/m);
  assert.match(app, /^let borttagna = \[\];/m);
  const k = kropp('lasMina');
  assert.match(k, /borttagna = \(await lagring\.hamtaMeta\(BORTTAGNA\)\) \?\? \[\];/);
  assert.match(k, /\n {2}ritaBorttagna\(\);$/);
});

test('hitta hoppar över borttagna förslag, inte egna pass', () => {
  const k = kropp('hitta');
  assert.match(k, /: borttagna\.includes\(k\.id\) \? undefined : bib\.pass\.find\(x => x\.id === k\.id\);/);
  assert.match(k, /k\.kalla === 'mina' \? mina\.find\(x => x\.id === k\.id\)\?\.pass/);
});

test('passdetaljen: Ta bort förslaget bara på förslag', () => {
  assert.match(kropp('oppnaDetalj'), /\$\('#dTaBortForslag'\)\.style\.display = kalla === 'bib' \? '' : 'none';/);
});

test('taBortForslag: bara förslag, bekräftelse, sedan id:t läggs till i listan', () => {
  const k = kropp('taBortForslag');
  assert.match(k, /^ {2}if \(!valt \|\| valt\.kalla !== 'bib' \|\| !lagring\) return;/);
  const fraga = k.indexOf('if (!confirm(');
  const skriv = k.indexOf('await skrivBorttagna(laggTillBorttagen(borttagna, p.id))');
  assert.ok(fraga > 0 && skriv > fraga);
  assert.match(kropp('skrivBorttagna'), /await lagring\.skrivAtomiskt\(\{ meta: \[\{ namn: BORTTAGNA, varde: lista \}\] \}\);\n {2}borttagna = lista;/);
});

test('taBortValt (D39): efter radering frågar appen om förslaget som kopian kom från', () => {
  const k = kropp('taBortValt');
  const tempo = k.indexOf('taBortTempo');
  const fraga = k.indexOf("confirm('Ta även bort förslaget ur listan?')");
  assert.ok(tempo > 0 && fraga > tempo);
  assert.match(k, /const fid = forslagAvEget\(p, bib\.pass\);\n {2}if \(fid && !borttagna\.includes\(fid\) && confirm\('Ta även bort förslaget ur listan\?'\)\) \{/);
  assert.match(k, /await skrivBorttagna\(laggTillBorttagen\(borttagna, fid\)\);/);
});

test('Visa borttagna förslag igen (n): antal och inaktiv vid 0; bekräftelse, sedan töms listan', () => {
  const r = kropp('ritaBorttagna');
  assert.match(r, /b\.textContent = `Visa borttagna förslag igen \(\$\{n\}\)`;/);
  assert.match(r, /b\.disabled = n === 0;/);
  const v = kropp('visaBorttagna');
  const fraga = v.indexOf('if (!confirm(');
  const skriv = v.indexOf('await skrivBorttagna([])');
  assert.ok(fraga > 0 && skriv > fraga);
});

test('koppla: knapparna', () => {
  const k = kropp('koppla');
  assert.match(k, /\$\('#dTaBortForslag'\)\.onclick = taBortForslag;/);
  assert.match(k, /\$\('#visaForslag'\)\.onclick = visaBorttagna;/);
});
