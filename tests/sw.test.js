/* K5d: sw.js FILES ska täcka allt som sidorna laddar (regel 6). Följer statiskt
   index.html och klassisk.html: <script src>, lokala href/src (även länkade sidor),
   import-kedjan (from './…', import('./…'), import './…') rekursivt och manifestets ikoner. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const rot = new URL('../', import.meta.url);
const las = f => readFileSync(new URL(f, rot), 'utf8').replace(/\r\n/g, '\n');
const sw = las('sw.js');
const filer = [...sw.matchAll(/^\s*'(\.\/[^']*)',?$/gm)].map(m => m[1]);

/* './a/b.js' relativt './c/d.js' → './c/a/b.js'; frågetecken och fragment bort. */
const losUpp = (ref, fran) => './' + decodeURIComponent(new URL(ref, new URL(fran, 'http://x/')).pathname.slice(1));
const lokal = ref => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref);

export function referenser(fil, text) {
  const ut = [];
  if (fil.endsWith('.html')) {
    for (const [, tagg] of text.matchAll(/<(?:script|link|a|img|source|iframe)\b([^>]*)>/gi))
      for (const [, , ref] of tagg.matchAll(/\b(src|href)\s*=\s*"([^"]*)"/gi)) if (ref && lokal(ref)) ut.push(ref);
  }
  if (fil.endsWith('.html') || fil.endsWith('.js')) {
    for (const [, ref] of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)'(\.{1,2}\/[^']+)'/g)) ut.push(ref);
  }
  if (fil.endsWith('manifest.json')) {
    const m = JSON.parse(text);
    for (const i of m.icons || []) if (lokal(i.src)) ut.push(i.src);
  }
  return ut.map(r => losUpp(r, fil));
}

export function nadda(start = ['./index.html', './klassisk.html']) {
  const ko = [...start], sedda = new Set();
  while (ko.length) {
    const f = ko.shift();
    if (sedda.has(f)) continue;
    sedda.add(f);
    if (!/\.(html|js|json)$/.test(f) || !existsSync(new URL(f, rot))) continue;
    ko.push(...referenser(f, las(f.slice(2))));
  }
  return sedda;
}

/* K5d2: skriptkoden som en sida kör – inline-skript och moduler via <script src> och
   import-kedjan, men inte sidor som den bara länkar till. HTML-kommentarer räknas inte. */
export function sidansSkript(sida, lasFil = f => (existsSync(new URL(f, rot)) ? las(f.slice(2)) : undefined)) {
  const html = (lasFil(sida) || '').replace(/<!--[\s\S]*?-->/g, '');
  const texter = [], ko = [], sedda = new Set();
  for (const [, attr, kropp] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = (attr.match(/\bsrc\s*=\s*"([^"]*)"/i) || [])[1];
    if (src) { if (lokal(src)) ko.push(losUpp(src, sida)); continue; }
    texter.push(kropp);
    ko.push(...referenser(sida.replace(/\.html$/, '.inline.js'), kropp));
  }
  while (ko.length) {
    const f = ko.shift();
    if (sedda.has(f)) continue;
    sedda.add(f);
    const text = lasFil(f);
    if (text === undefined) continue;
    texter.push(text);
    ko.push(...referenser(f, text));
  }
  return texter;
}
export const registrerarSw = texter => texter.some(t => /navigator\.serviceWorker\.register\(\s*['"](?:\.\/)?sw\.js['"]/.test(t));

const alla = nadda();

test('index.html och klassisk.html registrerar ./sw.js (inline eller i en modul som sidan laddar)', () => {
  for (const sida of ['./index.html', './klassisk.html'])
    assert.ok(registrerarSw(sidansSkript(sida)), `${sida} registrerar inte sw.js – sidan fungerar inte offline`);
});

test('registreringskontrollen: modulkedja räknas, länkade sidor, onådda moduler, kommentarer och fel filnamn inte', () => {
  const REG = "navigator.serviceWorker.register('sw.js')";
  const filer = {
    './a.html': '<script type="module">import { x } from \'./js/m.js\';</script>',
    './js/m.js': "import './n.js';", './js/n.js': REG,
    './b.html': `<a href="./c.html">c</a><a href="js/ej.js">ej</a><script type="module" src="js/p.js"></script><script>const x = 1;</script>`,
    './c.html': `<script>${REG}</script>`, './js/p.js': '', './js/ej.js': REG,
    './d.html': `<!-- <script>${REG}</script> -->`,
    './e.html': "<script>navigator.serviceWorker.register('sw2.js')</script>",
    './f.html': `<script>if('serviceWorker' in navigator){ window.addEventListener('load', () => ${REG}.catch(()=>{})); }</script>`
  };
  const kor = s => registrerarSw(sidansSkript(s, f => filer[f]));
  assert.equal(kor('./a.html'), true, 'via import-kedjan');
  assert.equal(kor('./b.html'), false, 'bara via länk eller onådd modul');
  assert.equal(kor('./d.html'), false, 'i HTML-kommentar');
  assert.equal(kor('./e.html'), false, 'fel filnamn');
  assert.equal(kor('./f.html'), true, 'inline som i v2');
});

test('följningen når skal, Klassisk vy, alla moduler, manifest och ikoner', () => {
  for (const f of ['./index.html', './klassisk.html', './js/app.js', './js/faser.js', './js/knappar.js',
    './js/tempo.js', './js/visning.js', './js/lista.js', './js/ljud.js', './js/v2/data.js', './js/v2/logik.js',
    './js/k3.js', './js/lagring.js', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'])
    assert.ok(alla.has(f), `${f} nås inte`);
});

test('import-följningen: statisk, dynamisk och relativ (../)', () => {
  assert.deepStrictEqual(referenser('./js/a/b.js', "import { x } from '../c.js';\nconst y = await import('./d.js');\nimport './e.js';"),
    ['./js/c.js', './js/a/d.js', './js/a/e.js']);
});

test('html-följningen: lokala src/href, inte externa adresser eller ankare', () => {
  const html = '<link rel="manifest" href="manifest.json"><script type="module" src="js/app.js"></script>' +
    '<a href="./klassisk.html?x=1#y">k</a><a href="https://example.com/a.js">e</a><a href="#top">t</a><img src="data:image/png;base64,AA">';
  assert.deepStrictEqual(referenser('./index.html', html), ['./manifest.json', './js/app.js', './klassisk.html']);
});

test('allt som sidorna laddar står i sw.js FILES', () => {
  const saknas = [...alla].filter(f => !filer.includes(f));
  assert.deepStrictEqual(saknas, []);
});

test('varje post i FILES finns på disk, och ingen står två gånger', () => {
  assert.ok(filer.length >= 20, `${filer.length} poster`);
  for (const f of filer) if (f !== './') assert.ok(existsSync(new URL(f, rot)), `${f} saknas på disk`);
  assert.equal(new Set(filer).size, filer.length, 'dubblett i FILES');
});

test("FILES har './' och sw.js själv står inte där", () => {
  assert.ok(filer.includes('./'));
  assert.ok(!filer.includes('./sw.js'));
});

test('CACHE är minst hiitrun-v9 (K5e) och huvudkommentaren säger SUFFR', () => {
  const v = +(sw.match(/^const CACHE = 'hiitrun-v(\d+)';$/m) || [])[1];
  assert.ok(v >= 9, `CACHE-version ${v}`);
  assert.match(sw.split('\n')[0], /^\/\* SUFFR – service worker\./);
});
