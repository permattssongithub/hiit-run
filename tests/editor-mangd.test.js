/* K7 F1: en tillagd övning får sin mängd ur fältet och passet går att spara. Text som inte går att
   läsa som tal visas som den skrevs och går att rätta; bara en öppen stege låses. Riktiga
   pass/bibliotek.json, schema.json och ovningar.json. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { andra, editorHtml } from '../js/editor.js';
import { kopieraForslag, kontrolleraEget } from '../js/redigera.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const BIB = las('bibliotek.json').pass;
const SCHEMA = las('schema.json');
const OV = las('ovningar.json').ovningar;
const CTX = { ovningar: OV, kon: 'herr' };

const mangdFalt = (u, i, j) => editorHtml(u, CTX).match(new RegExp(`<input data-h="ov" data-i="${i}" data-j="${j}" data-falt="mangd"[^>]*>`))[0];
const ov = (u, i, j, falt, varde) => andra(u, { typ: 'ov', i, j, falt, varde, kon: 'herr' });

function andreMedSlade() {
  let u = kopieraForslag(BIB.find(p => p.id === 'andre'), []);
  u = andra(u, { typ: 'ovNy', i: 0, id: 'sled-push' });
  return [u, u.segment[0].ovningar.length - 1];
}

test('André: lägg till Släde – push, mängd 50 m, 150 kg → omritad 50 och passet går att spara', () => {
  let [u, j] = andreMedSlade();
  u = ov(u, 0, j, 'mangd', '50');
  u = ov(u, 0, j, 'enhet', 'm');
  u = ov(u, 0, j, 'kg', '150');
  assert.deepEqual(u.segment[0].ovningar[j], { id: 'sled-push', enhet: 'm', mangd: 50, kg: 150 });
  assert.match(mangdFalt(u, 0, j), /value="50">$/);
  assert.deepEqual(kontrolleraEget(u, SCHEMA, OV), []);
});

test('oläsbar text visas som den skrevs, låses inte och går att rätta till 50', () => {
  for (const text of ['50m', '50 m', '50,', 'abc']) {
    let [u, j] = andreMedSlade();
    u = ov(u, 0, j, 'mangd', text);
    assert.equal(u.segment[0].ovningar[j].mangd, text);
    const f = mangdFalt(u, 0, j);
    assert.ok(!f.includes('undefined'), f);
    assert.ok(!f.includes('disabled'), f);
    assert.ok(f.includes(`value="${text}"`), f);
    assert.notEqual(kontrolleraEget(u, SCHEMA, OV).length, 0);
    u = ov(u, 0, j, 'mangd', '50');
    assert.equal(u.segment[0].ovningar[j].mangd, 50);
    assert.deepEqual(kontrolleraEget(u, SCHEMA, OV), []);
  }
});

test('segment med varv: tillagd övning med tal eller en lista per varv sparas; fel längd fälls', () => {
  const p = BIB.find(x => x.segment.some(s => s.typ === 'fortime' && s.varv >= 3));
  const i = p.segment.findIndex(s => s.typ === 'fortime' && s.varv >= 3);
  const varv = p.segment[i].varv;
  let u = andra(kopieraForslag(p, []), { typ: 'ovNy', i, id: 'sled-push' });
  const j = u.segment[i].ovningar.length - 1;
  const lista = Array.from({ length: varv }, (_, k) => 10 * (varv - k));
  const v = ov(u, i, j, 'mangd', lista.join('-'));
  assert.deepEqual(v.segment[i].ovningar[j].mangd, lista);
  assert.match(mangdFalt(v, i, j), new RegExp(`value="${lista.join('-')}">$`));
  assert.deepEqual(kontrolleraEget(v, SCHEMA, OV), []);
  assert.deepEqual(kontrolleraEget(ov(u, i, j, 'mangd', '50'), SCHEMA, OV), []);
  const kort = ov(u, i, j, 'mangd', lista.slice(1).join('-'));
  assert.deepEqual(kontrolleraEget(kort, SCHEMA, OV).map(f => f.kod), ['stege-langd']);
});

test('öppen stege är fortfarande låst och orörd', () => {
  const u = { id: 'egen-x', namn: 'x', segment: [{ typ: 'amrap', ovningar: [{ id: 'burpees', enhet: 'reps', mangd: { start: 2, okning: 2 } }] }] };
  assert.match(mangdFalt(u, 0, 0), /value="2\+2" disabled>$/);
  assert.deepEqual(ov(u, 0, 0, 'mangd', '50').segment[0].ovningar[0].mangd, { start: 2, okning: 2 });
});
