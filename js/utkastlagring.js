/* S10f (D78 tillägg 2–5, T6): utkastet efter ett avslutat pass i en egen IndexedDB-databas, suffr-utkast v1,
   lagret utkast med en enda post under nyckeln aktuellt: {version: 1, korning_id, klamt, appversion, pass, s,
   slumpade?} (utkastVidSlut i logg.js; s med ändringarna och rättningarna). Inget fält pagaende. Databasen
   exporteras inte, räknas inte i D35:s lista men stoppar återställningen (T6, aterstall.js).
   Okänd version eller trasig post är oläsbar: den står kvar, och nästa start försöker igen.
   Alla anrop görs i turordning: snabba rättningar sparar aldrig ett äldre värde sist, ett misslyckat försök
   stoppar inte nästa, och hamta väntar in skrivningar som pågår (Spara pass bygger av det senaste värdet).
   S11 (D81): det pågående passet är en egen post i samma lager, nyckeln pagaende, med ett eget fält version: 1
   (databasversionen höjs inte; posten byggs i pagaende.js). Ett läsbart pagaende från en annan körning (annat id)
   skrivs aldrig över och tas aldrig bort av en annan körning, utom med ersatt (ett nytt pass som startade innan
   startkontrollen svarat). Vid passets slut skrivs aktuellt och tas pagaende bort i samma transaktion. */
import { sparaUtkast, utkastVidSlut } from './logg.js';
import { lasbarPagaende, alder, avslutaVidSparad, pagaendeText, GRANS_MS } from './pagaende.js';

export const DB_NAMN = 'suffr-utkast';
const VERSION = 1;
const LAGER = 'utkast';
const NYCKEL = 'aktuellt';
const UTKAST_VERSION = 1;
const PAGAENDE = 'pagaende';
const PAGAENDE_VERSION = 1;

/** Fasta texter under Mer efter startsparandet (bara när utkastet står kvar). */
export const UTKAST_TEXT = Object.freeze({
  olasbar: 'Ett avslutat pass kunde inte läsas – appen försöker igen nästa gång den öppnas.',
  fel: 'Ett avslutat pass kunde inte sparas – appen försöker igen nästa gång den öppnas.',
});

/** S11: fasta texter under Mer efter startkontrollen av det pågående passet. */
export const PAGAENDE_TEXT = Object.freeze({
  olasbar: 'Ett pågående pass kunde inte läsas – det skrivs över när nästa pass startar.',
  vantar: 'Ett pågående pass väntar på att sparas – appen försöker igen nästa gång den öppnas.',
  fel: 'Ett pågående pass kunde inte läsas in – appen försöker igen nästa gång den öppnas.',
});

const arObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const lasbart = p => arObj(p) && p.version === UTKAST_VERSION && typeof p.korning_id === 'string' && p.korning_id !== ''
  && arObj(p.klamt) && arObj(p.pass) && arObj(p.s) && Array.isArray(p.s.faser);
const lasbartPagaende = p => arObj(p) && p.version === PAGAENDE_VERSION && lasbarPagaende(p);
/* Ett läsbart pagaende från en annan körning än id. */
const annans = (p, id) => lasbartPagaende(p) && p.id !== id;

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
  /* S11: flera steg i en transaktion; f(lager, svara) får en avbruten transaktion om den kastar. */
  const kedja = f => new Promise((ok, fel) => {
    let svar;
    try {
      const t = db.transaction(LAGER, 'readwrite');
      t.oncomplete = () => ok(svar);
      t.onabort = () => fel(t.error ?? new Error('transaktionen avbröts'));
      const lager = t.objectStore(LAGER);
      const steg = g => (...a) => { try { g(...a); } catch (e) { fel(e); try { t.abort(); } catch { /* redan avbruten */ } } };
      steg(f)(lager, v => { svar = v; }, steg);
    } catch (e) { fel(e); }
  });
  /* Läser pagaende i transaktionen och fortsätter med posten. */
  const medPagaende = (lager, steg, g) => { const r = lager.get(PAGAENDE); r.onsuccess = steg(() => g(r.result)); };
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
    /** S11: → {lage: 'tom'} | {lage: 'ok', post} | {lage: 'olasbar'}. */
    hamtaPagaende: () => iTur(async () => {
      const p = await tx('readonly', s => s.get(PAGAENDE));
      if (p === undefined) return { lage: 'tom' };   // inget pågående pass
      if (!lasbartPagaende(p)) return { lage: 'olasbar' };
      const { version, ...post } = p;
      return { lage: 'ok', post };
    }),
    /** S11: skriver det pågående passet. → true, eller false när ett läsbart pagaende från en annan körning står
        kvar (bara ersatt skriver över det). */
    skrivPagaende: (post, { ersatt = false } = {}) => iTur(() => kedja((lager, svara, steg) => medPagaende(lager, steg, p => {
      if (!ersatt && annans(p, post.id)) { svara(false); return; }
      lager.put({ version: PAGAENDE_VERSION, ...post }, PAGAENDE);
      svara(true);
    }))),
    /** S11: tar bort det pågående passet med id (felstart, D16); en annan körnings läsbara post står kvar. */
    taBortPagaende: id => iTur(() => kedja((lager, svara, steg) => medPagaende(lager, steg, p => {
      if (!annans(p, id)) lager.delete(PAGAENDE);
    }))),
    /** S11: passets slut – skriver aktuellt och tar bort körningen id:s pagaende i samma transaktion. Ersätter skriv
        efter slutet, så att båda aldrig finns samtidigt. */
    avsluta: (utkast, id) => iTur(() => kedja((lager, svara, steg) => {
      lager.put({ version: UTKAST_VERSION, ...utkast }, NYCKEL);
      medPagaende(lager, steg, p => { if (!annans(p, id)) lager.delete(PAGAENDE); });
    })),
    /** S11: ett pass äldre än 3 timmar. utkast null (felstart) ⇒ bara borttagning. Finns aktuellt redan står allt
        kvar ('vantar'); har posten bytts sedan den lästes står den kvar ('tom'). → 'avslutad' | 'borttagen' | 'vantar' | 'tom'. */
    avslutaGammal: (post, utkast) => iTur(() => kedja((lager, svara, steg) => {
      const a = lager.get(NYCKEL);
      a.onsuccess = steg(() => medPagaende(lager, steg, p => {
        if (!lasbartPagaende(p) || p.id !== post.id || p.sparadMs !== post.sparadMs) { svara('tom'); return; }
        if (!utkast) { lager.delete(PAGAENDE); svara('borttagen'); return; }
        if (a.result !== undefined) { svara('vantar'); return; }
        lager.put({ version: UTKAST_VERSION, ...utkast }, NYCKEL);
        lager.delete(PAGAENDE);
        svara('avslutad');
      }));
    })),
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

/** S11 (D81): vid start, efter sparaVidStart. Ett pågående pass yngre än 3 timmar ger frågan; äldre avslutas vid den
    sparade tiden och skrivs som aktuellt i samma transaktion (korning_id dras här, en gång), och anroparen kör då
    sparaVidStart en gång till; under 60 s aktiv tid tas det bort utan post. Kastar aldrig.
    → {lage: 'tom' | 'olasbar' | 'avslutad' | 'borttagen' | 'vantar' | 'fel'} | {lage: 'fraga', post, text}. */
export async function startPagaende({ utkastlagring, nuMs, uuid = () => crypto.randomUUID(), ovningar }) {
  try {
    const { lage, post } = await utkastlagring.hamtaPagaende();
    if (lage !== 'ok') return { lage };
    if (alder(post, nuMs) <= GRANS_MS) return { lage: 'fraga', post, text: pagaendeText(post, ovningar) };
    const a = avslutaVidSparad(post);
    const { utkast } = utkastVidSlut(a.kor, { slutMs: a.slutMs, tMs: a.tMs, uuid, appversion: post.appversion });
    return { lage: await utkastlagring.avslutaGammal(post, utkast) };
  } catch { return { lage: 'fel' }; }   // appen startar som vanligt
}
