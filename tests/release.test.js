/* K7 V (D43): releasekontrollen jämför CACHE med origin/main. Här bara den rena jämförelsen;
   git fetch och git show körs bara när verktyget startas vid en release. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cacheNummer, jamfor } from '../verktyg/release.mjs';

const sw = n => `/* sw */\nconst CACHE = 'hiitrun-v${n}';\nconst FILES = [];\n`;

test('CACHE-numret läses ur sw.js, även med CRLF', () => {
  assert.equal(cacheNummer(sw(13)), 13);
  assert.equal(cacheNummer(sw(14).replace(/\n/g, '\r\n')), 14);
  assert.equal(cacheNummer("const CACHE = 'hiitrun v13';\n"), null);
  assert.equal(cacheNummer("// const CACHE = 'hiitrun-v13';\n"), null);
});

test('höjd bara när lokal CACHE är högre än origin/main', () => {
  assert.deepEqual(jamfor(sw(14), sw(13)), { lokal: 14, origin: 13, hojd: true });
  assert.equal(jamfor(sw(13), sw(13)).hojd, false);
  assert.equal(jamfor(sw(12), sw(13)).hojd, false);
  assert.equal(jamfor(sw(100), sw(99)).hojd, true);
});

test('oläsbar CACHE på någon sida ger aldrig höjd', () => {
  assert.equal(jamfor('', sw(13)).hojd, false);
  assert.equal(jamfor(sw(14), '').hojd, false);
});
