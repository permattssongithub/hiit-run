/* K8 commit 4 (D49): editorn på ett låst pass. ctx.last = 'skickat' | 'okant' (loggen oläsbar) |
   falskt. Öppna fält: Mängd, Kg, Varv och Taggar (och valet av kön); alla andra fält och val är
   disabled; knapparna ↑ ↓ ✕, + Segment och sökningen efter övningar ritas inte; överst en fast rad.
   Utan låset är formuläret byte-identiskt med K7. andra(..., {last: true}) gör bara de öppna ändringarna. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editorHtml, andra } from '../js/editor.js';

const OV = [{ id: 'bankpress', namn: 'Bänkpress' }, { id: 'vila', namn: 'Vila' }, { id: 'lopning', namn: 'Löpning' }];
const U = () => ({
  id: 'egen-0123456789ab', namn: 'Eget A', taggar: ['styrka'], timecap_s: 1800,
  segment: [
    { typ: 'intervall', varv: 5, resultat: 'ingen', ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: { herr: 75, dam: 40 } }, { id: 'vila', mangd: 150, enhet: 's' }] },
    { typ: 'emom', varv: 6, intervall_s: 60, vila_efter_s: 30, tid_s: 360, ovningar: [{ id: 'lopning', mangd: 400, enhet: 'm' }] },
  ],
});
const SKICKAT = 'Passet är skickat till den externa tjänsten: bara mängd, kg, varv och taggar kan ändras här. Använd Redigera som kopia för att ändra strukturen.';
const OKANT = 'Loggen kunde inte läsas – strukturen är låst tills vidare. Bara mängd, kg, varv och taggar kan ändras här.';
const falt = h => [...h.matchAll(/<(input|select)\b([^>]*)>/g)].map(m => {
  const a = m[2];
  const namn = a.includes('data-kon') ? 'kon' : a.includes('data-sok') ? 'sok' : `${a.match(/data-h="(\w+)"/)[1]}.${a.match(/data-falt="(\w+)"/)[1]}`;
  return [namn, / disabled(?=[ >]|$)/.test(a)];
});

test('låst: exakt Mängd, Kg, Varv, Taggar och kön öppna; övriga fält disabled; inga knappar eller sökning', () => {
  const h = editorHtml(U(), { ovningar: OV, kon: 'herr', last: 'skickat' });
  const f = falt(h);
  const oppna = [...new Set(f.filter(([, d]) => !d).map(([n]) => n))].sort();
  const lasta = [...new Set(f.filter(([, d]) => d).map(([n]) => n))].sort();
  assert.deepStrictEqual(oppna, ['kon', 'ov.kg', 'ov.mangd', 'pass.taggar', 'seg.varv']);
  assert.deepStrictEqual(lasta, ['ov.enhet', 'pass.namn', 'pass.timecap', 'seg.intervall_s', 'seg.resultat', 'seg.tid', 'seg.typ', 'seg.vila_efter_s']);
  for (const s of ['data-h="segNy"', 'data-h="segFlytta"', 'data-h="segBort"', 'data-h="ovFlytta"', 'data-h="ovBort"', 'data-sok', 'rTraff-', '<button']) assert.ok(!h.includes(s), s);
  assert.ok(h.startsWith(`<p class="sub" data-las>${SKICKAT}</p>`));
  assert.ok(h.includes('value="5"') && h.includes('value="75"'), 'värdena visas');
});

test('låst för att loggen inte kunde läsas: samma fält, annan fast rad', () => {
  const h = editorHtml(U(), { ovningar: OV, kon: 'herr', last: 'okant' });
  assert.ok(h.startsWith(`<p class="sub" data-las>${OKANT}</p>`));
  assert.deepStrictEqual(falt(h), falt(editorHtml(U(), { ovningar: OV, kon: 'herr', last: 'skickat' })));
});

test('olåst: byte-identiskt med K7 (utan last, last false), med knappar, sökning och alla fält öppna', () => {
  const k7 = editorHtml(U(), { ovningar: OV, kon: 'herr' });
  assert.equal(editorHtml(U(), { ovningar: OV, kon: 'herr', last: false }), k7);
  assert.ok(!k7.includes('data-las'));
  assert.ok(k7.includes('data-h="segNy"') && k7.includes('data-sok="1"') && k7.includes('data-h="ovBort"'));
  assert.deepStrictEqual(falt(k7).filter(([, d]) => d), []);
});

test('andra med låset: mängd, kg, varv och taggar ändras; allt strukturellt lämnas orört', () => {
  const last = { last: true };
  const h = (typ, falt, varde, i, j) => ({ typ, falt, varde, i, j, kon: 'herr' });
  assert.equal(andra(U(), h('ov', 'mangd', '6', 0, 0), last).segment[0].ovningar[0].mangd, 6);
  assert.deepStrictEqual(andra(U(), h('ov', 'kg', '77,5', 0, 0), last).segment[0].ovningar[0].kg, { herr: 77.5, dam: 40 });
  assert.equal(andra(U(), h('seg', 'varv', '7', 0), last).segment[0].varv, 7);
  assert.deepStrictEqual(andra(U(), h('pass', 'taggar', 'styrka, vår2027'), last).taggar, ['styrka', 'vår2027']);
  const struktur = [
    h('pass', 'namn', 'Nytt'), h('pass', 'timecap', '20'),
    h('seg', 'typ', 'fortime', 0), h('seg', 'tid', '5', 1), h('seg', 'intervall_s', '90', 1), h('seg', 'vila_efter_s', '0', 1), h('seg', 'resultat', 'tid', 0),
    h('ov', 'enhet', 'm', 0, 0),
    { typ: 'segNy' }, { typ: 'segBort', i: 0 }, { typ: 'segFlytta', i: 0, steg: 1 },
    { typ: 'ovNy', i: 0, id: 'lopning' }, { typ: 'ovBort', i: 0, j: 0 }, { typ: 'ovFlytta', i: 0, j: 0, steg: 1 },
  ];
  for (const x of struktur) assert.deepStrictEqual(andra(U(), x, last), U(), JSON.stringify(x));
  assert.equal(andra(U(), h('pass', 'namn', 'Nytt')).namn, 'Nytt', 'utan låset som förut');
  assert.equal(andra(U(), { typ: 'segNy' }).segment.length, 3);
});
