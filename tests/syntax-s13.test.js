/* S13 (D85): en mutant med syntaxfel ska inte räknas som fälld.
   - syntaxfel(repo, mutanter) (verktyg/mutation/syntax.mjs): en barnprocess för hela listan, svar i samma
     ordning, null = giltig. js/mjs som modul, json, html (<script type="module"> och vanligt script; andra
     typer hoppas över), py med repots python (saknas den är det ett fel, inte null), övriga null. Noll
     träffar och saknad fil ger null. Ett barn som misslyckas kastar.
   - mutera2: SYNTAXFEL-rad, räknas i slutraden, kod 1, ingen baslinje, ingen reservfil och ingen testkörning.
   - torr som kommando: "!! fil: namn: syntaxfel: …", raden "F syntaxfel", kod 1.
   Felmeddelandena låses löst (regex): de kan skilja mellan node-versioner. Falska repon i tillfälliga
   mappar; inget i repot körs (D58). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { syntaxfel } from '../verktyg/mutation/syntax.mjs';

const MUTERA2 = fileURLToPath(new URL('../verktyg/mutation/mutera2.mjs', import.meta.url));
const TORR = fileURLToPath(new URL('../verktyg/mutation/torr.mjs', import.meta.url));

function repo(filer) {
  const rot = mkdtempSync(join(tmpdir(), 'syntax-s13-'));
  for (const [namn, text] of Object.entries(filer)) {
    mkdirSync(dirname(join(rot, namn)), { recursive: true });
    writeFileSync(join(rot, namn), text);
  }
  return rot;
}
const miljo = () => { const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; return e; };

const HTML = [
  '<!DOCTYPE html><html><body>',
  '<script type="module">import { a } from "./a.js"; const m = 1;</script>',
  '<script>var klassisk = 1;</script>',
  '<script type="application/json">{"j": 1}</script>',
  '<script src="x.js"></script>',
  '</body></html>',
  '',
].join('\n');

test('syntaxfel: giltig och ogiltig mutant för js, json och html; break och dubbel const; CRLF; ordningen; null för noll träffar, saknad fil och övriga filtyper', () => {
  const rot = repo({
    'js/a.js': 'export const a = 1;\nexport const z = 1;\nfor (;;) { break; }\n',
    'js/b.mjs': 'const b = 1;\r\nconst c = 2;\r\nexport { b, c };\r\n',
    'pass/p.json': '{"x": 1, "y": [2, 3]}\n',
    'index.html': HTML,
    'docs/r.md': '# rubrik\n',
  });
  const M = (namn, fil, fran, till) => ({ kor: 'node', namn, fil, fran, till });
  const mutanter = [
    M('js giltig', 'js/a.js', 'a = 1', 'a = 2'),
    M('js ogiltig', 'js/a.js', 'a = 1', 'a = ;'),
    M('break utanför loop', 'js/a.js', 'for (;;) { break; }', '{ break; }'),
    M('dubbel const', 'js/b.mjs', 'const b = 1;\nconst c', 'const b = 1;\nconst b'),   // till med \n i en CRLF-fil
    M('crlf giltig', 'js/b.mjs', 'const b = 1;\nconst c = 2;', 'const b = 1;\nconst c = 3;'),
    M('json giltig', 'pass/p.json', '"x": 1', '"x": 5'),
    M('json ogiltig', 'pass/p.json', '"x": 1,', '"x": 1,,'),
    M('modul giltig', 'index.html', 'const m = 1;', 'const m = 2;'),
    M('modul ogiltig', 'index.html', 'const m = 1;', 'const m = ;'),
    M('modul dubbel const', 'index.html', 'const m = 1;', 'const m = 1; const m = 2;'),
    M('script giltig', 'index.html', 'var klassisk = 1;', 'var klassisk = 2;'),
    M('script ogiltig', 'index.html', 'var klassisk = 1;', 'var klassisk = ;'),
    M('script med import', 'index.html', 'var klassisk = 1;', 'import { a } from "./a.js";'),
    M('annan typ hoppas över', 'index.html', '{"j": 1}', '{"j": '),
    M('noll träffar', 'js/a.js', 'finns inte', 'x = ;'),
    M('två träffar', 'js/a.js', ' = 1', ' = ;'),
    M('saknad fil', 'js/saknas.js', 'a', 'a = ;'),
    M('övrig filtyp', 'docs/r.md', '# rubrik', '{{{ ;'),
  ];
  try {
    const svar = syntaxfel(rot, mutanter);
    assert.equal(svar.length, mutanter.length);
    const per = Object.fromEntries(mutanter.map((m, i) => [m.namn, svar[i]]));
    for (const namn of ['js giltig', 'crlf giltig', 'json giltig', 'modul giltig', 'script giltig', 'annan typ hoppas över', 'noll träffar', 'två träffar', 'saknad fil', 'övrig filtyp']) {
      assert.equal(per[namn], null, namn);
    }
    for (const namn of ['js ogiltig', 'json ogiltig', 'modul ogiltig', 'script ogiltig', 'script med import']) {
      assert.equal(typeof per[namn], 'string', namn);
      assert.ok(per[namn].length > 0 && !/\n/.test(per[namn]), `${namn}: en rad`);
    }
    assert.match(per['break utanför loop'], /break/i);
    assert.match(per['dubbel const'], /already|declared|deklar/i);
    assert.match(per['modul dubbel const'], /already|declared|deklar/i);
    assert.match(per['js ogiltig'], /unexpected|token/i);
    assert.match(per['json ogiltig'], /JSON|unexpected|expected/i);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});

test('syntaxfel: flera mutanter ger svar i rätt ordning', () => {
  const rot = repo({ 'js/a.js': 'export const a = 1;\nexport const b = 2;\n' });
  const ok = { kor: 'node', namn: 'ok', fil: 'js/a.js', fran: 'b = 2', till: 'b = 3' };
  const fel = { kor: 'node', namn: 'fel', fil: 'js/a.js', fran: 'a = 1', till: 'a = )' };
  try {
    const svar = syntaxfel(rot, [ok, fel, ok, ok, fel]);
    assert.deepStrictEqual(svar.map(s => s === null), [true, false, true, true, false]);
    assert.deepStrictEqual(syntaxfel(rot, []), []);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});

test('syntaxfel: py utan repots python är ett fel med klartext, inte null', () => {
  const rot = repo({ 'verktyg/k.py': 'x = 1\n' });
  try {
    const [s] = syntaxfel(rot, [{ kor: 'py', namn: 'py', fil: 'verktyg/k.py', fran: 'x = 1', till: 'x = 2' }]);
    assert.match(s, /python/i);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});

test('syntaxfel: ett barn som misslyckas kastar – felkod, ogiltig JSON, fel längd och inget svar alls', () => {
  const m = [{ kor: 'node', namn: 'm', fil: 'js/a.js', fran: 'a', till: 'b' }];
  assert.throws(() => syntaxfel('.', m, { argv: ['-e', 'process.exit(3)'] }), /kod 3/);
  assert.throws(() => syntaxfel('.', m, { argv: ['-e', 'process.stdout.write("inte json")'] }), /ogiltig JSON/);
  assert.throws(() => syntaxfel('.', m, { argv: ['-e', 'process.stdout.write("[]")'] }), /0 svar för 1/);
  assert.throws(() => syntaxfel('.', m, { argv: ['-e', 'process.stdout.write("{}")'] }), /svar för 1/);
  assert.throws(() => syntaxfel('.', m, { argv: ['-e', ''] }), /ogiltig JSON/);
  assert.throws(() => syntaxfel('.', m, { argv: ['-e', 'process.kill(process.pid, "SIGKILL")'] }), /syntaxkontrollen/);
});

/* ---- mutera2 i ett falskt repo ---- */

const ORIG = 'export const x = 1;\r\n';
function falsktRepo(mutanter) {
  const rot = repo({
    'package.json': '{"type":"module"}\n',
    'js/a.js': ORIG,
    'tests/a.test.js': [
      "import { test } from 'node:test';",
      "import { appendFileSync } from 'node:fs';",
      "import { x } from '../js/a.js';",
      "appendFileSync(new URL('../korlogg.txt', import.meta.url), 'A\\n');",
      "test('fäller 3', () => { if (x === 3) throw new Error('3'); });",
      '',
    ].join('\n'),
  });
  writeFileSync(join(rot, 'mut.json'), JSON.stringify(mutanter.map(([namn, till]) => ({ kor: 'node', namn, fil: 'js/a.js', fran: 'x = 1', till }))));
  return rot;
}
const kor = rot => spawnSync(process.execPath, [MUTERA2, rot, join(rot, 'mut.json')], { encoding: 'utf8', env: { ...miljo(), MUTERA2_KOR_TIMEOUT_MS: '30000' }, timeout: 90000 });
const reserv = rot => readdirSync(join(rot, 'js')).filter(f => f.endsWith('.mut-orig'));

test('mutera2: syntaxmutanten skrivs SYNTAXFEL och räknas i slutraden, varken fälld eller överlevande; kod 1; filen orörd, ingen reservfil', () => {
  const rot = falsktRepo([['syntax', 'x = ;'], ['fälls', 'x = 3'], ['överlever', 'x = 1 ']]);
  try {
    const r = kor(rot);
    const rader = r.stdout.trim().split(/\r?\n/);
    assert.equal(rader.length, 5, r.stdout);
    assert.match(rader[0], /^SYNTAXFEL \| syntax \| \S.*$/);
    assert.deepStrictEqual(rader.slice(1), [
      '# baslinje grön',
      'FÄLLD | js | fälls | fäller 3',
      'ÖVERLEVER | js hela | överlever | ',
      '# 3 mutanter: 1 fällda (varav 0 på timeout), 1 överlever, 0 oavgjorda, 0 !!, 1 syntaxfel · 1 i urvalet, 1 med hela sviten',
    ]);
    assert.equal(r.status, 1, 'ett syntaxfel ger kod 1');
    assert.equal(readFileSync(join(rot, 'js', 'a.js'), 'utf8'), ORIG);
    assert.deepStrictEqual(reserv(rot), []);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});

test('mutera2: bara syntaxmutanter ⇒ ingen baslinje och inga tester körda', () => {
  const rot = falsktRepo([['syntax 1', 'x = ;'], ['syntax 2', 'x = 1 = = 2']]);
  try {
    const r = kor(rot);
    const rader = r.stdout.trim().split(/\r?\n/);
    assert.equal(rader.length, 3, r.stdout);
    assert.match(rader[0], /^SYNTAXFEL \| syntax 1 \| \S/);
    assert.match(rader[1], /^SYNTAXFEL \| syntax 2 \| \S/);
    assert.equal(rader[2], '# 2 mutanter: 0 fällda (varav 0 på timeout), 0 överlever, 0 oavgjorda, 0 !!, 2 syntaxfel · 0 i urvalet, 0 med hela sviten');
    assert.doesNotMatch(r.stdout, /baslinje/);
    assert.equal(existsSync(join(rot, 'korlogg.txt')), false, 'ingen testfil laddad');
    assert.equal(r.status, 1);
    assert.equal(readFileSync(join(rot, 'js', 'a.js'), 'utf8'), ORIG);
    assert.deepStrictEqual(reserv(rot), []);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});

/* ---- torr som kommando ---- */

test('torr: syntaxfel ger "!! fil: namn: syntaxfel: …", raden "1 syntaxfel" och kod 1; giltig mutant "0 syntaxfel" och kod 0', () => {
  const mut = (namn, till) => JSON.stringify([{ kor: 'node', namn, fil: 'js/a.js', fran: 'a = 1', till }]);
  const rot = repo({ 'js/a.js': 'export const a = 1;\n', 'mut/bra.json': mut('bra', 'a = 2'), 'mut/dalig.json': mut('dålig', 'a = ;') });
  try {
    const bra = spawnSync(process.execPath, [TORR, rot, join(rot, 'mut', 'bra.json')], { encoding: 'utf8', env: miljo() });
    assert.deepStrictEqual(bra.stdout.trim().split(/\r?\n/), ['1 mutanter, 0 utan exakt en träff', '0 syntaxfel']);
    assert.equal(bra.status, 0);
    const dalig = spawnSync(process.execPath, [TORR, rot, join(rot, 'mut', 'bra.json'), join(rot, 'mut', 'dalig.json')], { encoding: 'utf8', env: miljo() });
    const rader = dalig.stdout.trim().split(/\r?\n/);
    assert.equal(rader.length, 3, dalig.stdout);
    assert.match(rader[0], /^!! dalig\.json: dålig: syntaxfel: \S/);
    assert.deepStrictEqual(rader.slice(1), ['2 mutanter, 0 utan exakt en träff', '1 syntaxfel']);
    assert.equal(dalig.status, 1);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});
