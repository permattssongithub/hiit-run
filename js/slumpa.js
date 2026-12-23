/* K9 enhet 1 (D61): Slumpa alla för HIIT&Run i SUFFR. Ren modul: ingen DOM och ingen lagring.
   Blocken dras med v2:s randomBlock (banken finns bara i js/v2/data.js); bara övningarna i
   amrap-segmenten byts, allt annat följer med. Det slumpade passet sparas aldrig i Mina pass. */
import { randomBlock } from './v2/logik.js';
import { forslagsId } from './lista.js';
import { nyttId } from './redigera.js';
import { hittaOvning } from './ovningar.js';

export const SLUMP_NAMN = 'HIIT&Run (slumpad)';

/** HIIT&Run (förslaget, egna kopior och migrerade v2-hiit-run) med minst ett amrap-segment. */
export const kanSlumpas = pass => forslagsId(pass) === 'hiit-run' && (pass.segment ?? []).some(s => s.typ === 'amrap');

/** Nytt passobjekt: nytt id (nyttId), namnet SLUMP_NAMN, fran_forslag hiit-run, ett randomBlock per amrap-segment.
    Indata ändras inte. Kastar fast fel om passet inte kan slumpas eller en övning saknas i biblioteket. */
export function slumpaPass(pass, { befintliga = [], ovningar, rng = Math.random, slump } = {}) {
  if (!kanSlumpas(pass)) throw new Error('Passet kan inte slumpas.');
  const segment = pass.segment.map(s => {
    if (s.typ !== 'amrap') return structuredClone(s);
    const ovn = randomBlock(rng).map(b => {
      const id = hittaOvning(ovningar, b.name);
      if (id === null) throw new Error('En övning i slumpningen saknas i biblioteket.');
      return { id, namn: b.name, mangd: b.reps, enhet: 'reps' };
    });
    return { ...structuredClone(s), ovningar: ovn };
  });
  return { ...structuredClone(pass), id: nyttId(befintliga, slump), namn: SLUMP_NAMN, fran_forslag: 'hiit-run', segment };
}

/** K9 enhet 3: det lokala loggfältet slumpade – amrap-blockens övningar och mängder (aldrig i kuvertet). */
export const slumpadeFalt = pass => pass.segment.filter(s => s.typ === 'amrap')
  .map(s => ({ namn: s.namn, ovningar: s.ovningar.map(o => ({ id: o.id, namn: o.namn, mangd: o.mangd })) }));
