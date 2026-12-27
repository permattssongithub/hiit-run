/* K7 c UI (D38): editorns rena del. editorHtml bygger formuläret ur utkastet; andra tillämpar en
   ändring och ger ett nytt utkast (det gamla rörs inte). Text som inte går att läsa som tal sparas
   som text, så att kontrolleraEget (redigera.js) fäller passet i stället för att något gissas.
   Öppna stegar {start, okning} och enheterna max/partner visas men låses; alternativ och andra
   fält som formuläret inte visar följer med orörda. Ingen DOM och ingen lagring här. */
import { normalisera } from './ovningar.js';
import { satKg, visaKg, mangdFranText, mangdText, flytta, taBort } from './redigera.js';

export const TYPER = ['fortime', 'amrap', 'emom', 'intervall'];
export const ENHETER = ['reps', 'm', 'kcal', 's'];
export const RESULTAT = ['tid', 'varv', 'summa', 'ingen'];
const TYPTEXT = { fortime: 'For time', amrap: 'AMRAP', emom: 'EMOM', intervall: 'Intervall' };

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const djup = x => JSON.parse(JSON.stringify(x));
const TAL = /^\d+(?:[.,]\d+)?$/;
const talText = v => String(v).replace('.', ',');

/** Sätter eller (undefined) tar bort ett fält. */
function sat(obj, k, v) { if (v === undefined) delete obj[k]; else obj[k] = v; }

/** '' ⇒ undefined; heltal ≥ 1 ⇒ tal; annars texten. */
function heltal(text) {
  const t = String(text ?? '').trim();
  if (!t) return undefined;
  return /^\d+$/.test(t) && Number(t) >= 1 ? Number(t) : t;
}
/** Minuter som text ⇒ hela sekunder; '' ⇒ undefined; annars texten. */
function minuter(text) {
  const t = String(text ?? '').trim();
  if (!t) return undefined;
  const s = TAL.test(t) ? Math.round(Number(t.replace(',', '.')) * 60) : 0;
  return s >= 1 ? s : t;
}
/** kg som text ⇒ tal > 0; '' ⇒ null (tömt); annars texten. */
function kgFranText(text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const v = TAL.test(t) ? Number(t.replace(',', '.')) : 0;
  return v > 0 ? v : t;
}
/** Öppen stege {start, okning}: visas men redigeras inte (D38). Text och tal går att rätta. */
const arStege = m => m !== null && typeof m === 'object' && !Array.isArray(m);
const minutText = s => (typeof s === 'number' ? talText(Math.round(s / 60 * 100) / 100) : s ?? '');

/** Har passet någon övning med kg per kön? Då visas valet av kön. */
export const harKgPerKon = p => (p.segment ?? []).some(s => (s.ovningar ?? []).some(o => o.kg !== null && typeof o.kg === 'object'));

/** dataset (data-h, data-i, data-j, data-steg, data-falt, data-id) + värde + kön → handling. */
export function handlingAv(d, varde, kon) {
  const tal = x => (x === undefined ? undefined : Number(x));
  return { typ: d.h, i: tal(d.i), j: tal(d.j), steg: tal(d.steg), falt: d.falt, id: d.id, varde, kon };
}

/* K8 (D49): på ett låst pass är bara dessa handlingar öppna. */
const OPPET = { pass: ['taggar'], seg: ['varv'], ov: ['mangd', 'kg'] };

/** Utkast + handling → nytt utkast. Med last görs bara de öppna ändringarna (D49). */
export function andra(utkast, h, { last = false } = {}) {
  if (last && !OPPET[h.typ]?.includes(h.falt)) return djup(utkast);
  const u = djup(utkast);
  const seg = u.segment?.[h.i];
  const rad = seg?.ovningar?.[h.j];
  switch (h.typ) {
    case 'pass':
      if (h.falt === 'namn') u.namn = String(h.varde).trim();
      if (h.falt === 'taggar') {
        const t = [...new Set(String(h.varde).toLowerCase().split(/[\s,]+/).filter(Boolean))];
        sat(u, 'taggar', t.length ? t : undefined);
      }
      if (h.falt === 'timecap') sat(u, 'timecap_s', minuter(h.varde));
      break;
    case 'seg':
      if (!seg) break;
      if (h.falt === 'typ' && TYPER.includes(h.varde)) seg.typ = h.varde;
      if (h.falt === 'tid') sat(seg, 'tid_s', minuter(h.varde));
      if (['varv', 'intervall_s', 'vila_efter_s'].includes(h.falt)) sat(seg, h.falt, heltal(h.varde));
      if (h.falt === 'resultat') sat(seg, 'resultat', RESULTAT.includes(h.varde) ? h.varde : undefined);
      break;
    case 'segNy': u.segment = [...(u.segment ?? []), { typ: 'fortime', ovningar: [] }]; break;
    case 'segBort': u.segment = taBort(u.segment, h.i); break;
    case 'segFlytta': u.segment = flytta(u.segment, h.i, h.steg); break;
    case 'ov':
      if (!rad) break;
      if (h.falt === 'mangd' && !arStege(rad.mangd)) {
        const t = String(h.varde).trim();
        sat(rad, 'mangd', t ? mangdFranText(t) ?? t : undefined);
      }
      if (h.falt === 'enhet' && ENHETER.includes(rad.enhet) && ENHETER.includes(h.varde)) rad.enhet = h.varde;
      if (h.falt === 'kg') seg.ovningar[h.j] = satKg(rad, h.kon, kgFranText(h.varde));
      break;
    case 'ovNy': if (seg) seg.ovningar = [...seg.ovningar, { id: h.id, enhet: 'reps', mangd: 10 }]; break;
    case 'ovBort': if (seg) seg.ovningar = taBort(seg.ovningar, h.j); break;
    case 'ovFlytta': if (seg) seg.ovningar = flytta(seg.ovningar, h.j, h.steg); break;
    default: break;
  }
  return u;
}

/** Övningar vars namn eller alias innehåller frågan (delord, normaliserat), högst max. */
export function sokOvning(ovningar, fraga, max = 8) {
  const q = normalisera(String(fraga ?? ''));
  if (!q) return [];
  return ovningar.filter(o => [o.namn, ...(o.alias ?? [])].some(t => typeof t === 'string' && normalisera(t).includes(q))).slice(0, max);
}

/** Träffarna som knappar som lägger till övningen i segment i. */
export const traffHtml = (ovningar, fraga, i) =>
  sokOvning(ovningar, fraga).map(o => `<button class="pill ghost" data-h="ovNy" data-i="${i}" data-id="${esc(o.id)}">${esc(o.namn)}</button>`).join('');

const falt = (etikett, attr, varde, extra = '') => `<div class="field"><label>${etikett}</label><input ${attr} value="${esc(varde)}"${extra}></div>`;
const val = (attr, lista, vald, text = x => x, extra = '') =>
  `<select ${attr}${extra}>${lista.map(v => `<option value="${esc(v)}"${v === vald ? ' selected' : ''}>${esc(text(v))}</option>`).join('')}</select>`;
const knapp = (attr, text) => `<button class="pill ghost" ${attr}>${text}</button>`;

function radHtml(o, i, j, { ovningar, kon, last }) {
  const a = `data-h="ov" data-i="${i}" data-j="${j}"`;
  const av = last ? ' disabled' : '';
  const namn = o.namn ?? ovningar.find(x => x.id === o.id)?.namn ?? o.id;
  /* S9h: max och partner har ingen mängd (schemat) – fältet är avstängt, i låst och olåst läge. */
  const utanMangd = !ENHETER.includes(o.enhet) ? ' disabled' : '';
  const mangd = arStege(o.mangd)
    ? falt('Mängd', `${a} data-falt="mangd" inputmode="text"`, `${o.mangd.start}+${o.mangd.okning}`, ' disabled')
    : falt('Mängd', `${a} data-falt="mangd" inputmode="text"`, typeof o.mangd === 'string' ? o.mangd : mangdText(o.mangd), utanMangd);
  const enhet = ENHETER.includes(o.enhet)
    ? `<div class="field"><label>Enhet</label>${val(`${a} data-falt="enhet"`, ENHETER, o.enhet, x => x, av)}</div>`
    : `<div class="field"><label>Enhet</label>${val(`${a} data-falt="enhet"`, [o.enhet], o.enhet, x => x, ' disabled')}</div>`;
  const kg = visaKg(o, kon);
  const knappar = last ? '' : `<div class="field">${knapp(`data-h="ovFlytta" data-i="${i}" data-j="${j}" data-steg="-1"`, '↑')}${knapp(`data-h="ovFlytta" data-i="${i}" data-j="${j}" data-steg="1"`, '↓')}${knapp(`data-h="ovBort" data-i="${i}" data-j="${j}"`, '✕')}</div>`;
  return `<div class="ex"><b>${esc(namn)}</b><div class="rad">${mangd}${enhet}${falt('Kg', `${a} data-falt="kg" inputmode="decimal"`, kg ?? '')}${knappar}</div></div>`;
}

function segmentHtml(s, i, ctx) {
  const a = `data-h="seg" data-i="${i}"`;
  const av = ctx.last ? ' disabled' : '';
  const knappar = ctx.last ? '' : `${knapp(`data-h="segFlytta" data-i="${i}" data-steg="-1"`, '↑')}${knapp(`data-h="segFlytta" data-i="${i}" data-steg="1"`, '↓')}${knapp(`data-h="segBort" data-i="${i}"`, '✕')}`;
  return `<div class="block"><div class="bh">${val(`${a} data-falt="typ"`, TYPER, s.typ, t => TYPTEXT[t], av)}${knappar}</div>`
    + `<div class="rad">${falt('Tid (min)', `${a} data-falt="tid" inputmode="decimal"`, minutText(s.tid_s), av)}${falt('Varv', `${a} data-falt="varv" inputmode="numeric"`, s.varv ?? '')}${falt('Intervall (s)', `${a} data-falt="intervall_s" inputmode="numeric"`, s.intervall_s ?? '', av)}${falt('Vila efter (s)', `${a} data-falt="vila_efter_s" inputmode="numeric"`, s.vila_efter_s ?? '', av)}</div>`
    + `<div class="rad"><div class="field" style="grid-column:span 2"><label>Resultat</label>${val(`${a} data-falt="resultat"`, ['', ...RESULTAT], s.resultat ?? '', r => r || 'enligt typ', av)}</div></div>`
    + (s.ovningar ?? []).map((o, j) => radHtml(o, i, j, ctx)).join('')
    + (ctx.last ? '' : `<input class="sok" data-sok="${i}" type="search" placeholder="Lägg till övning …" autocomplete="off"><div id="rTraff-${i}"></div>`) + '</div>';
}

/* K8 (D49): fasta rader överst i ett låst formulär. */
const LAST_RAD = {
  skickat: 'Passet är skickat till den externa tjänsten: bara mängd, kg, varv och taggar kan ändras här. Använd Redigera som kopia för att ändra strukturen.',
  okant: 'Loggen kunde inte läsas – strukturen är låst tills vidare. Bara mängd, kg, varv och taggar kan ändras här.',
};

/** Formuläret för utkastet. ctx = {ovningar, kon, last}; last = 'skickat' | 'okant' låser strukturen (D49). */
export function editorHtml(u, ctx) {
  const av = ctx.last ? ' disabled' : '';
  const kon = harKgPerKon(u)
    ? `<div class="field"><label>Vikter för</label><select data-kon>${['herr', 'dam'].map(k => `<option value="${k}"${k === ctx.kon ? ' selected' : ''}>${k === 'herr' ? 'Herr' : 'Dam'}</option>`).join('')}</select></div>`
    : '';
  return (ctx.last ? `<p class="sub" data-las>${esc(LAST_RAD[ctx.last])}</p>` : '')
    + `<div class="rad">${falt('Namn', 'data-h="pass" data-falt="namn"', u.namn ?? '', ` style="font-size:18px"${av}`).replace('<div class="field">', '<div class="field" style="grid-column:span 4">')}</div>`
    + `<div class="rad">${falt('Taggar', 'data-h="pass" data-falt="taggar"', (u.taggar ?? []).join(', '), ' style="font-size:16px"').replace('<div class="field">', '<div class="field" style="grid-column:span 2">')}${falt('Tidstak (min)', 'data-h="pass" data-falt="timecap" inputmode="decimal"', minutText(u.timecap_s), av)}${kon}</div>`
    + (u.segment ?? []).map((s, i) => segmentHtml(s, i, ctx)).join('')
    + (ctx.last ? '' : knapp('data-h="segNy"', '+ Segment'));
}

/* K7 F2: felen vid Spara som begriplig svenska, med plats först ("Segment 1, övning 3 (namn): …"). */
const FALT = { namn: 'namnet', taggar: 'taggarna', timecap_s: 'tidstaket', tid_s: 'tiden', varv: 'varven', intervall_s: 'intervallet',
  vila_efter_s: 'vilan efter', resultat: 'resultatet', typ: 'typen', mangd: 'mängden', enhet: 'enheten', kg: 'vikten', ovningar: 'övningarna', segment: 'segmenten', id: 'övningen' };
const HELTAL = ['varv', 'intervall_s', 'vila_efter_s'];
const MINUTER = ['tid_s', 'timecap_s'];

/** Fälten som schemat kräver på platsen (pass, segment eller övning). */
function krav(seg, rad) {
  if (rad) return ['id', 'enhet', ...(ENHETER.includes(rad.enhet) ? ['mangd'] : [])];
  if (seg) return ['typ', 'ovningar', ...(seg.typ === 'emom' ? ['intervall_s'] : [])];
  return ['id', 'namn', 'segment'];
}

function felText(f, pass, ovningar) {
  const d = f.sokvag.split('/').slice(2);
  const si = d[0] === 'segment' && d.length > 1 ? Number(d[1]) : null;
  const oi = si !== null && d[2] === 'ovningar' && d.length > 3 ? Number(d[3]) : null;
  const seg = si === null ? null : pass.segment?.[si];
  const rad = oi === null ? null : seg?.ovningar?.[oi];
  const plats = oi !== null ? `Segment ${si + 1}, övning ${oi + 1} (${rad?.namn ?? ovningar.find(o => o.id === rad?.id)?.namn ?? rad?.id ?? '?'})`
    : si !== null ? `Segment ${si + 1}` : 'Passet';
  const falt = d[oi !== null ? 4 : si !== null ? 2 : 0];
  const schema = f.kod.startsWith('schema:');
  const kod = f.kod.replace(/^schema:/, '');
  if (kod === 'minItems' && falt === 'ovningar') return `${plats} saknar övningar`;
  if (kod === 'minItems' && falt === 'segment') return 'Passet saknar segment';
  if (kod === 'minLength' && falt === 'namn') return 'Passet saknar namn';
  if (schema && kod === 'required' && falt === undefined) {
    const saknas = krav(seg, rad).filter(k => !Object.hasOwn(rad ?? seg ?? pass, k));
    if (saknas.length) return `${plats}: ${saknas.map(k => FALT[k] ?? k).join(' och ')} saknas`;
  }
  if (schema && falt === 'mangd') return `${plats}: mängden måste vara ett tal eller en lista med ett värde per varv`;
  if (schema && falt === 'kg') return `${plats}: vikten måste vara ett tal större än 0`;
  if (schema && HELTAL.includes(falt)) return `${plats}: ${FALT[falt]} måste vara ett heltal större än 0`;
  if (schema && MINUTER.includes(falt)) return `${plats}: ${FALT[falt]} måste vara ett tal i minuter, större än 0`;
  if (schema && falt === 'taggar') return 'Passet: taggarna får bara innehålla bokstäver, siffror och bindestreck';
  if (kod === 'stege-langd') return `${plats}: mängden har ${rad.mangd.length} värden men segmentet har ${Number.isInteger(seg.varv) ? seg.varv : 1} varv`;
  if (!schema) return `${plats}: ${f.text.slice(f.text.lastIndexOf(': ') + 2)}`;
  return `${plats}: ${FALT[falt] ?? 'ett värde'} är ogiltigt (${f.sokvag})`;
}

/** kontrolleraEgets fel → texter för Per, var och en en gång. */
export const felTexter = (fel, pass, ovningar) => [...new Set(fel.map(f => felText(f, pass, ovningar)))];
