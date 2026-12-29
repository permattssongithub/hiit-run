/* S11d (D82 "4a"): ingen viktrad på ergometrar (redskap Maskin: rodd, skierg, cykel) när passet saknar vikt på raden –
   varken i körvyn, rutan Nästa, Förra setet eller slutvyn – och motorn ger då ingen vikt med + eller rättning.
   Har passet en vikt på en Maskin-rad visas den och går att ändra som förut. Övriga övningar utan vikt har kvar
   "Ingen vikt" med +. "Gäller det här setet och resten" och "Gäller resten av seten" visas bara när någon rad har
   något att ändra (Per 2026-12-29: SkiErg på tid utan vikt). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bygg, starta, hantera, ratta, utanVikt } from '../js/faser.js';
import { reglage, rutaHtml, forraHtml } from '../js/visning.js';
import { rattaSteg, utfort } from '../js/utfort.js';
import { slutvy } from '../js/slutvy.js';
import { OV, REDSKAP } from './hjalp/v23.js';

const P = (...segment) => ({ id: 'egen-erg', namn: 'Erg', segment });
const kor = (s, ...h) => h.reduce((x, [typ, t, e]) => hantera(x, { typ, t, ...(e ?? {}) }), s);
function start(pass, senast = {}) {
  const b = bygg(pass, { kon: 'herr' });
  assert.deepStrictEqual(b.fel, []);
  return { s: starta(b.faser, 0, { ...b, senast, redskap: REDSKAP }), ctx: { pass, ovningar: OV } };
}
const VILA = { id: 'vila', mangd: 60, enhet: 's' };
const plus = (s, t) => kor(s, ['andra', t, { falt: 'kg', steg: 1 }]);

test('redskapen: rodd, skierg och cykel är Maskin i ovningar.json', () => {
  assert.deepStrictEqual(['rodd', 'skierg', 'cykel'].map(id => REDSKAP[id]), ['Maskin', 'Maskin', 'Maskin']);
});

test('utanVikt: Kroppsvikt, och Maskin utan vikt i passet; Maskin med vikt, annat redskap och radens eget redskap', () => {
  const s = { redskap: REDSKAP };
  assert.equal(utanVikt(s, { id: 'skierg' }), true);
  assert.equal(utanVikt(s, { id: 'rodd', kg: 10 }), false, 'vikt i passet');
  assert.equal(utanVikt(s, { id: 'push-ups', kg: 10 }), true, 'Kroppsvikt, även med vikt i passet');
  assert.equal(utanVikt(s, { id: 'hantelrodd-en-arm' }), false, 'annat redskap utan vikt: Ingen vikt med +');
  assert.equal(utanVikt(s, { id: 'egen', redskap: 'Maskin' }), true, 'radens eget redskap');
  assert.equal(utanVikt(s, { id: 'skierg', redskap: 'Hantlar' }), false, 'radens eget redskap går före övningens');
});

test('SkiErg på tid utan vikt: ingen kg-rad och ingen "Gäller …", varken under setet, i rutan Nästa eller i Förra setet', () => {
  const { s, ctx } = start(P({ typ: 'intervall', varv: 2, ovningar: [{ id: 'skierg', mangd: 900, enhet: 's' }, VILA] }), { skierg: { kg: 12 } });
  const r = reglage(s, ctx);
  assert.deepStrictEqual(r.ruta.rader, [{ falt: 'mangd', text: '15 min', minus: false, plus: false }]);
  assert.deepStrictEqual([r.ruta.galler, r.ruta.senast], [null, null], 'inget att ändra: ingen "Gäller …" och ingen Senast');
  assert.ok(!/Ingen vikt|Gäller|data-falt="kg"/.test(rutaHtml(r.ruta)));
  assert.equal(plus(s, 10), s, 'motorn: + ger ingen vikt');
  const vila = kor(s, ['klar', 300]);
  assert.equal(vila.faser[vila.idx].ovningar[0].id, 'vila');
  const v = reglage(vila, ctx);
  assert.equal(v.ruta.rubrik, 'Nästa · varv 2 av 2');
  assert.deepStrictEqual(v.ruta.rader, [{ falt: 'mangd', text: '15 min', minus: false, plus: false }]);
  assert.equal(v.ruta.galler, null, 'under vilan: ingen "Gäller resten av seten"');
  assert.deepStrictEqual(v.forra, { nr: 0, text: 'Förra setet: 5 min', rader: [{ falt: 'mangd', text: '5 min', minus: false, plus: false }] });
  assert.ok(!/Ingen vikt|data-falt="kg"/.test(forraHtml(v.forra)));
  assert.equal(plus(vila, 310), vila, 'motorn: + under vilan ger ingen vikt på nästa set');
  assert.equal(rattaSteg(vila, 0, 'kg', 1), undefined, 'rättningen: inget steg');
  assert.equal(ratta(vila, { nr: 0, falt: 'kg', varde: 20 }), vila, 'rättningen: ingen vikt');
});

test('rodd i meter och cykel i kcal utan vikt: bara mängden, med "Gäller …" eftersom mängden går att ändra', () => {
  const { s, ctx } = start(P({ typ: 'fortime', ovningar: [{ id: 'rodd', mangd: 500, enhet: 'm' }, { id: 'cykel', mangd: 15, enhet: 'kcal' }] }));
  const r = reglage(s, ctx);
  assert.deepStrictEqual(r.ruta.rader, [{ falt: 'mangd', text: '500 m', minus: true, plus: true }]);
  assert.equal(r.ruta.galler, 'Gäller det här setet och resten');
  const c = kor(s, ['klar', 100]);
  assert.deepStrictEqual(reglage(c, ctx).ruta.rader, [{ falt: 'mangd', text: '15 kcal', minus: true, plus: true }]);
  const slut = kor(plus(c, 101), ['klar', 160]);
  assert.equal(slut.klart, true);
  const rader = utfort(slut, OV).rader;
  assert.ok(rader['0/0'].set.every(x => !('kg' in x)) && rader['0/1'].set.every(x => !('kg' in x)), 'ingen vikt i seten');
});

test('Maskin med vikt i passet: kg-raden som förut, + och −, Senast, rättning; − till ingen vikt lämnar raden kvar', () => {
  const { s, ctx } = start(P({ typ: 'intervall', varv: 2, ovningar: [{ id: 'rodd', mangd: 500, enhet: 'm', kg: 1 }, VILA] }), { rodd: { kg: 12 } });
  const r = reglage(s, ctx);
  assert.deepStrictEqual(r.ruta.rader[0], { falt: 'kg', text: '1 kg', minus: true, plus: true });
  assert.equal(r.ruta.senast, 'Senast: 12 kg');
  assert.equal(reglage(plus(s, 10), ctx).ruta.rader[0].text, '2 kg');
  const utan = kor(s, ['andra', 10, { falt: 'kg', steg: -1 }]);
  assert.deepStrictEqual(reglage(utan, ctx).ruta.rader[0], { falt: 'kg', text: 'Ingen vikt', minus: false, plus: true });
  const vila = kor(s, ['klar', 100]);
  assert.equal(reglage(vila, ctx).forra.rader[0].falt, 'kg');
  assert.equal(rattaSteg(vila, 0, 'kg', 1), 2);
  assert.equal(ratta(vila, { nr: 0, falt: 'kg', varde: 20 }).faktiskt[0].kg, 20);
});

test('övriga utan vikt: "Ingen vikt" med + som förut', () => {
  const { s, ctx } = start(P({ typ: 'intervall', ovningar: [{ id: 'hantelrodd-en-arm', mangd: 8, enhet: 'reps' }] }));
  assert.deepStrictEqual(reglage(s, ctx).ruta.rader[0], { falt: 'kg', text: 'Ingen vikt', minus: false, plus: true });
  assert.equal(reglage(plus(s, 10), ctx).ruta.rader[0].text, '5 kg');
});

test('slutvyn: rodd utan vikt bara mängden, rodd med vikt kg och mängd', () => {
  const { s, ctx } = start(P({ typ: 'fortime', ovningar: [{ id: 'rodd', mangd: 500, enhet: 'm' }, { id: 'rodd', mangd: 500, enhet: 'm', kg: 10 }] }));
  const slut = kor(s, ['klar', 100], ['klar', 200]);
  assert.equal(slut.klart, true);
  const utkast = { korning_id: 'k', klamt: { total: slut.total }, appversion: 'x', pass: { kalla: 'mina', id: 'egen-erg', namn: 'Erg' }, s: slut };
  const m = nr => slutvy(utkast, ctx, { vald: nr }).block[0].ovningar[nr].reglage.map(r => r.falt);
  assert.deepStrictEqual(m(0), ['mangd']);
  assert.deepStrictEqual(m(1), ['kg', 'mangd']);
});
