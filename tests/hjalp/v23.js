/* S10d–S10e: de tre exempelkuverten för v23 (tests/fixtures/kuvert-v23-*.json, godkända av mottagaren)
   återskapade i motorn – händelser, ändringar under passet och rättningar efteråt. Exempel 1:s kg på
   kroppsvikt (pull-ups varv 2–3) sätts direkt i tillståndet; körvyn kan inte ge det. Används av
   utfort-s10.test.js och resultat-s10.test.js. */
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera, ratta } from '../../js/faser.js';

const las = f => JSON.parse(readFileSync(new URL(`../../pass/${f}`, import.meta.url), 'utf8'));
export const OV = las('ovningar.json').ovningar;
export const REDSKAP = Object.fromEntries(OV.map(o => [o.id, o.redskap]));
export const fixturText = n => readFileSync(new URL(`../fixtures/kuvert-v23-${n}.json`, import.meta.url), 'utf8');
const P = (...segment) => ({ id: 'egen-t', namn: 'T', segment });

export function start(pass, senast = {}) {
  const b = bygg(pass, { kon: 'herr' });
  if (b.fel.length) throw new Error(JSON.stringify(b.fel));
  return starta(b.faser, 0, { ...b, senast, redskap: REDSKAP });
}
/* Händelser i ordning: [typ, t] eller [typ, t, {falt, steg}] för andra; funktioner körs på tillståndet. */
export const kor = (s, ...h) => h.reduce((x, e) => (typeof e === 'function' ? e(x) : hantera(x, { typ: e[0], t: e[1], ...(e[2] ?? {}) })), s);
export const andra = (t, falt, steg, n = 1) => Array.from({ length: n }, () => ['andra', t, { falt, steg }]);
export const nr = (s, seg, rad, varv) => s.faser.find(f => f.seg === seg && f.rad === rad && f.varv === varv).nr;
export const satt = (seg, rad, varv, falt, varde) => s => ({ ...s, faktiskt: { ...s.faktiskt, [nr(s, seg, rad, varv)]: { ...s.faktiskt[nr(s, seg, rad, varv)], [falt]: varde } } });
export const ratt = (seg, rad, varv, falt, varde) => s => ratta(s, { nr: nr(s, seg, rad, varv), falt, varde });

const STYRKA = P(
  { typ: 'intervall', varv: 4, resultat: 'ingen', ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5 }, { id: 'vila', mangd: 150, enhet: 's' }] },
  { typ: 'intervall', varv: 3, resultat: 'ingen', ovningar: [{ id: 'hantelrodd-en-arm', mangd: 8, enhet: 'reps', kg: 30, per_sida: true }] },
  { typ: 'intervall', varv: 3, resultat: 'ingen', ovningar: [{ id: 'pull-ups', mangd: [6, 5, 4], enhet: 'reps' }] },
  { typ: 'intervall', varv: 3, resultat: 'ingen', ovningar: [{ id: 'egen', namn: 'Syntetisk stångövning', mangd: 5, enhet: 'reps', redskap: 'Skivstång' }] },
);
const AVBRUTET = P(
  { typ: 'intervall', varv: 3, resultat: 'ingen', ovningar: [{ id: 'pull-ups', mangd: 5, enhet: 'reps' }] },
  { typ: 'intervall', varv: 2, resultat: 'ingen', ovningar: [{ id: 'egen', namn: 'Syntetisk sidohållning', mangd: 30, enhet: 's', per_sida: true, redskap: 'Kroppsvikt' }] },
  { typ: 'intervall', varv: 2, resultat: 'ingen', ovningar: [{ id: 'dead-hang', enhet: 'max', max_enhet: 's' }] },
  { typ: 'intervall', varv: 2, resultat: 'ingen', ovningar: [{ id: 'push-ups', enhet: 'max', max_enhet: 'reps' }] },
  { typ: 'intervall', resultat: 'ingen', ovningar: [{ id: 'skierg', mangd: 900, enhet: 's' }] },
  { typ: 'intervall', resultat: 'ingen', ovningar: [{ id: 'rodd', mangd: 600, enhet: 's' }] },
  { typ: 'intervall', resultat: 'ingen', ovningar: [{ id: 'lopning', mangd: 1000, enhet: 'm' }] },
);
const EMOM = P(
  { typ: 'emom', intervall_s: 60, varv: 3, resultat: 'ingen', vila_efter_s: 120, ovningar: [{ id: 'kb-swings', mangd: 15, enhet: 'reps', kg: 24 }, { id: 'vila', mangd: 60, enhet: 's' }] },
  { typ: 'fortime', varv: 3, ovningar: [{ id: 'lopning', mangd: 400, enhet: 'm' }, { id: 'burpees', mangd: [10, 8, 6], enhet: 'reps' }] },
  { typ: 'amrap', tid_s: 480, resultat: 'varv', ovningar: [{ id: 'air-squats', mangd: 15, enhet: 'reps' }, { id: 'kb-swings', mangd: 10, enhet: 'reps', kg: 16 }] },
);

/** Exemplets tillstånd efter passet, och det som kuvertet får utanför motorn (pass, korning_id, tider). */
export const EXEMPEL = {
  'andrad-vikt': {
    pass: { kalla: 'mina', id: 'egen-0a1b2c3d4e51', namn: 'Syntetiskt v23 vikt' }, korning_id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
    startMs: Date.UTC(2027, 1, 1, 6), slutMs: Date.UTC(2027, 1, 1, 6, 16, 13), pausMs: 0,
    s: () => kor(start(STYRKA, { egen: { kg: 40 } }),
      ['klar', 31.2], ['tick', 181.2], ['klar', 209.2], ratt(0, 0, 1, 'mangd', 4), ['tick', 359.2],
      ...andra(359.2, 'kg', -1), ['klar', 389.6],
      ...andra(400, 'vila', -1, 2), ['tick', 509.6],
      ['klar', 539.5], ...andra(634.1, 'vila', -1, 2),
      ['klar', 686.2], ...andra(686.2, 'kg', 1, 2), ['klar', 736.9], ...andra(736.9, 'mangd', -1), ['klar', 786.2],
      satt(2, 0, 1, 'kg', 5), satt(2, 0, 2, 'kg', 5), ['klar', 806.7], ['klar', 829], ['klar', 850.8],
      ...andra(850.8, 'kg', 1), ['klar', 876.8], ['klar', 904.2], ...andra(904.2, 'kg', 1), ['klar', 933]),
  },
  'rattat-avbruten': {
    pass: { kalla: 'mina', id: 'egen-0a1b2c3d4e52', namn: 'Syntetiskt v23 avbrutet' }, korning_id: '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e',
    startMs: Date.UTC(2027, 1, 2, 6), slutMs: Date.UTC(2027, 1, 2, 6, 20, 21), pausMs: 15000,
    s: () => kor(start(AVBRUTET),
      ['klar', 18.2], ['klar', 36.1], ['klar', 39.2], ratt(0, 0, 1, 'mangd', 4), ratt(0, 0, 2, 'mangd', 0),
      ['tick', 69.2], ['klar', 91.7], ['klar', 140.3], ['klar', 181.5], ['klar', 217.2], ratt(3, 0, 0, 'mangd', 24), ['klar', 248.6],
      ['klar', 968.6], ['tick', 1000], ['paus', 1000], ['fortsatt', 1015], ['avsluta', 1196]),
  },
  'emom-amrap': {
    pass: { kalla: 'mina', id: 'egen-0a1b2c3d4e53', namn: 'Syntetiskt v23 EMOM och AMRAP' }, korning_id: '3c4d5e6f-7a8b-4c9d-8e1f-2a3b4c5d6e7f',
    startMs: Date.UTC(2027, 1, 3, 6), slutMs: Date.UTC(2027, 1, 3, 6, 22, 16), pausMs: 0,
    s: () => kor(start(EMOM),
      ['tick', 240], ...andra(240, 'mangd', -1, 3), ...andra(240, 'kg', -1, 4), ['tick', 450.4], ['hoppa', 450.4],
      ['klar', 548.8], ['klar', 590.1], ['klar', 666], ratt(1, 0, 1, 'mangd', 300), ['klar', 699.6], ['klar', 800.8], ['klar', 826],
      ...Array.from({ length: 7 }, (_, i) => ['klar', 830 + i]), ['tick', 1306]),
  },
};
