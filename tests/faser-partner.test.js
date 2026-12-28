/* js/faser.js – partnerrader och alternativval (K4d). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera } from '../js/faser.js';

const frys = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(frys); Object.freeze(o); } return o; };
const kor = (s, ...h) => h.reduce((x, e) => hantera(frys(x), e), s);
const pass = (...segment) => frys({ id: 'p', namn: 'P', partner: true, segment });

test('partnerrad: räknar upp, bara Klar, märkt partner', () => {
  const { faser } = bygg(pass({ typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 50, enhet: 'reps' }, { id: 'rodd', enhet: 'partner' }] }));
  assert.deepStrictEqual(faser.map(f => [f.typ, f.ovningar[0].partner]), [['upprakning', false], ['upprakning', true]]);
  assert.ok(!('dur_s' in faser[1]));
  assert.ok(!('mangd' in faser[1].ovningar[0]));
  let s = kor(starta(faser, 0), { typ: 'klar', t: 100 }, { typ: 'tick', t: 5000 });
  assert.deepStrictEqual([s.idx, s.fasTid, s.klart], [1, 4900, false]);   // tiden avslutar inte en partnerrad
  s = kor(s, { typ: 'klar', t: 5010 });
  assert.equal(s.klart, true);
  assert.deepStrictEqual(s.logg.map(l => [l.nr, l.tid_s, l.avslut]), [[0, 100, 'klar'], [1, 4910, 'klar']]);
});

const ERG = { typ: 'intervall', varv: 2, ovningar: [
  { id: 'skierg', namn: 'Hård ski', mangd: 500, enhet: 'm', tempo_s: 110, alternativ: ['rodd', 'cykel'] },
  { id: 'vila', mangd: 60, enhet: 's' },
] };

test('alternativ byter id till tillåtet alternativ', () => {
  const { faser, fel } = bygg(pass(ERG), { alternativ: { '0/0': 'rodd' }, tempo: { rodd: 120 } });
  assert.deepStrictEqual(fel, []);
  assert.deepStrictEqual(faser.map(f => f.ovningar[0].id), ['rodd', 'vila', 'rodd']);   // S10c2: vilan sist stryks
  assert.deepStrictEqual(faser[0].ovningar[0], { id: 'rodd', ursprung: 'skierg', mangd: 500, enhet: 'm', partner: false, alternativ: ['rodd', 'cykel'], tempo_s: 120, tempoKalla: 'sparat' });
  const utan = bygg(pass(ERG)).faser[0].ovningar[0];
  assert.deepStrictEqual([utan.id, utan.namn, utan.tempo_s, utan.ursprung], ['skierg', 'Hård ski', 110, undefined]);
  assert.equal(bygg(pass(ERG), { alternativ: { '0/0': 'skierg' } }).faser[0].ovningar[0].ursprung, undefined);   // samma id = inget byte
});

test('otillåtet alternativ ger fel, ingen fas byts', () => {
  for (const [alt, text] of [
    [{ '0/0': 'lopning' }, 'segment 1, rad 1: lopning är inte ett tillåtet alternativ till skierg'],
    [{ '0/1': 'rodd' }, 'segment 1, rad 2: rodd är inte ett tillåtet alternativ till vila'],
    [{ '3/0': 'rodd' }, 'segment 4, rad 1: finns inte'],
  ]) {
    const r = bygg(pass(ERG), { alternativ: alt });
    assert.deepStrictEqual(r.faser, [], JSON.stringify(alt));
    assert.deepStrictEqual(r.fel, [{ kod: 'otillatet-alternativ', ...(text.includes('finns inte') ? { seg: 3, rad: 0 } : { seg: 0, rad: +Object.keys(alt)[0].slice(2) }), text }]);
  }
});

test('partner-wod-2-rundor ger 16 partnermärkta och vanliga faser i ordning', () => {
  const bib = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8'));
  const p = bib.pass.find(x => x.id === 'partner-wod-2-rundor');
  const { faser, fel } = bygg(frys(p));
  assert.deepStrictEqual(fel, []);
  assert.equal(faser.length, 16);
  const id = ['burpees', 'rodd', 'hrpu', 'rodd', 'box-jumps', 'rodd', 'wall-balls', 'rodd'];
  assert.deepStrictEqual(faser.map(f => [f.varv, f.rad, f.ovningar[0].id, f.ovningar[0].partner, f.typ]),
    [0, 1].flatMap(v => id.map((x, r) => [v, r, x, r % 2 === 1, 'upprakning'])));
});
