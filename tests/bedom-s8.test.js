/* S8c2 (D70): mutera2:s bedömning som ren funktion (verktyg/mutation/bedom.mjs). Färdiga TAP- och
   unittest-texter, inga processer och ingen väntan. in {typ, status, felkod, stdout, stderr},
   ut {utfall: ÖVERLEVER | FÄLLD | OAVGJORD, timeout, fallda}. Texterna har formen som mättes 2026-12-25. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bedom } from '../verktyg/mutation/bedom.mjs';

const ok = n => `# Subtest: t${n}\nok ${n} - t${n}\n  ---\n  duration_ms: 1\n  type: 'test'\n  ...\n`;
const notOk = (n, namn, typ = 'testCodeFailure') => `# Subtest: ${namn}\nnot ok ${n} - ${namn}\n  ---\n  duration_ms: 1\n  type: 'test'\n  failureType: '${typ}'\n  error: 'x'\n  ...\n`;
const TAP = (...delar) => `TAP version 13\n${delar.join('')}`;
const js = (status, stdout, felkod) => bedom({ typ: 'js', status, felkod, stdout, stderr: '' });
const py = (status, stderr, felkod) => bedom({ typ: 'py', status, felkod, stdout: '', stderr });

test('js: grön körning överlever', () => {
  assert.deepStrictEqual(js(0, TAP(ok(1), ok(2), '1..2\n')), { utfall: 'ÖVERLEVER', timeout: false, fallda: [] });
});

test('js: fallet test är FÄLLD med testnamnet', () => {
  assert.deepStrictEqual(js(1, TAP(ok(1), notOk(2, 'fäller 3'), '1..2\n')), { utfall: 'FÄLLD', timeout: false, fallda: ['fäller 3'] });
});

test('js: testfil som inte går att ladda (bara "not ok" för filen) är FÄLLD utan testnamn', () => {
  assert.deepStrictEqual(js(1, TAP('# SyntaxError: Unexpected token\n', notOk(1, 'tests\\\\a.test.js'), ok(2), '1..2\n')), { utfall: 'FÄLLD', timeout: false, fallda: [] });
  assert.deepStrictEqual(js(1, TAP(notOk(1, 'tests/a.test.js'))), { utfall: 'FÄLLD', timeout: false, fallda: [] });
});

test('js: testTimeoutFailure med testnamn är FÄLLD med timeout', () => {
  assert.deepStrictEqual(js(1, TAP(notOk(1, 'hänger vid 2', 'testTimeoutFailure'), ok(2))), { utfall: 'FÄLLD', timeout: true, fallda: ['hänger vid 2'] });
});

test('js: ETIMEDOUT efter ett fallet test är FÄLLD med timeout', () => {
  assert.deepStrictEqual(js(null, TAP(notOk(1, 'fäller 6'), '# Subtest: hänger vid 6\n'), 'ETIMEDOUT'), { utfall: 'FÄLLD', timeout: true, fallda: ['fäller 6'] });
});

test('js: ETIMEDOUT utan "not ok" är OAVGJORD', () => {
  assert.deepStrictEqual(js(null, TAP(ok(1), '# Subtest: hänger\n'), 'ETIMEDOUT'), { utfall: 'OAVGJORD', timeout: true, fallda: [] });
  assert.deepStrictEqual(js(null, '', 'ETIMEDOUT'), { utfall: 'OAVGJORD', timeout: true, fallda: [] });
});

test('js: felkod utan "not ok" (runnern dog) är OAVGJORD', () => {
  assert.deepStrictEqual(js(1, TAP(ok(1))), { utfall: 'OAVGJORD', timeout: false, fallda: [] });
  assert.deepStrictEqual(js(null, ''), { utfall: 'OAVGJORD', timeout: false, fallda: [] });
});

test('js: "not ok" bara i en underrad med indrag räknas också', () => {
  assert.deepStrictEqual(js(1, TAP('    not ok 1 - inre fall\n', notOk(1, 'yttre'))), { utfall: 'FÄLLD', timeout: false, fallda: ['inre fall', 'yttre'] });
});

const FAIL = "======================================================================\nFAIL: test_x (test_kontrollera.T.test_x) (fall='ogiltig-tid')\n----------------------------------------------------------------------\n";
const ERROR = "======================================================================\nERROR: test_y (test_kontrollera.T.test_y)\n----------------------------------------------------------------------\n";

test('py: OK överlever', () => {
  assert.deepStrictEqual(py(0, '.....\n----------------------------------------------------------------------\nRan 5 tests in 0.3s\n\nOK\n'), { utfall: 'ÖVERLEVER', timeout: false, fallda: [] });
});

test('py: FAIL och ERROR är FÄLLD; fall= ger fallets namn, annars testets', () => {
  assert.deepStrictEqual(py(1, `${FAIL}${ERROR}\nFAILED (failures=1, errors=1)\n`), { utfall: 'FÄLLD', timeout: false, fallda: ['ogiltig-tid', 'test_y'] });
});

test('py: felkod eller ETIMEDOUT utan FAIL/ERROR är OAVGJORD; ETIMEDOUT med FAIL är FÄLLD med timeout', () => {
  assert.deepStrictEqual(py(1, 'Traceback (most recent call last):\nMemoryError\n'), { utfall: 'OAVGJORD', timeout: false, fallda: [] });
  assert.deepStrictEqual(py(null, '..', 'ETIMEDOUT'), { utfall: 'OAVGJORD', timeout: true, fallda: [] });
  assert.deepStrictEqual(py(null, FAIL, 'ETIMEDOUT'), { utfall: 'FÄLLD', timeout: true, fallda: ['ogiltig-tid'] });
});

test('py: testTimeoutFailure i stdout gäller bara js', () => {
  assert.deepStrictEqual(bedom({ typ: 'py', status: 0, felkod: undefined, stdout: "failureType: 'testTimeoutFailure'", stderr: 'OK\n' }), { utfall: 'ÖVERLEVER', timeout: false, fallda: [] });
});

test('stdout och stderr kan saknas (null)', () => {
  assert.deepStrictEqual(bedom({ typ: 'js', status: null, felkod: 'ETIMEDOUT', stdout: null, stderr: null }), { utfall: 'OAVGJORD', timeout: true, fallda: [] });
  assert.deepStrictEqual(bedom({ typ: 'py', status: 1, felkod: undefined, stdout: null, stderr: null }), { utfall: 'OAVGJORD', timeout: false, fallda: [] });
});
