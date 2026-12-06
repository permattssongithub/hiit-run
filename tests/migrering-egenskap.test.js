/* Egenskapstest: 300 seedade v2-lägen. Båda passen klarar kontrollen, och segmenten och
   raderna motsvarar v2:s buildPhases en till en (grunden för passmotorn i K4). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrera, PASS_ID } from '../js/migrering.js';
import { buildPhases, normCfg, randomBlock, ddStations } from '../js/v2/logik.js';
import { BANK, DD, EQUIP } from '../js/v2/data.js';
import { kontrollera } from '../js/kontroll.js';
import { seedad } from './hjalp/v2original.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const schema = las('schema.json'), ovningar = las('ovningar.json');
const JOURNEYS = ['Löpning', 'Rodd', 'Ski', 'Cykel'];

function lage(rng) {
  const av = a => a[Math.floor(rng() * a.length)];
  const namn = () => av(['', '  ', 'Flygande mattor', 'goblet SQUATS', ...BANK.map(b => b[0]), ...DD.map(d => d[0])]);
  const cfg = { warm: av([0, 0, 5, 2.5, '3', '']), laps: av([1, 2, 4, 7, 10, 12, 0, '3']), amrap: av([1, 1.33, 4, '5', 2.5]), dist: av([0, 400, 800, 1200.5]) };
  const blocks = Array.from({ length: av([0, 1, 4, 10]) }, () =>
    rng() < 0.6 ? randomBlock(rng) : Array.from({ length: av([0, 1, 2, 3]) }, () => ({ reps: av([0, 5, 10, 12.5]), name: namn() })));
  const scfg = { warm: av([0, 5, 1.5]), journey: av([...JOURNEYS, '', 'Simning']), dist: av([0, 250, 400]), div: av(['m', 'f', 'x']) };
  const stations = rng() < 0.3 ? [] : rng() < 0.5 ? ddStations(scfg.div) :
    Array.from({ length: av([1, 3, 12]) }, () => ({ name: namn(), equip: av([...EQUIP, 'Rep']), work: av([0, 20, 60.5, 240]), unit: av(['reps', 'm', 'kcal', 'sek', 'x']), qty: av([0, 1, 2]), kg: av([0, 0, 12.5, 24]) }));
  return { mode: av(['hiit', 'stations']), cfg, blocks, scfg, stations };
}

/* v2:s effektiva scfg efter load() + readScfg() (fälten i DOM:en). */
const effScfg = s => ({ warm: Math.max(0, +s.warm || 0), journey: JOURNEYS.includes(s.journey) ? s.journey : '', dist: Math.max(0, +s.dist || 0), div: s.div });

test('300 seedade v2-lägen: kontrollen godkänner, faserna motsvarar buildPhases', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const d = lage(seedad(seed));
    const r = migrera(JSON.stringify(d), { schema, ovningar });
    const fall = `seed ${seed}`;
    assert.ok(!r.rapport.some(x => x.kod === 'kontroll'), fall);
    assert.deepStrictEqual(kontrollera({ schema: 1, pass: r.pass }, schema, ovningar), [], fall);

    const cfg = normCfg(d.cfg);
    const h = r.pass.find(p => p.id === PASS_ID.hiit);
    const vantatH = buildPhases({ mode: 'hiit', cfg }).map(p => p.type === 'amrap' ? `amrap ${p.block}` : p.type);
    const fickH = h.segment.map(s => s.typ === 'intervall' ? 'warm' : s.typ === 'amrap' ? `amrap ${+s.namn.slice(6) - 1}` : 'run');
    assert.deepStrictEqual(fickH, vantatH, fall);
    for (const s of h.segment.filter(s => s.typ === 'amrap')) assert.equal(s.tid_s, Math.round(cfg.amrap * 60), fall);

    const scfg = effScfg(d.scfg);
    const stations = d.stations.length ? d.stations : ddStations(d.scfg.div);
    const vantatD = buildPhases({ mode: 'stations', scfg, stations })
      .filter(p => p.type !== 'labour' || +stations[p.st].work > 0)
      .map(p => p.type === 'labour' ? `labour ${(stations[p.st].name ?? '').trim() || `Station ${p.st + 1}`}` : p.type);
    const s = r.pass.find(p => p.id === PASS_ID.dd);
    const fickD = !s ? [] : s.segment.flatMap(g => g.typ === 'intervall' ? ['warm'] : g.ovningar.map(o => o.namn === undefined ? 'journey' : `labour ${o.namn.trim()}`));
    assert.deepStrictEqual(fickD, vantatD, fall);
  }
});
