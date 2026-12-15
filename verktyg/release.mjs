// Releasekontroll (D43): CACHE i sw.js ska vara högre än i origin/main. Körs vid varje release:
//   node verktyg/release.mjs
// Hämtar origin (git fetch origin), redovisar origin/main-hashen och jämför. Kod 0 = höjd, kod 1 = inte höjd.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** CACHE-numret ur sw.js-text ('hiitrun-vNN' → NN), annars null. */
export function cacheNummer(sw) {
  const m = /^const CACHE = 'hiitrun-v(\d+)';$/m.exec(sw);
  return m ? Number(m[1]) : null;
}

/** → {lokal, origin, hojd}: hojd = båda läsbara och lokal > origin. */
export function jamfor(lokalSw, originSw) {
  const lokal = cacheNummer(lokalSw), origin = cacheNummer(originSw);
  return { lokal, origin, hojd: lokal !== null && origin !== null && lokal > origin };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repo = fileURLToPath(new URL('..', import.meta.url));
  const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' });
  git('fetch', 'origin');
  const hash = git('rev-parse', 'origin/main').trim();
  const r = jamfor(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), git('show', 'origin/main:sw.js'));
  console.log(`origin/main ${hash}: CACHE hiitrun-v${r.origin ?? '?'} · lokalt: hiitrun-v${r.lokal ?? '?'}`);
  console.log(r.hojd ? 'CACHE höjd – kod 0' : 'CACHE INTE höjd – kod 1');
  process.exitCode = r.hojd ? 0 : 1;
}
