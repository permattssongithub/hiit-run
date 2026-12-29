/* K9 7 (D63): en enda skrollning per vy, utom körvyn. body har safe-area-padding och .screen
   100dvh, så dokumentet skrollade utöver vyns egen skrollning. SUFFR:s vyer #skal, #detalj,
   #redigera och #done får höjden 100dvh minus båda insets; #run och v2:s regler är orörda (D15).
   node --test låser bara CSS-texten – beteendet provas i telefonen. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const stil = index.slice(index.indexOf('<style>'), index.indexOf('</style>'));
const MARK = '/* ---------- SUFFR ---------- */';
/* S10g (D79 "4"): #run har fått samma höjd (förut: '#skal,#detalj,#redigera,#done{height:…}', utan körvyn).
   S11 (D81): frågan #fortsatt likaså (förut: '#skal,#detalj,#redigera,#done,#run{height:…}'). */
const REGEL = '#skal,#detalj,#redigera,#done,#run,#fortsatt{height:calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom))}';

test('D63: höjdregeln finns exakt en gång, direkt efter SUFFR-markeringen', () => {
  assert.equal(stil.split(REGEL).length - 1, 1, 'regeln finns exakt en gång');
  assert.ok(stil.includes(`${MARK}\n${REGEL}\n`), 'direkt efter markeringen');
  assert.equal(stil.split(MARK).length - 1, 1);
});

test('D63, D79: selektorn är exakt de fyra SUFFR-vyerna och körvyn; båda insets dras av', () => {
  const rader = stil.split('\n').filter(r => r.includes('safe-area-inset-top') && r.includes('100dvh'));
  assert.deepEqual(rader, [REGEL]);
  const sel = REGEL.slice(0, REGEL.indexOf('{')).split(',');
  assert.deepEqual(sel, ['#skal', '#detalj', '#redigera', '#done', '#run', '#fortsatt']);   // förut: utan '#run'; S11: förut utan '#fortsatt'
  assert.deepEqual(stil.split('\n').filter(r => /#run[^{]*\{[^}]*height/.test(r)), [REGEL], 'bara den här höjdregeln för #run');   // förut: ingen höjdregel för #run
});

test('D63: v2:s regler för .screen och #done och body-paddingen är oförändrade', () => {
  assert.ok(stil.includes('\n.screen{display:none;height:100dvh;flex-direction:column}\n'));
  assert.ok(stil.includes('\n#done{padding:24px 18px;overflow-y:auto}\n'));
  assert.ok(stil.includes('  padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);\n'));
  assert.equal(stil.split('100dvh').length - 1, 2, '100dvh bara i .screen och i den nya regeln');
});
