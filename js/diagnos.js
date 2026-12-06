/* Diagnosraden i byggvyn: visar hur biblioteket lästes in. Eget skript, skilt från v2,
   så att ett fel här aldrig påverkar v2-vyn. */
import { laddaBibliotek, diagnosText } from './bibliotek.js';

const rad = document.getElementById('diag');
if (rad) {
  laddaBibliotek()
    .then(r => { rad.textContent = diagnosText(r); })
    .catch(() => { rad.textContent = 'Bibliotek: kunde inte läsas'; });
}
