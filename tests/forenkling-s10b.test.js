/* S10b (D75, D78 G1–G2): förenklingar utan ändrat beteende.
   - Mängd per varv tolkas på ett ställe: faser.js mangdFor (tal, lista med sista värdet för extra varv,
     öppen stege start + okning × varv). visning.js amrapMangd lämnar tolkningen till mangdFor.
   - De öppna fälten enligt D49 står på ett ställe: OPPNA i redigera.js; editor.js läser därifrån. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mangdFor } from '../js/faser.js';
import { amrapMangd } from '../js/visning.js';
import { OPPNA, strukturAndrad } from '../js/redigera.js';
import { andra } from '../js/editor.js';

const kalla = f => readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('mangdFor och amrapMangd ger samma tolkning: tal, lista, sista värdet för extra varv, öppen stege, null', () => {
  const fall = [[7, 4], [[3, 2], 0], [[3, 2], 1], [[3, 2], 9], [{ start: 10, okning: 2 }, 0], [{ start: 10, okning: 2 }, 5], [null, 0]];
  for (const [m, v] of fall) assert.deepStrictEqual(amrapMangd(m, v), mangdFor({ mangd: m }, v), JSON.stringify([m, v]));
  assert.equal(mangdFor({ mangd: [3, 2] }, 9), 2, 'sista värdet för extra varv');
  assert.equal(mangdFor({ mangd: [21, 15, 9] }, 2), 9);
});

test('visning.js tolkar inte mängden själv: ingen egen lista- eller stegetolkning', () => {
  const v = kalla('visning.js');
  assert.match(v, /import \{[^}]*\bmangdFor\b[^}]*\} from '\.\/faser\.js'/);
  assert.doesNotMatch(v, /m\.start \+ m\.okning/);
});

test('OPPNA: taggar på passet, varv på segmentet, mangd, kg, not och tempo_s på övningen', () => {
  assert.deepStrictEqual(OPPNA, { pass: ['taggar'], seg: ['varv'], ov: ['mangd', 'kg', 'not', 'tempo_s'] });
  assert.ok(Object.isFrozen(OPPNA));
});

test('strukturAndrad och editorn följer samma OPPNA', () => {
  const pass = { id: 'egen-1', namn: 'P', taggar: ['a'], segment: [{ typ: 'fortime', varv: 2, ovningar: [{ id: 'x', enhet: 'reps', mangd: 5, kg: 20, not: 'n', tempo_s: 300 }] }] };
  const med = (andring) => { const p = structuredClone(pass); andring(p); return p; };
  assert.equal(strukturAndrad(pass, med(p => { p.taggar = ['b']; })), false);
  assert.equal(strukturAndrad(pass, med(p => { p.segment[0].varv = 3; })), false);
  for (const f of OPPNA.ov) assert.equal(strukturAndrad(pass, med(p => { p.segment[0].ovningar[0][f] = 99; })), false, f);
  assert.equal(strukturAndrad(pass, med(p => { p.segment[0].ovningar[0].enhet = 'm'; })), true);
  // editorn: på ett låst pass görs bara ändringar i OPPNA
  const h = (typ, falt, varde) => ({ typ, falt, varde, i: 0, j: 0, kon: 'herr' });
  assert.deepStrictEqual(andra(pass, h('pass', 'taggar', 'b'), { last: true }).taggar, ['b']);
  assert.equal(andra(pass, h('seg', 'varv', '3'), { last: true }).segment[0].varv, 3);
  assert.equal(andra(pass, h('ov', 'mangd', '7'), { last: true }).segment[0].ovningar[0].mangd, 7);
  assert.equal(andra(pass, h('ov', 'kg', '25'), { last: true }).segment[0].ovningar[0].kg, 25);
  assert.equal(andra(pass, h('ov', 'enhet', 'm'), { last: true }).segment[0].ovningar[0].enhet, 'reps');
  assert.equal(andra(pass, h('pass', 'namn', 'Q'), { last: true }).namn, 'P');
  const e = kalla('editor.js');
  assert.match(e, /import \{[^}]*\bOPPNA\b[^}]*\} from '\.\/redigera\.js'/);
  assert.doesNotMatch(e, /const OPPET/);
});
