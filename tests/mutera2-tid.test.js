/* Verktygsfix (K8 3-förarbete): mutera2 kan inte hänga och lämnar inga mutanter kvar.
   a) node --test körs med --test-timeout (standard 30000 ms) och --test-force-exit, spawnSync med
      timeout (standard 600000 ms); en mutant som hänger räknas som FÄLLD med "(timeout)", och antalet
      redovisas separat på en sista #-rad. Tidsgränserna kan sänkas med miljövariablerna
      MUTERA2_TEST_TIMEOUT_MS och MUTERA2_KOR_TIMEOUT_MS (bara för dessa tester).
   b) Reservfil <fil>.mut-orig (JSON med fil, sha256 och originalets byte) skrivs före mutationen och
      tas bort när originalet är tillbaka med rätt sha256. Finns en reservfil vid start återställs filen,
      det redovisas och körningen slutar med kod 1 utan att köra någon mutant. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const VERKTYG = fileURLToPath(new URL('../verktyg/mutation/mutera2.mjs', import.meta.url));
const ORIG = 'export const x = 1;\r\n';
const sha16 = t => createHash('sha256').update(t).digest('hex').slice(0, 16);

/* Ett litet falskt repo: js/a.js och ett test som hänger när x är 2 och fälls när x är 3. */
function falsktRepo(mutanter) {
  const rot = mkdtempSync(join(tmpdir(), 'mutera2-tid-'));
  mkdirSync(join(rot, 'js')); mkdirSync(join(rot, 'tests'));
  writeFileSync(join(rot, 'package.json'), '{"type":"module"}\n');
  writeFileSync(join(rot, 'js', 'a.js'), ORIG);
  writeFileSync(join(rot, 'tests', 'a.test.js'), [
    "import { test } from 'node:test';",
    "import { x } from '../js/a.js';",
    "test('hänger vid 2', async () => { while (x === 2) await new Promise(r => setTimeout(r, 5)); });",
    "test('fäller 3', () => { if (x === 3) throw new Error('3'); });",
    '',
  ].join('\n'));
  writeFileSync(join(rot, 'mut.json'), JSON.stringify(mutanter.map(([namn, till]) => ({ kor: 'node', namn, fil: 'js/a.js', fran: 'x = 1', till }))));
  return rot;
}
/* Utan NODE_TEST_CONTEXT: annars tror det inbäddade node --test att det är en barnprocess till detta test.
   Testerna kan inte hänga: den inre körningen har högst 20 s (om inte testet sätter annat) och
   spawnSync här högst 60 s – en mutant som tar bort en tidsgräns fälls av en assertion, inte av tiden. */
const miljo = (env = {}) => { const e = { ...process.env, MUTERA2_KOR_TIMEOUT_MS: '20000', ...env }; delete e.NODE_TEST_CONTEXT; return e; };
const kor = (rot, env = {}) => spawnSync(process.execPath, [VERKTYG, rot, join(rot, 'mut.json')], { encoding: 'utf8', env: miljo(env), timeout: 60000 });

test('hängande mutant: FÄLLD (timeout) via --test-timeout, övriga som förut, summeringsrad, filen återställd, ingen reservfil kvar', () => {
  const rot = falsktRepo([['hänger', 'x = 2'], ['fälls', 'x = 3'], ['överlever', 'x = 1 ']]);
  try {
    const t0 = Date.now();
    const r = kor(rot, { MUTERA2_TEST_TIMEOUT_MS: '500' });
    assert.ok(Date.now() - t0 < 15000, 'tog för lång tid: --test-timeout och --test-force-exit ska avsluta på sekunder');
    const rader = r.stdout.trim().split(/\r?\n/);
    assert.deepStrictEqual(rader, [
      '# baslinje grön',   // M1 (D77)
      'FÄLLD (timeout) | js | hänger | hänger vid 2',
      'FÄLLD | js | fälls | fäller 3',
      'ÖVERLEVER | js hela | överlever | ',
      '# 3 mutanter: 2 fällda (varav 1 på timeout), 1 överlever, 0 oavgjorda, 0 !!, 0 syntaxfel · 2 i urvalet, 1 med hela sviten',   // S8c (D70), M1 (D77)
    ]);
    assert.equal(r.status, 0);
    assert.equal(readFileSync(join(rot, 'js', 'a.js'), 'utf8'), ORIG);
    assert.equal(existsSync(join(rot, 'js', 'a.js.mut-orig')), false);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});

test('körningen själv hänger förbi spawnSync-gränsen utan att något test har fallit: OAVGJORD (S8c, D70), kod 1, filen återställd', () => {
  const rot = falsktRepo([['hänger', 'x = 2']]);
  try {
    const r = kor(rot, { MUTERA2_TEST_TIMEOUT_MS: '600000', MUTERA2_KOR_TIMEOUT_MS: '2000' });
    assert.deepStrictEqual(r.stdout.trim().split(/\r?\n/), [
      '# baslinje grön',   // M1 (D77)
      'OAVGJORD | js hela | hänger | ',
      '# 1 mutanter: 0 fällda (varav 0 på timeout), 0 överlever, 1 oavgjorda, 0 !!, 0 syntaxfel · 0 i urvalet, 1 med hela sviten',
    ]);
    assert.equal(r.status, 1);
    assert.equal(readFileSync(join(rot, 'js', 'a.js'), 'utf8'), ORIG);
    assert.equal(existsSync(join(rot, 'js', 'a.js.mut-orig')), false);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});

test('dödad körning: reservfilen finns kvar med mutanten i filen; nästa start återställer, redovisar och ger kod 1 utan att köra', async () => {
  const rot = falsktRepo([['hänger', 'x = 2'], ['fälls', 'x = 3']]);
  try {
    const reserv = join(rot, 'js', 'a.js.mut-orig');
    const barn = spawn(process.execPath, [VERKTYG, rot, join(rot, 'mut.json')], { env: miljo({ MUTERA2_TEST_TIMEOUT_MS: '3000' }), stdio: 'ignore' });
    const t0 = Date.now();
    while (!existsSync(reserv) && Date.now() - t0 < 20000) await new Promise(r => setTimeout(r, 20));
    await new Promise(r => setTimeout(r, 200));
    barn.kill();
    await new Promise(r => barn.exitCode !== null || barn.signalCode !== null ? r() : barn.once('exit', r));
    const muterad = readFileSync(join(rot, 'js', 'a.js'), 'utf8');
    assert.equal(muterad, 'export const x = 2;\r\n', 'mutanten ligger kvar efter dödandet');
    const r0 = JSON.parse(readFileSync(reserv, 'utf8'));
    assert.deepStrictEqual(Object.keys(r0), ['fil', 'sha256', 'original']);
    assert.equal(r0.fil, 'js/a.js');
    assert.equal(r0.sha256, createHash('sha256').update(ORIG).digest('hex'));
    const r = kor(rot);
    assert.equal(r.status, 1);
    assert.deepStrictEqual(r.stdout.trim().split(/\r?\n/), [`ÅTERSTÄLLD | js/a.js | ${sha16(muterad)} → ${sha16(ORIG)}`, '# reservfiler hittades och återställdes; inga mutanter körda – kör om']);
    assert.equal(readFileSync(join(rot, 'js', 'a.js'), 'utf8'), ORIG);
    assert.equal(existsSync(reserv), false);
    const igen = kor(rot, { MUTERA2_TEST_TIMEOUT_MS: '500' });
    assert.equal(igen.status, 0);
    assert.match(igen.stdout, /^FÄLLD \| js \| fälls \| fäller 3$/m);
  } finally { rmSync(rot, { recursive: true, force: true }); }
});

test('.gitignore utesluter *.mut-orig; mutera2 kör node --test med tidsgränserna', () => {
  assert.match(readFileSync(new URL('../.gitignore', import.meta.url), 'utf8'), /^\*\.mut-orig$/m);
  const k = readFileSync(VERKTYG, 'utf8');
  for (const s of ["'--test-force-exit'", '30000', '600000']) assert.ok(k.includes(s), s);
});
