/* S2: syntetiskt pass och två körningar (klar, avbruten) för exempelkuverten i tests/fixtures. Täcker
   stege som lista, per_sida, antal 2, kroppsvikt, max, amrap med öppen stege, id egen utan redskap och
   ett redskap utan ifylld vikt. Tider i sekunder från start; fasta id och tider (F8). */
import { readFileSync } from 'node:fs';
import { avsluta } from '../../js/logg.js';
import { bygg, starta, hantera } from '../../js/faser.js';

export const OV = JSON.parse(readFileSync(new URL('../../pass/ovningar.json', import.meta.url), 'utf8')).ovningar;

export const PASS = { id: 'egen-0a1b2c3d4e5f', namn: 'Syntetiskt S2', segment: [
  { typ: 'fortime', varv: 3, ovningar: [
    { id: 'lopning', mangd: 400, enhet: 'm' },
    { id: 'burpees', mangd: [10, 8, 6], enhet: 'reps' },
    { id: 'egen', namn: 'Syntetisk övning', mangd: 5, enhet: 'reps' },
  ] },
  { typ: 'intervall', varv: 2, ovningar: [
    { id: 'hantelrodd-en-arm', mangd: 8, enhet: 'reps', kg: 30, per_sida: true },
    { id: 'farmers-carry', mangd: 40, enhet: 'm', kg: { herr: 32, dam: 24 }, antal: 2 },
    { id: 'dead-hang', enhet: 'max', max_enhet: 's' },
    { id: 'vila', mangd: 60, enhet: 's' },
  ] },
  { typ: 'amrap', tid_s: 300, ovningar: [
    { id: 'air-squats', mangd: { start: 2, okning: 2 }, enhet: 'reps' },
    { id: 'kb-swings', mangd: 10, enhet: 'reps' },
    { id: 'pull-ups', mangd: 5, enhet: 'reps' },
  ] },
] };

/* For time: 3 × (löpning, burpees, egen) med Klar. */
const FORTIME = [[98.4, 128, 140], [241.6, 270, 282], [386, 412, 420]].flat().map(t => ['klar', t]);
/* Intervall varv 1: hantelrodd, farmers, dead hang med Klar och vilan går ut. */
const VARV1 = [['klar', 465], ['klar', 505], ['klar', 555], ['tick', 615]];

export const KORNINGAR = {
  klar: {
    korning_id: '5e0c1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b', startMs: Date.UTC(2027, 0, 11, 6),
    handelser: [...FORTIME, ...VARV1, ['klar', 660], ['klar', 700], ['klar', 750], ['tick', 810],
      ...Array.from({ length: 10 }, (_, i) => ['klar', 830 + 25 * i]), ['tick', 1110]],
  },
  avbruten: {
    korning_id: '6f1d2b3c-4d5e-4f6a-9b7c-8d9e0f1a2b3c', startMs: Date.UTC(2027, 0, 12, 6),
    handelser: [...FORTIME, ...VARV1, ['klar', 660], ['avsluta', 700]],
  },
};

/** Loggposten (med kuvertsträngen) för körningen namn. */
export function korning(namn) {
  const k = KORNINGAR[namn];
  const b = bygg(PASS, { kon: 'herr' });
  let s = starta(b.faser, 0, b);
  for (const [typ, t] of k.handelser) s = hantera(s, { typ, t });
  const kor = { s, pass: { kalla: 'mina', id: PASS.id, namn: PASS.namn }, startMs: k.startMs, paus: { pausMs: 0, sedan: null } };
  return avsluta(kor, { slutMs: k.startMs + Math.ceil(s.total) * 1000, tMs: 0, uuid: () => k.korning_id, appversion: 'syntetisk-s2', ovningar: OV }).post;
}
