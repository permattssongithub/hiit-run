/* Kontroll av passbiblioteket: schemat + reglerna som schemat inte kan uttrycka.
   Samma regler och felkoder som verktyg/kontrollera_bibliotek.py; facit för båda är
   tests/fall/*.json. Varje fel: {sokvag, kod, text}. Reglerna tål trasig struktur. */
import { validera } from './schema.js';

const lista = x => (Array.isArray(x) ? x : []);
const objekt = x => (x !== null && typeof x === 'object' && !Array.isArray(x) ? x : {});
const arObjekt = x => x !== null && typeof x === 'object' && !Array.isArray(x);

export function kontrollera(bibliotek, schema, ovningar) {
  const fel = validera(schema, bibliotek).map(f => ({ ...f, text: `bryter mot schemat (${f.kod.slice(7)})` }));
  const nytt = (sokvag, kod, text) => fel.push({ sokvag, kod, text });

  const kanda = new Set();
  lista(objekt(ovningar).ovningar).forEach((o, i) => {
    const oid = objekt(o).id;
    if (typeof oid !== 'string') return;
    if (kanda.has(oid)) nytt(`ovningar/${i}`, 'ovningar-dubbelt-id', `övnings-id '${oid}' förekommer två gånger`);
    kanda.add(oid);
  });

  const sedda = new Set();
  lista(objekt(bibliotek).pass).forEach((p, pi) => {
    if (!arObjekt(p)) return;
    if (typeof p.id === 'string') {
      if (sedda.has(p.id)) nytt(`pass/${pi}`, 'pass-dubbelt-id', `pass-id '${p.id}' förekommer två gånger`);
      sedda.add(p.id);
    }
    const namn = typeof p.id === 'string' ? p.id : `pass ${pi + 1}`;
    lista(p.segment).forEach((seg, si) => {
      if (!arObjekt(seg)) return;
      const varv = Number.isInteger(seg.varv) ? seg.varv : 1;
      const ovs = lista(seg.ovningar);
      ovs.forEach((ov, oi) => {
        if (!arObjekt(ov)) return;
        const vag = `pass/${pi}/segment/${si}/ovningar/${oi}`;
        const plats = `${namn} segment ${si + 1} övning ${oi + 1}`;
        if (!(typeof ov.id === 'string' && kanda.has(ov.id))) nytt(vag, 'okand-ovning', `${plats}: okänd övning ${JSON.stringify(ov.id)}`);
        const m = ov.mangd;
        if (Array.isArray(m) && m.length !== varv) nytt(vag, 'stege-langd', `${plats}: stegen har ${m.length} värden men segmentet har ${varv} varv`);
        if (arObjekt(m) && seg.typ !== 'amrap') nytt(vag, 'oppen-stege-ej-amrap', `${plats}: öppen stege är bara tillåten i amrap`);
        if (ov.enhet === 'partner' && p.partner !== true) nytt(vag, 'partner-utan-flagga', `${plats}: enhet partner i ett pass utan partner: true`);
      });
      if (seg.typ === 'intervall' && !ovs.some(o => arObjekt(o) && o.enhet === 's'))
        nytt(`pass/${pi}/segment/${si}`, 'intervall-utan-tid', `${namn} segment ${si + 1}: intervall utan någon tidsstyrd övning`);
    });
  });
  return fel;
}
