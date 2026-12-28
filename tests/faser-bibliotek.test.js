/* js/faser.js mot hela pass/bibliotek.json (K4g). Faserantalen är härledda för hand ur
   bibliotek.json (segment, varv, rader) innan testet kördes första gången. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera, resultat } from '../js/faser.js';

const frys = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(frys); Object.freeze(o); } return o; };
const bib = frys(JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')));
const hamta = id => bib.pass.find(p => p.id === id);

test('varje pass i bibliotek.json byggs utan fel, herr och dam', () => {
  assert.ok(bib.pass.length >= 29);   // S5: alla pass i filen
  for (const p of bib.pass) for (const kon of ['herr', 'dam']) {
    const r = bygg(p, { kon });
    assert.deepStrictEqual(r.fel, [], `${p.id} ${kon}`);
    assert.ok(r.faser.length > 0, `${p.id} ${kon}`);
    assert.equal(r.timecap_s, p.timecap_s, `${p.id} timecap`);
    assert.deepStrictEqual([...new Set(r.faser.map(f => f.seg))], p.segment.map((_, i) => i), `${p.id} segmentordning`);
  }
});

test('no-way-out: 1 fortime × 4 varv × 4 rader = 16 faser, stege per varv, timecap 3600', () => {
  const { faser, timecap_s } = bygg(hamta('no-way-out'));
  assert.equal(faser.length, 16);
  assert.equal(timecap_s, 3600);
  const stege = [100, 75, 50, 25];
  assert.deepStrictEqual(faser.map(f => [f.varv, f.rad, f.typ, f.ovningar[0].id, f.ovningar[0].mangd]),
    stege.flatMap((m, v) => [[v, 0, 'upprakning', 'wall-balls', m], [v, 1, 'upprakning', 'push-ups', m], [v, 2, 'upprakning', 'air-squats', m], [v, 3, 'upprakning', 'rodd', 1000]]));
});

test('nelson: 1 emom × 6 varv × 5 rader = 30 luckor à 60 s, den sista (vila) struken, kg herr 9 / dam 6', () => {
  const herr = bygg(hamta('nelson')).faser, dam = bygg(hamta('nelson'), { kon: 'dam' }).faser;
  assert.equal(herr.length, 29);   // S10c2 (D79 "2"): viloluckan sist i passet stryks (förut 30)
  const id = ['wall-balls', 'burpee-broad-jumps', 'skierg', 'lunges', 'vila'];
  assert.deepStrictEqual(herr.map(f => [f.varv, f.rad, f.typ, f.dur_s, f.ovningar[0].id]),
    [0, 1, 2, 3, 4, 5].flatMap(v => id.map((x, r) => [v, r, 'lucka', 60, x])).slice(0, 29));
  assert.deepStrictEqual([herr[0].ovningar[0].kg, dam[0].ovningar[0].kg, herr[5].ovningar[0].kg], [9, 6, 9]);
});

/* Simulerad körning: tick var 5:e sekund, Klar på varje fas som pågick före ticket; en öppen amrap får Klar på alla
   övningar (ett varv) och sedan segmentKlar; ett summa-segment får en summa. */
function korTillSlut(faser, timecap_s) {
  let s = starta(faser, 0, { timecap_s }), t = 0;
  for (let steg = 0; steg < 20000 && !s.klart; steg++) {
    t += 5;
    const fore = s.idx;
    s = hantera(s, { typ: 'tick', t });
    if (s.klart) break;
    if (s.idx !== fore) continue;   // K5c2: en fas som tick just startat får inte Klar i samma ögonblick (0 s)
    const f = s.faser[s.idx];
    if (f.resultat === 'summa' && !(f.seg in s.summa)) s = hantera(s, { typ: 'summa', varde: 10 + f.seg });
    if (f.typ === 'amrap' && f.dur_s === undefined) {
      for (let i = 0; i < f.ovningar.length; i++) s = hantera(s, { typ: 'klar', t });
      s = hantera(s, { typ: 'segmentKlar', t });
    } else s = hantera(s, { typ: 'klar', t });
  }
  return s;
}

test('varje pass körs till slut i maskinen med simulerade tick och Klar, herr och dam', () => {
  for (const p of bib.pass) for (const kon of ['herr', 'dam']) {
    const fall = `${p.id} ${kon}`;
    const { faser, timecap_s } = bygg(p, { kon });
    const s = korTillSlut(faser, timecap_s);
    assert.equal(s.klart, true, fall);
    assert.deepStrictEqual(s.logg.map(l => l.nr), faser.map(f => f.nr), `${fall}: varje fas loggad en gång, i ordning`);
    assert.ok(s.logg.every(l => ['klar', 'tid', 'segmentKlar'].includes(l.avslut)), `${fall}: avslut`);
    const r = resultat(s);
    assert.equal(r.segment.length, p.segment.length, `${fall}: ett resultat per segment`);
    r.segment.forEach((x, i) => {
      assert.equal(x.seg, i, fall);
      if (x.resultat === 'tid') assert.ok(x.tid_s > 0, `${fall} seg ${i} tid`);
      if (x.resultat === 'varv') assert.ok(x.varv >= 1, `${fall} seg ${i} varv`);
      if (x.resultat === 'summa') assert.equal(x.summa, 10 + i, `${fall} seg ${i} summa`);
    });
    assert.ok(r.total_s > 0 && (timecap_s === undefined || r.total_s < timecap_s), fall);
  }
});
