/* K6R: återställning från exportfil (D34–D36). Bara till en tom app, ingen sammanslagning.
   Hela filen valideras innan något skrivs. */
import { sha256 } from './k3.js';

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
    'hiitrun2' | 'pass' | 'meta' | 'logg' | 'tempo', eller 'lagring' om något inte går att läsa. */
export async function tomOrsak({ lasKalla, lagring, logglagring }) {
  let raw;
  try { raw = lasKalla(); } catch { return 'lagring'; }
  if (raw !== null && raw !== undefined) return 'hiitrun2';
  if (!lagring || !logglagring) return 'lagring';
  let h3, lg;
  try { h3 = await lagring.dumpa(); lg = await logglagring.dumpa(); } catch { return 'lagring'; }
  if (h3.pass.length) return 'pass';
  if (h3.meta.length) return 'meta';
  if (lg.logg.length) return 'logg';
  if (lg.tempo.length) return 'tempo';
  return null;
}
