/* K7 F2: felen vid Spara som begriplig svenska. felTexter (editor.js) översätter kontrolleraEgets fel
   (riktiga schema.json och ovningar.json) till "Segment 1, övning 3 (Släde – push): …"; samma text
   visas en gång. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { felTexter } from '../js/editor.js';
import { kontrolleraEget } from '../js/redigera.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const SCHEMA = las('schema.json');
const OV = las('ovningar.json').ovningar;
const pass = (segment, extra = {}) => ({ id: 'egen-0123456789ab', namn: 'Prov', segment, ...extra });
const BURP = { id: 'burpees', enhet: 'reps', mangd: 10 };
const texter = p => felTexter(kontrolleraEget(p, SCHEMA, OV), p, OV);

test('minItems: segment utan övningar och pass utan segment', () => {
  assert.deepEqual(texter(pass([{ typ: 'fortime', ovningar: [BURP] }, { typ: 'fortime', ovningar: [] }])), ['Segment 2 saknar övningar']);
  assert.deepEqual(texter(pass([])), ['Passet saknar segment']);
});

test('oneOf på mängden: plats med övningens nummer och namn', () => {
  const p = pass([{ typ: 'fortime', ovningar: [BURP, BURP, { id: 'sled-push', enhet: 'm', mangd: '50 m' }] }]);
  assert.deepEqual(texter(p), ['Segment 1, övning 3 (Släde – push): mängden måste vara ett tal eller en lista med ett värde per varv']);
});

test('required: mängd som saknas och EMOM utan intervall', () => {
  assert.deepEqual(texter(pass([{ typ: 'fortime', ovningar: [{ id: 'burpees', enhet: 'reps' }] }])), ['Segment 1, övning 1 (Burpees): mängden saknas']);
  assert.deepEqual(texter(pass([{ typ: 'emom', ovningar: [BURP] }])), ['Segment 1: intervallet saknas']);
});

test('type: varv, tid, tidstak och vikt som text; tomt namn och ogiltig tagg', () => {
  const p = pass([{ typ: 'fortime', varv: 'tre', tid_s: 'x', ovningar: [{ ...BURP, kg: 'tung' }] }], { namn: '', timecap_s: 'y', taggar: ['x!'] });
  assert.deepEqual(texter(p), [
    'Passet saknar namn',
    'Passet: taggarna får bara innehålla bokstäver, siffror och bindestreck',
    'Passet: tidstaket måste vara ett tal i minuter, större än 0',
    'Segment 1: varven måste vara ett heltal större än 0',
    'Segment 1: tiden måste vara ett tal i minuter, större än 0',
    'Segment 1, övning 1 (Burpees): vikten måste vara ett tal större än 0',
  ]);
});

test('kontrollens egna fel: stegens längd och övriga med plats först', () => {
  assert.deepEqual(texter(pass([{ typ: 'fortime', varv: 3, ovningar: [{ ...BURP, mangd: [21, 15] }] }])),
    ['Segment 1, övning 1 (Burpees): mängden har 2 värden men segmentet har 3 varv']);
  assert.deepEqual(texter(pass([{ typ: 'intervall', ovningar: [BURP] }])), ['Segment 1: intervall utan någon tidsstyrd övning']);
});

test('samma text visas en gång; okänt schemafel får fältet och sökvägen', () => {
  const p = pass([{ typ: 'fortime', ovningar: [{ id: 'burpees', enhet: 'reps' }] }]);
  const f = kontrolleraEget(p, SCHEMA, OV);
  assert.deepEqual(felTexter([...f, ...f], p, OV), ['Segment 1, övning 1 (Burpees): mängden saknas']);
  assert.deepEqual(felTexter([{ sokvag: 'pass/0/segment/0/resultat', kod: 'schema:enum', text: '-' }], p, OV),
    ['Segment 1: resultatet är ogiltigt (pass/0/segment/0/resultat)']);
});

test('app.js: Spara visar felTexter, inte sökvägarna', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes("alert(`Passet sparas inte:\\n${felTexter(fel, red.utkast, bib.ovningar).slice(0, 8).map(t => `• ${t}`).join('\\n')}`);"));
  assert.ok(!app.includes('${f.sokvag}: ${f.text}'));
  assert.match(app, /^import \{ felTexter \} from '\.\/editor\.js';$/m);
});
