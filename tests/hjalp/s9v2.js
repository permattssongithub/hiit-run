/* S9d: kör ett pass till slut (som bibliotek-s5) och samlar visningen efter varje händelse och
   sammanfattningens rader. Används av visning-s9-v2.test.js och för fixturen visning-v2-s9.json. */
import { bygg, starta, hantera } from '../../js/faser.js';
import { visning, resultatrader } from '../../js/visning.js';

export function genomkor(pass, ovningar, kon = 'herr') {
  const ctx = { pass, ovningar };
  const b = bygg(pass, { kon });
  if (b.fel.length) throw new Error(`${pass.id}: ${JSON.stringify(b.fel)}`);
  let s = starta(b.faser, 0, b), t = 0, steg = 0;
  const vyer = [visning(s, ctx)];
  const h = e => { s = hantera(s, e); vyer.push(visning(s, ctx)); };
  while (!s.klart && steg++ < 20000) {
    t += 3;
    h({ typ: 'tick', t });
    if (s.klart) break;
    if (s.faser[s.idx].byte) h({ typ: 'klar', t });   // S10c3: bytet tar ingen tid, nästa fas börjar vid samma t
    const f = s.faser[s.idx];
    if (f.resultat === 'summa' && !(f.seg in s.summa)) h({ typ: 'summa', varde: 7 });
    if (f.typ === 'amrap') { h({ typ: 'varv', t }); if (f.dur_s === undefined) h({ typ: 'segmentKlar', t }); }
    else if (f.typ === 'upprakning' || f.typ === 'lucka') h({ typ: 'klar', t });
  }
  if (!s.klart) throw new Error(`${pass.id}: tar inte slut`);
  return { vyer, rader: resultatrader(s, ctx) };
}

/** De delar av visningen som v2Text och förloppsraden styr (klockan och totaltiden utelämnade). */
/** Följd utan upprepningar i rad. */
export const unika = a => a.filter((x, i) => i === 0 || JSON.stringify(x) !== JSON.stringify(a[i - 1]));

export const v2Del = v => (v.klart ? { klart: true } : { lap: v.lap, fas: v.fas, vad: v.vad, spec: v.spec, hint: v.hint, farg: v.farg, track: v.track.map(x => (x.run ? 'r' : '-')).join('') });
