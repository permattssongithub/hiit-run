/* js/lista.js (K5c2, D15): förslag i biblioteket döljs när ett eget pass härstammar från dem.
   Ren logik: ingen skrivning till telefonens data, inget "dolt"-tillstånd. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { synligaForslag, forslagsId, V2_FORSLAG } from '../js/lista.js';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const frys = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(frys); Object.freeze(o); } return o; };
const BIB = frys([{ id: 'no-way-out', namn: 'A' }, { id: 'hiit-run', namn: 'HIIT&Run' }, { id: 'nelson', namn: 'N' }, { id: 'deadly-dozen', namn: 'Deadly Dozen' }]);
const ids = l => l.map(p => p.id);

test('V2_FORSLAG är den fasta tabellen', () => {
  assert.deepStrictEqual(V2_FORSLAG, { 'v2-hiit-run': 'hiit-run', 'v2-deadly-dozen': 'deadly-dozen' });
});

test('forslagsId: fran_forslag, annars tabellen, annars passets id', () => {
  assert.equal(forslagsId({ id: 'mitt-1', fran_forslag: 'hiit-run' }), 'hiit-run');
  assert.equal(forslagsId({ id: 'v2-deadly-dozen', fran_forslag: 'hiit-run' }), 'hiit-run');
  assert.equal(forslagsId({ id: 'v2-deadly-dozen' }), 'deadly-dozen');
  assert.equal(forslagsId({ id: 'hiit-run' }), 'hiit-run');
  assert.equal(forslagsId({ id: 'nelson' }), 'nelson');
});

test('inga egna pass: alla förslag syns, i samma ordning och som samma objekt', () => {
  const ut = synligaForslag(BIB, []);
  assert.deepStrictEqual(ids(ut), ids(BIB));
  ut.forEach((p, i) => assert.equal(p, BIB[i]));
});

test('ett eget pass med fran_forslag döljer just det förslaget', () => {
  assert.deepStrictEqual(ids(synligaForslag(BIB, frys([{ id: 'mitt-1', fran_forslag: 'hiit-run' }]))), ['no-way-out', 'nelson', 'deadly-dozen']);
  assert.deepStrictEqual(ids(synligaForslag(BIB, frys([{ id: 'mitt-2', fran_forslag: 'deadly-dozen' }]))), ['no-way-out', 'hiit-run', 'nelson']);
});

test('redan migrerade pass utan märkning döljer förslaget enligt tabellen', () => {
  assert.deepStrictEqual(ids(synligaForslag(BIB, frys([{ id: 'v2-deadly-dozen' }]))), ['no-way-out', 'hiit-run', 'nelson']);
  assert.deepStrictEqual(ids(synligaForslag(BIB, frys([{ id: 'v2-hiit-run' }, { id: 'v2-deadly-dozen' }]))), ['no-way-out', 'nelson']);
});

test('märkt och omärkt samtidigt: båda reglerna gäller', () => {
  assert.deepStrictEqual(ids(synligaForslag(BIB, frys([{ id: 'v2-hiit-run', fran_forslag: 'deadly-dozen' }, { id: 'v2-hiit-run' }]))), ['no-way-out', 'nelson']);
});

test('orelaterade egna pass och okänd fran_forslag döljer ingenting', () => {
  assert.deepStrictEqual(ids(synligaForslag(BIB, frys([{ id: 'mitt-3' }, { id: 'mitt-4', fran_forslag: 'finns-inte' }]))), ids(BIB));
});

test('lista.js är ren: läser eller skriver ingen lagring', () => {
  const kod = las('js/lista.js');
  for (const f of ['localStorage', 'indexedDB', 'setItem', 'hiitrun2', 'import ']) assert.ok(!kod.includes(f), f);
});

test('app.js visar synligaForslag och har den nya tomtexten', () => {
  const app = las('js/app.js');
  assert.match(app, /^import \{ synligaForslag \} from '\.\/lista\.js';$/m);
  assert.ok(app.includes("$('#forslag').innerHTML = synligaForslag(bib.pass, mina.map(x => x.pass)).map(p => kort('bib', p)).join('');"));
  assert.ok(app.includes("'<p class=\"sub\">Inga egna pass.</p>'"));
  assert.ok(!app.includes('hamnar här när v2-datan migrerats'));
});

test('sw.js: js/lista.js står i FILES', () => {
  const sw = las('sw.js');
  const filer = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.ok(filer.includes('./js/lista.js'));
});
