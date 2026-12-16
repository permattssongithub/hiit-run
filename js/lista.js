/* Listor i SUFFR-skalet (K5c2, D15). Ren logik: läser och skriver ingen lagring.
   Ett förslag i biblioteket döljs när ett eget pass härstammar från det. Id-kopplingen
   mellan v2:s migrerade pass och förslagen finns bara här (används även av visning.js). */

/** Migrerade v2-pass som saknar märkningen fran_forslag (migrerade före K5c2). */
export const V2_FORSLAG = { 'v2-hiit-run': 'hiit-run', 'v2-deadly-dozen': 'deadly-dozen' };

/** Förslaget som passet härstammar från, annars passets eget id. */
export const forslagsId = pass => pass.fran_forslag ?? V2_FORSLAG[pass.id] ?? pass.id;

/** Förslagen som syns: de som inget eget pass härstammar från. Samma objekt, samma ordning. */
export function synligaForslag(bibliotek, egnaPass) {
  const harEget = new Set();
  for (const p of egnaPass) {
    if (p.fran_forslag !== undefined) harEget.add(p.fran_forslag);
    if (Object.hasOwn(V2_FORSLAG, p.id)) harEget.add(V2_FORSLAG[p.id]);
  }
  return bibliotek.filter(p => !harEget.has(p.id));
}

/* K7 d (D37, D39): förslag som tagits bort ur listan i telefonen, som id-lista i meta. */
export const BORTTAGNA = 'borttagna_forslag';

/** Listan med id tillagt sist (aldrig dubbelt). Ändrar inte listan; trasig lista ⇒ ny lista. */
export function laggTillBorttagen(lista, id) {
  const l = Array.isArray(lista) ? lista : [];
  return l.includes(id) ? [...l] : [...l, id];
}

/** Förslaget som ett eget pass härstammar från (fran_forslag eller v2-id), om det finns i biblioteket. */
export function forslagAvEget(pass, bibliotek) {
  const id = pass.fran_forslag ?? V2_FORSLAG[pass.id];
  return id !== undefined && bibliotek.some(p => p.id === id) ? id : null;
}
