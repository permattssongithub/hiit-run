/* S10a (D78): SUFFR:s kontroll av seten i ett kuvert, regel E1–E14 i formatet som är låst med mottagaren
   2026-12-28. Körs efter kontrolleraResultat (som redan har godkänt kuvertet i övrigt). Varje regel prövas
   över hela kuvertet i nummerordning; den första som fäller avgör. Ett kuvert utan ovningar (för stort,
   okända fält tappade) godtas. Ren modul: ingen DOM. */

const arObjekt = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const tal = v => typeof v === 'number' && Number.isFinite(v);
const enDecimal = v => tal(v) && Math.round(v * 10) / 10 === v;
const sist = (o, nyckel) => Object.keys(o).at(-1) === nyckel;
const SET_NYCKLAR = ['varv,mangd,tid_s,gjord', 'varv,mangd,kg,tid_s,gjord'];
const UTAN_MANGD = ['max', 'partner'];

/** Planerad mängd för varvet (0-baserat): tal, lista (sista värdet för extra varv), öppen stege eller null. */
function plan(m, varv) {
  if (Array.isArray(m)) return m.length ? m[Math.min(varv, m.length - 1)] : null;
  if (arObjekt(m)) return m.start + m.okning * varv;
  return m;
}

/* Rader med set: alla utom AMRAP (varv null). */
const medSet = k => k.ovningar.filter(r => arObjekt(r) && r.varv !== null);
const allaSet = k => medSet(k).flatMap(r => (Array.isArray(r.set) ? r.set.map(s => [r, s]) : []));

const REGLER = [
  // E1 form: set är en lista sist på raden, varje set {varv, mangd, kg?, tid_s, gjord} i den ordningen
  ['E1', k => medSet(k).every(r => !('set' in r) || (Array.isArray(r.set) && sist(r, 'set')
    && r.set.every(s => arObjekt(s) && SET_NYCKLAR.includes(Object.keys(s).join(',')) && typeof s.gjord === 'boolean')))],
  // E2 set.varv 0-baserat heltal, unikt och stigande, mindre än radens varv
  ['E2', k => medSet(k).every(r => !Array.isArray(r.set) || r.set.every((s, i) =>
    Number.isInteger(s.varv) && s.varv >= 0 && s.varv < r.varv && (i === 0 || s.varv > r.set[i - 1].varv)))],
  // E3 klara = antal set med gjord true
  ['E3', k => medSet(k).every(r => !Array.isArray(r.set) || r.klara === r.set.filter(s => s.gjord).length)],
  // E4 set.mangd är ett tal eller null
  ['E4', k => allaSet(k).every(([, s]) => s.mangd === null || tal(s.mangd))],
  // E5 gjord kräver mangd > 0, eller null för max och partner
  ['E5', k => allaSet(k).every(([r, s]) => !s.gjord || (s.mangd === null ? UTAN_MANGD.includes(r.enhet) : s.mangd > 0))],
  // E6 inte gjord: uppmätt eller ifyllt, aldrig den planerade mängden
  ['E6', k => allaSet(k).every(([r, s]) => s.gjord || s.mangd === null || s.mangd !== plan(r.mangd, s.varv))],
  // E7 kg bara där vikt användes: ett tal större än 0
  ['E7', k => allaSet(k).every(([, s]) => !('kg' in s) || (tal(s.kg) && s.kg > 0))],
  // E8 tid_s verklig tid, minst 0, en decimal
  ['E8', k => allaSet(k).every(([, s]) => enDecimal(s.tid_s) && s.tid_s >= 0)],
  // E9 varje rad utom AMRAP har set (tom lista = raden påbörjades aldrig)
  ['E9', k => medSet(k).every(r => Array.isArray(r.set))],
  // E10 EMOM: ett set som inte är gjort men har mängd kan bara vara det sista påbörjade i segmentet
  ['E10', k => {
    for (const [i, seg] of (Array.isArray(k.segment) ? k.segment : []).entries()) {
      if (seg?.typ !== 'emom') continue;
      const set = allaSet(k).filter(([r]) => r.seg === i).map(([r, s]) => ({ ordning: s.varv * 1e6 + r.rad, s }));
      const senast = Math.max(...set.map(x => x.ordning));
      if (set.some(x => !x.s.gjord && x.s.mangd !== null && x.ordning !== senast)) return false;
    }
    return true;
  }],
  // E11 vilorader: mangd = den faktiska vilan; vila_tid_s på blocket sist i segmentet, minst 0, en decimal
  ['E11', k => allaSet(k).every(([r, s]) => r.id !== 'vila' || s.mangd === s.tid_s)
    && (Array.isArray(k.segment) ? k.segment : []).every(seg => !arObjekt(seg) || !('vila_tid_s' in seg)
      || (sist(seg, 'vila_tid_s') && enDecimal(seg.vila_tid_s) && seg.vila_tid_s >= 0))],
  // E12 AMRAP-rader får inget set
  ['E12', k => k.ovningar.every(r => !arObjekt(r) || r.varv !== null || !('set' in r))],
  // E13 löpsplittarna har samma sträcka som setet för samma löpvarv
  ['E13', k => !Array.isArray(k.lopsplittar) || k.lopsplittar.every(l => allaSet(k).some(([r, s]) =>
    r.seg === l.seg && r.rad === l.rad && s.varv === l.varv && s.mangd === l.m))],
  // E14 talen: kg 0–1000, mangd och tid_s 0–1 000 000
  ['E14', k => allaSet(k).every(([, s]) => (!('kg' in s) || s.kg <= 1000)
    && (s.mangd === null || (s.mangd >= 0 && s.mangd <= 1e6)) && s.tid_s <= 1e6)],
];

/** Kontrollerar seten i kuvertsträngen. → null (godkänt) eller 'set:E<n>' för den första regeln som fäller. */
export function kontrolleraSet(text) {
  let k;
  try { k = JSON.parse(text); } catch { return 'json'; }
  if (!arObjekt(k)) return 'json';
  if (!('ovningar' in k)) return null;
  if (!Array.isArray(k.ovningar)) return 'set:E1';
  for (const [regel, ok] of REGLER) if (!ok(k)) return `set:${regel}`;
  return null;
}
