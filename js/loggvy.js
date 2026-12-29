/* K7 b: loggvyn. Ren modul: formaterar loggposterna ur suffr-logg (logglagring.allaKorningar)
   till rader och HTML. Läser och skriver ingen lagring. K8 (D53, D59): sändläget sist på huvudraden
   och löptempot i den utfällda posten; inga HTTP-statusar, adresser eller token. */
import { tillMinKm } from './tempo.js';

const DAG = ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'];
const MAN = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const TYP = { fortime: 'For time', amrap: 'AMRAP', emom: 'EMOM', intervall: 'Intervall' };
const MARK = { avbruten: 'avbrutet', cap: 'tidstak' };
const tva = n => String(n).padStart(2, '0');

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Sekunder → m:ss, från en timme h:mm:ss (avrundat till hela sekunder). */
export function tidText(s) {
  const t = Math.round(Number(s) || 0), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sek = t % 60;
  return h ? `${h}:${tva(m)}:${tva(sek)}` : `${Math.floor(t / 60)}:${tva(sek)}`;
}

function datumText(iso, nu) {
  const d = new Date(iso);
  const ar = d.getFullYear() === nu.getFullYear() ? '' : ` ${d.getFullYear()}`;
  return `${DAG[d.getDay()]} ${d.getDate()} ${MAN[d.getMonth()]}${ar} ${tva(d.getHours())}:${tva(d.getMinutes())}`;
}

function segmentText(s) {
  const typ = TYP[s.typ] ?? s.typ;
  if (s.resultat === 'tid') return `${typ} ${tidText(s.tid_s)}${s.cap ? ' (tidstak)' : ''}`;
  if (s.resultat === 'varv') return `${typ} ${s.varv} varv${s.ovningar ? ` + ${s.ovningar}` : ''}`;
  if (s.resultat === 'summa') return `${typ} summa ${s.summa}`;
  return null;
}

/* V3: kg per övning ur postens vikter (efter könsval); bara kg som tal, samma text en gång. */
const viktText = (v, ovningar) => `${ovningar.find(o => o.id === v.id)?.namn ?? v.id} ${v.antal > 1 ? `${v.antal} × ` : ''}${String(v.kg).replace('.', ',')} kg`;
const viktRader = (vikter, ovningar) => [...new Set((vikter ?? []).filter(v => typeof v.kg === 'number').map(v => viktText(v, ovningar)))];

/* D59: fast text per sändningsläge; saknad sandning = vantar; slutgiltig 409 = annat innehåll med samma
   korning_id hos tjänsten; okänt läge visas inte. Bara lage (och http === 409) läses. */
const LAGE = {
  vantar: 'Inte skickat ännu', igen: 'Skickas igen senare', stopp: 'Stoppad – se Synk under Mer', klar: 'Skickat',
  ogiltig: 'Ogiltig – skickas inte', ej: 'Skickas inte',
};
function lageText(s) {
  const lage = s?.lage ?? 'vantar';
  if (lage === 'slutgiltig') return s.http === 409 ? 'Annan version finns hos tjänsten' : 'Avvisat av tjänsten';
  return Object.hasOwn(LAGE, lage) ? LAGE[lage] : '';
}

/* D53: min/km bara inom 120–1200 s/km, annars "Tempo: –"; inget tal (null) ger ingen rad. */
function tempoText(t) {
  if (typeof t !== 'number' || !Number.isFinite(t)) return '';
  return t >= 120 && t <= 1200 ? `Tempo: ${tillMinKm(t)} min/km` : 'Tempo: –';
}

/* S10i (D78): set för set ur postens lokala fält ovningar (samma rader som kuvertets, D75): "Bänkpress: 5 × 77,5 ·
   4 × 77,5 · 5 × 75 kg" – kg efter det sista setet med vikt, set som inte är gjorda "ej gjort" (D80, som i slutvyn), reps utan enhet, tid i s under
   2 min och annars m:ss, meter med tiden, annan enhet med vikt "med 24 kg". Vila och rader utan set (AMRAP, ej nådda)
   visas inte. Per sida och antal står inte i raden. */
const komma = x => String(Number(Number(x).toFixed(2))).replace('.', ',');
const sTid = t => (t < 120 ? `${komma(t)} s` : tidText(t));
function setText(rad, x) {
  if (!x.gjord) return 'ej gjort';
  if (x.mangd === null) return rad.enhet === 'partner' ? 'partner' : 'max';
  const enhet = rad.enhet === 'max' ? rad.max_enhet : rad.enhet;
  if (enhet === 'reps') return x.kg !== undefined ? `${komma(x.mangd)} × ${komma(x.kg)}` : komma(x.mangd);
  const bas = enhet === 's' ? sTid(x.mangd) : enhet === 'm' ? `${komma(x.mangd)} m (${tidText(x.tid_s)})` : `${komma(x.mangd)} ${enhet}`;
  return x.kg !== undefined ? `${bas} med ${komma(x.kg)} kg` : bas;
}
function setRad(rad) {
  const delar = rad.set.map(x => setText(rad, x));
  const reps = (rad.enhet === 'max' ? rad.max_enhet : rad.enhet) === 'reps';
  const sista = reps ? rad.set.findLastIndex(x => x.gjord && x.mangd !== null && x.kg !== undefined) : -1;
  if (sista >= 0) delar[sista] += ' kg';
  return `${rad.namn ?? rad.id}: ${delar.join(' · ')}`;
}
const medSet = p => (Array.isArray(p.ovningar) ? p.ovningar.filter(r => r.id !== 'vila' && Array.isArray(r.set) && r.set.length) : []);

/* K9 (D61): ett slumpat pass har det lokala fältet slumpade – en rad per block. */
const blockText = b => `${b.namn}: ${(b.ovningar ?? []).map(o => `${o.mangd} × ${o.namn ?? o.id}`).join(' · ')}`;

/** Loggposter → [{id, datum, namn, tid, markering, segment: [text], vikter: [text], lage, tempo, slumpade?: [text], set?: [text]}],
    nyast först. ovningar ger namnen. set bara för poster med set (S10i); där står vikterna i seten och vikter är tom. */
export function loggRader(poster, nu = new Date(), ovningar = []) {
  return [...poster]
    .sort((a, b) => (a.start < b.start ? 1 : a.start > b.start ? -1 : 0))
    .map(p => ({ p, set: medSet(p) }))
    .map(({ p, set }) => ({
      id: p.korning_id,
      datum: datumText(p.start, nu),
      namn: p.pass?.namn ?? 'Okänt pass',
      tid: tidText(p.total_tid_s),
      markering: MARK[p.avslut] ?? '',
      segment: (p.segment ?? []).map(segmentText).filter(t => t !== null),
      vikter: set.length ? [] : viktRader(p.vikter, ovningar),
      lage: lageText(p.sandning),
      tempo: tempoText(p.tempo_s_per_km),
      ...(Array.isArray(p.slumpade) ? { slumpade: p.slumpade.map(blockText) } : {}),
      ...(set.length ? { set: set.map(setRad) } : {}),
    }));
}

/** Rader → HTML: en <details> per post (tryck för segmentraderna, seten och vikterna); utan dem en vanlig rad (F3). */
export function loggHtml(rader) {
  if (!rader.length) return '<p class="sub">Inga pass loggade ännu.</p>';
  return rader.map(r => {
    const topp = `<b>${esc(r.namn)}</b><small>${esc(r.datum)} · ${esc(r.tid)}${r.markering ? ` · ${esc(r.markering)}` : ''}${r.lage ? ` · ${esc(r.lage)}` : ''}</small>`;
    const inne = r.segment.map(t => `<div class="ex">${esc(t)}</div>`).join('')
      + (r.slumpade ?? []).map(t => `<div class="ex">${esc(t)}</div>`).join('')
      + (r.set ?? []).map(t => `<div class="ex">${esc(t)}</div>`).join('')
      + (r.tempo ? `<div class="ex">${esc(r.tempo)}</div>` : '')
      + (r.vikter?.length ? `<div class="ex">Vikter: ${esc(r.vikter.join(' · '))}</div>` : '');
    if (!inne) return `<div class="logg">${topp}</div>`;
    return `<details class="logg"><summary>${topp}</summary>${inne}</details>`;
  }).join('');
}
