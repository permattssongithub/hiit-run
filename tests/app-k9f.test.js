/* K9 8 (D62), statiskt: tempofältet skrivs om vid change (aldrig vid input), vid Slumpa alla och
   vid Starta före lasVal; tolkningen sker i tempo.js (skrivOmMinKm). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
function kropp(namn) {
  const m = app.match(new RegExp(`\\n(?:async )?function ${namn}\\([^)]*\\) \\{\\n([\\s\\S]*?)\\n\\}\\n`));
  assert.ok(m, `funktionen ${namn} hittas inte`);
  return m[1];
}

test('D62: skrivOmTempo läser fältets egen enhet och lämnar km/h orörd', () => {
  const k = kropp('skrivOmTempo');
  assert.ok(k.includes('document.querySelector(`[data-enhet="${CSS.escape(inp.dataset.tempo)}"]`)'));
  assert.ok(k.includes("if (sel?.value === 'kmh') return;"));
  assert.ok(k.includes('const r = skrivOmMinKm(inp.value, minneAv(inp));'));
  assert.ok(k.includes('satMinne(inp, r.minne);'));
});

test('D62: change på tempofältet, aldrig input', () => {
  const k = kropp('oppnaDetalj');
  assert.ok(k.includes('inp.onchange = () => skrivOmTempo(inp);'));
  assert.doesNotMatch(app, /oninput = \(\) => skrivOmTempo|addEventListener\('input', \(\) => skrivOmTempo/);
});

test('D62: Slumpa alla och Starta skriver om; Starta före lasVal', () => {
  assert.ok(kropp('slumpaValt').includes('  skrivOmAllaTempo();'));
  const k = kropp('startaPass');
  const i = k.indexOf('  skrivOmAllaTempo();'), j = k.indexOf('val = lasVal();');
  assert.ok(i >= 0 && j > i, 'omskrivningen före lasVal');
});
