/* K8 commit 6 (D53, D54, D59): loggvyn visar sändningsläget sist på huvudraden och löptempot i den
   utfällda posten (före Vikter). Fasta texter per lage; slutgiltig 409 = annan version hos tjänsten.
   Tempo i min/km bara inom 120–1200 s/km, annars "Tempo: –"; null ger ingen rad. Inga HTTP-statusar,
   adresser, token eller konfigId i HTML (D48). Posterna och kuvertet ändras inte (D51). Syntetiska poster. */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { loggRader, loggHtml } from '../js/loggvy.js';

before(() => { process.env.TZ = 'Europe/Stockholm'; });

const NU = new Date('2026-12-16T12:00:00Z');
const post = (o = {}) => ({
  korning_id: 'id-1', start: '2026-12-15T06:12:00.000Z', pass: { kalla: 'mina', id: 'p1', namn: 'Prov' }, total_tid_s: 1534, avslut: 'klar',
  segment: [{ typ: 'fortime', resultat: 'tid', tid_s: 754 }], ...o,
});
const rad = o => loggRader([post(o)], NU)[0];

test('loggRader: varje lage ger sin fasta text; saknad sandning = Inte skickat ännu; okänt lage tomt', () => {
  const fall = [
    ['vantar', 'Inte skickat ännu'], ['igen', 'Skickas igen senare'], ['stopp', 'Stoppad – se Synk under Mer'],
    ['klar', 'Skickat'], ['ogiltig', 'Ogiltig – skickas inte'], ['ej', 'Skickas inte'],
  ];
  for (const [lage, text] of fall) assert.equal(rad({ sandning: { lage } }).lage, text, lage);
  assert.equal(rad({}).lage, 'Inte skickat ännu');
  assert.equal(rad({ sandning: null }).lage, 'Inte skickat ännu');
  assert.equal(rad({ sandning: { lage: 'konstigt' } }).lage, '');
  assert.equal(rad({ sandning: { lage: 'toString' } }).lage, '');
});

test('slutgiltig: 409 ger Annan version finns hos tjänsten, 413 och 422 Avvisat av tjänsten', () => {
  assert.equal(rad({ sandning: { lage: 'slutgiltig', http: 409 } }).lage, 'Annan version finns hos tjänsten');
  assert.equal(rad({ sandning: { lage: 'slutgiltig', http: 413 } }).lage, 'Avvisat av tjänsten');
  assert.equal(rad({ sandning: { lage: 'slutgiltig', http: 422 } }).lage, 'Avvisat av tjänsten');
  assert.equal(rad({ sandning: { lage: 'slutgiltig' } }).lage, 'Avvisat av tjänsten');
});

test('tempo: 120 och 1200 visas, 119,9 och 1200,1 ger Tempo: –, null och icke-tal ingen rad', () => {
  assert.equal(rad({ tempo_s_per_km: 120 }).tempo, 'Tempo: 2:00 min/km');
  assert.equal(rad({ tempo_s_per_km: 1200 }).tempo, 'Tempo: 20:00 min/km');
  for (const t of [119.9, 1200.1, 0, -300]) assert.equal(rad({ tempo_s_per_km: t }).tempo, 'Tempo: –', String(t));
  for (const t of [null, undefined, '318', NaN, Infinity]) assert.equal(rad({ tempo_s_per_km: t }).tempo, '', String(t));
});

test('tempo avrundas till min:ss: 318,4 → 5:18, 318,5 → 5:19, 359,6 → 6:00', () => {
  assert.equal(rad({ tempo_s_per_km: 318.4 }).tempo, 'Tempo: 5:18 min/km');
  assert.equal(rad({ tempo_s_per_km: 318.5 }).tempo, 'Tempo: 5:19 min/km');
  assert.equal(rad({ tempo_s_per_km: 359.6 }).tempo, 'Tempo: 6:00 min/km');
});

test('loggHtml: läget sist på huvudraden, tempo före Vikter i den utfällda posten, escapat', () => {
  const h = loggHtml(loggRader([post({ avslut: 'avbruten', sandning: { lage: 'klar' }, tempo_s_per_km: 318.4, vikter: [{ id: 'x', kg: 20, antal: 1 }] })], NU, [{ id: 'x', namn: 'X' }]));
  assert.equal(h, '<details class="logg"><summary><b>Prov</b><small>tis 15 dec 07:12 · 25:34 · avbrutet · Skickat</small></summary>'
    + '<div class="ex">For time 12:34</div><div class="ex">Tempo: 5:18 min/km</div><div class="ex">Vikter: X 20 kg</div></details>');
  const e = loggHtml([{ ...rad({}), lage: '<i>&"', tempo: 'Tempo: <b>' }]);
  assert.ok(e.includes('· &lt;i&gt;&amp;&quot;</small>') && e.includes('<div class="ex">Tempo: &lt;b&gt;</div>'), e);
  assert.ok(!e.includes('<i>') && !e.includes('<b>T'));
});

test('post utan segment men med tempo kan fällas ut; utan segment och tempo en vanlig rad med läget', () => {
  assert.equal(loggHtml(loggRader([post({ segment: [], tempo_s_per_km: 1300 })], NU)),
    '<details class="logg"><summary><b>Prov</b><small>tis 15 dec 07:12 · 25:34 · Inte skickat ännu</small></summary><div class="ex">Tempo: –</div></details>');
  assert.equal(loggHtml(loggRader([post({ segment: [], sandning: { lage: 'ej' } })], NU)),
    '<div class="logg"><b>Prov</b><small>tis 15 dec 07:12 · 25:34 · Skickas inte</small></div>');
});

test('F6: varken http-status, konfigId, fel, adress eller token syns i HTML', () => {
  const HEMLIGT = ['https://exempel.invalid/resultat', 'syntetisk-token-4d2e8a1f', 'konfig-9b1c', 'falt:tempo_s_per_km'];
  const poster = [401, 403, 500, 409, 413].map((http, i) => post({
    korning_id: `k${i}`, sandning: { lage: http === 409 || http === 413 ? 'slutgiltig' : http === 500 ? 'igen' : 'stopp', http, forsok: 3, nasta: 9e12, konfigId: 'konfig-9b1c', fel: 'falt:tempo_s_per_km', adress: HEMLIGT[0], token: HEMLIGT[1] },
  }));
  const h = loggHtml(loggRader(poster, NU));
  for (const s of [...HEMLIGT, '401', '403', '500', '409', '413', 'http']) assert.ok(!h.includes(s), s);
});

test('D51/D53: loggRader och loggHtml ändrar inte posterna (strang och tempo_s_per_km orörda)', () => {
  const p = post({ strang: '{"format":"suffr-resultat"}', tempo_s_per_km: 318.4, sandning: { lage: 'slutgiltig', http: 409 }, vikter: [{ id: 'x', kg: 20, antal: 1 }] });
  const utan = post({ strang: '{"format":"suffr-resultat"}', tempo_s_per_km: null });
  const fore = structuredClone([p, utan]);
  loggHtml(loggRader([p, utan], NU, [{ id: 'x', namn: 'X' }]));
  assert.deepStrictEqual([p, utan], fore);
  assert.ok(!('sandning' in utan), 'ingen sandning läggs till');
});
