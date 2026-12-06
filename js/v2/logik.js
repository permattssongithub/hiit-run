/* HIIT&Run v2 – ren logik, utbruten ur index.html (23ba3d7) utan beteendeändring.
   Globala tillstånd har blivit parametrar; slumpen kan injiceras. */
import { BANK, REPS, PAIRS, SHORT, DD } from './data.js';

export const pick = (a, rng = Math.random) => a[Math.floor(rng()*a.length)];

export function randomBlock(rng = Math.random){
  const [a,b] = pick(PAIRS, rng);
  const ex = c => { const o = pick(BANK.filter(x=>x[1]===c), rng); return {reps:pick(REPS[c], rng), name:o[0]}; };
  const one = ex(a), two = ex(b);
  return two.name === one.name ? randomBlock(rng) : [one, two];
}

export const esc = s => String(s).replace(/"/g,'&quot;').replace(/</g,'&lt;');

export const fmt = s => `${String(Math.floor(s/60)).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`;

/* Klämningen i readCfg: rådata (strängar från fälten) → cfg. */
export function normCfg(raw){
  return {
    warm:  Math.max(0, +raw.warm  || 0),
    laps:  Math.min(10, Math.max(1, +raw.laps || 1)),
    amrap: Math.max(1, +raw.amrap || 4),
    dist:  Math.max(0, +raw.dist  || 0),
  };
}

export function ddStations(div){
  const f = div === 'f';
  return DD.map(r => ({
    name:r[0], equip:r[1], work:r[2], unit:r[3],
    qty: f ? r[6] : r[4], kg: f ? r[7] : r[5]
  }));
}

export function specOf(s){
  const bits = [];
  bits.push(`${s.work} ${s.unit}`);
  if(s.equip === 'Kroppsvikt') bits.push('Kroppsvikt');
  else{
    if(s.kg) bits.push(`${s.qty||1} \u00d7 ${s.kg} kg`);
    bits.push(SHORT[s.equip] ? `${s.equip}` : s.equip);
  }
  return bits.join(' \u00b7 ');
}

export function buildPhases({mode, cfg, scfg, stations}){
  const phases = [];
  if(mode === 'hiit'){
    if(cfg.warm > 0) phases.push({type:'warm', dur:cfg.warm*60});
    for(let i=0;i<cfg.laps;i++){
      phases.push({type:'amrap', dur:cfg.amrap*60, block:i});
      if(cfg.dist > 0) phases.push({type:'run', block:i});
    }
  } else {
    if(scfg.warm > 0) phases.push({type:'warm', dur:scfg.warm*60});
    stations.forEach((s,i)=>{
      if(scfg.journey && scfg.dist > 0) phases.push({type:'journey', st:i});
      phases.push({type:'labour', st:i});
    });
  }
  return phases;
}

/* Loggdelen av closePhase: raden för en avslutad fas, eller null. */
export function logRow(p, t, {cfg, scfg, stations, rounds}){
  if(p.type === 'run')     return {label:`Löpning ${p.block+1} \u00b7 ${cfg.dist} m`, val:fmt(t), j:true};
  if(p.type === 'amrap')   return {label:`Block ${p.block+1}`, val:`${rounds[p.block]||0} varv`};
  if(p.type === 'journey') return {label:`Journey ${p.st+1} \u00b7 ${scfg.dist} m`, val:fmt(t), j:true};
  if(p.type === 'labour')  return {label:`${p.st+1}. ${stations[p.st].name || 'Station'}`, val:fmt(t)};
  return null;
}
