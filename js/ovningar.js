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

/** Exakt uppslag på normaliserat id, namn eller alias. Returnerar id, eller null om
    namnet är tomt, okänt eller tvetydigt (pekar på fler än en övning). */
export function hittaOvning(ovningar, namn) {
  const k = normalisera(namn);
  if (!k) return null;
  const traffar = ovningar.filter(o => [o.id, o.namn, ...(o.alias ?? [])].some(t => typeof t === 'string' && normalisera(t) === k));
  return traffar.length === 1 ? traffar[0].id : null;
}
