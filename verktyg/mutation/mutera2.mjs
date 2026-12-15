// Mutationsprov: varje mutation anger "kor": "node" (node --test) eller "py" (unittest).
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ersatt } from './matcha.mjs';
const [repo, fil] = process.argv.slice(2);
const py = join(repo, '.venv', 'Scripts', 'python.exe');
for (const m of JSON.parse(readFileSync(fil, 'utf8'))) {
  const p = join(repo, m.fil), orig = readFileSync(p), text = orig.toString('utf8');
  const { text: muterad, n } = ersatt(text, m.fran, m.till);
  if (n !== 1) { console.log(`!! ${m.namn}: ${n} förekomster`); process.exitCode = 1; continue; }
  writeFileSync(p, muterad);
  try {
    if (m.kor === 'py') {
      const r = spawnSync(py, ['-B', '-m', 'unittest', 'discover', '-s', 'verktyg', '-p', 'test_*.py'], { cwd: repo, encoding: 'utf8' });
      const fallda = r.stderr.split(/\r?\n/)
        .filter(l => /^(FAIL|ERROR): /.test(l))
        .map(l => { const f = l.match(/fall='([^']+)'/); return f ? f[1] : l.split(' ')[1]; });
      console.log(`${r.status === 0 ? 'ÖVERLEVER' : 'FÄLLD'} | py | ${m.namn} | ${fallda.join(' ; ')}`);
    } else {
      const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap'], { cwd: repo, encoding: 'utf8' });
      const fallda = [...r.stdout.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map(x => x[1]).filter(x => !/^tests[\\/]/.test(x));
      console.log(`${r.status === 0 ? 'ÖVERLEVER' : 'FÄLLD'} | js | ${m.namn} | ${fallda.join(' ; ')}`);
    }
  } finally { writeFileSync(p, orig); }
}
