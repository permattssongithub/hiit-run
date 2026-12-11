/* K6 G1: APPVERSION = CACHE (D17) och formatets krav på appversion (regel 6). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPVERSION } from '../js/version.js';

const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('APPVERSION är exakt CACHE i sw.js', () => {
  const cache = (sw.match(/^const CACHE = '([^']*)';\r?$/m) || [])[1];
  assert.ok(cache, 'CACHE hittas inte i sw.js');
  assert.equal(APPVERSION, cache);
});

test('APPVERSION uppfyller regel 6: 1–64 tecken, alla synliga ASCII', () => {
  assert.equal(typeof APPVERSION, 'string');
  assert.match(APPVERSION, /^[\x21-\x7E]{1,64}$/);
});
