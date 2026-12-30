/* M1 (D75, D77): mutera2 kör först urvalet (verktyg/mutation/urval.mjs) och hela sviten bara när urvalet
   inte fäller mutanten.
   - Grön baslinje före första mutanten (hela sviten på omuterad kod): "# baslinje grön". Röd baslinje: de
     fallande testfilerna körs en gång till; går de igenom "# baslinje grön efter omkörning av <filer>",
     annars "!! baslinjen är inte grön | <fallande tester>", kod 1 och ingen mutant körd.
     --utan-baslinje hoppar över den: "# baslinje hoppad".
   - FÄLLD i urvalet (minst ett "not ok", även med timeout) är slutligt: raden "FÄLLD | js | …".
   - Annars (urvalet grönt, eller tidsgräns eller felkod utan "not ok", eller tomt urval) avgör hela sviten:
     "FÄLLD | js hela | …", "ÖVERLEVER | js hela | …", "OAVGJORD | js hela | …".
   - Slutraden behåller sin början och får " · U i urvalet, H med hela sviten" sist.
   - Ett vanligt avslut återställer alltid filen (byte-lik, ingen reservfil kvar).
   Besluten är rena funktioner i verktyg/mutation/urval.mjs och prövas utan processer:
   behoverHela({urval, bedomning}) (tomt urval ⇒ ja; FÄLLD, med eller utan timeout ⇒ nej; ÖVERLEVER och
   OAVGJORD ⇒ ja) och fallandeFiler(stdout, rot) (testfilerna ur TAP-fältet location för varje "not ok";
   null när någon inte går att läsa ut ⇒ hela sviten körs om). Bedömningen vid nådd spawnSync-gräns prövas
   i bedom-s8.test.js; här väntas aldrig ut någon gräns (S8c2).
   Varje testfil i det falska repot skriver en rad i korlogg.txt när den laddas (A eller B), så att det
   går att räkna hur många gånger urvalet och hela sviten har körts. Falskt repo i en tillfällig mapp;
   inget i repot körs (D58). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { behoverHela, fallandeFiler } from '../verktyg/mutation/urval.mjs';

const VERKTYG = fileURLToPath(new URL('../verktyg/mutation/mutera2.mjs', import.meta.url));

/* forsta(namn): sant första gången i repot (skapar en markörfil), sedan falskt. */
const FORSTA = "const forsta = namn => { const p = new URL('../' + namn, import.meta.url); if (existsSync(p)) return false; writeFileSync(p, ''); return true; };";
const LOGG = rad => `appendFileSync(new URL('../korlogg.txt', import.meta.url), '${rad}\\n');`;

/* js/a.js når tests/a.test.js genom en vanlig import (urval A = a.test.js). tests/b.test.js når a.js och
   js/c.js bara genom ett uträknat namn (urval A träffar inte b) och tests/hjalp/h.js genom en import.
   verktyg/v.mjs nämns i en kommentar i a.test.js men ska ändå ge hela sviten direkt. */
const FILER = {
  'js/a.js': 'export const x = 1;\r\n',
  'js/c.js': 'export const y = 1;\r\n',
  'verktyg/v.mjs': 'export const v = 1;\r\n',
  'tests/hjalp/h.js': 'export const k = 1;\r\n',
  'tests/a.test.js': [
    "import { test } from 'node:test';",
    "import { appendFileSync, existsSync, writeFileSync } from 'node:fs';",
    "import { x } from '../js/a.js';",
    '// verktyg/v.mjs nämns här, men en mutant där ska ändå köra hela sviten direkt',
    LOGG('A'),
    FORSTA,
    "test('a fäller 3', () => { if (x === 3) throw new Error('3'); });",
    "test('a hänger vid 2', async () => { while (x === 2) await new Promise(r => setTimeout(r, 5)); });",
    "test('a dödar runnern första gången vid 4', () => { if (x === 4 && forsta('dod.txt')) { process.kill(process.ppid, 'SIGKILL'); process.exit(0); } });",
    '',
  ].join('\n'),
};
function bTest(extra = []) {
  return [
    "import { test } from 'node:test';",
    "import { appendFileSync, existsSync, writeFileSync } from 'node:fs';",
    "import { k } from './hjalp/h.js';",
    LOGG('B'),
    FORSTA,
    "const { x } = await import(new URL('../js/' + 'a' + '.js', import.meta.url).href);",
    "const { y } = await import(new URL('../js/' + 'c' + '.js', import.meta.url).href);",
    "test('b fäller 5', () => { if (x === 5) throw new Error('5'); });",
    "test('b fäller 4', () => { if (x === 4) throw new Error('4'); });",
    "test('b fäller y 9', () => { if (y === 9) throw new Error('9'); });",
    "test('b fäller k 8', () => { if (k === 8) throw new Error('8'); });",
    ...extra,
    '',
  ].join('\n');
}
const ALLTID_ROD = ["test('b alltid röd', () => { throw new Error('röd'); });"];
const ROD_FORSTA = ["test('b röd första gången', () => { if (forsta('flaky.txt')) throw new Error('första'); });"];

/* mutanter: [namn, fil, fran, till]. b = extra rader i b.test.js. */
function falsktRepo(mutanter, b = []) {
  const rot = mkdtempSync(join(tmpdir(), 'mutera2-m1-'));
  const filer = { ...FILER, 'tests/b.test.js': bTest(b) };
  for (const [p, text] of Object.entries(filer)) {
    mkdirSync(join(rot, p, '..'), { recursive: true });
    writeFileSync(join(rot, p), text);
  }
  writeFileSync(join(rot, 'package.json'), '{"type":"module"}\n');
  writeFileSync(join(rot, 'mut.json'), JSON.stringify(mutanter.map(([namn, fil, fran, till]) => ({ kor: 'node', namn, fil, fran, till }))));
  return { rot, filer };
}
const miljo = env => { const e = { ...process.env, MUTERA2_KOR_TIMEOUT_MS: '20000', ...env }; delete e.NODE_TEST_CONTEXT; return e; };
const kor = (rot, { env = {}, flaggor = [] } = {}) =>
  spawnSync(process.execPath, [VERKTYG, rot, join(rot, 'mut.json'), ...flaggor], { encoding: 'utf8', env: miljo(env), timeout: 120000 });
const rader = r => r.stdout.trim().split(/\r?\n/);

/* Hur många gånger varje testfil har laddats: {A, B}. */
function antal(rot) {
  const p = join(rot, 'korlogg.txt');
  const r = existsSync(p) ? readFileSync(p, 'utf8').split(/\r?\n/).filter(Boolean) : [];
  return { A: r.filter(x => x === 'A').length, B: r.filter(x => x === 'B').length };
}

/* Alla filer byte-lika med originalet och ingen reservfil kvar någonstans. */
function orort({ rot, filer }) {
  for (const [p, text] of Object.entries(filer)) assert.equal(readFileSync(join(rot, p), 'utf8'), text, `${p} är inte återställd`);
  const reserv = [];
  const leta = m => { for (const e of readdirSync(m, { withFileTypes: true })) { if (e.isDirectory()) leta(join(m, e.name)); else if (e.name.endsWith('.mut-orig')) reserv.push(e.name); } };
  leta(rot);
  assert.deepStrictEqual(reserv, [], 'reservfil kvar');
}
const stada = rot => rmSync(rot, { recursive: true, force: true });

/* ---------- Rena funktioner, utan processer ---------- */
test('behoverHela: tomt urval ⇒ ja; FÄLLD med eller utan timeout ⇒ nej; ÖVERLEVER och OAVGJORD ⇒ ja', () => {
  const b = (utfall, timeout = false) => ({ utfall, timeout, fallda: [] });
  assert.equal(behoverHela({ urval: [], bedomning: null }), true);
  assert.equal(behoverHela({ urval: [], bedomning: b('FÄLLD') }), true, 'tomt urval körs aldrig, hela sviten avgör');
  assert.equal(behoverHela({ urval: ['tests/a.test.js'], bedomning: b('FÄLLD') }), false);
  assert.equal(behoverHela({ urval: ['tests/a.test.js'], bedomning: b('FÄLLD', true) }), false);
  assert.equal(behoverHela({ urval: ['tests/a.test.js'], bedomning: b('ÖVERLEVER') }), true);
  assert.equal(behoverHela({ urval: ['tests/a.test.js'], bedomning: b('OAVGJORD') }), true);
  assert.equal(behoverHela({ urval: ['tests/a.test.js'], bedomning: b('OAVGJORD', true) }), true, 'spawnSync-gränsen utan "not ok"');
});

/* Som blocket för "not ok 98" i en riktig körning på Windows (lokalt/pass1227-wt-js.txt rad 585–609):
   location med enkla citattecken, dubbla bakåtsnedstreck och :rad:kolumn sist, två blankstegs indrag;
   error som |- över flera rader och stack med file:///-sökvägar, som inte får läsas som platsen. Felet
   citerar här en rad som liknar location, med djupare indrag, och stacken pekar på en hjälpfil. */
const blockFor = (namn, nr, plats, indrag = '') => [
  `${indrag}# Subtest: ${namn}`,
  `${indrag}not ok ${nr} - ${namn}`,
  `${indrag}  ---`,
  `${indrag}  duration_ms: 25.2109`,
  `${indrag}  type: 'test'`,
  ...(plats === null ? [] : [`${indrag}  location: '${plats}'`]),
  `${indrag}  failureType: 'testCodeFailure'`,
  `${indrag}  error: |-`,
  `${indrag}    The expression evaluated to a falsy value:`,
  `${indrag}    `,
  `${indrag}    location: 'C:\\\\annat\\\\citerad.test.js:1:1'`,
  `${indrag}    `,
  `${indrag}  code: 'ERR_ASSERTION'`,
  `${indrag}  name: 'AssertionError'`,
  `${indrag}  expected: true`,
  `${indrag}  actual: false`,
  `${indrag}  operator: '=='`,
  `${indrag}  stack: |-`,
  `${indrag}    TestContext.<anonymous> (file:///C:/annat/tests/hjalp/h.js:78:10)`,
  `${indrag}    Test.runInAsyncScope (node:internal/test_runner/test:897:14)`,
  `${indrag}  ...`,
];
const tap = (...block) => ['TAP version 13', ...block.flat(), '1..3', '# fail 1', ''].join('\n');
/* WINROT är sökvägen som mutera2 får (enkla bakåtsnedstreck); i TAP-texten står varje bakåtsnedstreck dubbelt. */
const WINROT = 'C:\\Users\\x\\AppData\\Local\\Temp\\mutera2-m1-abc';
const iTap = s => s.replaceAll('\\', '\\\\');
const winPlats = (fil, rad) => iTap(`${WINROT}\\tests\\${fil}:${rad}:1`);

test('fallandeFiler: Windows-sökväg med dubbla bakåtsnedstreck och rad:kolumn ger repo-relativ fil med snedstreck', () => {
  const text = tap(blockFor('b alltid röd', 1, winPlats('b.test.js', 12)), ['ok 2 - a fäller 3']);
  assert.ok(text.includes("location: 'C:\\\\Users\\\\x\\\\"), 'TAP-texten har dubbla bakåtsnedstreck');
  assert.deepStrictEqual(fallandeFiler(text, WINROT), ['tests/b.test.js']);
});

test('fallandeFiler: POSIX-sökväg; flera fall i samma och andra filer ger sorterade filer utan dubbletter; inbäddat deltest läses', () => {
  const rot = '/tmp/mutera2-m1-abc';
  const text = tap(
    blockFor('x', 1, `${rot}/tests/c.test.js:3:1`),
    blockFor('y', 2, `${rot}/tests/b.test.js:4:1`),
    blockFor('inne', 1, `${rot}/tests/b.test.js:9:3`, '    '),
  );
  assert.deepStrictEqual(fallandeFiler(text, rot), ['tests/b.test.js', 'tests/c.test.js']);
});

test('fallandeFiler: inget "not ok" ger []; ett "not ok" utan location eller utanför repot ger null (hela sviten körs om)', () => {
  assert.deepStrictEqual(fallandeFiler(tap(['ok 1 - a']), WINROT), []);
  assert.equal(fallandeFiler(tap(blockFor('utan plats', 1, null)), WINROT), null);
  assert.equal(fallandeFiler(tap(blockFor('ok plats', 1, winPlats('b.test.js', 1)), blockFor('utan plats', 2, null)), WINROT), null);
  assert.equal(fallandeFiler(tap(blockFor('annat repo', 1, iTap('C:\\annat\\tests\\b.test.js:1:1'))), WINROT), null);
});

/* ---------- mutera2 i ett falskt repo ---------- */

test('grön baslinje; fälld i urvalet, fälld bara av hela sviten, överlever i båda: rader, slutrad och antal körningar', () => {
  const r0 = falsktRepo([
    ['fälls', 'js/a.js', 'x = 1', 'x = 3'],
    ['bara hela', 'js/a.js', 'x = 1', 'x = 5'],
    ['överlever', 'js/a.js', 'x = 1', 'x = 1 '],
  ]);
  try {
    const r = kor(r0.rot);
    assert.deepStrictEqual(rader(r), [
      '# baslinje grön',
      'FÄLLD | js | fälls | a fäller 3',
      'FÄLLD | js hela | bara hela | b fäller 5',
      'ÖVERLEVER | js hela | överlever | ',
      '# 3 mutanter: 2 fällda (varav 0 på timeout), 1 överlever, 0 oavgjorda, 0 !!, 0 syntaxfel · 1 i urvalet, 2 med hela sviten',
    ]);
    assert.equal(r.status, 0);
    // baslinje A+B; fälls: urval A; bara hela: urval A + hela A+B; överlever: urval A + hela A+B
    assert.deepStrictEqual(antal(r0.rot), { A: 6, B: 3 });
    orort(r0);
  } finally { stada(r0.rot); }
});

test('tomt urval och verktyg/ går direkt till hela sviten; en testfil väljer sig själv; en hjälpfil väljer testfilen som importerar den', () => {
  const r0 = falsktRepo([
    ['tomt urval', 'js/c.js', 'y = 1', 'y = 9'],
    ['verktyg', 'verktyg/v.mjs', 'v = 1', 'v = 2'],
    ['testfil', 'tests/a.test.js', 'x === 3) throw', 'x === 1) throw'],
    ['hjälpfil', 'tests/hjalp/h.js', 'k = 1', 'k = 8'],
  ]);
  try {
    const r = kor(r0.rot);
    assert.deepStrictEqual(rader(r), [
      '# baslinje grön',
      'FÄLLD | js hela | tomt urval | b fäller y 9',
      'ÖVERLEVER | js hela | verktyg | ',
      'FÄLLD | js | testfil | a fäller 3',
      'FÄLLD | js | hjälpfil | b fäller k 8',
      '# 4 mutanter: 3 fällda (varav 0 på timeout), 1 överlever, 0 oavgjorda, 0 !!, 0 syntaxfel · 2 i urvalet, 2 med hela sviten',
    ]);
    assert.equal(r.status, 0);
    // baslinje A+B; tomt urval: hela A+B; verktyg: hela A+B (inget urval trots kommentaren); testfil: A; hjälpfil: B
    assert.deepStrictEqual(antal(r0.rot), { A: 4, B: 4 });
    orort(r0);
  } finally { stada(r0.rot); }
});

test('urvalet ger felkod utan "not ok" (runnern dör direkt, utan väntan): hela sviten avgör', () => {
  const r0 = falsktRepo([['urval dör', 'js/a.js', 'x = 1', 'x = 4']]);
  try {
    const r = kor(r0.rot);
    assert.deepStrictEqual(rader(r), [
      '# baslinje grön',
      'FÄLLD | js hela | urval dör | b fäller 4',
      '# 1 mutanter: 1 fällda (varav 0 på timeout), 0 överlever, 0 oavgjorda, 0 !!, 0 syntaxfel · 0 i urvalet, 1 med hela sviten',
    ]);
    assert.equal(r.status, 0);
    // baslinje A+B; urval A (runnern dör); hela A+B (markören finns, a går igenom, b fäller)
    assert.deepStrictEqual(antal(r0.rot), { A: 3, B: 2 });
    orort(r0);
  } finally { stada(r0.rot); }
});

/* Kortaste --test-timeout som ger "not ok" utan flera sekunders väntan; 500 ms är det värde som
   mutera2-tid redan använder stabilt. Blir fallet för långsamt eller instabilt vid mätningen täcks det
   bara av behoverHela (FÄLLD med timeout ⇒ nej) ovan. */
test('FÄLLD (timeout) i urvalet är slutligt: ingen körning av hela sviten', () => {
  const r0 = falsktRepo([['hänger', 'js/a.js', 'x = 1', 'x = 2']]);
  try {
    const r = kor(r0.rot, { env: { MUTERA2_TEST_TIMEOUT_MS: '500' } });
    assert.deepStrictEqual(rader(r), [
      '# baslinje grön',
      'FÄLLD (timeout) | js | hänger | a hänger vid 2',
      '# 1 mutanter: 1 fällda (varav 1 på timeout), 0 överlever, 0 oavgjorda, 0 !!, 0 syntaxfel · 1 i urvalet, 0 med hela sviten',
    ]);
    assert.equal(r.status, 0);
    assert.deepStrictEqual(antal(r0.rot), { A: 2, B: 1 });
    orort(r0);
  } finally { stada(r0.rot); }
});

test('röd baslinje: den fallande testfilen körs en gång till; faller den igen stoppar provet med kod 1 utan att köra någon mutant', () => {
  const r0 = falsktRepo([['fälls', 'js/a.js', 'x = 1', 'x = 3']], ALLTID_ROD);
  try {
    const r = kor(r0.rot);
    assert.deepStrictEqual(rader(r), ['!! baslinjen är inte grön | b alltid röd']);
    assert.equal(r.status, 1);
    // baslinje A+B, omkörning bara av b.test.js
    assert.deepStrictEqual(antal(r0.rot), { A: 1, B: 2 });
    orort(r0);
  } finally { stada(r0.rot); }
});

test('röd baslinje som går igenom vid omkörningen: "# baslinje grön efter omkörning av tests/b.test.js" och provet fortsätter', () => {
  const r0 = falsktRepo([['fälls', 'js/a.js', 'x = 1', 'x = 3']], ROD_FORSTA);
  try {
    const r = kor(r0.rot);
    assert.deepStrictEqual(rader(r), [
      '# baslinje grön efter omkörning av tests/b.test.js',
      'FÄLLD | js | fälls | a fäller 3',
      '# 1 mutanter: 1 fällda (varav 0 på timeout), 0 överlever, 0 oavgjorda, 0 !!, 0 syntaxfel · 1 i urvalet, 0 med hela sviten',
    ]);
    assert.equal(r.status, 0);
    // baslinje A+B, omkörning B, urval A
    assert.deepStrictEqual(antal(r0.rot), { A: 2, B: 2 });
    orort(r0);
  } finally { stada(r0.rot); }
});

test('--utan-baslinje: ingen baslinje körs ("# baslinje hoppad"), och en röd svit stoppar inte provet', () => {
  const r0 = falsktRepo([['fälls', 'js/a.js', 'x = 1', 'x = 3']], ALLTID_ROD);
  try {
    const r = kor(r0.rot, { flaggor: ['--utan-baslinje'] });
    assert.deepStrictEqual(rader(r), [
      '# baslinje hoppad',
      'FÄLLD | js | fälls | a fäller 3',
      '# 1 mutanter: 1 fällda (varav 0 på timeout), 0 överlever, 0 oavgjorda, 0 !!, 0 syntaxfel · 1 i urvalet, 0 med hela sviten',
    ]);
    assert.equal(r.status, 0);
    // bara urvalet: A en gång, B aldrig
    assert.deepStrictEqual(antal(r0.rot), { A: 1, B: 0 });
    orort(r0);
  } finally { stada(r0.rot); }
});
