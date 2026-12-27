/* K6: loggen och tempominnet i en egen IndexedDB-databas, suffr-logg (D19). hiitrun3 och
   localStorage (hiitrun2) rörs aldrig härifrån.
   Lagret logg: loggposter (nyckel korning_id). Lagret tempo: {nyckel, tempo} där nyckel är
   "kalla:id" för ett pass (tempo = {övnings-id: s/km}), och "global:enhet" {nyckel, enhet}
   för valet min/km–km/h (D25). */

export const DB_NAMN = 'suffr-logg';
const VERSION = 1;
export const ENHET_NYCKEL = 'global:enhet';
/* S9f (D72 "b"): inställningen Pip även i tyst läge, {nyckel: 'global:pip', pa}; saknas eller ogiltig = av.
   S9h: posten finns bara när valet är på. */
export const PIP_NYCKEL = 'global:pip';
const ENHETER = ['minkm', 'kmh'];

const vanta = req => new Promise((ok, fel) => { req.onsuccess = () => ok(req.result); req.onerror = () => fel(req.error); });

/** Öppnar (och skapar vid behov) suffr-logg. → Promise<logglagring>. Förkastas om IndexedDB saknas. */
export function oppna(idb = globalThis.indexedDB) {
  return new Promise((ok, fel) => {
    if (!idb) { fel(new Error('IndexedDB saknas')); return; }
    const req = idb.open(DB_NAMN, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('logg')) db.createObjectStore('logg', { keyPath: 'korning_id' });
      if (!db.objectStoreNames.contains('tempo')) db.createObjectStore('tempo', { keyPath: 'nyckel' });
    };
    req.onsuccess = () => ok(logglagring(req.result));
    req.onerror = () => fel(req.error);
    req.onblocked = () => fel(new Error('IndexedDB blockerad'));
  });
}

function logglagring(db) {
  const las = (lager, f) => vanta(f(db.transaction(lager, 'readonly').objectStore(lager)));
  const skriv = (lager, f) => new Promise((ok, fel) => {
    const tx = db.transaction(lager, 'readwrite');
    let svar, orsak = null;
    tx.oncomplete = () => ok(svar);
    tx.onabort = () => fel(orsak ?? tx.error ?? new Error('transaktionen avbröts'));
    tx.onerror = ev => {   // t.ex. add med befintligt korning_id: hela transaktionen avbryts
      ev?.preventDefault?.();
      orsak = orsak ?? ev?.target?.error ?? tx.error ?? new Error('skrivfel');
      try { tx.abort(); } catch { /* redan avbruten */ }
    };
    try { f(tx.objectStore(lager), v => { svar = v; }, e => { orsak = e; tx.abort(); }); } catch (e) { orsak = e; try { tx.abort(); } catch { /* redan avbruten */ } }
  });
  const allaTempo = () => las('tempo', s => s.getAll());
  return {
    db,
    stang: () => db.close(),

    /** Lägger till en loggpost. Finns korning_id redan förkastas anropet och den första står kvar. */
    sparaKorning: post => skriv('logg', s => { s.add(post); }),
    /** Alla loggposter, äldst först. */
    allaKorningar: async () => (await las('logg', s => s.getAll())).sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0)),
    hamtaKorning: async id => (await las('logg', s => s.get(id))) ?? null,
    /** Byter bara postens sandning; strängen och allt annat står kvar. */
    satSandning: (id, sandning) => skriv('logg', (s, svara, avbryt) => {
      const req = s.get(id);
      req.onsuccess = () => {
        if (req.result === undefined) { avbryt(new Error(`körningen ${id} finns inte`)); return; }
        s.put({ ...req.result, sandning });
      };
    }),

    hamtaTempo: async nyckel => (await las('tempo', s => s.get(nyckel)))?.tempo ?? null,
    sparaTempo: (nyckel, tempo) => {
      if (typeof nyckel !== 'string' || nyckel.startsWith('global:')) return Promise.reject(new Error('ogiltig passnyckel'));
      return skriv('tempo', s => { s.put({ nyckel, tempo }); });
    },
    /** K7 (D39): raderar ett pass tempominne; enhetsvalet (global:) rörs aldrig. */
    taBortTempo: nyckel => {
      if (typeof nyckel !== 'string' || nyckel.startsWith('global:')) return Promise.reject(new Error('ogiltig passnyckel'));
      return skriv('tempo', s => { s.delete(nyckel); });
    },
    hamtaEnhet: async () => {
      const e = (await las('tempo', s => s.get(ENHET_NYCKEL)))?.enhet;
      return ENHETER.includes(e) ? e : 'minkm';
    },
    hamtaPip: async () => (await las('tempo', s => s.get(PIP_NYCKEL)))?.pa === true,
    /* S9h (D35): PÅ skriver posten, AV tar bort den – så att appen är tom igen när valet står på av. */
    sparaPip: pa => (typeof pa === 'boolean' ? skriv('tempo', s => { if (pa) s.put({ nyckel: PIP_NYCKEL, pa }); else s.delete(PIP_NYCKEL); }) : Promise.reject(new Error('ogiltigt värde'))),
    sparaEnhet: enhet => (ENHETER.includes(enhet) ? skriv('tempo', s => { s.put({ nyckel: ENHET_NYCKEL, enhet }); }) : Promise.reject(new Error('okänd enhet'))),

    dumpa: async () => ({ logg: await las('logg', s => s.getAll()), tempo: await allaTempo() }),
  };
}
