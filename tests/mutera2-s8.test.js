/* S8c (D70): OAVGJORD i mutera2. En körning som slutar med felkod eller når spawnSync-gränsen utan ett enda
   "not ok" (varken för ett test eller en testfil) är inget bevis: den blir OAVGJORD, räknas i slutraden och
   ger kod 1 (som när node dör av minnesbrist; här dödar mutanten själva runnern). En mutant som gör att en
   testfil inte går att ladda ("not ok" bara för filen) är fälld som förut, och en timeout där ett test
   hunnit falla är FÄLLD (timeout). Ett falskt repo i en tillfällig mapp; inget i repot körs (D58). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const VERKTYG = fileURLToPath(new URL('../verktyg/mutation/mutera2.mjs', import.meta.url));
const ORIG = 'export const x = 1;\r\n';

function falsktRepo(mutanter) {
  const rot = mkdtempSync(join(tmpdir(), 'mutera2-s8-'));
  mkdirSync(join(rot, 'js')); mkdirSync(join(rot, 'tests'));
  writeFileSync(join(rot, 'package.json'), '{"type":"module"}\n');
  writeFileSync(join(rot, 'js', 'a.js'), ORIG);
  writeFileSync(join(rot, 'tests', 'a.test.js'), [
    "import { test } from 'node:test';",
    "import { x } from '../js/a.js';",
    "test('fäller 3', () => { if (x === 3) throw new Error('3'); });",
    "test('dödar runnern vid 4', async () => { if (x === 4) { process.kill(process.ppid, 'SIGKILL'); await new Promise(r => setTimeout(r, 5000)); } });",
    '',
  ].join('\n'));
  writeFileSync(join(rot, 'tests', 'b.test.js'), [
    "import { test } from 'node:test';",
    "import { x } from '../js/a.js';",
    "test('fäller 6', () => { if (x === 6) throw new Error('6'); });",
    "test('hänger vid 6', async () => { while (x === 6) await new Promise(r => setTimeout(r, 5)); });",
    '',
  ].join('\n'));
  writeFileSync(join(rot, 'mut.json'), JSON.stringify(mutanter.map(([namn, till]) => ({ kor: 'node', namn, fil: 'js/a.js', fran: 'x = 1', till }))));
  return rot;
}
const miljo = env => { const e = { ...process.env, ...env }; delete e.NODE_TEST_CONTEXT; return e; };
const kor = (rot, env = {}) => spawnSync(process.execPath, [VERKTYG, rot, join(rot, 'mut.json')], { encoding: 'utf8', env: miljo(env), timeout: 90000 });

test('runnern dör utan "not ok": OAVGJORD, räknas i slutraden, kod 1; fälld och överlevande som förut; filen återställd', () => {
  const rot = falsktRepo([['dör', 'x = 4'], ['fälls', 'x = 3'], ['överlever', 'x = 1 ']]);
  try {
    const r = kor(rot, { MUTERA2_KOR_TIMEOUT_MS: '30000' });
    assert.deepStrictEqual(r.stdout.trim().split(/\r?\n/), [
      'OAVGJORD | js | dör | ',
      'FÄLLD | js | fälls | fäller 3',
      'ÖVERLEVER | js | överlever | ',
      '# 3 mutanter: 1 fällda (varav 0 på timeout), 1 överlever, 1 oavgjorda, 0 !!',
    ]);
    assert.equal(r.status, 1, 'en oavgjord ger kod 1');
    assert.equal(readFileSync(join(rot, 'js', 'a.js'), 'utf8'), ORIG);
    assert.equal(existsSync(join(rot, 'js', 'a.js.mut-orig')), false);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});

test('testfilen går inte att ladda: FÄLLD (bara "not ok" för filen), kod 0', () => {
  const rot = falsktRepo([['laddas inte', 'x = ;']]);
  try {
    const r = kor(rot, { MUTERA2_KOR_TIMEOUT_MS: '30000' });
    assert.deepStrictEqual(r.stdout.trim().split(/\r?\n/), [
      'FÄLLD | js | laddas inte | ',
      '# 1 mutanter: 1 fällda (varav 0 på timeout), 0 överlever, 0 oavgjorda, 0 !!',
    ]);
    assert.equal(r.status, 0);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});

test('spawnSync-gränsen efter att ett test hunnit falla: FÄLLD (timeout) med testnamnet, kod 0', () => {
  const rot = falsktRepo([['fäller och hänger', 'x = 6']]);
  try {
    /* 30 s: under last i hela sviten hinner den inre runnern annars inte skriva ut det fallna testet (då blir
       det med rätta OAVGJORD). */
    const r = kor(rot, { MUTERA2_TEST_TIMEOUT_MS: '600000', MUTERA2_KOR_TIMEOUT_MS: '30000' });
    const rader = r.stdout.trim().split(/\r?\n/);
    assert.match(rader[0], /^FÄLLD \(timeout\) \| js \| fäller och hänger \| .*fäller 6/);
    assert.equal(rader[1], '# 1 mutanter: 1 fällda (varav 1 på timeout), 0 överlever, 0 oavgjorda, 0 !!');
    assert.equal(r.status, 0);
    assert.equal(readFileSync(join(rot, 'js', 'a.js'), 'utf8'), ORIG);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});
