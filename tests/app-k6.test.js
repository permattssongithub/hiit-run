/* K6 G2: inkopplingen i app.js (DOM-delen, testas statiskt). Logiken bakom ligger i
   logg.js, resultat.js och logglagring.js och testas där; här låses att app.js använder den:
   Date-värdet tas intill starta, paustiden räknas i steg, slut() går via avsluta (D27, D28),
   tempot sparas vid start och förifylls (D25), och sw.js tar med modulerna (D30). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = las('js/app.js');
const sw = las('sw.js');

/** Kroppen av en toppnivåfunktion i app.js (fram till nästa rad som bara är "}"). */
function kropp(namn) {
  const m = app.match(new RegExp(`\\n(?:async )?function ${namn}\\([^)]*\\) \\{\\n([\\s\\S]*?)\\n\\}\\n`));
  assert.ok(m, `funktionen ${namn} hittas inte`);
  return m[1];
}

test('startaPass: Date-värdet tas direkt före starta och ger startMs', () => {
  const k = kropp('startaPass');
  assert.match(k, /\n\s*const startDatum = new Date\(\);\n\s*const klocka = skapaKlocka\(\);\n\s*forraOppen = false; forraFas = -1;\n\s*kor = \{ s: starta\(b\.faser, klocka\.las\(\), \{ \.\.\.b, senast: senastLogg, redskap: redskapAv\(\) \}\)/);
  assert.match(k, /startMs: startDatum\.getTime\(\)/);
  assert.match(k, /paus: NY_PAUS/);
  assert.match(k, /pass: \{ kalla: valt\.slump \? 'mina' : valt\.kalla, id: p\.id, namn: p\.namn \}/);
});

test('steg: paustiden räknas på varje övergång, efter motorn och före slut', () => {
  const k = kropp('steg');
  const i = k.indexOf('kor.s = f(fore);');
  const j = k.indexOf('kor.paus = pausRakna(kor.paus, fore, kor.s, nu() * 1000);');
  const s = k.indexOf('slut()');
  assert.ok(i >= 0 && j > i && s > j, 'ordningen motor → pausRakna → slut');
});

/* S10h (D78 "6", D27 omskrivet): slut drar korning_id och tiderna en gång och skriver utkastet; Spara pass bygger
   kuvertet en gång och sparar. Förut: slut anropade avsluta(…, ovningar) och sparaPost(r.post) direkt. */
test('slut: slut-Date först, sedan utkastVidSlut (idempotent) och utkastet skrivs bara när det är nytt; Spara pass sparar', () => {
  const k = kropp('slut');
  assert.match(k, /^\s*const slutDatum = new Date\(\);\n/);
  assert.match(k, /const r = utkastVidSlut\(kor, \{ slutMs: slutDatum\.getTime\(\), tMs: nu\(\) \* 1000, uuid: \(\) => crypto\.randomUUID\(\), appversion: APPVERSION \}\);/);
  assert.match(k, /\n\s*kor = r\.kor;\n/);
  assert.match(k, /\n\s*if \(r\.ny && r\.utkast\) skrivUtkast\(\);\n/);
  assert.ok(!k.includes('sparaPost('), 'slut sparar ingen post');
  const spara = kropp('sparaPass');
  assert.match(spara, /const r = sparaUtkast\(kor, \{ ovningar: bib\.ovningar \}\);\n\s*kor = r\.kor;\n\s*if \(r\.ny && r\.post && await sparaPost\(r\.post\)\)/);
});

test('app.js drar inga egna id och sparar bara poster från avsluta (kontrollen körs i logg.js)', () => {
  assert.equal(app.split('randomUUID').length - 1, 1, 'randomUUID bara som uuid till avsluta');
  assert.equal(app.split('sparaKorning(').length - 1, 1);
  assert.match(kropp('sparaPost'), /\.sparaKorning\(post\)/);
  assert.match(app, /^import \{ utkastVidSlut, sparaUtkast, tempoForslag \} from '\.\/logg\.js';$/m);   // S10h: förut { avsluta, tempoForslag }
  assert.match(app, /^import \{ APPVERSION \} from '\.\/version\.js';$/m);
  assert.doesNotMatch(app, /sandning|kontroll-resultat|hiitrun2/);
});

test('tempot sparas vid start per pass och enhetsvalet globalt (D25)', () => {
  const k = kropp('startaPass');
  assert.ok(k.indexOf('sparaTempoVal(k, val);') > k.indexOf('if (!b.faser.length)'), 'sparas först när passet faktiskt startar');
  const t = kropp('sparaTempoVal');
  assert.match(t, /sparaTempo\(nyckel\(k\.kalla, k\.id\), \{ \.\.\.gammalt, \.\.\.val\.tempo \}\)/);
  assert.match(t, /sparaEnhet\(enhet\)/);
});

test('passdetaljen förifyller tempot i den sparade enheten', () => {
  assert.match(kropp('oppnaDetalj'), /\n\s*fyllTempo\(valt, tempoIdn\(p\)\);\n/);
  const f = kropp('fyllTempo');
  assert.match(f, /hamtaTempo\(nyckel\(v\.kalla, v\.pass\.id\)\)/);
  assert.match(f, /hamtaEnhet\(\)/);
  assert.match(f, /tempoForslag\(sparat, id, enhet\)/);
});

test('sw.js: modulerna för loggen i FILES, sandning.js från K8 (importeras via synk.js, D30)', () => {
  const filer = [...sw.matchAll(/^\s*'(\.\/[^']*)',?$/gm)].map(m => m[1]);
  for (const f of ['./js/version.js', './js/resultat.js', './js/kontroll-resultat.js', './js/logg.js', './js/logglagring.js'])
    assert.ok(filer.includes(f), `${f} saknas i FILES`);
  assert.ok(filer.includes('./js/sandning.js'), 'sandning.js importeras via synk.js från K8');
  assert.match(sw, /^const CACHE = 'hiitrun-v\d+';$/m);
});
