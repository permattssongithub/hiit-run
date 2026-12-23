/* Löptempo (D15/M8). Lagras i s/km med 0,1 s upplösning, så att km/h → s/km → km/h aldrig
   driver. Visas som min/km (m:ss, sekunder avrundade) eller km/h med en decimal och decimalkomma.
   Erg: s/500 m, visas som m:ss. Ren modul: ingen DOM. Ogiltig inmatning ger null. */

const tiondel = x => Math.round(x * 10) / 10;

function mss(s) {
  const hel = Math.round(s);
  return `${Math.floor(hel / 60)}:${String(hel % 60).padStart(2, '0')}`;
}

/** s/km → "m:ss". */
export const tillMinKm = s => mss(s);

/** s/500 m → "m:ss". */
export const tillMin500 = s => mss(s);

/** "m:ss", "m,ss", "m.ss" eller 3–4 siffror där de två sista är sekunder ("518" → 5:18; iPhones
    sifferpanel har inget kolon) → hela sekunder per km, eller null. 1–2 siffror ger null (D31). */
export function franMinKm(text) {
  if (typeof text !== 'string') return null;
  const t = text.trim();
  const m = /^(\d+)[:,.]([0-5]\d)$/.exec(t) ?? /^(\d{1,2})([0-5]\d)$/.exec(t);
  if (!m) return null;
  const s = Number(m[1]) * 60 + Number(m[2]);
  return s > 0 ? s : null;
}

/** s/km → km/h som text med en decimal och decimalkomma. */
export const tillKmh = s => (3600 / s).toFixed(1).replace('.', ',');

/** km/h (tal eller text med komma) → s/km med 0,1 s upplösning, eller null. */
export function franKmh(k) {
  const tal = typeof k === 'string' ? Number(k.trim().replace(',', '.')) : k;
  if (typeof tal !== 'number' || !Number.isFinite(tal) || tal <= 0 || (typeof k === 'string' && k.trim() === '')) return null;
  return tiondel(3600 / tal);
}

/** Platshållaren i tempofältet per enhet (D32). */
export const TEMPO_PLATS = Object.freeze({ minkm: '5:18', kmh: '11,3' });

/** s/km → text i enheten ('minkm' | 'kmh'). */
export const visaTempo = (s, enhet) => (enhet === 'kmh' ? tillKmh(s) : tillMinKm(s));

/** Text i enheten → s/km eller null. minne = {text, s} som programmet senast skrev i fältet:
    står samma text kvar gäller det exakta värdet (ingen avrundningsdrift vid enhetsbyte). */
export function lasTempo(text, enhet, minne = null) {
  const t = typeof text === 'string' ? text.trim() : '';
  if (minne && t !== '' && t === minne.text) return minne.s;
  return enhet === 'kmh' ? franKmh(t) : franMinKm(t);
}

/** D62: läsbar min/km-text → {text: "m:ss", minne}; oläsbar eller tom → null (fältet lämnas orört).
    Samma text som minnet behåller det exakta värdet (D25, D32); annars blir minnet {ny text, s}. */
export function skrivOmMinKm(text, minne = null) {
  const t = typeof text === 'string' ? text.trim() : '';
  if (minne && t !== '' && minne.text === t) return { text: minne.text, minne };
  const s = franMinKm(t);
  if (s === null) return null;
  const ny = { text: tillMinKm(s), s };
  return { text: ny.text, minne: ny };
}

/** Enhetsbyte (D32): läsbar text räknas om till den nya enheten, annars töms fältet. → {text, minne} */
export function omrakna(text, fran, till, minne = null) {
  const s = lasTempo(text, fran, minne);
  if (s === null) return { text: '', minne: null };
  const ut = visaTempo(s, till);
  return { text: ut, minne: { text: ut, s } };
}
