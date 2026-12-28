// M1 (D75, D77): mutera2 kör först de testfiler som berör den muterade filen (urvalet) och hela sviten
// bara när urvalet inte fäller mutanten. Rena funktioner; inga processer, inga filer läses här utom genom
// las() (D58). Prövas i tests/urval-m1.test.js och tests/mutera2-m1.test.js.

const snedstreck = p => p.replaceAll('\\', '/');
const basnamn = p => p.slice(p.lastIndexOf('/') + 1);
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* Filnamnet som eget ord: ingen bokstav, siffra, _ eller - direkt före, ingen bokstav, siffra eller _
   direkt efter (lagring.js träffar inte logglagring.js och inte lagring.json). */
const namnRe = namn => new RegExp(`(?<![A-Za-z0-9_\\-])${escape(namn)}(?![A-Za-z0-9_])`);

/** urvalFor(mal, {testfiler, hjalpfiler, las}) → sorterad lista med testfiler; [] = hela sviten.
 *  - verktyg/: alltid [].
 *  - tests/**.test.js (eller .test.mjs): filen själv.
 *  - övriga .js/.mjs i tests/ (hjälpfiler): testfilerna som nämner filens namn, även via andra hjälpfiler.
 *  - övrigt (urval A): testfilerna vars text nämner filens namn. */
export function urvalFor(mal, { testfiler, hjalpfiler, las }) {
  const m = snedstreck(mal);
  if (m.startsWith('verktyg/')) return [];
  if (/^tests\/.*\.test\.m?js$/.test(m)) return [m];
  const tester = testfiler.map(snedstreck);
  const valda = new Set();
  if (m.startsWith('tests/') && /\.m?js$/.test(m)) {
    const hjalp = hjalpfiler.map(snedstreck);
    const sett = new Set([m]);
    const ko = [m];
    while (ko.length) {
      const re = namnRe(basnamn(ko.shift()));
      for (const t of tester) if (re.test(las(t))) valda.add(t);
      for (const h of hjalp) if (!sett.has(h) && re.test(las(h))) { sett.add(h); ko.push(h); }
    }
  } else {
    const re = namnRe(basnamn(m));
    for (const t of tester) if (re.test(las(t))) valda.add(t);
  }
  return [...valda].sort();
}

/** behoverHela({urval, bedomning}) → true när hela sviten ska avgöra: tomt urval, eller urvalet fällde
 *  inte mutanten (ÖVERLEVER, eller OAVGJORD: felkod eller spawnSync-gränsen utan "not ok"). */
export function behoverHela({ urval, bedomning }) {
  return urval.length === 0 || bedomning?.utfall !== 'FÄLLD';
}

/** fallandeFiler(stdout, rot) → sorterade repo-relativa testfiler (snedstreck) för varje "not ok" i TAP,
 *  ur fältet location direkt i testets YAML-block (två blanksteg djupare än "not ok"; rader i error och
 *  stack räknas inte). [] utan "not ok"; null när någon plats saknas eller ligger utanför rot. */
export function fallandeFiler(stdout, rot) {
  const rader = String(stdout ?? '').split(/\r?\n/);
  const bas = snedstreck(rot) + '/';
  const filer = new Set();
  for (let i = 0; i < rader.length; i++) {
    const n = rader[i].match(/^(\s*)not ok \d+ - /);
    if (!n) continue;
    const indrag = n[1] + '  ';
    let plats = null;
    for (let j = i + 1; j < rader.length && rader[j] !== `${indrag}...`; j++) {
      if (!rader[j].startsWith(`${indrag}location: '`)) continue;
      const v = rader[j].slice(indrag.length).match(/^location: '(.*)'$/);
      if (v) { plats = v[1]; break; }
    }
    if (plats === null) return null;
    const p = snedstreck(plats.replace(/\\(.)/g, '$1').replace(/:\d+:\d+$/, ''));
    if (!p.startsWith(bas)) return null;
    filer.add(p.slice(bas.length));
  }
  return [...filer].sort();
}
