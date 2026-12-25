/* K9 enhet 2 (D61): Slumpa alla i detaljvyn, statiskt. Knappen efter #dVal och före Fäst; syns bara
   när kanSlumpas; startaPass kör valt.slump med pass {kalla mina, nytt id}, tempo på ursprunget och
   utan senast; Tillbaka och avslut sätter valt = null; FILES har slumpa.js. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = las('js/app.js'), index = las('index.html'), sw = las('sw.js');
function kropp(namn) {
  const m = app.match(new RegExp(`\\n(?:async )?function ${namn}\\([^)]*\\) \\{\\n([\\s\\S]*?)\\n\\}\\n`));
  assert.ok(m, `funktionen ${namn} hittas inte`);
  return m[1];
}

test('index.html: Slumpa alla efter #dVal och före Fäst som dagens pass, dold från början', () => {
  assert.ok(index.includes('  <div class="setup" id="dVal" style="margin-top:16px"></div>\n  <button class="pill ghost" id="dSlumpa" style="display:none">Slumpa alla</button>\n  <button class="pill ghost" id="dFast">Fäst som dagens pass</button>\n'));
});

test('oppnaDetalj visar Slumpa alla bara när kanSlumpas; koppla kopplar knappen', () => {
  assert.ok(kropp('oppnaDetalj').includes("  $('#dSlumpa').style.display = kanSlumpas(p) ? '' : 'none';"));
  assert.ok(kropp('koppla').includes("$('#dSlumpa').onclick = slumpaValt;"));
  assert.match(app, /^import \{ kanSlumpas, slumpaPass, slumpadeFalt \} from '\.\/slumpa\.js';$/m);
});

test('startaPass: slumpat pass körs med nytt id och kalla mina; tempo på ursprunget; senast hoppas över', () => {
  const k = kropp('startaPass');
  assert.ok(k.includes('  const p = valt.slump ?? valt.pass;'));
  assert.ok(k.includes('  const k = { kalla: valt.kalla, id: valt.pass.id };'));
  assert.ok(k.includes("  if (!valt.slump) {\n    senast = [k, ...senast.filter(x => nyckel(x.kalla, x.id) !== nyckel(k.kalla, k.id))].slice(0, 5);\n    skrivMeta('senast', senast);\n  }"));
  assert.ok(k.includes("pass: { kalla: valt.slump ? 'mina' : valt.kalla, id: p.id, namn: p.namn }"));
});

test('Tillbaka och avslut sätter valt = null för ett slumpat pass; Fäst skriver aldrig ett slumpat pass', () => {
  assert.ok(app.includes("  $('#tillbaka').onclick = () => { if (valt?.slump) valt = null; visa('skal'); ritaListor(); };"));
  assert.ok(kropp('slut').includes('  if (valt?.slump) valt = null;   // D61: det slumpade passet finns inte i någon lista'));
  assert.ok(app.includes("    if (!valt || valt.slump) return;\n    fast = arFastIdag(nyckel(valt.kalla, valt.pass.id)) ? null : { kalla: valt.kalla, id: valt.pass.id, datum: idagLokal() };"));   // S7 (D67): datum och lossa
});

test('sw.js: FILES har slumpa.js', () => {
  const filer = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.equal(filer.filter(f => f === './js/slumpa.js').length, 1);
});

test('slumpaValt: slumpar från ursprunget (valt.pass) med alla befintliga id; fel visas som fast text', () => {
  const k = kropp('slumpaValt');
  assert.ok(k.includes('  try { valt.slump = slumpaPass(valt.pass, { befintliga: allaId(), ovningar: bib.ovningar }); } catch (e) { alert(e.message); return; }'));
});
