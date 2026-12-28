/* S10f (D78 tillägg 2–5, T6): utkastet efter ett avslutat pass i en egen IndexedDB-databas, suffr-utkast v1,
   lagret utkast med en enda post under nyckeln aktuellt: {version: 1, korning_id, klamt, appversion, pass, s,
   slumpade?} (utkastVidSlut i logg.js; s med ändringarna och rättningarna). Inget fält pagaende. Databasen
   exporteras inte, räknas inte i D35:s lista men stoppar återställningen (T6, aterstall.js).
   Okänd version eller trasig post är oläsbar: den står kvar, och nästa start försöker igen.
   Alla anrop görs i turordning: snabba rättningar sparar aldrig ett äldre värde sist, ett misslyckat försök
   stoppar inte nästa, och hamta väntar in skrivningar som pågår (Spara pass bygger av det senaste värdet). */
import { sparaUtkast } from './logg.js';

export const DB_NAMN = 'suffr-utkast';
const VERSION = 1;
const LAGER = 'utkast';
const NYCKEL = 'aktuellt';
const UTKAST_VERSION = 1;

/** Fasta texter under Mer efter startsparandet (bara när utkastet står kvar). */
export const UTKAST_TEXT = Object.freeze({
  olasbar: 'Ett avslutat pass kunde inte läsas – appen försöker igen nästa gång den öppnas.',
  fel: 'Ett avslutat pass kunde inte sparas – appen försöker igen nästa gång den öppnas.',
});

const arObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const lasbart = p => arObj(p) && p.version === UTKAST_VERSION && typeof p.korning_id === 'string' && p.korning_id !== ''
  && arObj(p.klamt) && arObj(p.pass) && arObj(p.s) && Array.isArray(p.s.faser);

/** Öppnar (och skapar vid behov) suffr-utkast. → Promise<utkastlagring>. Förkastas om IndexedDB saknas. */
export function oppna(idb = globalThis.indexedDB) {
  return new Promise((ok, fel) => {
    if (!idb) { fel(new Error('IndexedDB saknas')); return; }
    const req = idb.open(DB_NAMN, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LAGER)) db.createObjectStore(LAGER);
    };
    req.onsuccess = () => ok(utkastlagring(req.result));
    req.onerror = () => fel(req.error);
    req.onblocked = () => fel(new Error('IndexedDB blockerad'));
  });
}

function utkastlagring(db) {
  const tx = (lage, f) => new Promise((ok, fel) => {
    let svar;
    try {
      const t = db.transaction(LAGER, lage);
      t.oncomplete = () => ok(svar);
      t.onabort = () => fel(t.error ?? new Error('transaktionen avbröts'));
      const req = f(t.objectStore(LAGER));
      req.onsuccess = () => { svar = req.result; };
    } catch (e) { fel(e); }
  });
  let ko = Promise.resolve();
  const iTur = f => {
    const p = ko.then(f);   // ko förkastas aldrig (raden under)
    ko = p.catch(() => {});
    return p;
  };
  return {
    db,
    stang: () => db.close(),
    /** → {lage: 'tom'} | {lage: 'ok', utkast} | {lage: 'olasbar'}. */
    hamta: () => iTur(async () => {
      const p = await tx('readonly', s => s.get(NYCKEL));
      if (p === undefined) return { lage: 'tom' };
      if (!lasbart(p)) return { lage: 'olasbar' };
      const { version, ...utkast } = p;
      return { lage: 'ok', utkast };
    }),
    /** Skriver utkastet (ersätter det som fanns). */
    skriv: utkast => iTur(() => tx('readwrite', s => s.put({ version: UTKAST_VERSION, ...utkast }, NYCKEL))),
    taBort: () => iTur(() => tx('readwrite', s => s.delete(NYCKEL))),
  };
}

/** Vid start, innan kön körs och Hem ritas: ett utkast som står kvar sparas som det är (med rättningarna) och tas
    sedan bort; finns korning_id redan i loggen tas bara utkastet bort. Kastar aldrig; vid fel står utkastet kvar.
    → {lage: 'tom' | 'sparad' | 'fanns' | 'olasbar' | 'fel'}. */
export async function sparaVidStart({ utkastlagring, logglagring, ovningar }) {
  try {
    const r = await utkastlagring.hamta();
    if (r.lage !== 'ok') return { lage: r.lage };
    if (await logglagring.hamtaKorning(r.utkast.korning_id)) {
      await utkastlagring.taBort();
      return { lage: 'fanns' };
    }
    await logglagring.sparaKorning(sparaUtkast({ utkast: r.utkast }, { ovningar }).post);
    await utkastlagring.taBort();
    return { lage: 'sparad' };
  } catch {
    return { lage: 'fel' };
  }
}
