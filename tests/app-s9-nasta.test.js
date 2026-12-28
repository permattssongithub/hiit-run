/* S9c (D72 "3 a"): körvyn visar Nästa under vila i #nasta och döljer raden annars. Layouten: raden ligger
   i .mid, högst fem rader (line-clamp, S9c2) och .mid klipper överskott, så att knapparna aldrig flyttas eller
   täcks; beteendet på 393 × 852 provas i Chromium och i telefonen. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dom, element, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { klockaIsar, medPass } from './hjalp/s9.js';

const PASS = { id: 'egen-nasta', namn: 'Bänk', segment: [{ typ: 'intervall', varv: 2, ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5 }, { id: 'vila', mangd: 150, enhet: 's' }] }] };

test('S9c: #nasta visas under vilan med nästa set och döljs utanför vila', { timeout: 30000 }, async () => {
  const idb = await medPass([PASS]);
  const d = dom();
  const kort = element('kort', { dataset: { k: `mina:${PASS.id}` } });
  d.reg.set('.kort', [kort]);
  miljo({ idb, d, fetch: repoFetch() });
  klockaIsar();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  await vanta(50);
  kort.onclick(); d.$('go').onclick();
  assert.equal(d.$('nasta').hidden, true, 'bänkpress: ingen Nästa');
  d.$('next').onclick();   // Klar → vilan
  /* S10g (skissen B): rutan för nästa set ersätter raden under vilan (förut: #nasta synlig); texten finns kvar
     och visas på en rad när Förra setet öppnas. */
  assert.equal(d.$('nasta').hidden, true);
  assert.equal(d.$('nasta').textContent, 'Nästa: Bänkpress · varv 2 av 2 · 5 reps · 77,5 kg');
  assert.equal(d.$('ruta').hidden, false);
  assert.ok(d.$('ruta').innerHTML.startsWith('<div class="rutrubrik">Nästa · varv 2 av 2</div><div class="rutnamn">Bänkpress</div>'));
  d.$('forra').onclick({ target: { closest: () => ({ dataset: { vaxla: '1' }, disabled: false }) } });
  assert.equal(d.$('nasta').hidden, false, 'Förra setet öppet: Nästa på en rad');
  assert.equal(d.$('nasta').classList.contains('enrad'), true);
  assert.equal(d.$('ruta').hidden, true);
  d.$('next').onclick();   // Hoppa över vilan → bänkpress varv 2
  assert.equal(d.$('nasta').hidden, true);
  assert.equal(d.$('nasta').textContent, '');
  d.$('next').onclick();   // Klar på sista setet → klart (S10c2: vilan sist i passet stryks; förut "Sista vilan")
  assert.ok(await vantaTills(() => d.skarm() === 'done'));
});

test('S9c: index.html – #nasta i .mid före knapparna, fem rader, .mid klipper; [hidden] döljer den', () => {
  const h = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const run = h.slice(h.indexOf('<section id="run"'), h.indexOf('</section>', h.indexOf('<section id="run"')));
  const mid = run.slice(run.indexOf('<div class="mid">'), run.indexOf('<div class="ctrl">'));
  assert.match(mid, /<div class="nasta" id="nasta" hidden><\/div>/);
  const stil = h.slice(h.indexOf('/* ---------- SUFFR ---------- */'), h.indexOf('</style>'));
  assert.match(stil, /\n\.nasta\{[^}]*display:-webkit-box;[^}]*-webkit-box-orient:vertical;[^}]*-webkit-line-clamp:5;[^}]*overflow:hidden[^}]*\}\n/);
  assert.match(stil, /\n#run \.mid\{overflow:hidden\}\n/);
  assert.match(stil, /\n#skarmRad\[hidden\],#nasta\[hidden\]\{display:none\}\n/);
});

test('S9c: rita() skriver #nasta och döljer den utan text', () => {
  const k = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const rita = k.slice(k.indexOf('\nfunction rita() {'), k.indexOf('\n}\n', k.indexOf('\nfunction rita() {')));
  assert.ok(rita.includes("$('#nasta').textContent = v.nasta ?? '';"));
  assert.ok(rita.includes("$('#nasta').hidden = !v.nasta || Boolean(ruta?.rubrik);"));   // S10g: förut "= !v.nasta;"
});
