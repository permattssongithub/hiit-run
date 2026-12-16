/* K7 e (D4, D41): sökning i passlistan. Ren modul. Delord i passets namn, taggar, övningsnamn
   (radens eget namn och övningens namn i ovningar.json) och övningens alias, normaliserat som
   ovningar.js (gemener, ingen diakritik). Varje ord i frågan måste träffa något fält. */
import { normalisera } from './ovningar.js';

function falt(pass, ovningar) {
  const ut = [pass.namn, ...(pass.taggar ?? [])];
  for (const s of pass.segment ?? []) {
    for (const r of s.ovningar ?? []) {
      const o = ovningar.find(x => x.id === r.id);
      ut.push(r.namn, o?.namn, ...(o?.alias ?? []));
    }
  }
  return ut.filter(t => typeof t === 'string').map(normalisera);
}

/** true om varje ord i frågan finns som delsträng i något av passets fält. Tom fråga ⇒ true. */
export function matchar(pass, fraga, ovningar = []) {
  const ord = normalisera(String(fraga ?? '')).split(' ').filter(Boolean);
  if (!ord.length) return true;
  const f = falt(pass, ovningar);
  return ord.every(w => f.some(t => t.includes(w)));
}

/** Passen som matchar, samma objekt i samma ordning. */
export function sokPass(lista, fraga, ovningar = []) {
  return lista.filter(p => matchar(p, fraga, ovningar));
}
