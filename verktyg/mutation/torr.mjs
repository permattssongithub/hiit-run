// Torrkörning (K7): varje mutant ska träffa sin fil exakt en gång, med samma regel som mutera2
// (matcha.mjs, inklusive CRLF-fallbacken). Skriver ingenting och kör inga tester.
//   node verktyg/mutation/torr.mjs .                 → alla verktyg/mutation/mut-K[6789]*.json, mut-V*.json och mut-S*.json
//   node verktyg/mutation/torr.mjs . <mut-fil> ...   → bara de filerna
// Kod 0 = alla träffar exakt en gång, kod 1 = minst en utan.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ersatt } from './matcha.mjs';

/** → {antal, fel: [{fil (mutationsfilen), namn, n (null = filen saknas)}]} */
export function torr(repo, filer) {
  let antal = 0;
  const fel = [];
  for (const f of filer) {
    for (const m of JSON.parse(readFileSync(f, 'utf8'))) {
      antal++;
      const p = join(repo, m.fil);
      const n = existsSync(p) ? ersatt(readFileSync(p, 'utf8'), m.fran, m.till).n : null;
      if (n !== 1) fel.push({ fil: basename(f), namn: m.namn, n });
    }
  }
  return { antal, fel };
}

/** Mutationsfilerna som körs utan filargument: mut-K6*–mut-K9*, mut-V* och mut-S*, sorterade. */
export const standardFiler = mapp => readdirSync(mapp).filter(f => /^mut-(K[6789]|V).*\.json$/.test(f) || /^mut-S.*\.json$/.test(f)).sort().map(f => join(mapp, f));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [repo = '.', ...givna] = process.argv.slice(2);
  const mapp = fileURLToPath(new URL('.', import.meta.url));
  const filer = givna.length ? givna : standardFiler(mapp);
  const { antal, fel } = torr(repo, filer);
  for (const f of fel) console.log(`!! ${f.fil}: ${f.namn}: ${f.n === null ? 'filen saknas' : `${f.n} förekomster`}`);
  console.log(`${antal} mutanter, ${fel.length} utan exakt en träff`);
  process.exitCode = fel.length ? 1 : 0;
}
