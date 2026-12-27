/* K7 c UI (D38, D39, D44): editorn och borttagning inkopplade i app.js och index.html (statiskt).
   Redigera går via kanRedigera; ett förslag redigeras som kopia; Spara kontrollerar mot schemat och
   skriver med villkor (null för nytt, gamla JSON för redigerat); Ta bort bara på egna pass, efter
   bekräftelse, och raderar passet och dess tempominne. redigera.js och editor.js i FILES. */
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

test('index.html: Redigera och Ta bort i passdetaljen, Nytt pass i fliken Pass, skärmen redigera', () => {
  assert.match(index, /<button class="pill ghost" id="dFast">Fäst som dagens pass<\/button>\n {2}<button class="pill ghost" id="dRedigera">Redigera<\/button> <button class="pill ghost" id="dTaBort">Ta bort<\/button>\n/);
  assert.match(index, /<p class="sub" id="minaTom" style="display:none">Inga träffar\.<\/p>\n {4}<button class="pill ghost" id="nyttPass" style="margin:4px 0 0">\+ Nytt pass<\/button>\n/);
  assert.match(index, /<section id="redigera" class="screen">\n {2}<button class="pill ghost" id="rAvbryt">← Avbryt<\/button>\n {2}<h1 id="rRubrik" style="margin-top:16px">Redigera pass<\/h1>\n {2}<div id="rForm"><\/div>\n {2}<div class="startbar"><button class="start" id="rSpara">Spara<\/button><\/div>\n<\/section>/);
});

test('importerna: redigera.js och editor.js', () => {
  assert.match(app, /^import \{ kanAndraStruktur, kanAndraBelastning, skickadePass, strukturAndrad, kopieraEget, kopieraForslag, nyttPass, nyPost, kontrolleraEget \} from '\.\/redigera\.js';$/m);
  assert.match(app, /^import \{ andra, handlingAv, editorHtml, traffHtml \} from '\.\/editor\.js';$/m);
});

test('passdetaljen: Ta bort bara på egna pass, Redigera bara när kanAndraBelastning (D44, D49)', () => {
  const k = kropp('oppnaDetalj');
  assert.match(k, /\$\('#dTaBort'\)\.style\.display = kalla === 'mina' \? '' : 'none';/);
  assert.match(k, /\$\('#dRedigera'\)\.style\.display = kanAndraBelastning\(p\) \? '' : 'none';/);
  assert.match(k, /\$\('#dRedigera'\)\.textContent = kalla === 'mina' \? 'Redigera' : 'Redigera som eget pass';/);
});

test('redigeraValt: kanAndraBelastning först; förslag ⇒ kopia (ny), eget ⇒ samma id med gamla JSON som villkor', () => {
  const k = kropp('redigeraValt');
  assert.match(k, /^ {2}if \(!valt \|\| !kanAndraBelastning\(valt\.pass\)\) return;/);
  assert.match(k, /if \(valt\.kalla === 'bib'\) oppnaEditor\(\{ utkast: kopieraForslag\(valt\.pass, allaId\(\)\), ny: true \}\);/);
  assert.match(k, /oppnaEditor\(\{ utkast: JSON\.parse\(JSON\.stringify\(valt\.pass\)\), ny: false, post, gammal: JSON\.stringify\(valt\.pass\) \}\);/);
});

test('sparaEditor: kontrolleraEget före skrivningen; nytt med villkor null, redigerat med gamla JSON', () => {
  const k = kropp('sparaEditor');
  const kontroll = k.indexOf('const fel = kontrolleraEget(red.utkast, schema, bib.ovningar);');
  const skriv = k.indexOf('skrivAtomiskt');
  assert.ok(kontroll > 0 && skriv > kontroll);
  assert.match(k, /if \(fel\.length\) \{ alert\(/);
  assert.match(k, /if \(red\.ny\) await lagring\.skrivAtomiskt\(\{ pass: \[nyPost\(red\.utkast\)\], villkor: \{ \[id\]: null \} \}\);/);
  assert.match(k, /else await lagring\.skrivAtomiskt\(\{ pass: \[\{ \.\.\.red\.post, pass: red\.utkast \}\], villkor: \{ \[id\]: red\.gammal \} \}\);/);
  assert.match(k, /e\?\.kod === 'konflikt'/);
});

test('taBortValt: bara egna pass, bekräftelse, sedan taBortPass och taBortTempo; loggen rörs inte', () => {
  const k = kropp('taBortValt');
  assert.match(k, /^ {2}if \(!valt \|\| valt\.kalla !== 'mina' \|\| !lagring\) return;/);
  const fraga = k.indexOf('if (!confirm(');
  const bort = k.indexOf('await lagring.taBortPass(p.id)');
  const tempo = k.indexOf("await loggDb?.taBortTempo(nyckel('mina', p.id))");
  assert.ok(fraga > 0 && bort > fraga && tempo > bort);
  assert.ok(k.includes('Loggade pass står kvar.'));
  for (const ord of ['sparaKorning', 'satSandning', 'localStorage']) assert.ok(!k.includes(ord), ord);
});

test('koppla: knapparna och editorns händelser', () => {
  const k = kropp('koppla');
  for (const r of [
    /\$\('#dRedigera'\)\.onclick = redigeraValt;/,
    /\$\('#dTaBort'\)\.onclick = taBortValt;/,
    /\$\('#nyttPass'\)\.onclick = \(\) => \{ valt = null; oppnaEditor\(\{ utkast: nyttPass\(allaId\(\)\), ny: true \}\); \};/,   // S9h: valt = null (Avbryt går till listan)
    /\$\('#rSpara'\)\.onclick = sparaEditor;/,
    /for \(const typ of \['change', 'click', 'input'\]\) \$\('#rForm'\)\.addEventListener\(typ, ev => editorHandelse\(ev, typ\)\);/,
  ]) assert.match(k, r);
});

test('editorHandelse: sökning ritar träffarna, knappar och val ritar om formuläret, textfält inte', () => {
  const k = kropp('editorHandelse');
  assert.match(k, /\$\(`#rTraff-\$\{d\.sok\}`\)\.innerHTML = traffHtml\(bib\.ovningar, el\.value, Number\(d\.sok\)\);/);
  assert.match(k, /red\.utkast = andra\(red\.utkast, handlingAv\(d, el\.value, red\.kon\), \{ last: Boolean\(red\.last\) \}\);/);
  assert.match(k, /if \(knapp \|\| el\.tagName === 'SELECT'\) ritaEditor\(\);/);
});

test('sw.js: redigera.js och editor.js i FILES', () => {
  const filer = [...sw.matchAll(/^\s*'(\.\/[^']*)',?$/gm)].map(m => m[1]);
  assert.ok(filer.includes('./js/redigera.js'));
  assert.ok(filer.includes('./js/editor.js'));
});
