/* K9 enhet 3 (D61): övningarna i ett slumpat pass i loggposten. Fältet slumpade
   ([{namn, ovningar: [{id, namn, mangd}]}], bara amrap-blocken) läggs sist i posten bara för ett
   slumpat pass; kuvertsträngen har exakt samma fält som för ett vanligt pass (D27, D51); fältet står
   kvar efter satSandning när kön skickat posten (falsk fetch, lage klar); loggvyn visar en rad per
   block efter segmentraderna och före Tempo och Vikter. */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { avsluta } from '../js/logg.js';
import { bygg, starta, hantera } from '../js/faser.js';
import { tryck } from '../js/knappar.js';
import { slumpaPass, slumpadeFalt } from '../js/slumpa.js';
import { loggRader, loggHtml } from '../js/loggvy.js';
import { skapaKo } from '../js/synk.js';
import { miljoK8, falskFetch, VARDEN } from './hjalp/k8.js';

before(() => { process.env.TZ = 'Europe/Stockholm'; });
const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const OV = las('ovningar.json').ovningar, HR = las('bibliotek.json').pass.find(p => p.id === 'hiit-run');
const NU = new Date('2026-12-23T12:00:00Z');
function rng(fro) { let a = fro >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const SLUMP = slumpaPass(HR, { befintliga: [], ovningar: OV, rng: rng(9), slump: () => '12345678-9abc-def0-1234-56789abcdef0' });

function kor(pass, extra = {}) {
  const b = bygg(pass, { kon: 'herr', tempo: {} });
  const s = tryck(hantera(starta(b.faser, 0, b), { typ: 'tick', t: 120 }), 'sluta', 120);
  const k = { s, pass: { kalla: 'mina', id: pass.id, namn: pass.namn }, startMs: Date.UTC(2026, 11, 23, 6), paus: { pausMs: 0, sedan: null }, ...extra };
  return avsluta(k, { slutMs: Date.UTC(2026, 11, 23, 6, 2), tMs: 0, uuid: () => '0b5c6d7e-8f90-4a1b-9c2d-000000000009', appversion: 'hiitrun-v16', ovningar: OV }).post;
}

test('slumpadeFalt: bara amrap-blocken, {namn, ovningar: [{id, namn, mangd}]}', () => {
  const f = slumpadeFalt(SLUMP);
  const amrap = SLUMP.segment.filter(s => s.typ === 'amrap');
  assert.equal(f.length, 4);
  assert.deepEqual(f, amrap.map(s => ({ namn: s.namn, ovningar: s.ovningar.map(o => ({ id: o.id, namn: o.namn, mangd: o.mangd })) })));
  assert.deepEqual(Object.keys(f[0].ovningar[0]), ['id', 'namn', 'mangd']);
});

test('avsluta: slumpade sist i posten bara för slumpat pass; vanlig post oförändrad', () => {
  const vanlig = kor(HR);
  assert.ok(!('slumpade' in vanlig));
  const p = kor(SLUMP, { slumpade: slumpadeFalt(SLUMP) });
  assert.deepEqual(Object.keys(p), [...Object.keys(vanlig), 'slumpade']);
  assert.deepEqual(p.slumpade, slumpadeFalt(SLUMP));
});

test('kuvertsträngen har exakt samma fält för slumpat och vanligt pass; slumpade finns inte i strängen, de slumpade övningarna finns i ovningar (D27, D65)', () => {
  const vanlig = JSON.parse(kor(HR).strang), p = kor(SLUMP, { slumpade: slumpadeFalt(SLUMP) }), k = JSON.parse(p.strang);
  assert.deepEqual(Object.keys(k), Object.keys(vanlig));
  assert.equal(p.sandning.lage, 'vantar');
  assert.ok(!p.strang.includes('slumpade'));
  const amrap = SLUMP.segment.map((x, seg) => [x, seg]).filter(([x]) => x.typ === 'amrap');
  assert.deepStrictEqual(k.ovningar.filter(r => r.varv === null).map(r => [r.seg, r.id, r.namn, r.mangd]),
    amrap.flatMap(([x, seg]) => x.ovningar.map(o => [seg, o.id, o.namn, o.mangd])));
  assert.deepEqual(k.pass, { kalla: 'mina', id: SLUMP.id, namn: 'HIIT&Run (slumpad)' });
});

test('slumpade står kvar oförändrat efter satSandning när kön skickat posten (falsk fetch, lage klar)', { timeout: 10000 }, async () => {
  const m = await miljoK8();
  const p = kor(SLUMP, { slumpade: slumpadeFalt(SLUMP) });
  await m.loggDb.sparaKorning(p);
  await m.konfigDb.spara(VARDEN);
  const fetch = falskFetch([201]);
  await skapaKo({ loggDb: m.loggDb, konfigDb: m.konfigDb, fetch }).kor();
  assert.equal(fetch.anrop.length, 1);
  assert.equal(fetch.anrop[0].init.body, p.strang, 'strängen skickas byte-identisk utan slumpade');
  const efter = await m.loggDb.hamtaKorning(p.korning_id);
  assert.equal(efter.sandning.lage, 'klar');
  assert.deepStrictEqual(efter.slumpade, p.slumpade);
  assert.equal(efter.strang, p.strang);
});

test('loggvyn: en rad per block efter segmentraderna och före Tempo och Vikter, escapad; poster utan fältet oförändrade', () => {
  const p = { korning_id: 'k1', start: '2026-12-23T06:00:00.000Z', pass: { kalla: 'mina', id: 'egen-x', namn: 'HIIT&Run (slumpad)' }, total_tid_s: 1534, avslut: 'klar',
    segment: [{ typ: 'amrap', resultat: 'varv', varv: 3, ovningar: 1 }], tempo_s_per_km: 300, vikter: [{ id: 'x', kg: 20, antal: 1 }],
    slumpade: [{ namn: 'Block 1', ovningar: [{ id: 'goblet-squat', namn: 'Goblet squats', mangd: 10 }, { id: 'x', namn: '<X & "Y">', mangd: 12 }] }, { namn: 'Block 2', ovningar: [{ id: 'devil-press', namn: 'Devil’s press', mangd: 8 }] }],
    sandning: { lage: 'klar' } };
  const [r] = loggRader([p], NU, [{ id: 'x', namn: 'X' }]);
  assert.deepEqual(r.slumpade, ['Block 1: 10 × Goblet squats · 12 × <X & "Y">', 'Block 2: 8 × Devil’s press']);
  assert.ok(loggHtml([r]).endsWith('<div class="ex">AMRAP 3 varv + 1</div><div class="ex">Block 1: 10 × Goblet squats · 12 × &lt;X &amp; &quot;Y&quot;&gt;</div><div class="ex">Block 2: 8 × Devil’s press</div>'
    + '<div class="ex">Tempo: 5:00 min/km</div><div class="ex">Vikter: X 20 kg</div></details>'), loggHtml([r]));
  const { slumpade: _s, ...utan } = p;
  const [u] = loggRader([utan], NU, [{ id: 'x', namn: 'X' }]);
  assert.ok(!('slumpade' in u));
  assert.ok(!loggHtml([u]).includes('Block 1'));
  assert.equal(loggHtml(loggRader([{ ...utan, segment: [], tempo_s_per_km: null, vikter: [], slumpade: [{ namn: 'Block 1', ovningar: [{ id: 'a', namn: 'A', mangd: 5 }] }] }], NU)),
    '<details class="logg"><summary><b>HIIT&amp;Run (slumpad)</b><small>ons 23 dec 07:00 · 25:34 · Skickat</small></summary><div class="ex">Block 1: 5 × A</div></details>');
});

test('app.js: startaPass lägger slumpadeFalt på körningen bara för ett slumpat pass', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes("    pass: { kalla: valt.slump ? 'mina' : valt.kalla, id: p.id, namn: p.namn }, startMs: startDatum.getTime(), paus: NY_PAUS,\n    ...(valt.slump ? { slumpade: slumpadeFalt(p) } : {}) };"));
  assert.match(app, /^import \{ kanSlumpas, slumpaPass, slumpadeFalt \} from '\.\/slumpa\.js';$/m);
});
