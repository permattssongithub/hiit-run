/* Dev-beroenden: exakt låsta, bara i tester, aldrig i appen (CLAUDE.md regel 5). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const rot = new URL('../', import.meta.url);
const pkg = JSON.parse(readFileSync(new URL('package.json', rot), 'utf8'));
const las = JSON.parse(readFileSync(new URL('package-lock.json', rot), 'utf8'));

test('package.json: bara godkända dev-beroenden, exakta versioner, inga körtidsberoenden', () => {
  assert.equal(pkg.dependencies, undefined);
  assert.deepStrictEqual(Object.keys(pkg.devDependencies ?? {}), ['fake-indexeddb']);
  for (const [namn, v] of Object.entries(pkg.devDependencies)) assert.match(v, /^\d+\.\d+\.\d+$/, `${namn}@${v}`);
});

test('package-lock.json stämmer med package.json och har inga transitiva paket', () => {
  const paket = Object.keys(las.packages).filter(p => p);
  assert.deepStrictEqual(paket, ['node_modules/fake-indexeddb']);
  assert.equal(las.packages['node_modules/fake-indexeddb'].version, pkg.devDependencies['fake-indexeddb']);
  assert.equal(las.packages['node_modules/fake-indexeddb'].dev, true);
});

test('ingen fil i js/ importerar ett npm-paket', () => {
  const filer = readdirSync(new URL('js/', rot), { recursive: true }).filter(f => f.endsWith('.js'));
  assert.ok(filer.length >= 7);
  for (const f of filer) {
    const kod = readFileSync(new URL(`js/${f.replaceAll('\\', '/')}`, rot), 'utf8');
    for (const [, imp] of kod.matchAll(/(?:\bfrom|\bimport\s*\(?)\s*['"]([^'"]+)['"]/g)) assert.match(imp, /^\.{1,2}\//, `${f}: ${imp}`);
  }
});
