/* K7 c (D38, D44): modellen för egna pass. Ren modul: ingen DOM och ingen lagring.
   Ett eget pass får ett id som aldrig krockar med mina pass eller biblioteket; en kopia av ett
   förslag bär fran_forslag (D15, lista.js). Fält som editorn inte visar (alternativ, öppna stegar,
   partner, kg för det andra könet) följer med orörda. */
import { kontrollera } from './kontroll.js';

/** D44: får passet redigeras? I K7 alltid true; K8 låser skickade pass här. */
export const kanRedigera = _pass => true;

const djup = x => JSON.parse(JSON.stringify(x));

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
