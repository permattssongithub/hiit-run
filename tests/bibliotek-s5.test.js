/* S5 (D66): alla pass i bibliotek.json (antalet räknas ur filen) × herr/dam körs till slut som en användare
   (tick var 3:e s, Klar, Varv, summa); varje text i körvyn och sammanfattningen saknar NaN och undefined,
   och kuvertet godkänns av kontrolleraResultat och ryms (MAX_BYTE). Talen 93/76 låses i bibliotek.test.js. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { visning, resultatrader } from '../js/visning.js';
import { bygg, starta, hantera } from '../js/faser.js';
import { klam, byggKuvert, serialisera, MAX_BYTE } from '../js/resultat.js';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const OV = las('ovningar.json').ovningar, BIB = las('bibliotek.json').pass;
const T0 = Date.UTC(2027, 0, 11, 6);
const ID = '0b5c6d7e-8f90-4a1b-9c2d-3e4f5a6b7c8d';

/* Alla strängar och tal i ett värde; undefined som värde räknas som texten "undefined". */
function texter(v, ut = []) {
  if (v === undefined) ut.push('undefined');
  else if (typeof v === 'number') ut.push(String(v));
  else if (typeof v === 'string') ut.push(v);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) texter(x, ut);
  return ut;
}
const ren = (v, fall) => { for (const t of texter(v)) assert.ok(!/NaN|undefined/.test(t), `${fall}: ${t}`); };

function kor(pass, kon) {
  const ctx = { pass, ovningar: OV };
  const b = bygg(pass, { kon });
  assert.deepStrictEqual(b.fel, [], `${pass.id} ${kon}`);
  let s = starta(b.faser, 0, b), t = 0, steg = 0;
  const h = e => { s = hantera(s, e); ren(visning(s, ctx), `${pass.id} ${kon} steg ${steg}`); };
  ren(visning(s, ctx), `${pass.id} ${kon}`);
  while (!s.klart && steg++ < 20000) {
    t += 3;
    h({ typ: 'tick', t });
    if (s.klart) break;
    const f = s.faser[s.idx];
    if (f.resultat === 'summa' && !(f.seg in s.summa)) h({ typ: 'summa', varde: 7 });
    if (f.typ === 'amrap') { h({ typ: 'varv', t }); if (f.dur_s === undefined) h({ typ: 'segmentKlar', t }); }
    else if (f.typ === 'upprakning' || f.typ === 'lucka' || f.byte) h({ typ: 'klar', t });
  }
  assert.equal(s.klart, true, `${pass.id} ${kon}: passet tar slut`);
  ren(resultatrader(s, ctx), `${pass.id} ${kon} sammanfattning`);
  return s;
}

test('alla pass i biblioteket × herr/dam: körvyn utan NaN och undefined, kuvertet godkänt och ryms', () => {
  assert.ok(BIB.length >= 29);
  for (const p of BIB) for (const kon of ['herr', 'dam']) {
    const s = kor(p, kon);
    const k = byggKuvert({ s, ovningar: OV, pass: { kalla: 'bib', id: p.id, namn: p.namn }, korning_id: ID, appversion: 'syntetisk-s5',
      klamt: klam({ startMs: T0, slutMs: T0 + Math.ceil(s.total) * 1000, tickS: s.total, pausMs: 0 }) });
    const text = serialisera(k);
    assert.equal(kontrolleraResultat(text), null, `${p.id} ${kon}`);
    assert.ok(new TextEncoder().encode(text).length <= MAX_BYTE, `${p.id} ${kon}`);
    assert.ok('ovningar' in JSON.parse(text), `${p.id} ${kon}: övningarna kom med (inte bortklippta)`);
    ren(JSON.parse(text), `${p.id} ${kon} kuvert`);
  }
});
