/* Torrkörning av mutationsfilerna: varje mutant ska träffa sin fil exakt en gång (samma regel som
   matcha.mjs, med CRLF-fallbacken). Inget skrivs och inga tester körs. Syntetiska filer i en temp-mapp. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { torr } from '../verktyg/mutation/torr.mjs';

const VERKTYG = fileURLToPath(new URL('../verktyg/mutation/torr.mjs', import.meta.url));

function rot(filer) {
  const r = mkdtempSync(join(tmpdir(), 'torr-'));
  mkdirSync(join(r, 'js'));
  mkdirSync(join(r, 'mut'));
  for (const [namn, text] of Object.entries(filer)) writeFileSync(join(r, namn), text);
  return r;
}
const mut = (...m) => JSON.stringify(m.map(([namn, fil, fran]) => ({ kor: 'node', namn, fil, fran, till: 'x' })));

test('exakt en träff ⇒ inga fel; två, noll och saknad fil räknas som fel med namn och antal', () => {
  const r = rot({ 'js/a.js': 'const a = 1;\nconst a2 = 1;\n', 'mut/m.json': mut(['ok', 'js/a.js', 'const a = 1'], ['två', 'js/a.js', ' = 1'], ['noll', 'js/a.js', 'zzz'], ['saknas', 'js/finns-inte.js', 'a']) });
  try {
    const u = torr(r, [join(r, 'mut', 'm.json')]);
    assert.equal(u.antal, 4);
    assert.deepEqual(u.fel.map(f => [f.namn, f.n]), [['två', 2], ['noll', 0], ['saknas', null]]);
  } finally { rmSync(r, { recursive: true, force: true }); }
});

test('CRLF-fallbacken räknas som i matcha.mjs; filen på disk ändras inte', () => {
  const text = 'const a = 1;\r\nconst b = 2;\r\n';
  const r = rot({ 'js/a.js': text, 'mut/m.json': mut(['crlf', 'js/a.js', 'const a = 1;\nconst b']) });
  try {
    assert.deepEqual(torr(r, [join(r, 'mut', 'm.json')]), { antal: 1, fel: [] });
    assert.equal(readFileSync(join(r, 'js', 'a.js'), 'utf8'), text);
  } finally { rmSync(r, { recursive: true, force: true }); }
});

test('flera mutationsfiler summeras', () => {
  const r = rot({ 'js/a.js': 'a b c', 'mut/m1.json': mut(['a', 'js/a.js', 'a']), 'mut/m2.json': mut(['b', 'js/a.js', 'b'], ['c', 'js/a.js', 'c']) });
  try {
    assert.deepEqual(torr(r, [join(r, 'mut', 'm1.json'), join(r, 'mut', 'm2.json')]), { antal: 3, fel: [] });
  } finally { rmSync(r, { recursive: true, force: true }); }
});

test('kommandot: "N mutanter, M utan exakt en träff" och kod 1 vid fel, kod 0 utan', () => {
  const r = rot({ 'js/a.js': 'a; a; b', 'mut/bra.json': mut(['b', 'js/a.js', 'b']), 'mut/dalig.json': mut(['a', 'js/a.js', 'a']) });
  try {
    const bra = spawnSync(process.execPath, [VERKTYG, r, join(r, 'mut', 'bra.json')], { encoding: 'utf8' });
    assert.match(bra.stdout, /^1 mutanter, 0 utan exakt en träff$/m);
    assert.equal(bra.status, 0);
    const dalig = spawnSync(process.execPath, [VERKTYG, r, join(r, 'mut', 'bra.json'), join(r, 'mut', 'dalig.json')], { encoding: 'utf8' });
    assert.match(dalig.stdout, /^!! dalig\.json: a: 2 förekomster$/m);
    assert.match(dalig.stdout, /^2 mutanter, 1 utan exakt en träff$/m);
    assert.equal(dalig.status, 1);
  } finally { rmSync(r, { recursive: true, force: true }); }
});
