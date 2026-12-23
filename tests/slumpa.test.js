/* K9 enhet 1 (D61): js/slumpa.js – Slumpa alla för HIIT&Run i SUFFR. Ren modul: v2:s randomBlock
   (ingen kopia av banken), bara övningarna i amrap-blocken byts, nytt id, namn "HIIT&Run (slumpad)",
   fran_forslag hiit-run. Fast rng (mulberry32) i alla tester; bibliotekets filer läses bara som data. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kanSlumpas, slumpaPass, SLUMP_NAMN } from '../js/slumpa.js';
import { randomBlock } from '../js/v2/logik.js';
import { BANK } from '../js/v2/data.js';
import { kontrolleraEget } from '../js/redigera.js';
import { migrera } from '../js/migrering.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const BIB = las('bibliotek.json').pass, SCHEMA = las('schema.json'), OVJ = las('ovningar.json'), OV = OVJ.ovningar;
const HR = BIB.find(p => p.id === 'hiit-run');
function rng(fro) {
  let a = fro >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const slumpId = () => 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const v2pass = () => { const p = migrera(JSON.stringify({}), { schema: SCHEMA, ovningar: OVJ }).pass.find(x => x.id === 'v2-hiit-run'); delete p.fran_forslag; return p; };

test('kanSlumpas: hiit-run, v2-hiit-run utan fran_forslag och kopior ja; utan amrap, deadly-dozen och andra amrap-förslag nej', () => {
  assert.equal(kanSlumpas(HR), true);
  const v2 = v2pass();
  assert.equal(v2.fran_forslag, undefined);
  assert.equal(kanSlumpas(v2), true);
  assert.equal(kanSlumpas({ ...HR, id: 'egen-1', fran_forslag: 'hiit-run' }), true);
  assert.equal(kanSlumpas({ ...HR, segment: HR.segment.filter(s => s.typ !== 'amrap') }), false);
  assert.equal(kanSlumpas({ ...HR, id: 'egen-2', fran_forslag: 'deadly-dozen' }), false);
  const andra = BIB.filter(p => p.id !== 'hiit-run');
  assert.ok(andra.filter(p => p.segment.some(s => s.typ === 'amrap')).length >= 6);
  for (const p of andra) assert.equal(kanSlumpas(p), false, p.id);
});

test('slumpaPass: varje amrap-block är exakt det randomBlock ger för samma rng, i segmentordning', () => {
  for (const fro of [1, 7, 42, 2026]) {
    const ny = slumpaPass(HR, { befintliga: [], ovningar: OV, rng: rng(fro), slump: slumpId });
    const r = rng(fro);
    const amrap = ny.segment.filter(s => s.typ === 'amrap');
    assert.equal(amrap.length, 4);
    for (const s of amrap) assert.deepEqual(s.ovningar.map(o => [o.namn, o.mangd]), randomBlock(r).map(b => [b.name, b.reps]), String(fro));
  }
});

test('slumpaPass: rader {id via hittaOvning, namn v2-text, mangd reps, enhet reps}; Devil’s press ger devil-press', () => {
  const sett = new Map();
  for (let fro = 0; fro < 400; fro++)
    for (const s of slumpaPass(HR, { befintliga: [], ovningar: OV, rng: rng(fro), slump: slumpId }).segment.filter(x => x.typ === 'amrap'))
      for (const o of s.ovningar) {
        assert.deepEqual(Object.keys(o), ['id', 'namn', 'mangd', 'enhet']);
        assert.equal(o.enhet, 'reps');
        assert.ok(Number.isInteger(o.mangd) && o.mangd > 0);
        sett.set(o.namn, o.id);
      }
  assert.equal(sett.get('Devil’s press'), 'devil-press');
  assert.equal(sett.size, BANK.length, 'alla 28 namn i banken förekommer');
  for (const [namn, id] of sett) assert.ok(OV.some(o => o.id === id), `${namn} → ${id}`);
});

test('slumpaPass: nytt id via nyttId (krock ger annat id), namn och fran_forslag; uppvärmning, block, tider och löpning orörda', () => {
  const id1 = slumpaPass(HR, { befintliga: [], ovningar: OV, rng: rng(1), slump: slumpId }).id;
  assert.equal(id1, 'egen-aaaaaaaabbbb');
  let n = 0;
  const ny = slumpaPass(HR, { befintliga: [id1, 'hiit-run'], ovningar: OV, rng: rng(1), slump: () => (n++ === 0 ? slumpId() : '11111111-2222-3333-4444-555555555555') });
  assert.equal(ny.id, 'egen-111111112222');
  assert.equal(ny.namn, 'HIIT&Run (slumpad)');
  assert.equal(SLUMP_NAMN, 'HIIT&Run (slumpad)');
  assert.equal(ny.fran_forslag, 'hiit-run');
  assert.deepEqual(ny.segment.map(s => s.typ), HR.segment.map(s => s.typ));
  HR.segment.forEach((s, i) => {
    const { ovningar: _a, ...rest } = s, { ovningar: _b, ...nyRest } = ny.segment[i];
    assert.deepEqual(nyRest, rest, `segment ${i}`);
    if (s.typ !== 'amrap') assert.deepEqual(ny.segment[i].ovningar, s.ovningar, `segment ${i} orört`);
  });
  const { segment: _s, id: _i, namn: _n, fran_forslag: _f, ...ovrigt } = ny, { segment: _s2, id: _i2, namn: _n2, ...hrOvrigt } = HR;
  assert.deepEqual(ovrigt, hrOvrigt);
});

test('slumpaPass: indata orörd', () => {
  const fore = structuredClone(HR), ovFore = structuredClone(OV);
  const ny = slumpaPass(HR, { befintliga: [], ovningar: OV, rng: rng(3), slump: slumpId });
  ny.segment[1].ovningar[0].mangd = 999;
  assert.deepStrictEqual(HR, fore);
  assert.deepStrictEqual(OV, ovFore);
});

test('slumpaPass: 200 frön klarar kontrolleraEget mot schemat och ovningar.json', () => {
  for (let fro = 0; fro < 200; fro++)
    assert.deepEqual(kontrolleraEget(slumpaPass(HR, { befintliga: [], ovningar: OV, rng: rng(fro), slump: slumpId }), SCHEMA, OV), [], String(fro));
});

test('slumpaPass: v2-hiit-run (migrerat, utan fran_forslag) slumpas', () => {
  const v2 = v2pass(), fore = structuredClone(v2);
  const ny = slumpaPass(v2, { befintliga: ['v2-hiit-run'], ovningar: OV, rng: rng(5), slump: slumpId });
  assert.equal(ny.fran_forslag, 'hiit-run');
  assert.notEqual(ny.id, 'v2-hiit-run');
  const r = rng(5);
  for (const s of ny.segment.filter(x => x.typ === 'amrap')) assert.deepEqual(s.ovningar.map(o => o.namn), randomBlock(r).map(b => b.name));
  assert.deepStrictEqual(v2, fore);
  assert.deepEqual(kontrolleraEget(ny, SCHEMA, OV), []);
});

test('slumpaPass: pass som inte kan slumpas och övning som saknas ger fast fel', () => {
  assert.throws(() => slumpaPass(BIB.find(p => p.id === 'deadly-dozen'), { befintliga: [], ovningar: OV, rng: rng(1), slump: slumpId }), { message: 'Passet kan inte slumpas.' });
  const utan = OV.filter(o => o.id !== 'devil-press');
  let traff = false;
  for (let fro = 0; fro < 400 && !traff; fro++) {
    try { slumpaPass(HR, { befintliga: [], ovningar: utan, rng: rng(fro), slump: slumpId }); } catch (e) { assert.equal(e.message, 'En övning i slumpningen saknas i biblioteket.'); traff = true; }
  }
  assert.ok(traff, 'Devil’s press drogs och felet kom');
});
