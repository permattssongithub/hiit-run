/* Kontroll av passbiblioteket: schemat + reglerna som schemat inte kan uttrycka.
   Samma regler och felkoder som verktyg/kontrollera_bibliotek.py; facit för båda är
   tests/fall/*.json. Varje fel: {sokvag, kod, text}. Reglerna tål trasig struktur. */
import { validera } from './schema.js';
import { normalisera } from './ovningar.js';

const lista = x => (Array.isArray(x) ? x : []);
const objekt = x => (x !== null && typeof x === 'object' && !Array.isArray(x) ? x : {});
const arObjekt = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const tal = x => typeof x === 'number' && Number.isFinite(x);
const text = x => typeof x === 'string' && x.trim() !== '';
const visa = x => (x === undefined ? 'None' : JSON.stringify(x));

/* Regler för ovningar.json. Returnerar mängden kända övnings-id. */
function kontrolleraOvningar(ovningar, schema, nytt) {
  const redskap = new Set(lista(objekt(objekt(objekt(schema).$defs).redskap).enum));
  const kanda = new Set(), agare = new Map();
  lista(objekt(ovningar).ovningar).forEach((o, i) => {
    const vag = `ovningar/${i}`;
    if (!arObjekt(o)) { nytt(vag, 'ovning-falt', 'övningen är inte ett objekt'); return; }
    const oid = o.id;
    if (typeof oid === 'string') {
      if (kanda.has(oid)) nytt(vag, 'ovningar-dubbelt-id', `övnings-id '${oid}' förekommer två gånger`);
      kanda.add(oid);
    }
    const saknas = ['id', 'namn', 'typ'].filter(f => !text(o[f]));
    if (!(Array.isArray(o.alias) && o.alias.every(a => typeof a === 'string'))) saknas.push('alias');
    if (typeof o.redskap !== 'string') saknas.push('redskap');
    if (saknas.length) nytt(vag, 'ovning-falt', `${visa(oid)}: saknar eller har fel typ på ${saknas.join(', ')}`);
    if (typeof o.redskap === 'string' && !redskap.has(o.redskap)) nytt(vag, 'ovning-redskap', `${visa(oid)}: okänt redskap ${visa(o.redskap)}`);
    const sedda = new Set();
    lista(o.alias).forEach((a, j) => {
      const k = typeof a === 'string' ? normalisera(a) : '';
      if (k && sedda.has(k)) nytt(`${vag}/alias/${j}`, 'alias-dubbelt', `${visa(oid)}: aliaset ${visa(a)} finns redan i samma övning`);
      sedda.add(k);
    });
    const nycklar = [];
    for (const t of [oid, o.namn, ...lista(o.alias)]) {
      const k = typeof t === 'string' ? normalisera(t) : '';
      if (k && !nycklar.includes(k)) nycklar.push(k);
    }
    for (const k of nycklar) {
      if (agare.has(k)) nytt(vag, 'alias-krock', `${visa(oid)}: '${k}' används redan av ${visa(agare.get(k))}`);
      else agare.set(k, typeof oid === 'string' ? oid : `övning ${i + 1}`);
    }
  });
  return kanda;
}

/** egna: true = egna pass (telefonen), där fran_forslag är tillåtet. Standard = bibliotek.json. */
export function kontrollera(bibliotek, schema, ovningar, { egna = false } = {}) {
  const fel = validera(schema, bibliotek).map(f => ({ ...f, text: `bryter mot schemat (${f.kod.slice(7)})` }));
  const nytt = (sokvag, kod, text) => fel.push({ sokvag, kod, text });

  const kanda = kontrolleraOvningar(ovningar, schema, nytt);

  const sedda = new Set();
  lista(objekt(bibliotek).pass).forEach((p, pi) => {
    if (!arObjekt(p)) return;
    if (typeof p.id === 'string') {
      if (sedda.has(p.id)) nytt(`pass/${pi}`, 'pass-dubbelt-id', `pass-id '${p.id}' förekommer två gånger`);
      sedda.add(p.id);
    }
    const namn = typeof p.id === 'string' ? p.id : `pass ${pi + 1}`;
    if (!egna && Object.hasOwn(p, 'fran_forslag'))
      nytt(`pass/${pi}/fran_forslag`, 'fran-forslag-i-bibliotek', `${namn}: fran_forslag hör till egna pass, inte till biblioteket`);
    lista(p.segment).forEach((seg, si) => {
      if (!arObjekt(seg)) return;
      const varv = Number.isInteger(seg.varv) ? seg.varv : 1;
      const lucka = seg.intervall_s;
      const ovs = lista(seg.ovningar);
      ovs.forEach((ov, oi) => {
        if (!arObjekt(ov)) return;
        const vag = `pass/${pi}/segment/${si}/ovningar/${oi}`;
        const plats = `${namn} segment ${si + 1} övning ${oi + 1}`;
        if (!(typeof ov.id === 'string' && kanda.has(ov.id))) nytt(vag, 'okand-ovning', `${plats}: okänd övning ${visa(ov.id)}`);
        const m = ov.mangd;
        if (Array.isArray(m) && m.length !== varv) nytt(vag, 'stege-langd', `${plats}: stegen har ${m.length} värden men segmentet har ${varv} varv`);
        if (arObjekt(m) && seg.typ !== 'amrap') nytt(vag, 'oppen-stege-ej-amrap', `${plats}: öppen stege är bara tillåten i amrap`);
        if (ov.enhet === 'partner' && p.partner !== true) nytt(vag, 'partner-utan-flagga', `${plats}: enhet partner i ett pass utan partner: true`);
        if (ov.id === 'egen' && !text(ov.namn)) nytt(vag, 'egen-utan-namn', `${plats}: egen övning utan namn`);
        if (arObjekt(m) && tal(m.okning) && m.okning <= 0) nytt(vag, 'okning-ej-positiv', `${plats}: öppen stege med okning ${m.okning}`);
        if (seg.typ === 'emom' && tal(lucka) && ov.enhet === 's') {
          const varden = tal(m) ? [m] : lista(m).filter(tal);
          if (varden.some(x => x > lucka)) nytt(vag, 'emom-s-over-lucka', `${plats}: ${Math.max(...varden)} s är längre än luckan ${lucka} s`);
        }
        if (ov.enhet === 'max' && !Object.hasOwn(ov, 'max_enhet')) nytt(vag, 'max-utan-enhet', `${plats}: enhet max utan max_enhet`);
        if (Object.hasOwn(ov, 'enhet') && ov.enhet !== 'max' && Object.hasOwn(ov, 'max_enhet'))
          nytt(vag, 'max-enhet-utan-max', `${plats}: max_enhet utan enhet max`);
      });
      if (seg.typ === 'intervall' && !ovs.some(o => arObjekt(o) && o.enhet === 's'))
        nytt(`pass/${pi}/segment/${si}`, 'intervall-utan-tid', `${namn} segment ${si + 1}: intervall utan någon tidsstyrd övning`);
    });
  });
  return fel;
}
