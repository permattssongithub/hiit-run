import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lasFixtur, laddaOriginal, FIXTUR_SHA256 } from './hjalp/v2original.js';

test('fixturen är orörd: sha256 (LF) = index.html i 23ba3d7', () => {
  const sha = createHash('sha256').update(lasFixtur(), 'utf8').digest('hex');
  assert.equal(sha, FIXTUR_SHA256);
});

test('helpern hittar alla tabeller och funktioner i fixturen', () => {
  assert.doesNotThrow(() => laddaOriginal());
});

test('helpern kastar och namnger det som saknas', () => {
  const trasig = lasFixtur().replace('function buildPhases(', 'function byggFaser(');
  assert.throws(() => laddaOriginal(trasig), /^Error: Saknas i fixturen: buildPhases$/);
});
