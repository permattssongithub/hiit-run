/* Statiska kontroller av skalet: index.html laddar js/v2-modulerna,
   sw.js cachar dem, och lagringsformatet för hiitrun2 ligger fast. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const rot = new URL('../', import.meta.url);
const las = f => readFileSync(new URL(f, rot), 'utf8').replace(/\r\n/g, '\n');
const html = las('index.html');
const sw = las('sw.js');
const filer = [...sw.matchAll(/^\s*'(\.\/[^']*)',?$/gm)].map(m => m[1]);
const importer = [...html.matchAll(/from '(\.\/js\/[^']+)'/g)].map(m => m[1]);

test('index.html har ett skript, och det är en modul', () => {
  assert.deepStrictEqual(html.match(/<script[^>]*>/g), ['<script type="module">']);
});

test('index.html importerar js/v2/data.js och js/v2/logik.js', () => {
  assert.deepStrictEqual([...importer].sort(), ['./js/v2/data.js', './js/v2/logik.js']);
});

test('varje importerad fil finns och står i sw.js FILES', () => {
  for (const f of importer) {
    assert.ok(existsSync(new URL(f, rot)), `${f} saknas`);
    assert.ok(filer.includes(f), `${f} saknas i FILES`);
  }
});

test('varje fil i FILES finns', () => {
  assert.ok(filer.length >= 8);
  for (const f of filer) if (f !== './') assert.ok(existsSync(new URL(f, rot)), `${f} saknas`);
});

test('de utbrutna definitionerna finns inte kvar i index.html', () => {
  for (const n of ['randomBlock', 'ddStations', 'specOf', 'buildPhases', 'normCfg', 'logRow'])
    assert.doesNotMatch(html, new RegExp(`function ${n}\\(`), n);
  for (const n of ['BANK', 'REPS', 'PAIRS', 'EQUIP', 'SHORT', 'DD', 'pick', 'esc', 'fmt'])
    assert.doesNotMatch(html, new RegExp(`const ${n} =`), n);
});

test('inga anrop med v2:s gamla signaturer', () => {
  assert.ok(!html.includes('.map(randomBlock)'), '.map(randomBlock) skickar blocket som rng');
  assert.ok(!html.includes('ddStations()'), 'ddStations() utan argument');
  assert.ok(!html.includes('buildPhases()'), 'buildPhases() utan argument');
});

test('lagringsformatet för hiitrun2 är oförändrat', () => {
  assert.ok(html.includes("store.set('hiitrun2', JSON.stringify({mode, cfg, blocks, scfg, stations}));"));
  assert.ok(html.includes("JSON.parse(store.get('hiitrun2'))"));
});

test('CACHE är höjd från hiitrun-v3', () => {
  const v = +(sw.match(/^const CACHE = 'hiitrun-v(\d+)';$/m) || [])[1];
  assert.ok(v >= 4, `CACHE-version ${v}`);
});
