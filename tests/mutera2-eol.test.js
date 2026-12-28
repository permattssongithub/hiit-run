/* K7 T1: mutationsverktygets matchning tål CRLF i arbetskopian (core.autocrlf=true),
   och en mutant som inte hittas ("!!") ger felkod i stället för ett tyst lyckat prov. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ersatt } from '../verktyg/mutation/matcha.mjs';

test('exakt träff i LF-text ersätts', () => {
  assert.deepEqual(ersatt('a\nb\nc\n', 'b\nc', 'x\ny'), { text: 'a\nx\ny\n', n: 1 });
});

test('flerradig fran mot CRLF-text: en träff, och CRLF även i till', () => {
  assert.deepEqual(ersatt('a\r\nb\r\nc\r\n', 'b\nc', 'x\ny'), { text: 'a\r\nx\r\ny\r\n', n: 1 });
});

test('enradig fran i CRLF-text matchas exakt och resten står kvar', () => {
  assert.deepEqual(ersatt('a\r\nb\r\n', 'b', 'x'), { text: 'a\r\nx\r\n', n: 1 });
});

test('LF-text: ingen konvertering, flerradig fran med CRLF hittas inte', () => {
  assert.equal(ersatt('a\nb\nc\n', 'b\r\nc', 'x').n, 0);
  assert.equal(ersatt('a\nb\nc\n', 'b\nc', 'x\ny').text, 'a\nx\ny\n');
});

test('två förekomster ger n = 2 (även efter konvertering)', () => {
  assert.deepEqual(ersatt('b\nb\n', 'b', 'x'), { text: 'b\nb\n', n: 2 });
  assert.deepEqual(ersatt('b\r\nc\r\nb\r\nc\r\n', 'b\nc', 'x'), { text: 'b\r\nc\r\nb\r\nc\r\n', n: 2 });
});

test('blandade radslut: en exakt träff vinner före konverteringen', () => {
  assert.deepEqual(ersatt('a\r\nb\nc\r\n', 'b\nc', 'x\ny'), { text: 'a\r\nx\ny\r\n', n: 1 });
});

test('befintlig \\r\\n i fran eller till dubbelkonverteras inte', () => {
  assert.deepEqual(ersatt('a\r\nb\r\nc\r\n', 'a\r\nb\nc', 'x\r\ny\nz'), { text: 'x\r\ny\r\nz\r\n', n: 1 });
});

test('mutera2: flerradig mutant i en CRLF-fil körs, och filen återställs byte för byte', () => {
  const rot = mkdtempSync(join(tmpdir(), 'mutera2-'));
  try {
    mkdirSync(join(rot, 'js'));
    const orig = 'const a = 1;\r\nconst b = 2;\r\n';
    writeFileSync(join(rot, 'js', 'a.js'), orig);
    writeFileSync(join(rot, 'mut.json'), JSON.stringify([{ kor: 'node', namn: 'crlf', fil: 'js/a.js', fran: 'const a = 1;\nconst b', till: 'const a = 3;\nconst b' }]));
    const verktyg = fileURLToPath(new URL('../verktyg/mutation/mutera2.mjs', import.meta.url));
    const r = spawnSync(process.execPath, [verktyg, rot, join(rot, 'mut.json')], { encoding: 'utf8' });
    assert.doesNotMatch(r.stdout, /^!!/m);
    assert.match(r.stdout, /\| js hela \| crlf \|/);   // M1 (D77): inga testfiler ⇒ hela sviten
    assert.equal(readFileSync(join(rot, 'js', 'a.js'), 'utf8'), orig);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});

test('mutera2: en mutant som inte hittas ger "!!" och felkod 1', () => {
  const rot = mkdtempSync(join(tmpdir(), 'mutera2-'));
  try {
    mkdirSync(join(rot, 'js'));
    writeFileSync(join(rot, 'js', 'a.js'), 'const a = 1;\r\n');
    writeFileSync(join(rot, 'mut.json'), JSON.stringify([{ kor: 'node', namn: 'saknas', fil: 'js/a.js', fran: 'const b', till: 'x' }]));
    const verktyg = fileURLToPath(new URL('../verktyg/mutation/mutera2.mjs', import.meta.url));
    const r = spawnSync(process.execPath, [verktyg, rot, join(rot, 'mut.json')], { encoding: 'utf8' });
    assert.match(r.stdout, /^!! saknas: 0 förekomster/m);
    assert.equal(r.status, 1);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});
