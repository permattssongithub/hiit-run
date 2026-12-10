/* K5c2 (D15): HIIT&Run och Deadly Dozen som förslag i biblioteket. Deterministiskt, inga slumptal:
   den riktiga migrera() körs på ett syntetiskt v2-tillstånd med v2:s standardinställningar.
   HIIT&Run: block i (0–3) använder PAIRS[i]; varje övning = nästa oanvända i sin kategori ur BANK
   (BANK:s ordning), reps = REPS[kategori][0]. Deadly Dozen: ddStations('m').
   Id:na "hiit-run" och "deadly-dozen" byts aldrig (F5).

   Importomgång (regel 9):  node verktyg/forslag_v2.mjs
   skriver lokalt/k5c2-forslag.json och lokalt/k5c2-forslag-ovningar.json och visar passen kompakt.
   Efter Pers ok:  python verktyg/importera_omgang.py lokalt/k5c2-forslag.json lokalt/k5c2-forslag-ovningar.json */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BANK, PAIRS, REPS } from '../js/v2/data.js';
import { ddStations } from '../js/v2/logik.js';
import { migrera } from '../js/migrering.js';

const CFG = { warm: 5, laps: 4, amrap: 4, dist: 800 };
const SCFG = { warm: 5, journey: 'Löpning', dist: 400, div: 'm' };
const KALLA = 'Standard från v2';
const FORSLAG = [
  { namn: 'HIIT&Run', id: 'hiit-run', taggar: ['hiit'] },
  { namn: 'Deadly Dozen', id: 'deadly-dozen', taggar: ['stationer'] },
];

/** v2-tillståndet som rå sträng, som v2:s save() skriver det. */
export function syntetisktV2() {
  const anvanda = {};
  const blocks = PAIRS.slice(0, CFG.laps).map(par => par.map(kat => {
    const n = anvanda[kat] ?? 0;
    anvanda[kat] = n + 1;
    const [name] = BANK.filter(([, k]) => k === kat)[n];
    return { name, reps: REPS[kat][0] };
  }));
  return JSON.stringify({ mode: 'hiit', cfg: CFG, blocks, scfg: SCFG, stations: ddStations(SCFG.div) });
}

/** Kastar om migrera() gav någon notis utom avrundning, eller om någon övning blev "egen". */
export function granska(rapport, pass) {
  const notiser = rapport.filter(x => x.kod !== 'avrundad-tid');
  if (notiser.length) throw new Error(`migrera() gav notiser: ${notiser.map(x => `${x.kod} · ${x.plats}: ${x.text}`).join('; ')}`);
  for (const p of pass) for (const s of p.segment) for (const o of s.ovningar)
    if (o.id === 'egen') throw new Error(`${p.id}: övningen ${JSON.stringify(o.namn)} blev egen`);
}

/** → [HIIT&Run, Deadly Dozen] som bibliotekspass. ctx = {schema, ovningar}. */
export function forslagV2(ctx) {
  const r = migrera(syntetisktV2(), ctx);
  granska(r.rapport, r.pass);
  return FORSLAG.map(f => {
    const p = r.pass.find(x => x.namn === f.namn);
    if (!p) throw new Error(`migrera() gav inget pass ${f.namn}`);
    return { id: f.id, namn: f.namn, taggar: [...f.taggar], kalla: KALLA, segment: p.segment };
  });
}

const mangd = o => (o.enhet === 'max' ? `max ${o.max_enhet}` : `${o.mangd} ${o.enhet}`);
const vikt = o => (o.kg ? ` (${o.antal ?? 1}×${o.kg} kg${o.redskap ? `, ${o.redskap}` : ''})` : o.redskap ? ` (${o.redskap})` : '');

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
  const pass = forslagV2({ schema: las('schema.json'), ovningar: las('ovningar.json') });
  const skriv = (f, d) => writeFileSync(new URL(`../lokalt/${f}`, import.meta.url), JSON.stringify(d, null, 2) + '\n');
  skriv('k5c2-forslag.json', { schema: 1, pass });
  skriv('k5c2-forslag-ovningar.json', { ovningar: [] });
  for (const p of pass) {
    console.log(`${p.namn} (${p.id}) · taggar ${p.taggar.join(', ')} · ${p.kalla}`);
    for (const s of p.segment) {
      const huvud = [s.typ, s.namn, s.tid_s ? `${s.tid_s} s` : ''].filter(Boolean).join(' · ');
      console.log(`  ${huvud}: ${s.ovningar.map(o => `${o.namn ?? o.id} [${o.id}] ${mangd(o)}${vikt(o)}`).join(', ')}`);
    }
  }
  console.log('Skrivet: lokalt/k5c2-forslag.json, lokalt/k5c2-forslag-ovningar.json');
}
