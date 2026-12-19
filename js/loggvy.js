/* K7 b: loggvyn. Ren modul: formaterar loggposterna ur suffr-logg (logglagring.allaKorningar)
   till rader och HTML. Läser och skriver ingen lagring; sändläget (K8) visas inte. */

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

/** Loggposter → [{id, datum, namn, tid, markering, segment: [text], vikter: [text]}], nyast först. ovningar ger namnen. */
export function loggRader(poster, nu = new Date(), ovningar = []) {
  return [...poster]
    .sort((a, b) => (a.start < b.start ? 1 : a.start > b.start ? -1 : 0))
    .map(p => ({
      id: p.korning_id,
      datum: datumText(p.start, nu),
      namn: p.pass?.namn ?? 'Okänt pass',
      tid: tidText(p.total_tid_s),
      markering: MARK[p.avslut] ?? '',
      segment: (p.segment ?? []).map(segmentText).filter(t => t !== null),
      vikter: viktRader(p.vikter, ovningar),
    }));
}

/** Rader → HTML: en <details> per post (tryck för segmentraderna och vikterna); utan båda en vanlig rad (F3). */
export function loggHtml(rader) {
  if (!rader.length) return '<p class="sub">Inga pass loggade ännu.</p>';
  return rader.map(r => {
    const topp = `<b>${esc(r.namn)}</b><small>${esc(r.datum)} · ${esc(r.tid)}${r.markering ? ` · ${esc(r.markering)}` : ''}</small>`;
    const inne = r.segment.map(t => `<div class="ex">${esc(t)}</div>`).join('')
      + (r.vikter?.length ? `<div class="ex">Vikter: ${esc(r.vikter.join(' · '))}</div>` : '');
    if (!inne) return `<div class="logg">${topp}</div>`;
    return `<details class="logg"><summary>${topp}</summary>${inne}</details>`;
  }).join('');
}
