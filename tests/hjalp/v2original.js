/* Laddar v2:s originalkod ur den låsta fixturen (index.html från 23ba3d7)
   och kör den i node:vm. Används som orakel: modulerna i js/v2 ska ge
   exakt samma utfall som originalet. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export const FIXTUR = new URL('../fixtures/v2-index.html', import.meta.url);
export const FIXTUR_SHA256 = '926b28f56b7efd5aae1173a5bfb3ca5e9373c6ef3460a23fe9f0425560d8bb08';
export const TABELLER = ['BANK', 'REPS', 'PAIRS', 'EQUIP', 'SHORT', 'DD'];
export const FUNKTIONER = ['pick', 'randomBlock', 'esc', 'ddStations', 'specOf', 'fmt', 'buildPhases', 'closePhase', 'readCfg'];

/** Fixturens text med radslut normaliserade (CRLF → LF). */
export function lasFixtur() {
  return readFileSync(FIXTUR, 'utf8').replace(/\r\n/g, '\n');
}

/** Plockar ut deklarationen av `namn` ur skripttexten, eller null. */
function plocka(text, namn) {
  const rader = text.split('\n');
  const fn = rader.findIndex(r => r.startsWith(`function ${namn}(`));
  if (fn >= 0) {
    const slut = rader.findIndex((r, i) => i > fn && r === '}');
    return slut < 0 ? null : rader.slice(fn, slut + 1).join('\n');
  }
  const k = rader.findIndex(r => r.startsWith(`const ${namn} = `));
  if (k < 0) return null;
  let balans = 0;
  for (let i = k; i < rader.length; i++) {
    for (const c of rader[i]) {
      if ('[{('.includes(c)) balans++;
      else if (']})'.includes(c)) balans--;
    }
    if (balans === 0 && rader[i].trimEnd().endsWith(';')) return rader.slice(k, i + 1).join('\n');
  }
  return null;
}

/** Kör originalet. Kastar om någon förväntad tabell eller funktion saknas. */
export function laddaOriginal(text = lasFixtur()) {
  const delar = [...TABELLER, ...FUNKTIONER].map(n => [n, plocka(text, n)]);
  const saknas = delar.filter(([, kod]) => !kod).map(([n]) => n);
  if (saknas.length) throw new Error('Saknas i fixturen: ' + saknas.join(', '));

  const ctx = vm.createContext({});
  vm.runInContext(
    'var mode, cfg, scfg, stations, phases, idx, t, rounds, log, __rng = Math.random;\n' +
    'Math.random = function(){ return __rng(); };\n' +
    delar.map(([, kod]) => kod).join('\n') +
    `\nglobalThis.__api = {${[...TABELLER, ...FUNKTIONER].join(', ')}};`,
    ctx
  );
  const a = ctx.__api;
  const ut = x => structuredClone(x);   // till den här realmen, så att deepStrictEqual fungerar

  return {
    data: ut(Object.fromEntries(TABELLER.map(n => [n, a[n]]))),
    esc: s => a.esc(s),
    fmt: s => a.fmt(s),
    specOf: s => a.specOf(s),
    ddStations(div) { ctx.scfg = { div }; return ut(a.ddStations()); },
    buildPhases({ mode, cfg, scfg, stations }) {
      Object.assign(ctx, { mode, cfg, scfg, stations });
      a.buildPhases();
      return ut(ctx.phases);
    },
    logRow(phase, t, { cfg, scfg, stations, rounds }) {
      Object.assign(ctx, { phases: [phase], idx: 0, t, cfg, scfg, stations, rounds, log: [] });
      a.closePhase();
      return ctx.log.length ? ut(ctx.log[0]) : null;
    },
    randomBlock(rng) {
      ctx.__rng = rng;
      return ut(a.randomBlock());
    },
  };
}

/** Deterministisk slump (mulberry32). */
export function seedad(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let x = s;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Slump som returnerar värdena i ordning och sedan börjar om. */
export function sekvens(...v) {
  let i = 0;
  const f = () => v[i++ % v.length];
  f.anrop = () => i;
  return f;
}
