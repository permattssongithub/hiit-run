/* K7 c (D38, D44): modellen för egna pass. Ren modul: ingen DOM och ingen lagring.
   Ett eget pass får ett id som aldrig krockar med mina pass eller biblioteket; en kopia av ett
   förslag bär fran_forslag (D15, lista.js). Fält som editorn inte visar (alternativ, öppna stegar,
   partner, kg för det andra könet) följer med orörda. */
import { kontrollera } from './kontroll.js';

const djup = x => JSON.parse(JSON.stringify(x));

/* K8 (D49): låset gäller strukturen, inte belastningen. Ett eget pass är låst när en körning av det
   (kalla mina, samma id) har lage klar, eller slutgiltig med http 409. */

/** Id för låsta egna pass ur loggposterna. */
export function skickadePass(poster) {
  const tagen = s => s?.lage === 'klar' || (s?.lage === 'slutgiltig' && s.http === 409);
  return new Set(poster.filter(p => p.pass?.kalla === 'mina' && tagen(p.sandning)).map(p => p.pass.id));
}

/** Får strukturen ändras? Utan skickade true (K7); null = loggen kunde inte läsas ⇒ låst. */
export const kanAndraStruktur = (pass, skickade) => (skickade === undefined ? true : skickade !== null && !skickade.has(pass.id));

/** Belastningen (mängd, kg, not, tempo_s, varv) och taggarna får alltid ändras. */
export const kanAndraBelastning = _pass => true;

/** De öppna fälten på ett låst pass (D49), på ett ställe: editorn och strukturAndrad läser härifrån (S10b). */
export const OPPNA = Object.freeze({ pass: ['taggar'], seg: ['varv'], ov: ['mangd', 'kg', 'not', 'tempo_s'] });
const utan = (o, falt) => Object.fromEntries(Object.entries(o).filter(([k]) => !falt.includes(k)));
const kanon = x => (Array.isArray(x) ? x.map(kanon)
  : x !== null && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, kanon(x[k])])) : x);
function struktur(pass) {
  const p = utan(djup(pass), OPPNA.pass);
  p.segment = (p.segment ?? []).map(s => ({ ...utan(s, OPPNA.seg), ovningar: (s.ovningar ?? []).map(o => utan(o, OPPNA.ov)) }));
  return kanon(p);
}

/** Skiljer sig passen i något annat än det öppna (mängd, kg, not, tempo_s, segmentens varv, taggar)? */
export const strukturAndrad = (gammal, ny) => JSON.stringify(struktur(gammal)) !== JSON.stringify(struktur(ny));

/** Nytt id: 'egen-' + 12 hex ur en UUID, som inte finns bland befintliga id. */
export function nyttId(befintliga, slump = () => crypto.randomUUID()) {
  const finns = new Set(befintliga);
  for (let i = 0; i < 100; i++) {
    const id = `egen-${slump().replace(/-/g, '').slice(0, 12)}`;
    if (!finns.has(id)) return id;
  }
  throw new Error('kunde inte dra ett nytt id');
}

/** Ett förslag som eget pass: djup kopia med nytt id och fran_forslag = förslagets id. */
export function kopieraForslag(forslag, befintliga, slump) {
  return { ...djup(forslag), id: nyttId(befintliga, slump), fran_forslag: forslag.id };
}

/** Redigera som kopia (D49): djup kopia med nytt id och namnet + " (kopia)"; fran_forslag följer med. */
export function kopieraEget(pass, befintliga, slump) {
  return { ...djup(pass), id: nyttId(befintliga, slump), namn: `${pass.namn} (kopia)` };
}

/** Ett tomt utkast (giltigt först när segmentet har en övning). */
export function nyttPass(befintliga, slump) {
  return { id: nyttId(befintliga, slump), namn: 'Nytt pass', segment: [{ typ: 'fortime', ovningar: [] }] };
}

/** Posten i hiitrun3 (lagret pass). */
export const nyPost = (pass, tid = new Date()) => ({ id: pass.id, pass, kalla: 'egen', skapad: tid.toISOString() });

/** Felen för ett eget pass mot schemat och reglerna (kontroll.js, egna: fran_forslag tillåtet). */
export function kontrolleraEget(pass, schema, ovningar) {
  return kontrollera({ schema: 1, pass: [pass] }, schema, { ovningar }, { egna: true });
}

/** kg som editorn visar: talet, eller värdet för valt kön när kg anges per kön. */
export function visaKg(rad, kon) {
  const kg = rad.kg;
  if (typeof kg === 'number') return kg;
  if (kg !== null && typeof kg === 'object') return kg[kon] ?? null;
  return null;
}

/** Ny rad med kg satt (null = tömt). Per kön ändras bara valt köns nyckel (D38). */
export function satKg(rad, kon, kg) {
  const { kg: gammalt, ...rest } = rad;
  if (gammalt !== null && typeof gammalt === 'object') {
    const ny = { ...gammalt };
    if (kg === null) delete ny[kon]; else ny[kon] = kg;
    return Object.keys(ny).length ? { ...rest, kg: ny } : rest;
  }
  return kg === null ? rest : { ...rest, kg };
}

const talFranText = t => {
  if (!/^\d+(?:[.,]\d+)?$/.test(t)) return null;
  const v = Number(t.replace(',', '.'));
  return v > 0 ? v : null;
};

/** "10" → 10, "2,5" → 2.5, "21-15-9" → [21, 15, 9]; annat ⇒ null. */
export function mangdFranText(text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const delar = t.split('-').map(d => talFranText(d.trim()));
  if (delar.some(d => d === null)) return null;
  return delar.length === 1 ? delar[0] : delar;
}

const talText = v => String(v).replace('.', ',');

/** Mängden som text för editorn; en öppen stege {start, okning} redigeras inte (null). */
export function mangdText(m) {
  if (m === undefined || m === null) return '';
  if (typeof m === 'number') return talText(m);
  if (Array.isArray(m)) return m.map(talText).join('-');
  return null;
}

/** Ny lista där element i flyttats steg platser; utanför listan ⇒ oförändrad kopia. */
export function flytta(lista, i, steg) {
  const ny = [...lista], j = i + steg;
  if (i < 0 || i >= ny.length || j < 0 || j >= ny.length) return ny;
  [ny[i], ny[j]] = [ny[j], ny[i]];
  return ny;
}

/** Ny lista utan element i. */
export const taBort = (lista, i) => lista.filter((_, k) => k !== i);
