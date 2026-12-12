/* K6R: lasAterstallning – fullständig validering av exportfilen innan något skrivs (krav 2, D36).
   Syntetiska filer (F8), byggda med byggExport ur en fylld fake-miljö. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lasAterstallning } from '../js/aterstall.js';
import { sha256 } from '../js/k3.js';
import { miljo, fyll, exporttext, RAW } from './hjalp/k6r.js';

const full = async (raw = RAW) => JSON.parse(await exporttext(await fyll(await miljo(), { raw })));
const text = o => JSON.stringify(o, null, 2);
async function kod(o) {
  try { await lasAterstallning(typeof o === 'string' ? o : text(o)); } catch (e) { return e.kod; }
  return null;
}
async function fall(andra) {
  const o = await full();
  andra(o);
  return kod(o);
}

test('en fullständig export godkänns; data är filens objekt och sammanfattningen stämmer', async () => {
  const t = await exporttext(await fyll(await miljo()));
  const r = await lasAterstallning(t);
  assert.deepStrictEqual(r.data, JSON.parse(t));
  assert.deepStrictEqual(r.sammanfattning, { pass: 2, loggposter: 3, tempoposter: 4, v2: true });
});

test('ingen v2-källa: hiitrun2_raw och hiitrun2_sha256 null godkänns', async () => {
  const o = await full(null);
  assert.equal(o.hiitrun2_raw, null);
  assert.equal(o.hiitrun2_sha256, null);
  assert.equal((await lasAterstallning(text(o))).sammanfattning.v2, false);
});

test('tomma listor godkänns (en tom app exporterad)', async () => {
  const t = await exporttext(await miljo());
  assert.deepStrictEqual((await lasAterstallning(t)).sammanfattning, { pass: 0, loggposter: 0, tempoposter: 0, v2: false });
});

test('loggpost med sandning ogiltig och sträng som fäller kontrollen följer med orörd (D28)', async () => {
  const o = await full();
  const ogiltig = o.logg.find(p => p.sandning.lage === 'ogiltig');
  assert.ok(ogiltig.strang.includes('99999'));
  assert.deepStrictEqual((await lasAterstallning(text(o))).data.logg, o.logg);
});

test('json: inte JSON eller inte ett objekt', async () => {
  for (const t of ['', '{', 'null', '[]', '5', '"x"']) assert.equal(await kod(t), 'json', t);
});

test('format och version', async () => {
  assert.equal(await fall(o => { o.format = 'suffr-resultat'; }), 'format');
  assert.equal(await fall(o => { delete o.format; }), 'format');
  assert.equal(await fall(o => { o.version = 2; }), 'version');
  assert.equal(await fall(o => { o.version = '1'; }), 'version');
});

test('falt: exakt de åtta toppfälten, skapad som text', async () => {
  assert.equal(await fall(o => { o.extra = 1; }), 'falt');
  assert.equal(await fall(o => { delete o.logg; }), 'falt', 'export från före K6');
  assert.equal(await fall(o => { delete o.tempo; }), 'falt');
  assert.equal(await fall(o => { delete o.hiitrun2_raw; }), 'falt');
  assert.equal(await fall(o => { delete o.hiitrun2_sha256; }), 'falt');
  assert.equal(await fall(o => { delete o.indexeddb; }), 'falt');
  assert.equal(await fall(o => { o.skapad = 5; }), 'falt');
  assert.equal(await fall(o => { delete o.logg; o.loggar = []; }), 'falt', 'åtta fält men fel namn');
});

test('kalla: hiitrun2_raw är sträng eller null', async () => {
  assert.equal(await fall(o => { o.hiitrun2_raw = 5; }), 'kalla');
  assert.equal(await fall(o => { o.hiitrun2_raw = { mode: 'hiit' }; }), 'kalla');
});

test('sha256: hashen ska vara sha256 av strängen, null bara med null', async () => {
  assert.equal(await fall(o => { o.hiitrun2_sha256 = 'c'.repeat(64); }), 'sha256');
  assert.equal(await fall(o => { o.hiitrun2_raw += ' '; }), 'sha256');
  assert.equal(await fall(o => { o.hiitrun2_sha256 = null; }), 'sha256');
  assert.equal(await fall(o => { o.hiitrun2_raw = null; }), 'sha256');
  const s = await sha256('');
  assert.equal(await fall(o => { o.hiitrun2_raw = ''; o.hiitrun2_sha256 = s; }), null, 'tom sträng är en källa');
});

test('indexeddb: formen som dumpa() ger', async () => {
  assert.equal(await fall(o => { o.indexeddb = null; }), 'indexeddb');
  assert.equal(await fall(o => { o.indexeddb.extra = []; }), 'indexeddb');
  assert.equal(await fall(o => { delete o.indexeddb.meta; }), 'indexeddb');
  assert.equal(await fall(o => { o.indexeddb.pass = {}; }), 'indexeddb');
  assert.equal(await fall(o => { o.indexeddb.meta = null; }), 'indexeddb');
  assert.equal(await fall(o => { o.indexeddb.pass.push({ ...o.indexeddb.pass[0] }); }), 'indexeddb', 'dubbelt id');
  assert.equal(await fall(o => { o.indexeddb.pass[0].id = 7; }), 'indexeddb');
  assert.equal(await fall(o => { o.indexeddb.pass[0].pass = null; }), 'indexeddb');
  assert.equal(await fall(o => { o.indexeddb.pass[1] = 'x'; }), 'indexeddb');
  assert.equal(await fall(o => { o.indexeddb.meta.push({ ...o.indexeddb.meta[0] }); }), 'indexeddb', 'dubbelt namn');
  assert.equal(await fall(o => { o.indexeddb.meta[0].namn = null; }), 'indexeddb');
  assert.equal(await fall(o => { delete o.indexeddb.meta[0].varde; }), 'indexeddb');
});

test('logg: lista av poster vars sträng tolkas till ett kuvert med samma korning_id', async () => {
  assert.equal(await fall(o => { o.logg = null; }), 'logg', 'suffr-logg oläsbar vid exporten');
  assert.equal(await fall(o => { o.logg = {}; }), 'logg');
  assert.equal(await fall(o => { o.logg[0] = null; }), 'logg');
  assert.equal(await fall(o => { o.logg[0].korning_id = 5; }), 'logg');
  assert.equal(await fall(o => { delete o.logg[0].strang; }), 'logg');
  assert.equal(await fall(o => { o.logg[0].strang = '{'; }), 'logg');
  assert.equal(await fall(o => { o.logg[0].strang = 'null'; }), 'logg');
  assert.equal(await fall(o => { o.logg[0].strang = o.logg[1].strang; }), 'logg', 'annat korning_id i strängen');
  assert.equal(await fall(o => { o.logg.push({ ...o.logg[0] }); }), 'logg', 'dubbelt korning_id');
});

test('tempo: lista av poster med unik nyckel', async () => {
  assert.equal(await fall(o => { o.tempo = null; }), 'tempo');
  assert.equal(await fall(o => { o.tempo = {}; }), 'tempo');
  assert.equal(await fall(o => { o.tempo[0] = 'x'; }), 'tempo');
  assert.equal(await fall(o => { o.tempo[0].nyckel = 1; }), 'tempo');
  assert.equal(await fall(o => { o.tempo.push({ ...o.tempo[0] }); }), 'tempo', 'dubbel nyckel');
});

test('första felet i ordningen vinner', async () => {
  assert.equal(await fall(o => { o.format = 'x'; o.version = 2; o.logg = null; }), 'format');
  assert.equal(await fall(o => { o.version = 2; o.extra = 1; }), 'version');
  assert.equal(await fall(o => { o.extra = 1; o.hiitrun2_raw = 5; }), 'falt');
  assert.equal(await fall(o => { o.hiitrun2_sha256 = 'x'; o.indexeddb = null; }), 'sha256');
  assert.equal(await fall(o => { o.indexeddb = null; o.logg = null; }), 'indexeddb');
  assert.equal(await fall(o => { o.logg = null; o.tempo = null; }), 'logg');
});

test('felet har en svensk text och koden', async () => {
  try { await lasAterstallning('{'); assert.fail('kastade inte'); } catch (e) {
    assert.equal(e.kod, 'json');
    assert.match(e.message, /JSON/);
  }
});
