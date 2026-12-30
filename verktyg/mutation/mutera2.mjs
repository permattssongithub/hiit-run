// Mutationsprov: varje mutation anger "kor": "node" (node --test) eller "py" (unittest).
// Tidsgränser: node --test med --test-timeout (30000 ms) och --test-force-exit; varje körning med
// spawnSync-timeout (600000 ms). En mutant som hänger räknas som FÄLLD med "(timeout)" när något test har
// fallit. S8c (D70): slutar körningen med felkod eller når den spawnSync-gränsen utan ett enda "not ok"
// (varken för ett test eller en testfil; py: ingen FAIL/ERROR) är det inget bevis – OAVGJORD, räknas i
// slutraden och ger kod 1 (så ser det ut när node dör av minnesbrist).
// Reservfil: före mutationen skrivs <fil>.mut-orig (JSON: fil, sha256, original i base64); den tas
// bort först när originalet är tillbaka med rätt sha256. Finns reservfiler vid start återställs
// filerna, det redovisas och körningen slutar med kod 1 utan att köra någon mutant.
// M1 (D77): före första node-mutanten körs hela sviten på omuterad kod (baslinjen); röd baslinje ⇒ de
// fallande testfilerna (ur TAP-fältet location, annars hela sviten) körs en gång till, faller de igen
// stoppar provet med kod 1. --utan-baslinje hoppar över den. Varje node-mutant körs först mot urvalet
// (urval.mjs); FÄLLD där är slutligt ("| js |"), annars avgör hela sviten ("| js hela |"). Slutraden får
// " · U i urvalet, H med hela sviten" sist (py-mutanter räknas med hela sviten).
// S13 (D85): syntaxfel(repo, mutanter) (syntax.mjs) räknas ut en gång före första mutanten. En mutant med
// syntaxfel skrivs "SYNTAXFEL | namn | meddelande", räknas i slutraden ("F syntaxfel") och ger kod 1; ingen
// baslinje, reservfil, ändrad fil eller testkörning för den, och den räknas inte som fälld.
import { readFileSync, writeFileSync, readdirSync, unlinkSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, relative, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { ersatt } from './matcha.mjs';
import { bedom } from './bedom.mjs';
import { urvalFor, behoverHela, fallandeFiler } from './urval.mjs';
import { syntaxfel } from './syntax.mjs';

const TEST_TIMEOUT_MS = Number(process.env.MUTERA2_TEST_TIMEOUT_MS) || 30000;
const KOR_TIMEOUT_MS = Number(process.env.MUTERA2_KOR_TIMEOUT_MS) || 600000;
const RESERV = '.mut-orig';
const HOPPA = new Set(['node_modules', '.git', '.venv', 'lokalt', '__pycache__']);
const UTAN_BASLINJE = '--utan-baslinje';

const sha = b => createHash('sha256').update(b).digest('hex');

function reservfiler(mapp) {
  const funna = [];
  for (const e of readdirSync(mapp, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!HOPPA.has(e.name)) funna.push(...reservfiler(join(mapp, e.name))); }
    else if (e.name.endsWith(RESERV)) funna.push(join(mapp, e.name));
  }
  return funna;
}

/** Skriver tillbaka originalet och tar bort reservfilen när sha256 stämmer. → true om det lyckades. */
function aterstall(p, reserv, orig, hash) {
  writeFileSync(p, orig);
  if (sha(readFileSync(p)) !== hash) return false;
  unlinkSync(reserv);
  return true;
}

const argv = process.argv.slice(2);
const utanBaslinje = argv.includes(UTAN_BASLINJE);
const [repo, fil] = argv.filter(a => a !== UTAN_BASLINJE);

const kvar = reservfiler(repo);
if (kvar.length) {
  for (const reserv of kvar) {
    const r = JSON.parse(readFileSync(reserv, 'utf8'));
    const p = join(repo, r.fil);
    const fore = sha(readFileSync(p)).slice(0, 16);
    const ok = aterstall(p, reserv, Buffer.from(r.original, 'base64'), r.sha256);
    console.log(ok ? `ÅTERSTÄLLD | ${r.fil} | ${fore} → ${r.sha256.slice(0, 16)}` : `!! ${r.fil}: återställningen gav fel sha256; reservfilen står kvar`);
  }
  console.log('# reservfiler hittades och återställdes; inga mutanter körda – kör om');
  process.exit(1);
}

const py = join(repo, '.venv', 'Scripts', 'python.exe');

/* Testfiler (tests/**.test.js|mjs) och hjälpfiler (övriga .js/.mjs i tests/), repo-relativa med snedstreck. */
function testmappen(mapp, rel = 'tests', ut = { testfiler: [], hjalpfiler: [] }) {
  if (!existsSync(mapp)) return ut;
  for (const e of readdirSync(mapp, { withFileTypes: true })) {
    const r = `${rel}/${e.name}`;
    if (e.isDirectory()) testmappen(join(mapp, e.name), r, ut);
    else if (/\.test\.m?js$/.test(e.name)) ut.testfiler.push(r);
    else if (/\.m?js$/.test(e.name)) ut.hjalpfiler.push(r);
  }
  return ut;
}
const { testfiler, hjalpfiler } = testmappen(join(repo, 'tests'));
const las = p => readFileSync(join(repo, p), 'utf8');

/* node --test på de givna testfilerna; [] = hela sviten. */
const kornode = filer => spawnSync(process.execPath, ['--test', '--test-reporter=tap', `--test-timeout=${TEST_TIMEOUT_MS}`, '--test-force-exit', ...filer], { cwd: repo, encoding: 'utf8', timeout: KOR_TIMEOUT_MS });
const bedomNode = r => bedom({ typ: 'js', status: r.status, felkod: r.error?.code, stdout: r.stdout, stderr: r.stderr });

let baslinjeKlar = false;
function baslinje() {
  baslinjeKlar = true;
  if (utanBaslinje) { console.log('# baslinje hoppad'); return; }
  const r = kornode([]);
  if (bedomNode(r).utfall === 'ÖVERLEVER') { console.log('# baslinje grön'); return; }
  const om = fallandeFiler(r.stdout, resolve(repo)) ?? [];
  const b = bedomNode(kornode(om));
  if (b.utfall === 'ÖVERLEVER') { console.log(`# baslinje grön efter omkörning av ${om.length ? om.join(', ') : 'hela sviten'}`); return; }
  console.log(`!! baslinjen är inte grön | ${b.fallda.join(' ; ')}`);
  process.exit(1);
}

const mutanter = JSON.parse(readFileSync(fil, 'utf8'));
const sfel = syntaxfel(repo, mutanter);
const raknat = { mutanter: 0, fallda: 0, timeout: 0, overlever: 0, oavgjorda: 0, saknas: 0, syntaxfel: 0, urval: 0, hela: 0 };
for (const [i, m] of mutanter.entries()) {
  raknat.mutanter++;
  if (sfel[i] !== null) { console.log(`SYNTAXFEL | ${m.namn} | ${sfel[i]}`); raknat.syntaxfel++; process.exitCode = 1; continue; }
  const p = join(repo, m.fil), orig = readFileSync(p), text = orig.toString('utf8');
  const { text: muterad, n } = ersatt(text, m.fran, m.till);
  if (n !== 1) { console.log(`!! ${m.namn}: ${n} förekomster`); raknat.saknas++; process.exitCode = 1; continue; }
  const typ = m.kor === 'py' ? 'py' : 'js';
  if (typ === 'js' && !baslinjeKlar) baslinje();
  const urval = typ === 'js' ? urvalFor(m.fil, { testfiler, hjalpfiler, las }) : [];
  const reserv = p + RESERV, hash = sha(orig);
  writeFileSync(reserv, JSON.stringify({ fil: relative(repo, p).split('\\').join('/'), sha256: hash, original: orig.toString('base64') }));
  writeFileSync(p, muterad);
  try {
    let bedomning = null, hela = true;
    if (typ === 'py') {
      const r = spawnSync(py, ['-B', '-m', 'unittest', 'discover', '-s', 'verktyg', '-p', 'test_*.py'], { cwd: repo, encoding: 'utf8', timeout: KOR_TIMEOUT_MS });
      bedomning = bedom({ typ, status: r.status, felkod: r.error?.code, stdout: r.stdout, stderr: r.stderr });
    } else {
      if (urval.length) bedomning = bedomNode(kornode(urval));
      hela = behoverHela({ urval, bedomning });
      if (hela) bedomning = bedomNode(kornode([]));
    }
    const { utfall, timeout, fallda } = bedomning;
    if (hela) raknat.hela++; else raknat.urval++;
    if (utfall === 'ÖVERLEVER') raknat.overlever++;
    else if (utfall === 'OAVGJORD') { raknat.oavgjorda++; process.exitCode ||= 1; }
    else { raknat.fallda++; if (timeout) raknat.timeout++; }
    const markor = typ === 'py' ? 'py' : hela ? 'js hela' : 'js';
    console.log(`${utfall === 'FÄLLD' && timeout ? 'FÄLLD (timeout)' : utfall} | ${markor} | ${m.namn} | ${fallda.join(' ; ')}`);
  } finally {
    if (!aterstall(p, reserv, orig, hash)) { console.log(`!! ${m.fil}: återställningen gav fel sha256; reservfilen står kvar`); process.exit(1); }
  }
}
console.log(`# ${raknat.mutanter} mutanter: ${raknat.fallda} fällda (varav ${raknat.timeout} på timeout), ${raknat.overlever} överlever, ${raknat.oavgjorda} oavgjorda, ${raknat.saknas} !!, ${raknat.syntaxfel} syntaxfel · ${raknat.urval} i urvalet, ${raknat.hela} med hela sviten`);
