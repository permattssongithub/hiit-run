/* Övningar: normalisering av namn för uppslag och krockkontroll.
   Samma som normalisera() i verktyg/kontrollera_bibliotek.py; facit i tests/normalisering.json. */

/** Gemener, diakritik bort, apostrof bort, allt annat än a–z0–9 blir ett mellanslag. */
export function normalisera(text) {
  return text.toLowerCase().normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
