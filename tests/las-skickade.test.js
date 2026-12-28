/* K8 commit 4 (D49): skickadePass – egna pass (kalla mina, samma id) med en körning som tjänsten tagit
   emot: lage klar, eller slutgiltig med http 409 (inte 413/422). Mätningen: en körning av ett migrerat
   v2-pass får kalla mina och id v2-hiit-run i kuvertet, så låset träffar även det. Syntetiska data. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { skickadePass } from '../js/redigera.js';
import { migrera, PASS_ID } from '../js/migrering.js';
import { avsluta } from '../js/logg.js';
import { bygg, starta, hantera } from '../js/faser.js';
import { RAW } from './hjalp/k6r.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const post = (id, sandning, kalla = 'mina') => ({ korning_id: `${id}-${JSON.stringify(sandning)}-${kalla}`, pass: { kalla, id, namn: id }, sandning });

test('klar och slutgiltig 409 låser; 413, 422 och övriga lägen inte; bara kalla mina', () => {
  const poster = [
    post('a', { lage: 'klar', http: 201 }),
    post('b', { lage: 'slutgiltig', http: 409 }),
    post('c', { lage: 'slutgiltig', http: 413 }),
    post('d', { lage: 'slutgiltig', http: 422 }),
    post('e', { lage: 'vantar' }), post('f', { lage: 'igen', http: 503 }), post('g', { lage: 'stopp', http: 401 }),
    post('h', { lage: 'ej' }), post('i', { lage: 'ogiltig', fel: 'g1' }),
    post('l', { lage: 'igen', http: 409 }),   // konstruerat: http 409 låser bara med läget slutgiltig
    post('j', { lage: 'klar', http: 200 }, 'bib'),
    { korning_id: 'utan-pass', sandning: { lage: 'klar', http: 201 } },
    { korning_id: 'utan-sandning', pass: { kalla: 'mina', id: 'k', namn: 'k' } },
  ];
  assert.deepStrictEqual([...skickadePass(poster)].sort(), ['a', 'b']);
  assert.deepStrictEqual([...skickadePass([])], []);
});

test('mätningen: ett migrerat v2-pass körs med kalla mina och id v2-hiit-run och låses när posten är klar', () => {
  const ovningsfil = las('ovningar.json'), ovningar = ovningsfil.ovningar;
  const { pass } = migrera(RAW, { schema: las('schema.json'), ovningar: ovningsfil });
  const hiit = pass.find(p => p.id === PASS_ID.hiit);
  assert.equal(hiit.id, 'v2-hiit-run');
  const b = bygg(hiit, {});
  let s = starta(b.faser, 0, b), t = 0, steg = 0;
  while (!s.klart && steg++ < 20000) {
    t += 3;
    s = hantera(s, { typ: 'tick', t });
    if (s.klart) break;
    const f = s.faser[s.idx];
    if (f.typ === 'amrap') { s = hantera(s, { typ: 'varv', t }); if (f.dur_s === undefined) s = hantera(s, { typ: 'segmentKlar', t }); }
    else if (f.typ === 'upprakning' || f.typ === 'lucka' || f.byte) s = hantera(s, { typ: 'klar', t });
  }
  assert.equal(s.klart, true);
  const startMs = Date.UTC(2027, 4, 1, 5, 0);
  const kor = { s, pass: { kalla: 'mina', id: hiit.id, namn: hiit.namn }, startMs, paus: { pausMs: 0, sedan: null } };
  const { post: p } = avsluta(kor, { slutMs: startMs + Math.ceil(s.total) * 1000, tMs: 0, uuid: () => '0b5c6d7e-8f90-4a1b-9c2d-000000000099', appversion: 'hiitrun-v15', ovningar });
  assert.deepStrictEqual(p.pass, { kalla: 'mina', id: 'v2-hiit-run', namn: hiit.namn });
  assert.deepStrictEqual(JSON.parse(p.strang).pass, p.pass);
  assert.deepStrictEqual([...skickadePass([p])], []);
  assert.deepStrictEqual([...skickadePass([{ ...p, sandning: { lage: 'klar', http: 201 } }])], ['v2-hiit-run']);
});

test('app.js: en körning bär valt.kalla, och mina pass (även migrerade) väljs med kalla mina', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("pass: { kalla: valt.slump ? 'mina' : valt.kalla, id: p.id, namn: p.namn }"));
  assert.ok(app.includes("const p = k.kalla === 'mina' ? mina.find(x => x.id === k.id)?.pass"));
});
