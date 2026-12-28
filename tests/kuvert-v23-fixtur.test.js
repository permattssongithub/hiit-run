/* S10a (D78): de tre exempelkuverten för v23, godkända av mottagaren 2026-12-28, och regelkontrollen för set
   (js/kontroll-set.js, regel E1–E14). Fixturerna ändras aldrig: exakt en rad utan radslut, låst sha256.
   kontrolleraSet(text) → null eller den första regeln som fäller ('set:E1' … 'set:E14'), i nummerordning.
   Varje regel har ett negativt fall byggt ur ett exempel. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';
import { kontrolleraSet } from '../js/kontroll-set.js';

const FIXTUR = {
  'andrad-vikt': [2134, 'aec245d5ffbc01f402e46607e751cbe409faac4f90d94bd170d593dcd324b582'],
  'rattat-avbruten': [2142, '23bb2c162aad296b7f6cc1e35344f39f217e0dde068cadb3d88cce3885474582'],
  'emom-amrap': [2084, 'fb66e8e8cd990883d1ec1d0dfe2acc74f5985d254f35c038e0abf9ae41062bc7'],
};
const las = n => readFileSync(new URL(`./fixtures/kuvert-v23-${n}.json`, import.meta.url));

for (const [n, [byte, sha]] of Object.entries(FIXTUR)) {
  test(`exempelkuvertet ${n}: ${byte} byte, låst sha256, en rad utan radslut, passerar båda kontrollerna`, () => {
    const b = las(n);
    assert.equal(b.length, byte);
    assert.equal(createHash('sha256').update(b).digest('hex'), sha);
    const text = b.toString('utf8');
    assert.ok(!/[\r\n]/.test(text), 'inga radslut');
    assert.equal(kontrolleraResultat(text), null);
    assert.equal(kontrolleraSet(text), null);
  });
}

/* Bygger ett negativt fall: ändra(kuvert) muterar en kopia av exemplet. */
const fall = (n, andra) => { const k = JSON.parse(las(n).toString('utf8')); andra(k); return JSON.stringify(k); };
const rad = (k, id, seg) => k.ovningar.find(r => r.id === id && (seg === undefined || r.seg === seg));

const NEGATIVA = [
  ['E1', 'set står inte sist på raden', 'andrad-vikt', k => { const r = rad(k, 'bankpress'); const s = r.set; delete r.set; r.set = s; r.extra = 1; }],
  ['E1', 'ett set med en okänd nyckel', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].rpe = 8; }],
  ['E1', 'set i fel ordning: tid_s före mangd', 'andrad-vikt', k => { const s = rad(k, 'bankpress').set; s[0] = { varv: 0, tid_s: 31.2, mangd: 5, kg: 77.5, gjord: true }; }],
  ['E1', 'gjord är inte ett sant eller falskt värde', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].gjord = 1; }],
  ['E1', 'set är inte en lista', 'andrad-vikt', k => { rad(k, 'bankpress').set = {}; }],
  ['E2', 'set.varv lika med radens varv', 'andrad-vikt', k => { rad(k, 'bankpress').set[3].varv = 4; }],
  ['E2', 'set.varv två gånger', 'andrad-vikt', k => { rad(k, 'bankpress').set[1].varv = 0; }],
  ['E2', 'set.varv fallande', 'andrad-vikt', k => { const s = rad(k, 'bankpress').set; [s[0].varv, s[1].varv] = [1, 0]; }],
  ['E2', 'set.varv är inte ett heltal', 'andrad-vikt', k => { rad(k, 'bankpress').set[1].varv = 0.5; }],
  ['E2', 'set.varv negativt', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].varv = -1; }],
  ['E3', 'klara räknar inte setet som inte är gjort', 'rattat-avbruten', k => { rad(k, 'pull-ups').klara = 3; }],
  ['E3', 'klara är färre än de gjorda seten', 'andrad-vikt', k => { rad(k, 'bankpress').klara = 3; }],
  ['E4', 'set.mangd som lista', 'andrad-vikt', k => { rad(k, 'pull-ups').set[0].mangd = [6]; }],
  ['E4', 'set.mangd som öppen stege', 'emom-amrap', k => { rad(k, 'burpees').set[0].mangd = { start: 10, okning: 0 }; }],
  ['E4', 'set.mangd som text', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].mangd = '5'; }],
  ['E5', 'gjord med mangd 0', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].mangd = 0; }],
  ['E5', 'gjord med mangd null för reps', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].mangd = null; }],
  ['E6', 'inte gjord med den planerade mängden', 'rattat-avbruten', k => { rad(k, 'rodd').set[0].mangd = 600; }],
  ['E6', 'inte gjord med planerad mängd ur listan', 'emom-amrap', k => { const r = rad(k, 'burpees'); r.set[1].gjord = false; r.klara = 2; }],
  ['E7', 'kg 0 står kvar i setet', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].kg = 0; }],
  ['E7', 'kg som text', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].kg = '77.5'; }],
  ['E8', 'tid_s med två decimaler', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].tid_s = 31.25; }],
  ['E8', 'tid_s negativ', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].tid_s = -1; }],
  ['E8', 'tid_s saknar tal', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].tid_s = null; }],
  ['E9', 'en rad utanför AMRAP utan set', 'andrad-vikt', k => { delete rad(k, 'bankpress').set; }],
  ['E10', 'EMOM: ett avbrutet set med mängd före ett senare set', 'emom-amrap', k => { const r = rad(k, 'kb-swings', 0); r.set[1].gjord = false; r.set[1].mangd = 7; r.klara = 2; }],
  ['E11', 'vila med mangd skild från tid_s', 'andrad-vikt', k => { rad(k, 'vila').set[3].mangd = 90; }],
  ['E11', 'vila_tid_s står inte sist i segmentet', 'emom-amrap', k => { k.segment[0] = { typ: 'emom', vila_tid_s: 90.4, resultat: 'ingen' }; }],
  ['E11', 'vila_tid_s med två decimaler', 'emom-amrap', k => { k.segment[0].vila_tid_s = 90.45; }],
  ['E11', 'vila_tid_s negativ', 'emom-amrap', k => { k.segment[0].vila_tid_s = -1; }],
  ['E12', 'AMRAP-rad med set', 'emom-amrap', k => { rad(k, 'air-squats').set = []; }],
  ['E13', 'löpsplitten har en annan sträcka än setet', 'emom-amrap', k => { k.lopsplittar[1].m = 400; }],
  ['E13', 'löpsplitten saknar set', 'emom-amrap', k => { k.lopsplittar[0].varv = 5; }],
  ['E14', 'kg över 1000', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].kg = 1000.5; }],
  ['E14', 'mangd över 1 000 000', 'andrad-vikt', k => { const s = rad(k, 'vila').set[0]; s.mangd = 1000001; s.tid_s = 1000001; }],
  ['E14', 'tid_s över 1 000 000', 'andrad-vikt', k => { rad(k, 'bankpress').set[0].tid_s = 1000000.1; }],
  ['E14', 'mangd negativ i ett set som inte är gjort', 'rattat-avbruten', k => { rad(k, 'rodd').set[0].mangd = -1; }],
];

for (const [regel, namn, n, andra] of NEGATIVA) {
  test(`${regel}: ${namn} fälls som set:${regel}`, () => {
    const text = fall(n, andra);
    assert.equal(kontrolleraResultat(text), null, 'kuvertet är annars godkänt');
    assert.equal(kontrolleraSet(text), `set:${regel}`);
  });
}

test('varje regel E1–E14 har minst ett negativt fall', () => {
  const regler = new Set(NEGATIVA.map(f => f[0]));
  for (let i = 1; i <= 14; i++) assert.ok(regler.has(`E${i}`), `E${i}`);
});

test('positiva gränsfall: max och partner gjorda med mangd null, inte gjord med uppmätt tid, tom lista, utan ovningar', () => {
  assert.equal(kontrolleraSet(las('rattat-avbruten').toString('utf8')), null, 'max reps gjord med null och löpning med tom lista');
  assert.equal(kontrolleraSet(fall('rattat-avbruten', k => { const r = rad(k, 'dead-hang'); r.enhet = 'partner'; delete r.max_enhet; r.set[0].mangd = null; })), null, 'partner gjord med null');
  assert.equal(kontrolleraSet(fall('andrad-vikt', k => { const r = rad(k, 'vila'); r.set[3].gjord = false; r.klara = 3; })), null, 'hoppad vila med den tid som gått');
  assert.equal(kontrolleraSet(fall('andrad-vikt', k => { delete k.ovningar; delete k.lopsplittar; })), null, 'för stort kuvert utan ovningar och lopsplittar');
  assert.equal(kontrolleraSet(fall('andrad-vikt', k => { k.ovningar[0].set = []; k.ovningar[0].klara = 0; })), null, 'raden påbörjades aldrig');
  assert.equal(kontrolleraSet(fall('emom-amrap', k => { const r = rad(k, 'kb-swings', 0); r.set[2].gjord = false; r.set[2].mangd = 7; r.klara = 2; rad(k, 'vila', 0).set.pop(); rad(k, 'vila', 0).klara = 2; })), null, 'EMOM: det sista påbörjade setet avbrutet med mängd');
  assert.equal(kontrolleraSet(fall('andrad-vikt', k => { rad(k, 'bankpress').set[0].kg = 1000; rad(k, 'bankpress').set[0].tid_s = 1000000; })), null, 'gränserna 1000 kg och 1 000 000 s godtas');
});

test('kontrolleraSet: inte JSON eller inte ett objekt ger json, ovningar som inte är en lista set:E1', () => {
  assert.equal(kontrolleraSet('{'), 'json');
  assert.equal(kontrolleraSet('[]'), 'json');
  assert.equal(kontrolleraSet(fall('andrad-vikt', k => { k.ovningar = {}; })), 'set:E1');
});

test('regeln med lägst nummer avgör när flera fäller', () => {
  assert.equal(kontrolleraSet(fall('andrad-vikt', k => { const s = rad(k, 'bankpress').set[0]; s.tid_s = 31.25; s.kg = 0; })), 'set:E7');
  assert.equal(kontrolleraSet(fall('andrad-vikt', k => { rad(k, 'bankpress').set[0].tid_s = 31.25; rad(k, 'bankpress').klara = 1; })), 'set:E3');
});
