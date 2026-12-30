// Syntaxkontroll av mutanter (S13, D85): en mutant som inte går att tolka ska inte räknas som fälld.
// syntaxfel(repo, mutanter) startar EN barnprocess för hela listan (node --experimental-vm-modules, för
// vm.SourceTextModule) och får tillbaka en lista i samma ordning: null = giltig, annars felmeddelandet på en
// rad. Barnet ersätter med ersatt() ur matcha.mjs (samma regel som mutera2 och torr) och tolkar texten utan
// att köra den:
//   .js .mjs  vm.SourceTextModule
//   .json     JSON.parse
//   .html     varje <script> med innehåll: type="module" som SourceTextModule, utan type som vm.Script,
//             andra typer hoppas över
//   .py       ast.parse med repots .venv/Scripts/python.exe (texten på stdin); saknas python är det ett fel
//   övriga    null
// Mutant utan exakt en träff, eller vars fil saknas: null (redovisas redan som !!).
// Dör barnet, ger det felkod, ogiltig JSON eller en lista av fel längd kastar syntaxfel – aldrig en tyst tom lista.
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ersatt } from './matcha.mjs';

const DENNA = fileURLToPath(import.meta.url);
const BARN = '--barn';

/** → [null | felmeddelande] i samma ordning som mutanter. opt.argv ersätter barnets node-argument (för tester). */
export function syntaxfel(repo, mutanter, opt = {}) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const argv = opt.argv ?? ['--experimental-vm-modules', '--no-warnings', DENNA, BARN];
  const r = spawnSync(process.execPath, argv, { input: JSON.stringify({ repo, mutanter }), encoding: 'utf8', env, maxBuffer: 1024 * 1024 * 1024 });
  if (r.error) throw new Error(`syntaxkontrollen: barnet startade inte eller dog (${r.error.code ?? r.error.message})`);
  if (r.status !== 0) throw new Error(`syntaxkontrollen: barnet gav kod ${r.status}${r.signal ? ` (${r.signal})` : ''}: ${rad(r.stderr)}`);
  let lista;
  try { lista = JSON.parse(r.stdout); } catch { throw new Error('syntaxkontrollen: barnet gav ogiltig JSON'); }
  if (!Array.isArray(lista) || lista.length !== mutanter.length) throw new Error(`syntaxkontrollen: ${Array.isArray(lista) ? lista.length : 'inget'} svar för ${mutanter.length} mutanter`);
  return lista;
}

const rad = s => String(s ?? '').replace(/\s*\r?\n\s*/g, ' ').trim();

/* ---- barnet ---- */

function pyfel(repo, text) {
  const py = join(repo, '.venv', 'Scripts', 'python.exe');
  if (!existsSync(py)) return `python saknas: ${join('.venv', 'Scripts', 'python.exe')}`;
  const kod = 'import ast, sys\ntry:\n    ast.parse(sys.stdin.buffer.read())\nexcept SyntaxError as e:\n    print(f"{e.msg} (rad {e.lineno})")\n    sys.exit(1)\n';
  const r = spawnSync(py, ['-B', '-I', '-c', kod], { input: text, encoding: 'utf8' });
  if (r.error) return `python gick inte att starta: ${r.error.code ?? r.error.message}`;
  if (r.status === 0) return null;
  return rad(r.stdout) || rad(r.stderr) || `python gav kod ${r.status}`;
}

function htmlfel(vm, text) {
  for (const [, attr, innehall] of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!innehall.trim()) continue;
    const typ = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attr)?.[1]?.toLowerCase();
    try {
      if (typ === 'module') new vm.SourceTextModule(innehall);
      else if (typ === undefined) new vm.Script(innehall);
    } catch (e) { return rad(e.message); }
  }
  return null;
}

function kontrollera(vm, repo, m) {
  const p = join(repo, m.fil);
  if (!existsSync(p)) return null;
  const { text, n } = ersatt(readFileSync(p, 'utf8'), m.fran, m.till);
  if (n !== 1) return null;
  const ext = extname(m.fil).toLowerCase();
  try {
    if (ext === '.js' || ext === '.mjs') { new vm.SourceTextModule(text); return null; }
    if (ext === '.json') { JSON.parse(text); return null; }
  } catch (e) { return rad(e.message); }
  if (ext === '.html') return htmlfel(vm, text);
  if (ext === '.py') return pyfel(repo, text);
  return null;
}

if (process.argv.includes(BARN) && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const vm = await import('node:vm');
  const { repo, mutanter } = JSON.parse(readFileSync(0, 'utf8'));
  const ut = [];
  for (const m of mutanter) ut.push(kontrollera(vm, repo, m));
  process.stdout.write(JSON.stringify(ut));
}
