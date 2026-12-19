/* K8 commit 4 (D49): låset inkopplat i app.js, index.html och diagnos.js (statiskt).
   skickade läses i lasMina (null när loggen inte går att läsa ⇒ strukturen låst på alla egna pass);
   passdetaljen visar Redigera som kopia på låsta egna pass; editorn öppnas låst; Spara vägrar en
   strukturändring på ett låst pass med fast text före kontrollen; migreringen får skickade och vägras
   med fast text när loggen inte kan läsas. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = las('js/app.js');
const index = las('index.html');
const diagnos = las('js/diagnos.js');

function kropp(namn) {
  const m = app.match(new RegExp(`\\n(?:async )?function ${namn}\\([^)]*\\) \\{\\n([\\s\\S]*?)\\n\\}\\n`));
  assert.ok(m, `funktionen ${namn} hittas inte`);
  return m[1];
}

test('import och tillstånd: låsfrågorna ur redigera.js; skickade börjar som tom Set', () => {
  assert.match(app, /^import \{ kanAndraStruktur, kanAndraBelastning, skickadePass, strukturAndrad, kopieraEget, kopieraForslag, nyttPass, nyPost, kontrolleraEget \} from '\.\/redigera\.js';$/m);
  assert.match(app, /^let skickade = new Set\(\); {2}\/\/ K8 \(D49\)/m);
  assert.ok(!app.includes('kanRedigera'));
});

test('lasMina: skickade ur loggen, null när loggen saknas eller inte går att läsa', () => {
  assert.ok(kropp('lasMina').includes('  try { skickade = loggDb ? skickadePass(await loggDb.allaKorningar()) : null; } catch { skickade = null; }'));
});

test('passdetaljen: Redigera som kopia bara på egna pass vars struktur är låst', () => {
  const k = kropp('oppnaDetalj');
  assert.ok(k.includes("  $('#dKopia').style.display = kalla === 'mina' && !kanAndraStruktur(p, skickade) ? '' : 'none';"));
  assert.match(index, /\n {2}<button class="pill ghost" id="dTaBortForslag">Ta bort förslaget<\/button>\n {2}<button class="pill ghost" id="dKopia" style="display:none">Redigera som kopia<\/button>\n/);
  assert.ok(kropp('koppla').includes("$('#dKopia').onclick = kopieraValt;"));
  const kopia = kropp('kopieraValt');
  assert.match(kopia, /^ {2}if \(!valt \|\| valt\.kalla !== 'mina'\) return;\n {2}oppnaEditor\(\{ utkast: kopieraEget\(valt\.pass, allaId\(\)\), ny: true \}\);$/);
});

test('editorn: öppnas låst (skickat eller okänt) när strukturen inte får ändras; formuläret och handlingarna får låset', () => {
  assert.ok(kropp('oppnaEditor').includes("  red.last = !red.ny && !kanAndraStruktur(red.utkast, skickade) ? (skickade === null ? 'okant' : 'skickat') : false;"));
  assert.ok(kropp('ritaEditor').includes("$('#rForm').innerHTML = editorHtml(red.utkast, { ovningar: bib.ovningar, kon: red.kon, last: red.last });"));
  assert.ok(kropp('editorHandelse').includes('red.utkast = andra(red.utkast, handlingAv(d, el.value, red.kon), { last: Boolean(red.last) });'));
});

test('Spara: strukturändring på ett låst pass vägras med fast text, före kontrollen och skrivningen', () => {
  const k = kropp('sparaEditor');
  const spar = k.indexOf('  if (red.last && strukturAndrad(JSON.parse(red.gammal), red.utkast)) { alert(LAST_SPARA); return; }');
  assert.ok(spar > 0 && spar < k.indexOf('kontrolleraEget') && spar < k.indexOf('skrivAtomiskt'));
  assert.match(app, /^const LAST_SPARA = 'Passet är skickat – strukturen kan inte ändras\. Använd Redigera som kopia\.';$/m);
});

test('diagnos: migreringen får skickade ur loggen och vägras med fast text när loggen inte kan läsas', () => {
  const las0 = diagnos.indexOf("try { skickade = logglagring ? (await import('./redigera.js')).skickadePass(await logglagring.allaKorningar()) : null; } catch { skickade = null; }");
  const vagra = diagnos.indexOf("if (skickade === null) { env.alert?.('Loggen kunde inte läsas – migreringen görs inte.'); return; }");
  const mig = diagnos.indexOf('const r = await k3.korMigrering({ lasKalla, lagring, schema, ovningar, skickade });');
  assert.ok(las0 > 0 && vagra > las0 && mig > vagra, `${las0} ${vagra} ${mig}`);
});
