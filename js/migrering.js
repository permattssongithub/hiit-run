/* Migrering v2 → v3: hiitrun2 (rå sträng) → två egna pass i passmodellen (pass/schema.json).
   Ren funktion: läser ingen lagring, ändrar ingenting, ger samma utdata för samma indata.
   Tolkningen följer v2:s load()/readCfg()/readScfg() (v2:s index.html, i dag tests/fixtures/v2-index.html); segmenten motsvarar
   v2:s buildPhases en till en (warm → intervall, amrap → amrap, run → fortime,
   journey/labour → rader i ett fortime-segment). */
import { normCfg, ddStations } from './v2/logik.js';
import { EQUIP } from './v2/data.js';
import { hittaOvning } from './ovningar.js';
import { kontrollera } from './kontroll.js';

export const PASS_ID = { hiit: 'v2-hiit-run', dd: 'v2-deadly-dozen' };
/* K5c2: förslaget i biblioteket som passet härstammar från (döljs i listan, v2:s körvy). */
const FRAN_FORSLAG = { [PASS_ID.hiit]: 'hiit-run', [PASS_ID.dd]: 'deadly-dozen' };
const KALLA = 'Migrerat från v2';
const CFG0 = { warm: 5, laps: 4, amrap: 4, dist: 800 };
const SCFG0 = { warm: 5, journey: 'Löpning', dist: 400, div: 'm' };
const JOURNEY = { 'Löpning': 'lopning', 'Rodd': 'rodd', 'Ski': 'skierg', 'Cykel': 'cykel' };
const ENHET = { reps: 'reps', m: 'm', kcal: 'kcal', sek: 's' };
const VALFRI = { id: 'egen', namn: 'Valfri övning', enhet: 'max', max_enhet: 'reps' };

const arObjekt = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const lista = x => (Array.isArray(x) ? x : []);
const positivt = x => Number.isFinite(x) && x > 0;

function uppvarmning(min) {
  return { typ: 'intervall', namn: 'Uppvärmning', resultat: 'ingen', ovningar: [{ id: 'uppvarmning', mangd: min * 60, enhet: 's' }] };
}

/** → {pass, rapport}. rapport: [{kod, plats, text}]. ctx = {schema, ovningar} (filernas innehåll). */
export function migrera(kallaRaw, { schema, ovningar }) {
  const rapport = [];
  const notera = (kod, plats, text) => rapport.push({ kod, plats, text });
  if (kallaRaw === null || kallaRaw === undefined) {
    notera('saknas', 'hiitrun2', 'ingen v2-data att migrera');
    return { pass: [], rapport };
  }
  let d;
  try { d = JSON.parse(kallaRaw); } catch { d = undefined; }
  if (!arObjekt(d)) {
    notera('ogiltig', 'hiitrun2', 'v2-datan är inte ett JSON-objekt');
    return { pass: [], rapport };
  }
  const ovn = lista(ovningar?.ovningar);
  const standard = id => ovn.find(o => o.id === id)?.redskap;
  const slaUpp = namn => hittaOvning(ovn, namn) ?? 'egen';

  /* HIIT&Run */
  const H = 'HIIT&Run';
  const cfg = normCfg(d.cfg || CFG0);
  const block = lista(d.blocks);
  const hSeg = [];
  if (cfg.warm > 0) hSeg.push(uppvarmning(cfg.warm));
  const tid_s = Math.ceil(cfg.amrap * 60);   // D7: v2 räknar ⌈dur⌉ tick
  if (tid_s !== cfg.amrap * 60) notera('avrundad-tid', `${H} · AMRAP`, `${cfg.amrap} min avrundades till ${tid_s} s`);
  for (let i = 0; i < cfg.laps; i++) {
    const plats = `${H} · Block ${i + 1}`;
    const rader = [];
    lista(block[i]).forEach((ex, j) => {
      const p = `${plats} · övning ${j + 1}`;
      const text = typeof ex?.name === 'string' ? ex.name : '';
      const reps = Number(ex?.reps);
      if (!positivt(reps)) { notera('mangd-noll', p, `${JSON.stringify(text)} med mängd 0 hoppades över`); return; }
      if (!text.trim()) {
        notera('tomt-namn', p, 'tomt namn blev "Namnlös övning"');
        rader.push({ id: 'egen', namn: 'Namnlös övning', mangd: reps, enhet: 'reps' });
        return;
      }
      const id = slaUpp(text);
      if (id === 'egen') notera('omatchad', p, `${JSON.stringify(text)} finns inte i övningslistan och blev en egen övning`);
      rader.push({ id, namn: text, mangd: reps, enhet: 'reps' });
    });
    if (!rader.length) {
      notera('tomt-block', plats, 'blocket saknade övningar och fick "Valfri övning"');
      rader.push({ ...VALFRI });
    }
    hSeg.push({ typ: 'amrap', namn: `Block ${i + 1}`, tid_s, resultat: 'varv', ovningar: rader });
    if (cfg.dist > 0) hSeg.push({ typ: 'fortime', namn: `Löpning ${i + 1}`, resultat: 'tid', ovningar: [{ id: 'lopning', mangd: cfg.dist, enhet: 'm' }] });
  }
  const pass = [{ id: PASS_ID.hiit, namn: H, taggar: ['v2', 'hiit'], kalla: KALLA, segment: hSeg }];

  /* Deadly Dozen / stationer */
  const D = 'Deadly Dozen';
  const s0 = d.scfg || SCFG0;
  const scfg = {
    warm: Math.max(0, +s0.warm || 0),
    journey: Object.hasOwn(JOURNEY, s0.journey) ? s0.journey : '',
    dist: Math.max(0, +s0.dist || 0),
  };
  const stationer = lista(d.stations).length ? d.stations : ddStations(s0.div);
  const dRader = [];
  stationer.forEach((s, i) => {
    const plats = `${D} · station ${i + 1}`;
    if (scfg.journey && scfg.dist > 0) dRader.push({ id: JOURNEY[scfg.journey], mangd: scfg.dist, enhet: 'm' });
    const text = typeof s?.name === 'string' ? s.name : '';
    const work = Number(s?.work);
    let enhet = ENHET[s.unit];
    if (!enhet) { notera('okand-enhet', plats, `okänd enhet ${JSON.stringify(s.unit)} blev reps`); enhet = 'reps'; }
    let redskap = s.equip;
    if (!EQUIP.includes(redskap)) { notera('okant-redskap', plats, `okänt redskap ${JSON.stringify(s.equip)} blev Annat`); redskap = 'Annat'; }
    let id, namn;
    if (!text.trim()) {
      notera('tomt-namn', plats, `tomt namn blev "Station ${i + 1}"`);
      id = 'egen'; namn = `Station ${i + 1}`;
    } else {
      id = slaUpp(text); namn = text;
      if (id === 'egen') notera('omatchad', plats, `${JSON.stringify(text)} finns inte i övningslistan och blev en egen övning`);
    }
    /* D8: work 0 → enhet max med stationens enhet (sek → s); räknar upp, Klar avslutar, som v2:s labour. */
    let rad;
    if (positivt(work)) rad = { id, namn, mangd: work, enhet };
    else { notera('mangd-noll', plats, `${JSON.stringify(text)} med mängd 0 blev max – Klar avslutar`); rad = { id, namn, enhet: 'max', max_enhet: enhet }; }
    if (id === 'egen' || redskap !== standard(id)) rad.redskap = redskap;
    const kg = Number(s.kg);
    if (redskap !== 'Kroppsvikt' && positivt(kg)) { rad.antal = Number(s.qty) === 2 ? 2 : 1; rad.kg = kg; }
    dRader.push(rad);
  });
  const dSeg = [];
  if (scfg.warm > 0) dSeg.push(uppvarmning(scfg.warm));
  if (dRader.length) dSeg.push({ typ: 'fortime', namn: 'Stationer', resultat: 'tid', ovningar: dRader });
  if (dSeg.length) pass.push({ id: PASS_ID.dd, namn: D, taggar: ['v2', 'stationer'], kalla: KALLA, segment: dSeg });
  else notera('tomt-pass', D, 'inga stationer, ingen uppvärmning och ingen journey – inget pass');

  for (const p of pass) p.fran_forslag = FRAN_FORSLAG[p.id];
  /* Samma kontroll som biblioteket, i läget för egna pass: ett pass som inte klarar den returneras inte. */
  const godkanda = pass.filter(p => {
    const fel = kontrollera({ schema: 1, pass: [p] }, schema, ovningar, { egna: true });
    if (fel.length) notera('kontroll', p.namn, `klarar inte kontrollen (${fel.length} fel): ${fel.map(f => `${f.sokvag} ${f.kod}`).join('; ')}`);
    return fel.length === 0;
  });
  return { pass: godkanda, rapport };
}
