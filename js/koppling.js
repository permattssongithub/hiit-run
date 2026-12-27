/* S3 (D64): kopplingen mellan en titel i Dagens pass och ett pass i appen. Ren modul: ingen DOM och
   ingen lagring. Titeln normaliseras som i sökningen (ovningar.js) och jämförs på hela ord.
   Automatisk koppling bara vid sparat val, exakt namn eller när alla titelns ord finns i ett enda
   passnamn. Omvänd träff (passnamnets ord finns i titeln, titeln har fler ord) ger läget forslag:
   kortet är okopplat och träffarna står först i valistan. */
import { normalisera } from './ovningar.js';
import { synligaForslag } from './lista.js';

/** Nyckeln för en titel: normaliserad text. S9e (fynd 3): ger normaliseringen ingen text (emoji, kyrilliska,
    grekiska) blir nyckeln "titel:" + titeln trimmad i NFC – kolon finns aldrig i en normaliserad nyckel, så
    de krockar inte, och gamla nycklar är byte-lika. Tom bara när titeln saknar synliga tecken. */
export function titelNyckel(titel) {
  const t = typeof titel === 'string' ? titel : String(titel ?? '');
  const n = normalisera(t);
  if (n) return n;
  const r = t.trim().normalize('NFC');
  return r ? `titel:${r}` : '';
}
const ordAv = text => new Set(normalisera(typeof text === 'string' ? text : String(text ?? '')).split(' ').filter(Boolean));

/** Kandidaterna: Mina pass och förslagen som syns i listan (utan borttagna), som {kalla, pass}. */
export function kandidater(mina, bib, borttagna = []) {
  const forslag = synligaForslag(bib, mina).filter(p => !borttagna.includes(p.id));
  return [...mina.map(pass => ({ kalla: 'mina', pass })), ...forslag.map(pass => ({ kalla: 'bib', pass }))];
}

const kopplad = (k, genom) => ({ lage: 'kopplad', kalla: k.kalla, id: k.pass.id, genom });
const allaI = (a, b) => [...a].every(w => b.has(w));

/** → {lage: 'kopplad', kalla, id, genom: 'val'|'namn'} | {lage: 'flera'|'forslag', traffar} | {lage: 'ingen'}.
    val = {normaliserad titel: {kalla, id}}; ett val till ett pass som inte är kandidat ignoreras. */
export function koppla(titel, kand, val = {}) {
  const nyckel = titelNyckel(titel);
  if (!nyckel) return { lage: 'ingen' };
  const v = Object.hasOwn(val ?? {}, nyckel) ? val[nyckel] : null;
  const vald = v && kand.find(k => k.kalla === v.kalla && k.pass.id === v.id);
  if (vald) return kopplad(vald, 'val');
  const exakt = kand.filter(k => titelNyckel(k.pass.namn) === nyckel);
  if (exakt.length === 1) return kopplad(exakt[0], 'namn');
  if (exakt.length > 1) return { lage: 'flera', traffar: exakt };
  const ord = ordAv(titel);
  if (!ord.size) return { lage: 'ingen' };   // S9e: titel utan ord – allaI av en tom mängd är sann för alla pass
  const fram = kand.filter(k => allaI(ord, ordAv(k.pass.namn)));
  if (fram.length === 1) return kopplad(fram[0], 'namn');
  if (fram.length > 1) return { lage: 'flera', traffar: fram };
  const bak = kand.filter(k => { const n = ordAv(k.pass.namn); return n.size > 0 && allaI(n, ord); });
  return bak.length ? { lage: 'forslag', traffar: bak } : { lage: 'ingen' };
}

/** Passen att välja bland: flera ⇒ träffarna; forslag ⇒ träffarna först, sedan övriga; annars (och med alla) alla. */
export function valLista(r, kand, { alla = false } = {}) {
  if (alla || !r?.traffar) return kand;
  if (r.lage === 'flera') return r.traffar;
  return [...r.traffar, ...kand.filter(k => !r.traffar.includes(k))];
}

/** Nytt val-objekt med {kalla, id} för titeln; indata ändras inte. */
export const sparaVal = (val, titel, { kalla, id }) => ({ ...(val ?? {}), [titelNyckel(titel)]: { kalla, id } });
