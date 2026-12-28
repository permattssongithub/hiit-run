/* M1 (D75, D77): urvalet för en mutant är en ren funktion i verktyg/mutation/urval.mjs.
   urvalFor(mal, {testfiler, hjalpfiler, las}) → sorterad lista med testfiler; [] = hela sviten.
   - verktyg/: alltid [] (hela sviten).
   - tests/**.test.js: filen själv.
   - övriga filer i tests/ (.js/.mjs, t.ex. tests/hjalp/*.js): testfilerna som importerar den, även via andra hjälpfiler.
   - övrigt (urval A): testfiler vars text nämner filens namn, utan bokstav, siffra, _ eller - direkt före
     eller bokstav, siffra eller _ direkt efter (lagring.js träffar inte logglagring.js).
   Funktionen läser bara genom las(); inga filer i repot läses här (D58). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { urvalFor } from '../verktyg/mutation/urval.mjs';

/* Ett påhittat repo i minnet: {sökväg: text}. las kastar för filer som inte finns, så att funktionen
   bara kan läsa det den fått. */
function repo(filer) {
  const testfiler = Object.keys(filer).filter(p => p.endsWith('.test.js'));
  const hjalpfiler = Object.keys(filer).filter(p => p.startsWith('tests/') && !p.endsWith('.test.js') && /\.m?js$/.test(p));
  const lasta = [];
  const las = p => {
    lasta.push(p);
    if (!Object.hasOwn(filer, p)) throw new Error(`okänd fil: ${p}`);
    return filer[p];
  };
  return { testfiler, hjalpfiler, las, lasta };
}

test('urval A: testfiler som nämner filen, även i en kommentar; lagring.js träffar inte logglagring.js', () => {
  const r = repo({
    'tests/a.test.js': "import { oppna } from '../js/lagring.js';\n",
    'tests/b.test.js': "import { oppna } from '../js/logglagring.js';\n",
    'tests/c.test.js': '// prövar samma sak som lagring.js gör\n',
    'tests/d.test.js': "import { x } from '../js/annat.js';\n",
  });
  assert.deepStrictEqual(urvalFor('js/lagring.js', r), ['tests/a.test.js', 'tests/c.test.js']);
  assert.deepStrictEqual(urvalFor('js/logglagring.js', r), ['tests/b.test.js']);
});

test('urval A: punkten är bokstavlig, och namnet får inte fortsätta efter träffen', () => {
  const r = repo({
    'tests/a.test.js': "const x = 'axjs';\n",
    'tests/b.test.js': "readFileSync('pass/lagring.json');\n",
    'tests/c.test.js': "import '../js/min-lagring.js'; import '../js/_lagring.js'; import '../js/xlagring.js';\n",
    'tests/d.test.js': "import '../js/a.js';\n",
  });
  assert.deepStrictEqual(urvalFor('js/a.js', r), ['tests/d.test.js']);
  assert.deepStrictEqual(urvalFor('js/lagring.js', r), []);
});

test('urval A: index.html, sw.js och pass/bibliotek.json väljs på filnamnet', () => {
  const r = repo({
    'tests/a.test.js': "readFileSync(new URL('../index.html', import.meta.url));\n",
    'tests/b.test.js': "readFileSync(new URL('../sw.js', import.meta.url));\n",
    'tests/c.test.js': "JSON.parse(readFileSync('pass/bibliotek.json', 'utf8'));\n",
  });
  assert.deepStrictEqual(urvalFor('index.html', r), ['tests/a.test.js']);
  assert.deepStrictEqual(urvalFor('sw.js', r), ['tests/b.test.js']);
  assert.deepStrictEqual(urvalFor('pass/bibliotek.json', r), ['tests/c.test.js']);
});

test('verktyg/: alltid tomt urval (hela sviten), även när en testfil nämner filen', () => {
  const r = repo({
    'tests/bedom-s8.test.js': "import { bedom } from '../verktyg/mutation/bedom.mjs';\n",
    'tests/a.test.js': '// mutera2.mjs nämns här\n',
  });
  assert.deepStrictEqual(urvalFor('verktyg/mutation/bedom.mjs', r), []);
  assert.deepStrictEqual(urvalFor('verktyg/mutation/mutera2.mjs', r), []);
  assert.deepStrictEqual(urvalFor('verktyg/kontrollera_bibliotek.py', r), []);
});

test('en testfil: urvalet är filen själv, inte andra testfiler som nämner den', () => {
  const r = repo({
    'tests/sw.test.js': "import '../sw.js';\n",
    'tests/torr.test.js': "const filer = ['tests/sw.test.js'];\n",
  });
  assert.deepStrictEqual(urvalFor('tests/sw.test.js', r), ['tests/sw.test.js']);
});

test('en hjälpfil: testfilerna som importerar den, även via en annan hjälpfil; en cirkel tar slut', () => {
  const r = repo({
    'tests/hjalp/b.js': "import { c } from './c.js';\nexport const b = 1;\n",
    'tests/hjalp/c.js': "import { b } from './b.js';\nexport const c = 1;\n",
    'tests/hjalp/d.js': 'export const d = 1;\n',
    'tests/x.test.js': "import { c } from './hjalp/c.js';\n",
    'tests/y.test.js': "import { b } from './hjalp/b.js';\n",
    'tests/z.test.js': "import { d } from './hjalp/d.js';\n",
  });
  assert.deepStrictEqual(urvalFor('tests/hjalp/b.js', r), ['tests/x.test.js', 'tests/y.test.js']);
  assert.deepStrictEqual(urvalFor('tests/hjalp/d.js', r), ['tests/z.test.js']);
});

test('en hjälpfil: k8.js träffar inte k8ui.js; en hjälpfil som ingen importerar ger tomt urval', () => {
  const r = repo({
    'tests/hjalp/k8.js': 'export const a = 1;\n',
    'tests/hjalp/k8ui.js': 'export const b = 1;\n',
    'tests/hjalp/ensam.js': 'export const e = 1;\n',
    'tests/a.test.js': "import { b } from './hjalp/k8ui.js';\n",
  });
  assert.deepStrictEqual(urvalFor('tests/hjalp/k8.js', r), []);
  assert.deepStrictEqual(urvalFor('tests/hjalp/k8ui.js', r), ['tests/a.test.js']);
  assert.deepStrictEqual(urvalFor('tests/hjalp/ensam.js', r), []);
});

test('ingen testfil nämner filen: tomt urval (hela sviten); en fixtur som bara nås via en mall också', () => {
  const r = repo({
    'tests/a.test.js': "const fixtur = n => readFileSync(`./fixtures/kuvert-s2-${n}.json`);\n",
  });
  assert.deepStrictEqual(urvalFor('js/ingen.js', r), []);
  assert.deepStrictEqual(urvalFor('tests/fixtures/kuvert-s2-klar.json', r), []);
});

test('bakåtsnedstreck i målet räknas som snedstreck; resultatet är sorterat och utan dubbletter', () => {
  const r = repo({
    'tests/c.test.js': "import '../js/a.js'; import '../js/a.js';\n",
    'tests/a.test.js': "import '../js/a.js';\n",
    'tests/b.test.js': "// a.js\nimport '../js/a.js';\n",
    'tests/hjalp/h.js': 'export const h = 1;\n',
    'tests/d.test.js': "import './hjalp/h.js';\n",
  });
  assert.deepStrictEqual(urvalFor('js\\a.js', r), ['tests/a.test.js', 'tests/b.test.js', 'tests/c.test.js']);
  assert.deepStrictEqual(urvalFor('tests\\hjalp\\h.js', r), ['tests/d.test.js']);
  assert.deepStrictEqual(urvalFor('tests\\a.test.js', r), ['tests/a.test.js']);
});

test('läser bara testfiler och hjälpfiler genom las, och testfilerna kommer ur listan som gavs', () => {
  const r = repo({
    'tests/a.test.js': "import '../js/a.js';\n",
    'tests/hjalp/h.js': "import '../../js/a.js';\n",
  });
  const utan = { ...r, testfiler: [] };
  assert.deepStrictEqual(urvalFor('js/a.js', utan), [], 'en testfil som inte finns i listan väljs inte');
  assert.deepStrictEqual(urvalFor('js/a.js', r), ['tests/a.test.js'], 'urval A läser testfilernas text, inte hjälpfilernas');
  assert.ok(r.lasta.every(p => r.testfiler.includes(p) || r.hjalpfiler.includes(p)), r.lasta.join(', '));
});
