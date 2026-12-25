// Mutationsprov: varje mutation anger "kor": "node" (node --test) eller "py" (unittest).
// Tidsgränser: node --test med --test-timeout (30000 ms) och --test-force-exit; varje körning med
// spawnSync-timeout (600000 ms). En mutant som hänger räknas som FÄLLD med "(timeout)" när något test har
// fallit. S8c (D70): slutar körningen med felkod eller når den spawnSync-gränsen utan ett enda "not ok"
// (varken för ett test eller en testfil; py: ingen FAIL/ERROR) är det inget bevis – OAVGJORD, räknas i
// slutraden och ger kod 1 (så ser det ut när node dör av minnesbrist).
// Reservfil: före mutationen skrivs <fil>.mut-orig (JSON: fil, sha256, original i base64); den tas
// bort först när originalet är tillbaka med rätt sha256. Finns reservfiler vid start återställs
// filerna, det redovisas och körningen slutar med kod 1 utan att köra någon mutant.
import { readFileSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { ersatt } from './matcha.mjs';

const TEST_TIMEOUT_MS = Number(process.env.MUTERA2_TEST_TIMEOUT_MS) || 30000;
const KOR_TIMEOUT_MS = Number(process.env.MUTERA2_KOR_TIMEOUT_MS) || 600000;
const RESERV = '.mut-orig';
const HOPPA = new Set(['node_modules', '.git', '.venv', 'lokalt', '__pycache__']);

const sha = b => createHash('sha256').update(b).digest('hex');
const ut = (t) => (t ?? '').toString();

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

const [repo, fil] = process.argv.slice(2);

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
const raknat = { mutanter: 0, fallda: 0, timeout: 0, overlever: 0, oavgjorda: 0, saknas: 0 };
for (const m of JSON.parse(readFileSync(fil, 'utf8'))) {
  raknat.mutanter++;
  const p = join(repo, m.fil), orig = readFileSync(p), text = orig.toString('utf8');
  const { text: muterad, n } = ersatt(text, m.fran, m.till);
  if (n !== 1) { console.log(`!! ${m.namn}: ${n} förekomster`); raknat.saknas++; process.exitCode = 1; continue; }
  const reserv = p + RESERV, hash = sha(orig);
  writeFileSync(reserv, JSON.stringify({ fil: relative(repo, p).split('\\').join('/'), sha256: hash, original: orig.toString('base64') }));
  writeFileSync(p, muterad);
  try {
    let r, typ, fallda, timeout, nagot;
    if (m.kor === 'py') {
      r = spawnSync(py, ['-B', '-m', 'unittest', 'discover', '-s', 'verktyg', '-p', 'test_*.py'], { cwd: repo, encoding: 'utf8', timeout: KOR_TIMEOUT_MS });
      typ = 'py';
      fallda = ut(r.stderr).split(/\r?\n/)
        .filter(l => /^(FAIL|ERROR): /.test(l))
        .map(l => { const f = l.match(/fall='([^']+)'/); return f ? f[1] : l.split(' ')[1]; });
      timeout = r.error?.code === 'ETIMEDOUT';
      nagot = fallda.length > 0;
    } else {
      r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', `--test-timeout=${TEST_TIMEOUT_MS}`, '--test-force-exit'], { cwd: repo, encoding: 'utf8', timeout: KOR_TIMEOUT_MS });
      typ = 'js';
      const notOk = [...ut(r.stdout).matchAll(/^\s*not ok \d+ - (.+)$/gm)].map(x => x[1]);
      fallda = notOk.filter(x => !/^tests[\\/]/.test(x));
      nagot = notOk.length > 0;   // även "not ok" för en testfil (som inte går att ladda) räknas
      timeout = r.error?.code === 'ETIMEDOUT' || /failureType: 'testTimeoutFailure'/.test(ut(r.stdout));
    }
    const overlever = r.status === 0 && !timeout;
    const oavgjord = !overlever && !nagot;
    if (overlever) raknat.overlever++;
    else if (oavgjord) { raknat.oavgjorda++; process.exitCode ||= 1; }
    else { raknat.fallda++; if (timeout) raknat.timeout++; }
    console.log(`${overlever ? 'ÖVERLEVER' : oavgjord ? 'OAVGJORD' : timeout ? 'FÄLLD (timeout)' : 'FÄLLD'} | ${typ} | ${m.namn} | ${fallda.join(' ; ')}`);
  } finally {
    if (!aterstall(p, reserv, orig, hash)) { console.log(`!! ${m.fil}: återställningen gav fel sha256; reservfilen står kvar`); process.exit(1); }
  }
}
console.log(`# ${raknat.mutanter} mutanter: ${raknat.fallda} fällda (varav ${raknat.timeout} på timeout), ${raknat.overlever} överlever, ${raknat.oavgjorda} oavgjorda, ${raknat.saknas} !!`);
