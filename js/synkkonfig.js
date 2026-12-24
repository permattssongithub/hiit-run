/* K8 (D45, D48, D52): synkens konfiguration i en egen IndexedDB-databas, suffr-synk v1, lagret
   konfig med en enda post {adress, testadress, token, konfigId}. Adresserna anges hela (https);
   appen bygger inga sökvägar. konfigId är en slumpad UUID som byts vid varje ändring av någon
   adress eller token och vid Ta bort (posten står då kvar med null). Databasen exporteras inte
   och räknas inte i återställningens tomkontroll. F6: värdena lämnar aldrig modulen i fel eller
   text; felen är fasta texter och token visas bara maskerad. */

export const DB_NAMN = 'suffr-synk';
const VERSION = 1;
const LAGER = 'konfig';
const NYCKEL = 'synk';
const DAGENS = 'dagens';   // S4 (D64): senast hämtade Dagens pass, samma lager, exporteras inte
const MASK = '••••••••';

const vanta = req => new Promise((ok, fel) => { req.onsuccess = () => ok(req.result); req.onerror = () => fel(req.error); });
const text = v => (typeof v === 'string' ? v.trim() : '');

/** true för en hel https-adress utan inloggningsuppgifter. */
export function giltigAdress(s) {
  if (!text(s)) return false;
  let u;
  try { u = new URL(text(s)); } catch { return false; }
  return u.protocol === 'https:' && u.hostname !== '' && u.username === '' && u.password === '';
}

/** Token maskerad: samma tecken oavsett längd; tom text utan token. */
export const maskera = token => (text(token) ? MASK : '');

/** true när både adressen för resultat och token finns. */
export const konfigurerad = k => Boolean(k?.adress && k?.token);

/** Öppnar (och skapar vid behov) suffr-synk. → Promise<synkkonfig>. Förkastas om IndexedDB saknas. */
export function oppna(idb = globalThis.indexedDB) {
  return new Promise((ok, fel) => {
    if (!idb) { fel(new Error('IndexedDB saknas')); return; }
    const req = idb.open(DB_NAMN, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LAGER)) db.createObjectStore(LAGER);
    };
    req.onsuccess = () => ok(synkkonfig(req.result));
    req.onerror = () => fel(req.error);
    req.onblocked = () => fel(new Error('IndexedDB blockerad'));
  });
}

function synkkonfig(db) {
  const hamta = async () => (await vanta(db.transaction(LAGER, 'readonly').objectStore(LAGER).get(NYCKEL))) ?? null;
  const skriv = post => new Promise((ok, fel) => {
    const tx = db.transaction(LAGER, 'readwrite');
    tx.oncomplete = () => ok(post);
    tx.onabort = () => fel(new Error('Konfigurationen kunde inte sparas.'));
    tx.objectStore(LAGER).put(post, NYCKEL);
    if (post.adress === null) tx.objectStore(LAGER).delete(DAGENS);   // Ta bort tar även Dagens pass
  });
  return {
    db,
    stang: () => db.close(),
    hamta,

    /** Sparar adresserna och token (blanksteg runt tas bort). Oförändrade värden behåller konfigId,
        annars nytt. Ogiltiga värden förkastas med fast text och ingenting skrivs. */
    spara: async ({ adress, testadress, token }, uuid = () => crypto.randomUUID()) => {
      if (!giltigAdress(adress)) throw new Error('Adressen för resultat måste vara en hel https-adress.');
      if (!giltigAdress(testadress)) throw new Error('Adressen för test måste vara en hel https-adress.');
      if (!text(token)) throw new Error('Token saknas.');
      const ny = { adress: text(adress), testadress: text(testadress), token: text(token) };
      const fore = await hamta();
      const samma = fore !== null && fore.adress === ny.adress && fore.testadress === ny.testadress && fore.token === ny.token;
      return skriv({ ...ny, konfigId: samma ? fore.konfigId : uuid() });
    },

    /** S4: senast hämtade Dagens pass {datum, plan, pass}, eller null. */
    hamtaDagens: async () => (await vanta(db.transaction(LAGER, 'readonly').objectStore(LAGER).get(DAGENS))) ?? null,

    /** S4: sparar svaret bara om konfigurationen finns och har konfigId – kontroll och skrivning i EN
        transaktion, så att ett svar aldrig skrivs efter Ta bort eller byte av adress eller token. → true | false */
    sparaDagens: (svar, konfigId) => new Promise((ok, fel) => {
      const tx = db.transaction(LAGER, 'readwrite'), lager = tx.objectStore(LAGER);
      let sparat = false;
      tx.oncomplete = () => ok(sparat);
      tx.onabort = () => fel(new Error('Dagens pass kunde inte sparas.'));
      const req = lager.get(NYCKEL);
      req.onsuccess = () => {
        if (konfigurerad(req.result) && req.result.konfigId === konfigId) { lager.put(svar, DAGENS); sparat = true; }
      };
    }),

    /** Ta bort: adresserna och token blir null, konfigId byts; Dagens pass skrivs bort. */
    taBort: (uuid = () => crypto.randomUUID()) => skriv({ adress: null, testadress: null, token: null, konfigId: uuid() }),
  };
}
