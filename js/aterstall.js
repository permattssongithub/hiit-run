/* K6R: återställning från exportfil (D34–D36). Bara till en tom app, ingen sammanslagning.
   Hela filen valideras innan något skrivs. */
import { sha256 } from './k3.js';
import { PIP_NYCKEL } from './logglagring.js';

/** Exportfilens toppfält (k3.byggExport med logglagring), exakt dessa. */
export const FALT = ['format', 'version', 'skapad', 'hiitrun2_raw', 'hiitrun2_sha256', 'indexeddb', 'logg', 'tempo'];

function fel(kod, text) {
  const e = new Error(text);
  e.kod = kod;
  return e;
}
const arObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const unika = (lista, f) => new Set(lista.map(f)).size === lista.length;
const har = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function tolka(text) {
  try { return JSON.parse(text); } catch { return undefined; }
}

const passOk = p => arObj(p) && typeof p.id === 'string' && arObj(p.pass);
const metaOk = m => arObj(m) && typeof m.namn === 'string' && har(m, 'varde');
function loggOk(p) {
  if (!arObj(p) || typeof p.korning_id !== 'string' || typeof p.strang !== 'string') return false;
  const k = tolka(p.strang);
  return arObj(k) && k.korning_id === p.korning_id;
}
const tempoOk = t => arObj(t) && typeof t.nyckel === 'string';

/** Läser och validerar en exportfil. → {data, sammanfattning: {pass, loggposter, tempoposter, v2}}.
    Kastar ett fel med kod (json, format, version, falt, kalla, sha256, indexeddb, logg, tempo);
    första felet i den ordningen vinner. Skriver ingenting. */
export async function lasAterstallning(text) {
  const d = typeof text === 'string' ? tolka(text) : undefined;
  if (!arObj(d)) throw fel('json', 'Filen är inte en JSON-export.');
  if (d.format !== 'hiitrun-export') throw fel('format', 'Filen är inte en SUFFR-export (format).');
  if (d.version !== 1) throw fel('version', 'Exportens version stöds inte.');
  const nycklar = Object.keys(d);
  if (nycklar.length !== FALT.length || !FALT.every(k => har(d, k)) || typeof d.skapad !== 'string')
    throw fel('falt', 'Exporten har inte rätt fält (gjord före K6, med logg och tempo?).');
  const raw = d.hiitrun2_raw;
  if (raw !== null && typeof raw !== 'string') throw fel('kalla', 'v2-datan i exporten är varken text eller tom.');
  const vantad = raw === null ? null : await sha256(raw);
  if (d.hiitrun2_sha256 !== vantad) throw fel('sha256', 'v2-datans kontrollsumma stämmer inte.');
  const idb = d.indexeddb;
  if (!arObj(idb) || Object.keys(idb).length !== 2 || !Array.isArray(idb.pass) || !Array.isArray(idb.meta)
    || !idb.pass.every(passOk) || !unika(idb.pass, p => p.id) || !idb.meta.every(metaOk) || !unika(idb.meta, m => m.namn))
    throw fel('indexeddb', 'Egna pass och metadata i exporten är ofullständiga.');
  if (!Array.isArray(d.logg) || !d.logg.every(loggOk) || !unika(d.logg, p => p.korning_id))
    throw fel('logg', 'Loggen i exporten är ofullständig eller saknas.');
  if (!Array.isArray(d.tempo) || !d.tempo.every(tempoOk) || !unika(d.tempo, t => t.nyckel))
    throw fel('tempo', 'Tempominnet i exporten är ofullständigt eller saknas.');
  return {
    data: d,
    sammanfattning: { pass: idb.pass.length, loggposter: d.logg.length, tempoposter: d.tempo.length, v2: raw !== null },
  };
}

/** Tom-kontrollen (D35). → null när appen är tom, annars den första icke-tomma källan:
    'hiitrun2' | 'pass' | 'meta' | 'logg' | 'tempo', eller 'lagring' om något inte går att läsa.
    S9h: 'pip' när den enda posten i tempo är inställningen Pip även i tyst läge (den finns bara när valet är på).
    S10f (T6): 'utkast' när ett avslutat pass väntar på att sparas i suffr-utkast (även oläsbart); utkastlagring
    utelämnad = ingen kontroll (som förut), null eller läsfel = 'lagring'.
    S11 (D81): 'pagaende' när ett pågående pass finns i suffr-utkast (även oläsbart). */
export async function tomOrsak({ lasKalla, lagring, logglagring, utkastlagring }) {
  let raw;
  try { raw = lasKalla(); } catch { return 'lagring'; }
  if (raw !== null && raw !== undefined) return 'hiitrun2';
  if (!lagring || !logglagring) return 'lagring';
  if (utkastlagring !== undefined) {
    let u;
    try { u = await utkastlagring.hamta(); } catch { return 'lagring'; }
    if (u.lage !== 'tom') return 'utkast';
    let g;
    try { g = await utkastlagring.hamtaPagaende(); } catch { return 'lagring'; }
    if (g.lage !== 'tom') return 'pagaende';
  }
  let h3, lg;
  try { h3 = await lagring.dumpa(); lg = await logglagring.dumpa(); } catch { return 'lagring'; }
  if (h3.pass.length) return 'pass';
  if (h3.meta.length) return 'meta';
  if (lg.logg.length) return 'logg';
  if (lg.tempo.length) return lg.tempo.every(t => t.nyckel === PIP_NYCKEL) ? 'pip' : 'tempo';
  return null;
}

/* Lägger till posterna ({lager: [post]}) i EN transaktion med add: en befintlig nyckel avbryter
   hela transaktionen, så ingenting som fanns skrivs över. */
function laggTill(db, lager) {
  return new Promise((ok, nej) => {
    try {
      const tx = db.transaction(Object.keys(lager), 'readwrite');
      tx.oncomplete = () => ok();
      tx.onabort = () => nej(tx.error ?? new Error('transaktionen avbröts'));
      tx.onerror = () => { /* avbryts av sig själv; onabort förkastar */ };
      for (const [namn, poster] of Object.entries(lager)) for (const p of poster) tx.objectStore(namn).add(p);
    } catch (e) { nej(e); }
  });
}

/* Tar bort exakt de nycklar ({lager: [nyckel]}) som återställningen själv lade till. */
function taBort(db, lager) {
  return new Promise((ok, nej) => {
    try {
      const tx = db.transaction(Object.keys(lager), 'readwrite');
      tx.oncomplete = () => ok();
      tx.onabort = () => nej(tx.error ?? new Error('städningen avbröts'));
      for (const [namn, nycklar] of Object.entries(lager)) for (const k of nycklar) tx.objectStore(namn).delete(k);
    } catch (e) { nej(e); }
  });
}

/** Återställer en exportfil till en tom app (D35, D36). Ordning: validera → tom-kontroll →
    hiitrun3 (pass, meta) → suffr-logg (logg, tempo) → hiitrun2 (sist, bara om den inte är null)
    → begarBestandig. Misslyckas en skrivning tas det återställningen lagt till bort igen.
    → {ok: true, sammanfattning, bestandig} | {ok: false, kod, fel} | {ok: false, vagran}
      | {ok: false, kod: 'skrivning', fel, stadat}. vidSteg(namn) anropas efter varje databas (tester). */
export async function aterstall({ text, lasKalla, lagring, logglagring, utkastlagring, storage, begarBestandig = async () => null, vidSteg = () => {} }) {
  let last;
  try { last = await lasAterstallning(text); } catch (e) { return { ok: false, kod: e?.kod ?? 'json', fel: String(e?.message ?? e) }; }
  const orsak = await tomOrsak({ lasKalla, lagring, logglagring, utkastlagring });
  if (orsak) return { ok: false, vagran: orsak };
  const d = last.data;
  const skrivna = [];
  try {
    await laggTill(lagring.db, { pass: d.indexeddb.pass, meta: d.indexeddb.meta });
    skrivna.push([lagring.db, { pass: d.indexeddb.pass.map(p => p.id), meta: d.indexeddb.meta.map(m => m.namn) }]);
    await vidSteg('hiitrun3');
    await laggTill(logglagring.db, { logg: d.logg, tempo: d.tempo });
    skrivna.push([logglagring.db, { logg: d.logg.map(p => p.korning_id), tempo: d.tempo.map(t => t.nyckel) }]);
    await vidSteg('suffr-logg');
    if (d.hiitrun2_raw !== null) storage.setItem('hiitrun2', d.hiitrun2_raw);
  } catch (e) {
    let stadat = true;
    for (const [db, lager] of skrivna.reverse()) {
      try { await taBort(db, lager); } catch { stadat = false; }
    }
    return { ok: false, kod: 'skrivning', fel: String(e?.message ?? e), stadat };
  }
  let bestandig = null;
  try { bestandig = await begarBestandig(); } catch { bestandig = null; }
  return { ok: true, sammanfattning: last.sammanfattning, bestandig };
}

/* Texter för Mer (krav 1, tillägg 2). */
const KALLTEXT = {
  hiitrun2: 'v2-data finns redan (hiitrun2)',
  pass: 'egna pass finns redan (pass)',
  meta: 'metadata finns redan (meta), t.ex. efter Exportera, Fäst eller ett startat pass',
  logg: 'loggposter finns redan (logg)',
  tempo: 'tempo eller enhetsval finns redan (tempo)',
  pip: 'Pip även i tyst läge är på (tempo) – stäng av den under Mer och försök igen',
  utkast: 'Ett pass väntar på att sparas – öppna appen igen',
  pagaende: 'Ett pass pågår – öppna appen och fortsätt eller avsluta det',
  lagring: 'lagringen går inte att läsa (lagring)',
};

/** Bekräftelsefrågan före återställningen. */
export const fragaText = s => `Återställ ${s.pass} pass, ${s.loggposter} loggposter, ${s.tempoposter} tempoposter, ${s.v2 ? 'v2-data finns' : 'ingen v2-data'}? Appen måste vara tom; ingenting slås ihop.`;

/** Beskedet efter ett försök. */
export function resultatText(r) {
  if (r.ok) {
    const s = r.sammanfattning;
    return `Återställt: ${s.pass} pass, ${s.loggposter} loggposter, ${s.tempoposter} tempoposter${s.v2 ? ', v2-data' : ''}. Exportera nu och jämför med filen.`;
  }
  if (r.vagran) return `Appen är inte tom: ${KALLTEXT[r.vagran] ?? r.vagran}. Inget har skrivits.`;
  if (r.kod === 'skrivning') {
    return `Återställningen misslyckades: ${r.fel}. ${r.stadat ? 'Det som hann skrivas är borttaget – appen är tom igen.' : 'Allt som skrevs kunde inte tas bort – appen är inte tom.'}`;
  }
  return `Filen kan inte återställas (${r.kod}): ${r.fel}`;
}
