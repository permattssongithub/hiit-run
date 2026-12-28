/* Körning med visning (K5a, T3): pass körs till slut i motorn med simulerad klocka, och
   visning() ger en giltig modell i varje steg. Pers egna pass körs bara lokalt (verktyg/provkor.mjs). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera } from '../js/faser.js';
import { migrera } from '../js/migrering.js';
import { visning } from '../js/visning.js';
import { EQUIP } from '../js/v2/data.js';
import { seedad } from './hjalp/v2original.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const schema = las('schema.json'), ovningsfil = las('ovningar.json'), ovningar = ovningsfil.ovningar;
const FARGER = ['warm', 'amrap', 'run'];

function giltig(v, fall) {
  if (v.klart) { assert.ok(Number.isInteger(v.total) && v.total >= 0, fall); return; }
  assert.ok(v && typeof v === 'object', fall);
  for (const k of ['lap', 'fas', 'klockText', 'totText', 'hint', 'spec']) assert.equal(typeof v[k], 'string', `${fall}: ${k}`);
  assert.ok(v.fas.length > 0 && v.lap.length > 0, `${fall}: rubriker`);
  assert.ok(Number.isInteger(v.klocka) && v.klocka >= 0, `${fall}: klocka ${v.klocka}`);
  assert.ok(FARGER.includes(v.farg), `${fall}: färg ${v.farg}`);
  assert.ok(Array.isArray(v.vad) && v.vad.every(r => typeof r.fore === 'string' && typeof r.text === 'string' && r.text.length > 0), `${fall}: vad`);
  assert.equal(v.track.filter(x => x.status === 'now').length, 1, `${fall}: spår`);
}

/* Tick var 3:e sekund; Klar/segmentKlar/summa som en användare; visning efter varje händelse. */
function korMedVisning(pass, kon, fall) {
  const { faser, fel, timecap_s } = bygg(pass, { kon });
  assert.deepStrictEqual(fel, [], fall);
  const ctx = { pass, ovningar };
  let s = starta(faser, 0, { timecap_s }), t = 0, steg = 0;
  const h = e => { s = hantera(s, e); giltig(visning(s, ctx), `${fall} steg ${steg}`); };
  giltig(visning(s, ctx), fall);
  while (!s.klart && steg++ < 20000) {
    t += 3;
    h({ typ: 'tick', t });
    if (s.klart) break;
    const f = s.faser[s.idx];
    if (f.resultat === 'summa' && !(f.seg in s.summa)) h({ typ: 'summa', varde: 7 });
    if (f.typ === 'amrap') { h({ typ: 'varv', t }); if (f.dur_s === undefined) h({ typ: 'segmentKlar', t }); }
    else if (f.typ === 'upprakning' || f.typ === 'lucka' || f.byte) h({ typ: 'klar', t });
  }
  assert.equal(s.klart, true, `${fall}: passet tar slut`);
  assert.deepStrictEqual(visning(s, ctx), { klart: true, total: Math.floor(s.total + 1e-9), totText: visning(s, ctx).totText }, fall);
  return s;
}

test('alla bibliotekspass × herr/dam körs till slut med giltig visning i varje steg', () => {
  const bib = las('bibliotek.json');
  assert.ok(bib.pass.length >= 29);   // S5: alla pass i filen
  for (const p of bib.pass) for (const kon of ['herr', 'dam']) korMedVisning(p, kon, `${p.id} ${kon}`);
});

/* Samma generator och frön som tests/v2-orakel.test.js (slumpaLage). */
function slumpaLage(r) {
  const valj = a => a[Math.floor(r() * a.length)];
  const heltal = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const stationer = Array.from({ length: heltal(0, 14) }, () => ({
    name: valj(['', 'Farmers carry', 'Egen <övning>', 'Devil "press"']), equip: valj(EQUIP),
    work: valj([0, 20, 60, 240, 12.5]), unit: valj(['reps', 'm', 'kcal', 'sek']), qty: valj([0, 1, 2]), kg: valj([0, 6, 12.5, 24]),
  }));
  return {
    mode: valj(['hiit', 'stations']),
    cfg: { warm: valj([0, 0, 1, 5, 2.5]), laps: heltal(1, 10), amrap: valj([1, 2, 4, 6, 1.5]), dist: valj([0, 200, 400, 800]) },
    scfg: { warm: valj([0, 5]), journey: valj(['Löpning', 'Rodd', 'Ski', 'Cykel', '']), dist: valj([0, 400, 1000]), div: valj(['m', 'f']) },
    stations: stationer,
  };
}

test('v2-standardläget och 200 orakellägen: migrerade HIIT&Run och Deadly Dozen körs till slut med giltig visning', () => {
  const lagen = [{}, ...Array.from({ length: 200 }, (_, i) => slumpaLage(seedad(i + 1)))];
  let antal = 0;
  lagen.forEach((d, i) => {
    for (const p of migrera(JSON.stringify(d), { schema, ovningar: ovningsfil }).pass) { korMedVisning(p, 'herr', `läge ${i} ${p.id}`); antal++; }
  });
  assert.ok(antal >= 300, String(antal));
});
