/* Körvyns knappar och pip (K5). Ren modul: ingen DOM, ingen klocka (t kommer in som argument).
   Knapp → motorhändelse per fastyp, med v2:s texter:
     uppräkning   Klar →      → klar          nedräkning   Klar →      → klar (D73; vila- och
                                               uppvärmningsrader: Hoppa över → hoppa, D78 T2)
     amrap m. tid Hoppa över → hoppa          amrap u. tid Klar →     → segmentKlar
     lucka        Klar ✓      → klar (utförd; luckan slutar på tid)
     vila         Hoppa över → hoppa          bytet efter uppvärmningen  Starta → → klar (S10g, D79 "3")
   + Varv → varv (bara amrap). Paus/Kör → paus/fortsatt. Sluta → avsluta (vyn frågar först).
   Som i v2: Nästa under paus går vidare och släpper pausen; + Varv under paus räknar och pausen står kvar. */
import { hantera } from './faser.js';
import { visning } from './visning.js';

const KLAR = 'Klar →', HOPPA = 'Hoppa över', UTFORD = 'Klar ✓', STARTA = 'Starta →';

function nastaFor(s) {
  const f = s.faser[s.idx];
  switch (f.typ) {
    case 'upprakning': return { text: KLAR, aktiv: true, handelse: 'klar' };
    case 'amrap': return f.dur_s === undefined ? { text: KLAR, aktiv: true, handelse: 'segmentKlar' } : { text: HOPPA, aktiv: true, handelse: 'hoppa' };
    case 'lucka': return { text: UTFORD, aktiv: !s.utford, handelse: 'klar' };
    case 'nedrakning':
      return ['vila', 'uppvarmning'].includes(f.ovningar[0]?.id) ? { text: HOPPA, aktiv: true, handelse: 'hoppa' } : { text: KLAR, aktiv: true, handelse: 'klar' };
    default: return f.byte ? { text: STARTA, aktiv: true, handelse: 'klar' } : { text: HOPPA, aktiv: true, handelse: 'hoppa' };   // vila efter ett block
  }
}

/** → {nasta: {text, aktiv, handelse}, varv: {aktiv}, paus: {text}, sluta: {aktiv}}. */
export function knappar(s) {
  if (s.klart) return { nasta: { text: '', aktiv: false, handelse: null }, varv: { aktiv: false }, paus: { text: 'Paus' }, sluta: { aktiv: false } };
  return {
    nasta: nastaFor(s),
    varv: { aktiv: s.faser[s.idx].typ === 'amrap' },
    paus: { text: s.pausad ? 'Kör' : 'Paus' },
    sluta: { aktiv: true },
  };
}

/** Knapptryck vid tiden t → nytt tillstånd. En inaktiv knapp ger samma tillstånd tillbaka.
    'andra' skickar {falt, steg} till motorn (S10c). */
export function tryck(s, knapp, t, extra = {}) {
  const k = knappar(s);
  const h = (x, typ) => hantera(x, { typ, t });
  switch (knapp) {
    case 'nasta':
      if (!k.nasta.aktiv) return s;
      return h(s.pausad ? h(s, 'fortsatt') : s, k.nasta.handelse);
    case 'varv':
      if (!k.varv.aktiv) return s;
      return s.pausad ? h(h(h(s, 'fortsatt'), 'varv'), 'paus') : h(s, 'varv');
    case 'paus':
      if (s.klart) return s;
      return h(s, s.pausad ? 'fortsatt' : 'paus');
    case 'sluta':
      return k.sluta.aktiv ? h(s, 'avsluta') : s;
    case 'andra':
      return hantera(s, { typ: 'andra', t, falt: extra.falt, steg: extra.steg });
    default:
      return s;
  }
}

/** v2:s pip: start, ny fas (löpning/erg 520 Hz, övrigt 880), sista 3 s, + Varv och slut. */
export const PIP = {
  start: { frek: 880, len: 0.2 },
  fasLop: { frek: 520, len: 0.18 },
  fas: { frek: 880, len: 0.18 },
  nedrakning: { frek: 700, len: 0.08, vol: 0.35 },
  varv: { frek: 1040, len: 0.05, vol: 0.3 },
  slut: { frek: 440, len: 0.5, vol: 0.6 },
};

/** Pipen som hör till övergången före → efter (samma pass). */
export function pipar(fore, efter, ctx = {}) {
  if (efter.klart) return fore.klart ? [] : [PIP.slut];
  if (efter.idx !== fore.idx) return [visning(efter, ctx).farg === 'run' ? PIP.fasLop : PIP.fas];
  const ut = [];
  const f = efter.faser[efter.idx];
  if (f.dur_s !== undefined) {
    const a = visning(fore, ctx).klocka, b = visning(efter, ctx).klocka;
    if (b < a && b >= 1 && b <= 3) ut.push(PIP.nedrakning);
  }
  if (f.typ === 'amrap' && efter.amrap.varv > fore.amrap.varv) ut.push(PIP.varv);
  return ut;
}
