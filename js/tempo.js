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

/** "m:ss" → hela sekunder per km, eller null. */
export function franMinKm(text) {
  if (typeof text !== 'string') return null;
  const m = /^(\d+):([0-5]\d)$/.exec(text.trim());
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
