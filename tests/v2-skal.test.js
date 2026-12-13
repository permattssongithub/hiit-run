/* Statiska kontroller av skalet: klassisk.html laddar js/v2-modulerna och diagnosraden,
   sw.js cachar allt som laddas, v2-delen är orörd och lagringsformatet för hiitrun2 ligger fast. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { FILER } from '../js/bibliotek.js';

const rot = new URL('../', import.meta.url);
const las = f => readFileSync(new URL(f, rot), 'utf8').replace(/\r\n/g, '\n');
const html = las('klassisk.html');
const sw = las('sw.js');
const filer = [...sw.matchAll(/^\s*'(\.\/[^']*)',?$/gm)].map(m => m[1]);
const importer = [...html.matchAll(/from '(\.\/js\/[^']+)'/g)].map(m => m[1]);

/* De två rader K2 lägger till; resten av klassisk.html ska vara v2 (61d5924). */
const DIAG_RAD = '  <p class="sub" id="diag" style="opacity:.55;font-size:11px;margin:20px 0 0">Bibliotek: läser …</p>';
const DIAG_SKRIPT = '<script type="module" src="js/diagnos.js"></script>';
/* K3: exportknappen och migreringsknappen, direkt efter diagnosraden. */
const K3_RAD = '  <div id="k3" style="display:flex;gap:8px;margin:10px 0 0"><button class="pill ghost" id="k3Export">Exportera data</button><button class="pill ghost" id="k3Migrera" disabled>Migrera v2-data</button></div>';
/* K5 (⚑3): länken tillbaka till SUFFR, direkt efter byggvyns öppningstagg. */
const SUFFR_RAD = '  <a href="./index.html" style="display:inline-block;color:var(--dim);font-size:13px;letter-spacing:.04em;text-decoration:none;margin:0 0 10px">← SUFFR</a>';
const TILLAGG = [DIAG_RAD, K3_RAD, DIAG_SKRIPT, SUFFR_RAD];

test('klassisk.html: v2-skriptet och diagnosskriptet, båda moduler', () => {
  assert.deepStrictEqual(html.match(/<script[^>]*>/g), ['<script type="module">', '<script type="module" src="js/diagnos.js">']);
});

test('v2-vyn är orörd: klassisk.html utan de tre nya raderna = 61d5924', () => {
  const rader = html.split('\n');
  assert.equal(rader.filter(r => r === DIAG_RAD).length, 1, 'diagnosraden');
  assert.equal(rader.filter(r => r === DIAG_SKRIPT).length, 1, 'diagnosskriptet');
  assert.equal(rader.filter(r => r === K3_RAD).length, 1, 'K3-knapparna');
  assert.equal(rader.indexOf(K3_RAD), rader.indexOf(DIAG_RAD) + 1, 'K3-knapparna direkt efter diagnosraden');
  assert.equal(rader.filter(r => r === SUFFR_RAD).length, 1, 'SUFFR-länken');
  assert.equal(rader.indexOf(SUFFR_RAD), rader.indexOf('<section id="build" class="screen on">') + 1, 'SUFFR-länken direkt efter byggvyns öppningstagg');
  const v2 = rader.filter(r => !TILLAGG.includes(r)).join('\n');
  assert.equal(createHash('sha256').update(v2, 'utf8').digest('hex'), '780016d494bcbbd4ba975607e3c6937ffbf86bb0fb741efec8010d1355f7e1a1');
});

test('diagnosraden ligger i byggvyn, före startknappen', () => {
  const i = html.indexOf(DIAG_RAD);
  assert.ok(i > html.indexOf('<section id="build"') && i < html.indexOf('<div class="startbar">'));
});

test('alla moduler som laddas, även indirekt, står i sw.js FILES', () => {
  const ko = ['./js/diagnos.js', ...importer], sedda = new Set();
  while (ko.length) {
    const f = ko.shift();
    if (sedda.has(f)) continue;
    sedda.add(f);
    assert.ok(filer.includes(f), `${f} saknas i FILES`);
    const kod = las(f.slice(2));
    for (const [, imp] of kod.matchAll(/(?:\bfrom |\bimport\()'(\.{1,2}\/[^']+)'/g)) ko.push('./' + new URL(imp, new URL(f, 'http://x/')).pathname.slice(1));
  }
  assert.ok(sedda.size >= 10, [...sedda].join(', '));
  for (const f of ['./js/k3.js', './js/lagring.js', './js/migrering.js']) assert.ok(sedda.has(f), `${f} laddas inte`);
});

test('datafilerna som biblioteket hämtar står i sw.js FILES', () => {
  for (const u of Object.values(FILER)) assert.ok(filer.includes(`./${u}`), u);
});

test('klassisk.html importerar js/v2/data.js och js/v2/logik.js', () => {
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

test('de utbrutna definitionerna finns inte kvar i klassisk.html', () => {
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

test('CACHE är höjd till minst hiitrun-v6 (K3)', () => {
  const v = +(sw.match(/^const CACHE = 'hiitrun-v(\d+)';$/m) || [])[1];
  assert.ok(v >= 6, `CACHE-version ${v}`);
});

test('ingen fil i js/ skriver till eller raderar localStorage', () => {
  const jsfiler = readdirSync(new URL('js/', rot), { recursive: true }).filter(f => f.endsWith('.js'));
  assert.ok(jsfiler.length >= 10);
  for (const f of jsfiler) {
    if (f === 'aterstall.js') continue;   // D36: enda undantaget, låst i aterstall-kalla.test.js
    const kod = las(`js/${f.split(String.fromCharCode(92)).join('/')}`);
    for (const forbjudet of ['setItem', 'removeItem', 'localStorage.clear', 'sessionStorage'])
      assert.ok(!kod.includes(forbjudet), `${f}: ${forbjudet}`);
  }
});
