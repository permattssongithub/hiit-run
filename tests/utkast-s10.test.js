/* S10f (D78 tillägg 2–5, T6): utkastet efter ett avslutat pass i en egen IndexedDB-databas suffr-utkast v1,
   lagret utkast, en post under nyckeln aktuellt med version: 1 och utan fältet pagaende. Okänd version eller
   trasig post är oläsbar: den står kvar, en fast text visas under Mer och nästa start försöker igen. Skrivningarna
   görs i turordning (ett misslyckat försök stoppar inte nästa), och hamta väntar in skrivningar som pågår.
   Vid start sparas utkastet som det är (med rättningarna) innan kön körs och Hem ritas; finns korning_id redan i
   loggen tas bara utkastet bort. Startsparandet kastar aldrig: misslyckas det står utkastet kvar. Databasen
   exporteras inte. Återställningen vägrar när ett utkast finns (T6). Syntetiska pass och tider (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { oppna, DB_NAMN, sparaVidStart, UTKAST_TEXT } from '../js/utkastlagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { utkastVidSlut, sparaUtkast } from '../js/logg.js';
import { bygg, starta, hantera, ratta } from '../js/faser.js';
import { tomOrsak, aterstall, resultatText } from '../js/aterstall.js';
import { OV } from './hjalp/v23.js';
import { exporttext, fyll, miljo as k6rMiljo } from './hjalp/k6r.js';

const T0 = Date.UTC(2027, 2, 1, 6);
const ID = '5e6f7a8b-9cad-4ebf-8a1b-2c3d4e5f6a7b';
const PASS = { id: 'egen-t', namn: 'T', segment: [{ typ: 'fortime', varv: 2, ovningar: [{ id: 'kb-swings', mangd: 15, enhet: 'reps', kg: 24 }] }] };
const REF = { kalla: 'mina', id: 'egen-t', namn: 'T' };

/** Ett utkast som slut() skriver det: ur utkastVidSlut, med en rättning efter slutet. */
function utkast({ id = ID, slumpade, rattning = true } = {}) {
  const b = bygg(PASS, { kon: 'herr' });
  let s = starta(b.faser, 0, b);
  for (const [typ, t] of [['klar', 40], ['klar', 80]]) s = hantera(s, { typ, t });
  const kor = { s, pass: REF, startMs: T0, paus: { pausMs: 0, sedan: null }, ...(slumpade ? { slumpade } : {}) };
  const u = utkastVidSlut(kor, { slutMs: T0 + 80000, tMs: 0, uuid: () => id, appversion: 'syntetisk-v23' }).utkast;
  return rattning ? { ...u, s: ratta(u.s, { nr: 1, falt: 'mangd', varde: 12 }) } : u;
}
const ra = (u, f) => new Promise((ok, fel) => {
  const tx = u.db.transaction('utkast', 'readwrite');
  const req = f(tx.objectStore('utkast'));
  tx.oncomplete = () => ok(req.result);
  tx.onabort = () => fel(tx.error);
});
const raPost = u => ra(u, s => s.get('aktuellt'));
const sattRa = (u, v) => ra(u, s => s.put(v, 'aktuellt'));
const miljo = async () => {
  const idb = new IDBFactory();
  return { idb, u: await oppna(idb), logg: await oppnaLogg(idb) };
};

test('suffr-utkast version 1 med exakt lagret utkast; IndexedDB saknas ⇒ förkastas', async () => {
  const idb = new IDBFactory();
  const u = await oppna(idb);
  assert.equal(DB_NAMN, 'suffr-utkast');
  assert.deepStrictEqual([u.db.name, u.db.version, [...u.db.objectStoreNames]], ['suffr-utkast', 1, ['utkast']]);
  assert.deepStrictEqual((await idb.databases()).map(d => d.name), ['suffr-utkast']);
  u.stang();
  await assert.rejects(oppna(null), /IndexedDB saknas/);
});

test('skriv: en post under aktuellt, version 1 först och utkastets fält, inget pagaende; står kvar efter omstart', async () => {
  const idb = new IDBFactory();
  let u = await oppna(idb);
  assert.deepStrictEqual(await u.hamta(), { lage: 'tom' });
  const x = utkast({ slumpade: [{ namn: 'Block 1', ovningar: [] }] });
  await u.skriv(x);
  const ratt = await raPost(u);
  assert.deepStrictEqual(Object.keys(ratt), ['version', 'korning_id', 'klamt', 'appversion', 'pass', 's', 'slumpade']);
  assert.equal(ratt.version, 1);
  assert.ok(!('pagaende' in ratt));
  assert.deepStrictEqual(await ra(u, s => s.getAllKeys()), ['aktuellt']);
  u.stang();
  u = await oppna(idb);
  assert.deepStrictEqual(await u.hamta(), { lage: 'ok', utkast: x });
  await u.skriv(utkast({ id: 'annat-id' }));
  assert.deepStrictEqual(await ra(u, s => s.getAllKeys()), ['aktuellt'], 'en enda post');
  await u.taBort();
  assert.deepStrictEqual(await u.hamta(), { lage: 'tom' });
});

test('oläsbart: okänd version, saknad version, utan korning_id, s eller klamt, inget objekt – posten står kvar', async () => {
  const { u } = await miljo();
  const { version, ...x } = { version: 1, ...utkast() };
  const fall = {
    'version 2': { version: 2, ...x },
    'utan version': x,
    'version som text': { version: '1', ...x },
    'utan korning_id': { version, ...x, korning_id: undefined },
    'korning_id tom': { version, ...x, korning_id: '' },
    'utan s': { version, ...x, s: undefined },
    'utan faser': { version, ...x, s: { ...x.s, faser: undefined } },
    'utan klamt': { version, ...x, klamt: undefined },
    'utan pass': { version, ...x, pass: null },
    'text': 'trasigt',
    'lista': [1],
  };
  for (const [namn, post] of Object.entries(fall)) {
    await sattRa(u, post);
    assert.deepStrictEqual(await u.hamta(), { lage: 'olasbar' }, namn);
    assert.deepStrictEqual(await raPost(u), post, `${namn}: står kvar`);
  }
});

test('turordning: skrivningarna görs i den ordning de begärdes; ett misslyckat försök stoppar inte nästa; hamta väntar in dem', async () => {
  const { u } = await miljo();
  const a = utkast({ id: 'a' }), b = utkast({ id: 'b' }), c = utkast({ id: 'c' });
  const lofte = [u.skriv(a), u.skriv(b), u.taBort(), u.skriv(c)];
  assert.equal((await u.hamta()).utkast?.korning_id, 'c', 'hamta ser den senaste');
  await Promise.all(lofte);
  const trasig = u.skriv({ ...b, s: { ...b.s, f: () => 1 } });   // går inte att spara (DataCloneError)
  const efter = u.skriv(a);
  await assert.rejects(trasig);
  await efter;
  assert.equal((await u.hamta()).utkast.korning_id, 'a');
  for (let i = 0; i < 20; i++) u.skriv(utkast({ id: `n${i}` }));
  assert.equal((await u.hamta()).utkast.korning_id, 'n19', 'snabba tryck: den sista skrivs sist');
});

test('sparaVidStart: inget utkast ⇒ tom; ett utkast sparas med rättningarna som loggpost och tas sedan bort', async () => {
  const { u, logg } = await miljo();
  assert.deepStrictEqual(await sparaVidStart({ utkastlagring: u, logglagring: logg, ovningar: OV }), { lage: 'tom' });
  assert.deepStrictEqual(await logg.allaKorningar(), []);
  const x = utkast({ slumpade: [{ namn: 'Block 1', ovningar: [] }] });
  await u.skriv(x);
  assert.deepStrictEqual(await sparaVidStart({ utkastlagring: u, logglagring: logg, ovningar: OV }), { lage: 'sparad' });
  const [post] = await logg.allaKorningar();
  assert.deepStrictEqual(post, sparaUtkast({ utkast: x }, { ovningar: OV }).post);
  assert.deepStrictEqual(JSON.parse(post.strang).ovningar[0].set.map(z => z.mangd), [15, 12], 'rättningen följer med');
  assert.deepStrictEqual(post.slumpade, [{ namn: 'Block 1', ovningar: [] }]);
  assert.equal(post.sandning.lage, 'vantar');
  assert.deepStrictEqual(await u.hamta(), { lage: 'tom' });
});

test('sparaVidStart: korning_id finns redan i loggen ⇒ bara utkastet tas bort, posten i loggen står kvar', async () => {
  const { u, logg } = await miljo();
  const forsta = sparaUtkast({ utkast: utkast({ rattning: false }) }, { ovningar: OV }).post;
  await logg.sparaKorning(forsta);
  await u.skriv(utkast());
  assert.deepStrictEqual(await sparaVidStart({ utkastlagring: u, logglagring: logg, ovningar: OV }), { lage: 'fanns' });
  assert.deepStrictEqual(await logg.allaKorningar(), [forsta]);
  assert.deepStrictEqual(await u.hamta(), { lage: 'tom' });
});

test('sparaVidStart kastar aldrig: oläsbart, loggen saknas, sparandet misslyckas eller utkastlagringen saknas ⇒ utkastet står kvar', async () => {
  const { u, logg } = await miljo();
  await sattRa(u, { version: 2 });
  assert.deepStrictEqual(await sparaVidStart({ utkastlagring: u, logglagring: logg, ovningar: OV }), { lage: 'olasbar' });
  assert.deepStrictEqual(await raPost(u), { version: 2 });
  const x = utkast();
  await u.skriv(x);
  assert.deepStrictEqual(await sparaVidStart({ utkastlagring: u, logglagring: null, ovningar: OV }), { lage: 'fel' });
  const trasigLogg = { hamtaKorning: async () => null, sparaKorning: async () => { throw new Error('fullt'); } };
  assert.deepStrictEqual(await sparaVidStart({ utkastlagring: u, logglagring: trasigLogg, ovningar: OV }), { lage: 'fel' });
  const lasfel = { hamtaKorning: async () => { throw new Error('läsfel'); }, sparaKorning: async () => {} };
  assert.deepStrictEqual(await sparaVidStart({ utkastlagring: u, logglagring: lasfel, ovningar: OV }), { lage: 'fel' });
  assert.deepStrictEqual(await u.hamta(), { lage: 'ok', utkast: x });
  assert.deepStrictEqual(await sparaVidStart({ utkastlagring: null, logglagring: logg, ovningar: OV }), { lage: 'fel' });
  const kastar = { hamta: async () => { throw new Error('x'); } };
  assert.deepStrictEqual(await sparaVidStart({ utkastlagring: kastar, logglagring: logg, ovningar: OV }), { lage: 'fel' });
  assert.deepStrictEqual(await logg.allaKorningar(), []);
});

test('texten under Mer: fast, en för oläsbart och en för misslyckat sparande, ingen för tom, sparad eller fanns', () => {
  assert.equal(UTKAST_TEXT.olasbar, 'Ett avslutat pass kunde inte läsas – appen försöker igen nästa gång den öppnas.');
  assert.equal(UTKAST_TEXT.fel, 'Ett avslutat pass kunde inte sparas – appen försöker igen nästa gång den öppnas.');
  assert.deepStrictEqual(Object.keys(UTKAST_TEXT).sort(), ['fel', 'olasbar']);
});

test('T6: återställningen vägrar när ett utkast finns, även oläsbart; tomt utkastlager räknas som tomt; saknad lagring vägrar', async () => {
  const idb = new IDBFactory();
  const lagring = await oppnaH3(idb), logglagring = await oppnaLogg(idb), u = await oppna(idb);
  const lasKalla = () => null;
  assert.equal(await tomOrsak({ lasKalla, lagring, logglagring, utkastlagring: u }), null);
  assert.equal(await tomOrsak({ lasKalla, lagring, logglagring }), null, 'utan utkastlagring som förut');
  assert.equal(await tomOrsak({ lasKalla, lagring, logglagring, utkastlagring: null }), 'lagring');
  assert.equal(await tomOrsak({ lasKalla, lagring, logglagring, utkastlagring: { hamta: async () => { throw new Error('x'); } } }), 'lagring');
  await sattRa(u, { version: 9 });
  assert.equal(await tomOrsak({ lasKalla, lagring, logglagring, utkastlagring: u }), 'utkast');
  await u.skriv(utkast());
  assert.equal(await tomOrsak({ lasKalla, lagring, logglagring, utkastlagring: u }), 'utkast');
  const text = await exporttext(await fyll(await k6rMiljo()));
  const r = await aterstall({ text, lasKalla, lagring, logglagring, utkastlagring: u, storage: { setItem: () => assert.fail('skrev hiitrun2') } });
  assert.deepStrictEqual(r, { ok: false, vagran: 'utkast' });
  assert.equal(resultatText(r), 'Appen är inte tom: Ett pass väntar på att sparas – öppna appen igen. Inget har skrivits.');
  assert.deepStrictEqual([(await lagring.dumpa()).pass, (await logglagring.dumpa()).logg], [[], []]);
});

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('app.js: utkastet sparas vid start efter att loggen öppnats och före listorna, Hem och kön; högst 3 s; texten under Mer', () => {
  const app = las('js/app.js');
  assert.match(app, /^import \{ oppna as oppnaUtkast, sparaVidStart, UTKAST_TEXT \} from '\.\/utkastlagring\.js';$/m);
  const start = app.slice(app.indexOf('async function starta2()'));
  const i = start.indexOf('await sparaUtkastVidStart();');
  assert.ok(i > start.indexOf('loggDb = await oppnaLogg()') && i > start.indexOf('bib = await laddaBibliotek()'), 'efter loggen och biblioteket');
  for (const senare of ['await lasMina();', 'ritaListor();', 'ritaDagens();', 'korKo();']) assert.ok(i < start.indexOf(senare), senare);
  const f = app.slice(app.indexOf('async function sparaUtkastVidStart()'), app.indexOf('async function starta2()'));
  assert.match(f, /try \{ utkastDb = await oppnaUtkast\(\); \} catch \{ utkastDb = null; \}/);
  assert.match(f, /const grans = new Promise\(ok => \{ timer = setTimeout\(\(\) => ok\(\{ lage: 'fel' \}\), 3000\); \}\);/);
  assert.match(f, /const r = await Promise\.race\(\[sparaVidStart\(\{ utkastlagring: utkastDb, logglagring: loggDb, ovningar: bib\.ovningar \}\), grans\]\);\n  clearTimeout\(timer\);/);
  assert.match(f, /rad\.textContent = UTKAST_TEXT\[r\.lage\] \?\? '';/);
  assert.match(f, /rad\.hidden = !UTKAST_TEXT\[r\.lage\];/);
  assert.match(las('index.html'), /<p class="sub" id="utkastStatus" hidden><\/p>/);
});

test('diagnos.js: återställningen får utkastlagringen (T6); sw.js: utkastlagring.js i FILES', () => {
  const d = las('js/diagnos.js');
  assert.match(d, /try \{ utkastlagring = await \(await import\('\.\/utkastlagring\.js'\)\)\.oppna\(env\.indexedDB\); \} catch \{ utkastlagring = null; \}/);
  assert.match(d, /at\.aterstall\(\{ text, lasKalla, lagring, logglagring, utkastlagring, storage:/);
  assert.ok(las('sw.js').includes("  './js/utkastlagring.js',\n"));
});
