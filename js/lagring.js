/* Lagring i telefonen: IndexedDB-databasen hiitrun3 (egna pass och metadata).
   Läser eller skriver aldrig localStorage – v2:s hiitrun2 rörs inte härifrån.
   Lagret pass: {id, pass, kalla, skapad} (nyckel id). Lagret meta: {namn, varde} (nyckel namn). */

export const DB_NAMN = 'hiitrun3';
const VERSION = 1;

const vanta = req => new Promise((ok, fel) => { req.onsuccess = () => ok(req.result); req.onerror = () => fel(req.error); });

/** Öppnar (och skapar vid behov) databasen. → Promise<lagring>. Förkastas om IndexedDB saknas. */
export function oppna(idb = globalThis.indexedDB) {
  return new Promise((ok, fel) => {
    if (!idb) { fel(new Error('IndexedDB saknas')); return; }
    const req = idb.open(DB_NAMN, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('pass')) db.createObjectStore('pass', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'namn' });
    };
    req.onsuccess = () => ok(lagring(req.result));
    req.onerror = () => fel(req.error);
    req.onblocked = () => fel(new Error('IndexedDB blockerad'));
  });
}

function lagring(db) {
  const las = (lager, f) => {
    const tx = db.transaction(lager, 'readonly');
    return vanta(f(tx.objectStore(lager)));
  };
  return {
    db,
    stang: () => db.close(),
    hamtaPass: async id => (await las('pass', s => s.get(id))) ?? null,
    allaPass: () => las('pass', s => s.getAll()),
    hamtaMeta: async namn => (await las('meta', s => s.get(namn)))?.varde ?? null,
    dumpa: async () => ({ pass: await las('pass', s => s.getAll()), meta: await las('meta', s => s.getAll()) }),
    /** S7 (D67): tar bort en metapost (inte null), så att D35:s tomkontroll blir som innan den skrevs. */
    taBortMeta(namn) {
      return new Promise((ok, fel) => {
        const tx = db.transaction('meta', 'readwrite');
        tx.oncomplete = () => ok();
        tx.onabort = () => fel(tx.error ?? new Error('transaktionen avbröts'));
        tx.objectStore('meta').delete(namn);
      });
    },

    /** Skriver pass och meta i EN transaktion: allt eller inget.
        villkor = {passId: JSON-sträng av väntat pass | null (får inte finnas)}; avviker
        något förkastas skrivningen med fel.kod = 'konflikt' och ingenting ändras. */
    skrivAtomiskt({ pass = [], meta = [], villkor = {} }) {
      return new Promise((ok, fel) => {
        const tx = db.transaction(['pass', 'meta'], 'readwrite');
        const ps = tx.objectStore('pass'), ms = tx.objectStore('meta');
        let orsak = null;
        const avbryt = e => { if (!orsak) { orsak = e; try { tx.abort(); } catch { /* redan avbruten */ } } };
        tx.oncomplete = () => ok();
        tx.onabort = () => fel(orsak ?? tx.error ?? new Error('transaktionen avbröts'));
        tx.onerror = ev => { ev?.preventDefault?.(); avbryt(tx.error ?? ev?.target?.error ?? new Error('skrivfel')); };
        const skriv = () => {
          try {
            for (const p of pass) ps.put(p);
            for (const m of meta) ms.put(m);
          } catch (e) { avbryt(e); }
        };
        const id = Object.keys(villkor);
        if (!id.length) { skriv(); return; }
        let kvar = id.length;
        for (const k of id) {
          const req = ps.get(k);
          req.onsuccess = () => {
            if (orsak) return;
            const nu = req.result === undefined ? null : JSON.stringify(req.result.pass);
            if (nu !== villkor[k]) {
              const e = new Error(`passet ${k} har ändrats`);
              e.kod = 'konflikt';
              avbryt(e);
              return;
            }
            if (--kvar === 0) skriv();
          };
        }
      });
    },

    /** K7 (D39): raderar ett eget pass på riktigt och tar bort det ur fast och senast, i EN
        transaktion över pass och meta. → true om passet fanns. Annan meta rörs inte. */
    taBortPass(id) {
      return new Promise((ok, fel) => {
        const tx = db.transaction(['pass', 'meta'], 'readwrite');
        const ps = tx.objectStore('pass'), ms = tx.objectStore('meta');
        const avPasset = x => x?.kalla === 'mina' && x?.id === id;
        let fanns = false;
        tx.oncomplete = () => ok(fanns);
        tx.onabort = () => fel(tx.error ?? new Error('transaktionen avbröts'));
        const rp = ps.get(id);
        rp.onsuccess = () => { fanns = rp.result !== undefined; if (fanns) ps.delete(id); };
        const rf = ms.get('fast');
        rf.onsuccess = () => { if (avPasset(rf.result?.varde)) ms.delete('fast'); };
        const rs = ms.get('senast');
        rs.onsuccess = () => {
          const s = rs.result?.varde;
          if (Array.isArray(s) && s.some(avPasset)) ms.put({ namn: 'senast', varde: s.filter(x => !avPasset(x)) });
        };
      });
    },
  };
}

/** Ber webbläsaren göra lagringen beständig. → true | false | null (stöds inte). */
export async function begarBestandig(nav = globalThis.navigator) {
  const s = nav?.storage;
  if (!s || typeof s.persist !== 'function') return null;
  try {
    if (typeof s.persisted === 'function' && await s.persisted()) return true;
    return (await s.persist()) === true;
  } catch {
    return false;
  }
}
