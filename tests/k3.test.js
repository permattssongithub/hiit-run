/* js/k3.js: export, status och migreringsflöde. Källan hiitrun2 ska vara orörd i alla lägen. */
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { IDBFactory } from 'fake-indexeddb';
import { oppna } from '../js/lagring.js';
import { byggExport, exportera, status, korMigrering, sha256, statusText } from '../js/k3.js';
import { migrera } from '../js/migrering.js';
import { ddStations } from '../js/v2/logik.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const schema = las('schema.json'), ovningar = las('ovningar.json');
const TID = new Date(2026, 11, 6, 7, 5, 9);
const TID2 = new Date(2026, 11, 7, 18, 30, 0);
const KALLA = JSON.stringify({ mode: 'hiit', cfg: { warm: 5, laps: 2, amrap: 4, dist: 800 },
  blocks: [[{ reps: 10, name: 'Burpees' }], [{ reps: 12, name: 'Dips' }]], scfg: { warm: 0, journey: 'Rodd', dist: 250, div: 'm' }, stations: ddStations('m') });
const hex = s => createHash('sha256').update(s, 'utf8').digest('hex');

/* Spion på Storage: registrerar varje anrop. Ligger också som globalThis.localStorage under testet. */
function spion(varden) {
  const data = new Map(Object.entries(varden));
  const anrop = [];
  return {
    anrop, data,
    getItem: k => { anrop.push(['getItem', k]); return data.has(k) ? data.get(k) : null; },
    setItem: (k, v) => { anrop.push(['setItem', k]); data.set(k, String(v)); },
    removeItem: k => { anrop.push(['removeItem', k]); data.delete(k); },
    clear: () => { anrop.push(['clear']); data.clear(); },
    key: i => { anrop.push(['key', i]); return [...data.keys()][i] ?? null; },
    get length() { return data.size; },
  };
}
let ls, lagring;
const lasKalla = () => ls.getItem('hiitrun2');
beforeEach(async () => { ls = spion({ hiitrun2: KALLA }); globalThis.localStorage = ls; lagring = await oppna(new IDBFactory()); });
afterEach(() => { lagring.stang(); delete globalThis.localStorage; });
const orord = () => {
  assert.deepStrictEqual(ls.anrop.filter(([f]) => f !== 'getItem'), [], 'bara läsningar av Storage');
  assert.ok(ls.anrop.every(([, k]) => k === 'hiitrun2'));
  assert.equal(ls.data.get('hiitrun2'), KALLA);
  assert.deepStrictEqual([...ls.data.keys()], ['hiitrun2']);
};
const ctx = (o = {}) => ({ lasKalla, lagring, schema, ovningar, tid: TID, ...o });
const delaOk = async () => true;
const migreraKlar = async (o = {}) => { await exportera({ ...ctx(), dela: delaOk, ...o }); return korMigrering(ctx(o)); };

test('sha256 = hex av UTF-8 (samma som node:crypto)', async () => {
  for (const s of ['', 'abc', KALLA, 'åäö – ’ 🏃'] ) assert.equal(await sha256(s), hex(s));
  assert.equal(await sha256(null), null);
});

test('export före migrering och utan IndexedDB: rå sträng exakt, hash, filnamn med lokal tid', async () => {
  const raw = '  {"x":"åäö ’ 🏃\\n",  "y": [1,2]}\n\t';
  ls = spion({ hiitrun2: raw });
  const { fil, hash } = await byggExport({ lasKalla, lagring: null, tid: TID });
  assert.equal(fil.namn, 'hiitrun-export-2026-12-06-0705.json');
  const o = JSON.parse(fil.text);
  assert.deepStrictEqual(Object.keys(o), ['format', 'version', 'skapad', 'hiitrun2_raw', 'hiitrun2_sha256', 'indexeddb']);
  assert.equal(o.format, 'hiitrun-export');
  assert.equal(o.version, 1);
  assert.equal(o.skapad, TID.toISOString());
  assert.equal(o.hiitrun2_raw, raw);
  assert.equal(o.hiitrun2_sha256, hex(raw));
  assert.equal(hash, hex(raw));
  assert.equal(o.indexeddb, null);
  assert.deepStrictEqual(ls.anrop, [['getItem', 'hiitrun2']]);
});

test('export utan hiitrun2: raw och hash null', async () => {
  ls = spion({});
  const o = JSON.parse((await byggExport({ lasKalla, lagring, tid: TID })).fil.text);
  assert.equal(o.hiitrun2_raw, null);
  assert.equal(o.hiitrun2_sha256, null);
  assert.deepStrictEqual(o.indexeddb, { pass: [], meta: [] });
});

test('export med IndexedDB tar med hela databasen', async () => {
  await migreraKlar();
  const o = JSON.parse((await byggExport({ lasKalla, lagring, tid: TID2 })).fil.text);
  assert.deepStrictEqual(o.indexeddb, await lagring.dumpa());
  assert.equal(o.indexeddb.pass.length, 2);
});

test('exportmarkör skrivs bara efter bekräftad delning; avbrott och fel ger ingen markör', async () => {
  for (const dela of [async () => false, async () => { const e = new Error('avbruten'); e.name = 'AbortError'; throw e; }]) {
    const r = await exportera({ ...ctx(), dela });
    assert.equal(r.ok, false);
    assert.equal(await lagring.hamtaMeta('export'), null);
    assert.equal((await status(ctx())).kanMigrera, false);
  }
  let fick;
  const r = await exportera({ ...ctx(), dela: async f => { fick = f; return true; } });
  assert.equal(r.ok, true);
  assert.equal(JSON.parse(fick.text).hiitrun2_raw, KALLA);
  assert.deepStrictEqual(await lagring.hamtaMeta('export'), { tid: TID.toISOString(), hiitrun2_sha256: hex(KALLA) });
  assert.equal((await status(ctx())).kanMigrera, true);
  orord();
});

test('export fungerar även om IndexedDB inte går att läsa', async () => {
  const trasig = { dumpa: async () => { throw new Error('IDB'); }, hamtaMeta: async () => { throw new Error('IDB'); }, skrivAtomiskt: async () => { throw new Error('IDB'); } };
  const r = await exportera({ ...ctx(), lagring: trasig, dela: delaOk });
  assert.equal(r.ok, true);
  assert.equal(r.markor, false);
  orord();
});

test('migrering kräver export av exakt nuvarande hiitrun2', async () => {
  assert.equal((await korMigrering(ctx())).status, 'export-saknas');
  assert.deepStrictEqual(await lagring.dumpa(), { pass: [], meta: [] });
  await exportera({ ...ctx(), dela: delaOk });
  ls.data.set('hiitrun2', KALLA + ' ');
  const s = await status(ctx());
  assert.equal(s.kanMigrera, false);
  assert.equal((await korMigrering(ctx())).status, 'export-saknas');
  assert.equal(await lagring.hamtaMeta('migrering'), null);
});

test('migrering: två pass, markör med källans hash och passens hashar, källan orörd', async () => {
  const r = await migreraKlar();
  assert.equal(r.status, 'migrerad');
  const vantat = migrera(KALLA, { schema, ovningar }).pass;
  const pass = await lagring.allaPass();
  assert.deepStrictEqual(pass.map(p => p.pass), [...vantat].sort((a, b) => a.id.localeCompare(b.id)));
  assert.deepStrictEqual(pass.map(p => [p.kalla, p.skapad]), [['v2', TID.toISOString()], ['v2', TID.toISOString()]]);
  const m = await lagring.hamtaMeta('migrering');
  assert.equal(m.hiitrun2_sha256, hex(KALLA));
  assert.deepStrictEqual(m.pass_sha256, Object.fromEntries(vantat.map(p => [p.id, hex(JSON.stringify(p))])));
  assert.deepStrictEqual(m.pass_id, ['v2-hiit-run', 'v2-deadly-dozen']);
  assert.equal(m.tid, TID.toISOString());
  const s = await status(ctx());
  assert.deepStrictEqual([s.migrerad, s.antalPass, s.kanMigrera], [true, 2, false]);
  orord();
});

test('idempotent: två körningar ger samma lagring; andra körningen skriver inget', async () => {
  await migreraKlar();
  const efter1 = await lagring.dumpa();
  const r2 = await korMigrering(ctx({ tid: TID2 }));
  assert.equal(r2.status, 'redan-migrerad');
  assert.deepStrictEqual(await lagring.dumpa(), efter1);
  orord();
});

test('avbrott mitt i transaktionen lämnar inget efter sig; nästa körning = ren körning', async () => {
  const ren = await (async () => {
    const l = await oppna(new IDBFactory());
    await exportera({ ...ctx(), lagring: l, dela: delaOk });
    await korMigrering(ctx({ lagring: l }));
    const d = await l.dumpa(); l.stang(); return d;
  })();
  await exportera({ ...ctx(), dela: delaOk });
  const fore = await lagring.dumpa();
  /* Avbryter bara skrivningen som bär migreringsmarkören: pass och markör måste skrivas tillsammans. */
  const avbrytande = { ...lagring, skrivAtomiskt: x => lagring.skrivAtomiskt(
    (x.meta ?? []).some(m => m.namn === 'migrering') ? { ...x, meta: [...x.meta, { varde: 'utan nyckel – avbryter' }] } : x) };
  await assert.rejects(korMigrering(ctx({ lagring: avbrytande })));
  assert.deepStrictEqual(await lagring.dumpa(), fore);
  await korMigrering(ctx());
  assert.deepStrictEqual(await lagring.dumpa(), ren);
  orord();
});

test('migrering som kastar halvvägs (läsfel efter första passet) ändrar ingenting', async () => {
  await exportera({ ...ctx(), dela: delaOk });
  const fore = await lagring.dumpa();
  let n = 0;
  const halv = { ...lagring, hamtaPass: async id => { if (++n === 2) throw new Error('halvvägs'); return lagring.hamtaPass(id); } };
  await assert.rejects(korMigrering(ctx({ lagring: halv })), /halvvägs/);
  assert.deepStrictEqual(await lagring.dumpa(), fore);
  orord();
});

test('ändrad hiitrun2: ny migrering, samma två id, ny markör, inga dubbletter', async () => {
  await migreraKlar();
  const ny = KALLA.replace('"reps":10', '"reps":15');
  ls.data.set('hiitrun2', ny);
  const s = await status(ctx());
  assert.deepStrictEqual([s.migrerad, s.nyKalla, s.kanMigrera], [false, true, false]);
  assert.equal((await migreraKlar({ tid: TID2 })).status, 'migrerad');
  const pass = await lagring.allaPass();
  assert.deepStrictEqual(pass.map(p => p.id), ['v2-deadly-dozen', 'v2-hiit-run']);
  assert.equal(pass[1].pass.segment[1].ovningar[0].mangd, 15);
  assert.equal(pass[1].skapad, TID.toISOString());
  assert.equal((await lagring.hamtaMeta('migrering')).hiitrun2_sha256, hex(ny));
  assert.equal(ls.data.get('hiitrun2'), ny);
  assert.deepStrictEqual(ls.anrop.filter(([f]) => f !== 'getItem'), []);
});

test('skydd: ett pass som redigerats efter migreringen skrivs inte över; det andra uppdateras', async () => {
  await migreraKlar();
  const dd = await lagring.hamtaPass('v2-deadly-dozen');
  const redigerat = { ...dd, pass: { ...dd.pass, namn: 'Mitt DD' } };
  await lagring.skrivAtomiskt({ pass: [redigerat] });
  const m1 = await lagring.hamtaMeta('migrering');
  const ny = KALLA.replace('"warm":0', '"warm":3').replace('"reps":10', '"reps":15');
  ls.data.set('hiitrun2', ny);
  const r = await migreraKlar({ tid: TID2 });
  assert.equal(r.status, 'migrerad');
  assert.deepStrictEqual(r.rapport.filter(x => x.kod === 'redigerat'), [{ kod: 'redigerat', plats: 'Deadly Dozen', text: 'redigerat – ej överskrivet' }]);
  assert.deepStrictEqual(await lagring.hamtaPass('v2-deadly-dozen'), redigerat);
  assert.equal((await lagring.hamtaPass('v2-hiit-run')).pass.segment[1].ovningar[0].mangd, 15);
  const m2 = await lagring.hamtaMeta('migrering');
  assert.equal(m2.pass_sha256['v2-deadly-dozen'], m1.pass_sha256['v2-deadly-dozen']);
  assert.notEqual(m2.pass_sha256['v2-hiit-run'], m1.pass_sha256['v2-hiit-run']);
  assert.deepStrictEqual(m2.rapport, r.rapport);
});

test('skydd: oredigerat pass skrivs över vid ändrad källa', async () => {
  await migreraKlar();
  ls.data.set('hiitrun2', KALLA.replace('"warm":0', '"warm":3'));
  const r = await migreraKlar({ tid: TID2 });
  assert.deepStrictEqual(r.rapport.filter(x => x.kod === 'redigerat'), []);
  assert.equal((await lagring.hamtaPass('v2-deadly-dozen')).pass.segment[0].namn, 'Uppvärmning');
});

test('skydd: ett pass med samma id som inte skrivits av migreringen skrivs inte över', async () => {
  await exportera({ ...ctx(), dela: delaOk });
  const eget = { id: 'v2-hiit-run', pass: { id: 'v2-hiit-run', namn: 'Eget', segment: [] }, kalla: 'eget', skapad: 'x' };
  await lagring.skrivAtomiskt({ pass: [eget] });
  const r = await korMigrering(ctx());
  assert.deepStrictEqual(r.rapport.filter(x => x.kod === 'redigerat').map(x => x.plats), ['HIIT&Run']);
  assert.deepStrictEqual(await lagring.hamtaPass('v2-hiit-run'), eget);
});

test('skydd: redigering mellan läsning och skrivning ger konflikt och ingen ändring', async () => {
  await migreraKlar();
  ls.data.set('hiitrun2', KALLA.replace('"reps":10', '"reps":15'));
  await exportera({ ...ctx(), dela: delaOk });
  let redigerad = false;
  const samtidig = { ...lagring, hamtaPass: async id => {
    const p = await lagring.hamtaPass(id);
    if (!redigerad) { redigerad = true; await lagring.skrivAtomiskt({ pass: [{ ...p, pass: { ...p.pass, namn: 'Ändrat i en annan flik' } }] }); }
    return p;
  } };
  const fore = await lagring.dumpa();
  const e = await korMigrering(ctx({ lagring: samtidig, tid: TID2 })).then(() => null, x => x);
  assert.equal(e?.kod, 'konflikt');
  const efter = await lagring.dumpa();
  assert.deepStrictEqual(efter.meta, fore.meta);
  assert.equal(efter.pass.filter(p => p.pass.namn === 'Ändrat i en annan flik').length, 1);
  assert.equal((await lagring.hamtaPass('v2-hiit-run')).pass.segment[1].ovningar[0].mangd, 10);
});

test('ingen hiitrun2: inget att migrera, inget skrivs', async () => {
  ls = spion({});
  assert.equal((await status(ctx())).harKalla, false);
  assert.equal((await korMigrering(ctx())).status, 'ingen-kalla');
  assert.deepStrictEqual(await lagring.dumpa(), { pass: [], meta: [] });
});

test('statustext för diagnosraden', () => {
  assert.equal(statusText({ harKalla: false, antalPass: 0 }), 'Egna pass: 0 · Ingen v2-data');
  assert.equal(statusText({ harKalla: true, antalPass: 0, migrerad: false, nyKalla: false }), 'Egna pass: 0 · Migrering väntar');
  assert.equal(statusText({ harKalla: true, antalPass: 2, migrerad: true }), 'Egna pass: 2 · Migrerat');
  assert.equal(statusText({ harKalla: true, antalPass: 2, migrerad: false, nyKalla: true }), 'Egna pass: 2 · v2-data ändrad efter migrering');
});

test('K4f: data som K3 redan migrerat (work 0 överhoppad) migreras inte om vid samma källhash', async () => {
  const kalla = JSON.stringify({ mode: 'stations', scfg: { warm: 0, journey: '', dist: 0, div: 'm' }, stations: [{ name: 'Burpees', equip: 'Kroppsvikt', work: 0, unit: 'sek', qty: 1, kg: 0 }, { name: 'Burpees', equip: 'Kroppsvikt', work: 20, unit: 'reps', qty: 1, kg: 0 }] });
  ls = spion({ hiitrun2: kalla }); globalThis.localStorage = ls;
  assert.equal((await migreraKlar()).status, 'migrerad');
  /* Så som K3 skrev passet: utan max-raden. Markören har samma källhash. */
  const post = (await lagring.dumpa()).pass.find(p => p.id === 'v2-deadly-dozen');
  const k3pass = { ...post.pass, segment: post.pass.segment.map(s => ({ ...s, ovningar: s.ovningar.filter(o => o.enhet !== 'max') })) };
  await lagring.skrivAtomiskt({ pass: [{ ...post, pass: k3pass }] });
  const fore = await lagring.dumpa();
  const skrivskydd = { ...lagring, skrivAtomiskt: () => { throw new Error('ingen skrivning väntad'); } };
  const r = await korMigrering(ctx({ lagring: skrivskydd, tid: TID2 }));
  assert.equal(r.status, 'redan-migrerad');
  assert.deepStrictEqual(await lagring.dumpa(), fore);
  assert.deepStrictEqual((await lagring.hamtaPass('v2-deadly-dozen')).pass.segment[0].ovningar.map(o => o.enhet), ['reps']);
  assert.equal(ls.getItem('hiitrun2'), kalla);
  assert.deepStrictEqual(ls.anrop.filter(a => a[0] !== 'getItem'), []);
});
