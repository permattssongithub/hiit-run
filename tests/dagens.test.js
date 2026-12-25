/* S4 (D64): js/dagens.js – Dagens pass från den externa tjänsten. Ren logik, bara falsk fetch och
   syntetiska adresser under .invalid (D29). Svaret valideras strikt; okända fält ignoreras och sparas
   aldrig; titeln är opålitlig text och escapas alltid. Hämtningen använder samma anrop som Testa
   anslutning; adress och token lämnar aldrig modulen (D48). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idagLokal, tolkaDagens, hamtaDagens, hemVy, skaHamta, dagensHtml, valHtml, synligaVal, MIN_MELLAN_MS, FEL_MELLAN_MS } from '../js/dagens.js';
import { miljoK8, VARDEN } from './hjalp/k8.js';

const IDAG = '2026-12-23';
const SVAR = { format: 'dagens-pass', formatversion: 1, datum: IDAG, plan: 'ok', pass: [{ titel: 'Långpass', start: '07:30' }] };
const text = o => JSON.stringify(o);

test('idagLokal: ÅÅÅÅ-MM-DD i lokal tid', () => {
  assert.equal(idagLokal(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
  assert.equal(idagLokal(new Date(2026, 11, 23, 0, 0)), '2026-12-23');
});

test('tolkaDagens: giltigt svar för alla tre planlägen; bara kända fält sparas', () => {
  for (const plan of ['ok', 'gammal', 'saknas']) assert.deepStrictEqual(tolkaDagens(text({ ...SVAR, plan }), IDAG), { datum: IDAG, plan, pass: SVAR.pass });
  const extra = { ...SVAR, okant: 'x', pass: [{ titel: ' Långpass ', start: null, plats: 'syntetisk' }] };
  assert.deepStrictEqual(tolkaDagens(text(extra), IDAG), { datum: IDAG, plan: 'ok', pass: [{ titel: 'Långpass', start: null }] });
  assert.deepStrictEqual(tolkaDagens(text({ ...SVAR, pass: [] }), IDAG), { datum: IDAG, plan: 'ok', pass: [] });
});

test('tolkaDagens: fel i kända fält ignorerar hela svaret', () => {
  const fel = [
    { ...SVAR, format: 'annat' }, { ...SVAR, formatversion: 2 }, { ...SVAR, formatversion: '1' }, { ...SVAR, datum: '2026-12-22' },
    { ...SVAR, datum: '2026-12-24' }, { ...SVAR, datum: null }, { ...SVAR, plan: undefined }, { ...SVAR, plan: 'okänd' }, { ...SVAR, plan: 1 },
    { ...SVAR, pass: null }, { ...SVAR, pass: {} }, { ...SVAR, pass: ['Långpass'] }, { ...SVAR, pass: [{ start: null }] },
    { ...SVAR, pass: [{ titel: '', start: null }] }, { ...SVAR, pass: [{ titel: '   ', start: null }] }, { ...SVAR, pass: [{ titel: 5, start: null }] },
    { ...SVAR, pass: [{ titel: 'x'.repeat(201), start: null }] }, { ...SVAR, pass: [{ titel: 'A' }] },
    { ...SVAR, pass: [{ titel: 'A', start: '7:30' }] }, { ...SVAR, pass: [{ titel: 'A', start: '24:00' }] }, { ...SVAR, pass: [{ titel: 'A', start: '07:60' }] },
    { ...SVAR, pass: [{ titel: 'A', start: 730 }] },
    { ...SVAR, pass: Array.from({ length: 21 }, (_, i) => ({ titel: `Pass ${i}`, start: null })) },
  ];
  for (const o of fel) assert.equal(tolkaDagens(text(o), IDAG), null, text(o).slice(0, 120));
  for (const t of ['', 'inte json', '[]', 'null', '"x"', text(SVAR).replace('"formatversion":1', '"formatversion":1.0'), text({ ...SVAR, pass: [{ titel: 'x'.repeat(200), start: null }], fyll: 'y'.repeat(17000) })])
    assert.equal(tolkaDagens(t, IDAG), null, t.slice(0, 60));
  assert.equal(tolkaDagens(null, IDAG), null);
  assert.notEqual(tolkaDagens(text({ ...SVAR, pass: [{ titel: 'x'.repeat(200), start: '23:59' }] }), IDAG), null, '200 tecken och 23:59 godtas');
  assert.notEqual(tolkaDagens(text({ ...SVAR, pass: Array.from({ length: 20 }, (_, i) => ({ titel: `Pass ${i}`, start: null })) }), IDAG), null, '20 rader godtas');
});

test('tolkaDagens: sortering på start, tidlösa sist i svarets ordning', () => {
  const o = { ...SVAR, pass: [{ titel: 'C', start: null }, { titel: 'B', start: '18:00' }, { titel: 'D', start: null }, { titel: 'A', start: '06:15' }] };
  assert.deepStrictEqual(tolkaDagens(text(o), IDAG).pass.map(p => p.titel), ['A', 'B', 'C', 'D']);
});

/* Falsk fetch med kropp; vanta: svaret släpps först när slapp() anropas. */
function fetchMed(svar, { vanta = false } = {}) {
  const anrop = [], koade = [];
  const f = async (url, init) => {
    anrop.push({ url, init });
    if (vanta) await new Promise(ok => koade.push(ok));
    const s = svar.shift();
    if (s === 'natfel') throw new TypeError('Failed to fetch');
    return { status: s.status, text: async () => s.kropp ?? '' };
  };
  f.anrop = anrop;
  f.slapp = () => koade.splice(0).forEach(ok => ok());
  return f;
}

test('hamtaDagens: exakt anrop mot adressen för test; 200 sparas, 204 är färsk plan utan pass', async () => {
  const m = await miljoK8();
  const k = await m.konfigDb.spara(VARDEN);
  const f = fetchMed([{ status: 200, kropp: text(SVAR) }, { status: 204 }]);
  const r = await hamtaDagens({ konfigDb: m.konfigDb, fetch: f, idag: IDAG });
  assert.deepStrictEqual(r, { lage: 'pass', svar: { datum: IDAG, plan: 'ok', pass: SVAR.pass } });
  assert.equal(f.anrop[0].url, VARDEN.testadress);
  const { signal, ...init } = f.anrop[0].init;
  assert.deepStrictEqual(init, { method: 'GET', headers: { Authorization: `Bearer ${VARDEN.token}` }, redirect: 'error', cache: 'no-store' });
  assert.ok(signal instanceof AbortSignal);
  assert.ok(!f.anrop[0].url.includes(VARDEN.token), 'token aldrig i adressen');
  assert.deepStrictEqual(await m.konfigDb.hamtaDagens(), r.svar);
  assert.deepStrictEqual(await hamtaDagens({ konfigDb: m.konfigDb, fetch: f, idag: IDAG }), { lage: 'tom', svar: { datum: IDAG, plan: 'ok', pass: [] } });
  assert.deepStrictEqual(await m.konfigDb.hamtaDagens(), { datum: IDAG, plan: 'ok', pass: [] });
  assert.equal((await m.konfigDb.hamta()).konfigId, k.konfigId, 'konfigId oförändrat');
});

test('hamtaDagens: fel och ignorerade svar behåller det sparade; inga värden i resultatet', async () => {
  const m = await miljoK8();
  await m.konfigDb.spara(VARDEN);
  await hamtaDagens({ konfigDb: m.konfigDb, fetch: fetchMed([{ status: 200, kropp: text(SVAR) }]), idag: IDAG });
  const fall = [[{ status: 401 }, 'fel'], [{ status: 500 }, 'fel'], [{ status: 302 }, 'fel'], ['natfel', 'fel'],
    [{ status: 200, kropp: text({ ...SVAR, datum: '2026-12-22' }) }, 'ignorerad'], [{ status: 200, kropp: 'trasig' }, 'ignorerad']];
  for (const [svar, lage] of fall) {
    const r = await hamtaDagens({ konfigDb: m.konfigDb, fetch: fetchMed([svar]), idag: IDAG });
    assert.deepStrictEqual(r, { lage }, JSON.stringify(svar));
    assert.deepStrictEqual(await m.konfigDb.hamtaDagens(), { datum: IDAG, plan: 'ok', pass: SVAR.pass });
    for (const v of Object.values(VARDEN)) assert.ok(!JSON.stringify(r).includes(v));
  }
});

test('hamtaDagens: utan konfiguration inget anrop', async () => {
  const m = await miljoK8();
  const f = fetchMed([{ status: 200, kropp: text(SVAR) }]);
  assert.deepStrictEqual(await hamtaDagens({ konfigDb: m.konfigDb, fetch: f, idag: IDAG }), { lage: 'ej-konfig' });
  await m.konfigDb.spara(VARDEN);
  await m.konfigDb.taBort();
  assert.deepStrictEqual(await hamtaDagens({ konfigDb: m.konfigDb, fetch: f, idag: IDAG }), { lage: 'ej-konfig' });
  assert.equal(f.anrop.length, 0);
});

test('hamtaDagens: byts konfigurationen eller tas den bort under hämtningen sparas svaret inte', async () => {
  for (const andra of [m => m.konfigDb.spara({ ...VARDEN, token: 'syntetisk-token-ny' }), m => m.konfigDb.taBort()]) {
    const m = await miljoK8();
    await m.konfigDb.spara(VARDEN);
    const f = fetchMed([{ status: 200, kropp: text(SVAR) }], { vanta: true });
    const p = hamtaDagens({ konfigDb: m.konfigDb, fetch: f, idag: IDAG });
    for (let i = 0; i < 100 && !f.anrop.length; i++) await new Promise(r => setTimeout(r, 1));
    assert.equal(f.anrop.length, 1);
    await andra(m);
    f.slapp();
    assert.deepStrictEqual(await p, { lage: 'inaktuell' });
    assert.equal(await m.konfigDb.hamtaDagens(), null);
  }
});

test('hamtaDagens: adress för test utan token eller adress för resultat räknas som ingen konfiguration', async () => {
  const f = fetchMed([{ status: 200, kropp: text(SVAR) }]);
  for (const k of [{ adress: null, testadress: VARDEN.testadress, token: null }, { adress: null, testadress: VARDEN.testadress, token: VARDEN.token }, { adress: VARDEN.adress, testadress: VARDEN.testadress, token: '' }]) {
    const konfigDb = { hamta: async () => ({ ...k, konfigId: 'k' }), sparaDagens: async () => true };
    assert.deepStrictEqual(await hamtaDagens({ konfigDb, fetch: f, idag: IDAG }), { lage: 'ej-konfig' });
  }
  assert.equal(f.anrop.length, 0);
});

test('skaHamta: vid start alltid; 15 min efter godkänt svar, 30 s efter fel, ignorerat eller inaktuellt; ny dag bryter spärren', () => {
  const T = Date.UTC(2026, 11, 23, 8);
  assert.equal(MIN_MELLAN_MS, 15 * 60 * 1000);
  assert.equal(FEL_MELLAN_MS, 30 * 1000);
  assert.equal(skaHamta({ forsok: null, nu: T, idag: IDAG }), true);
  for (const lage of ['pass', 'tom']) {
    const f = { tid: T, datum: IDAG, lage };
    assert.equal(skaHamta({ forsok: f, nu: T + FEL_MELLAN_MS, idag: IDAG }), false, `${lage}: 30 s räcker inte`);
    assert.equal(skaHamta({ forsok: f, nu: T + MIN_MELLAN_MS - 1, idag: IDAG }), false, lage);
    assert.equal(skaHamta({ forsok: f, nu: T + MIN_MELLAN_MS, idag: IDAG }), true, lage);
    assert.equal(skaHamta({ forsok: f, nu: T + 1000, idag: '2026-12-24' }), true, `${lage}: ny dag`);
    assert.equal(skaHamta({ forsok: f, nu: T + 1000, idag: IDAG, start: true }), true);
  }
  for (const lage of ['fel', 'ignorerad', 'inaktuell']) {
    const f = { tid: T, datum: IDAG, lage };
    assert.equal(skaHamta({ forsok: f, nu: T + FEL_MELLAN_MS - 1, idag: IDAG }), false, lage);
    assert.equal(skaHamta({ forsok: f, nu: T + FEL_MELLAN_MS, idag: IDAG }), true, lage);
    assert.equal(skaHamta({ forsok: f, nu: T + 1000, idag: '2026-12-24' }), true, `${lage}: ny dag`);
  }
});

test('hemVy: planlägena, gammalt datum och misslyckad hämtning', () => {
  const P = [{ titel: 'Långpass', start: '07:30' }];
  const v = (svar, forsok = null) => hemVy({ svar, idag: IDAG, forsok });
  assert.deepStrictEqual(v({ datum: IDAG, plan: 'ok', pass: P }), { rad: '', kort: P });
  assert.deepStrictEqual(v({ datum: IDAG, plan: 'ok', pass: [] }), { rad: 'Inget pass planerat i dag', kort: null });   // S7b (D67)
  assert.deepStrictEqual(v({ datum: IDAG, plan: 'gammal', pass: P }), { rad: 'Planen kan vara inaktuell', kort: P });
  assert.deepStrictEqual(v({ datum: IDAG, plan: 'gammal', pass: [] }), { rad: 'Planen kan vara inaktuell', kort: null });
  assert.deepStrictEqual(v({ datum: IDAG, plan: 'saknas', pass: P }), { rad: 'Ingen plan hittades', kort: null });
  assert.deepStrictEqual(v({ datum: '2026-12-22', plan: 'ok', pass: P }), { rad: '', kort: null });
  assert.deepStrictEqual(v(null), { rad: '', kort: null });
  for (const lage of ['fel', 'ignorerad']) {
    assert.deepStrictEqual(v(null, lage), { rad: 'Dagens pass kunde inte hämtas', kort: null }, lage);
    assert.deepStrictEqual(v({ datum: '2026-12-22', plan: 'ok', pass: P }, lage), { rad: 'Dagens pass kunde inte hämtas', kort: null });
    assert.deepStrictEqual(v({ datum: IDAG, plan: 'ok', pass: P }, lage), { rad: '', kort: P }, 'sparat svar för i dag visas som planerat');
  }
  for (const lage of ['pass', 'tom', 'inaktuell', null]) assert.equal(v(null, lage).rad, '', String(lage));
});

test('dagensHtml: tid och titel escapade; kopplat kort öppnar passet och har Byt, okopplat har Välj pass', () => {
  const rader = [{ titel: 'Långpass', start: '07:30' }, { titel: '<img src=x onerror=alert(1)> & "t"', start: null }];
  const h = dagensHtml(rader, [{ lage: 'kopplad', kalla: 'bib', id: 'var27-e-langpass', namn: 'Vår27 E: <Långpass>' }, { lage: 'forslag' }]);
  assert.ok(h.includes('data-k="bib:var27-e-langpass"'));
  assert.ok(h.includes('07:30 · Långpass'));
  assert.ok(h.includes('Vår27 E: &lt;Långpass&gt;'));
  assert.ok(h.includes('data-byt="0"') && !h.includes('data-valj="0"'));
  assert.ok(h.includes('data-valj="1"') && h.includes('Välj pass') && !h.includes('data-byt="1"'));
  assert.ok(!h.includes('<img') && h.includes('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;t&quot;'));
  assert.ok(h.indexOf('Långpass') < h.indexOf('&lt;img'));
});

test('valHtml: rubrik med escapad titel, en knapp per pass och Avbryt', () => {
  const h = valHtml('<b>X</b>', [{ kalla: 'bib', pass: { id: 'nelson', namn: 'Nelson' } }, { kalla: 'mina', pass: { id: 'egen-1', namn: 'Mitt <pass>' } }]);
  assert.ok(h.includes('&lt;b&gt;X&lt;/b&gt;') && !h.includes('<b>X'));
  assert.ok(h.includes('data-valt="bib:nelson"') && h.includes('data-valt="mina:egen-1"') && h.includes('Mitt &lt;pass&gt;'));
  assert.ok(h.includes('id="dagensAvbryt"'));
  assert.ok(!h.includes('dagensSok'), 'högst 10 pass: inget sökfält');
  assert.ok(h.indexOf('id="dagensAvbryt"') < h.indexOf('data-valt='), 'Avbryt före listan');
});

test('valHtml: sökfält med klassen sok först vid fler än 10 pass, Avbryt direkt under, före listan', () => {
  const lista = n => Array.from({ length: n }, (_, i) => ({ kalla: 'bib', pass: { id: `p${i}`, namn: `Pass ${i}` } }));
  assert.ok(!valHtml('T', lista(10)).includes('dagensSok'));
  const h = valHtml('T', lista(11));
  const sok = '<input id="dagensSok" class="sok" type="search" placeholder="Sök pass" autocomplete="off">';
  assert.ok(h.startsWith(`<p class="sub">Välj pass för T</p><div class="sokram">${sok}<button class="sokrensa" id="dagensSokRensa" type="button" aria-label="Rensa sökningen" hidden>×</button></div><button class="pill ghost" id="dagensAvbryt">Avbryt</button><button class="pill ghost" data-valt="bib:p0">`));   // S7c (D68)
  assert.equal(h.split('data-valt=').length - 1, 11);
});

test('synligaVal: samma sökning som passlistan (delord i namn, övningar och taggar)', () => {
  const ov = [{ id: 'rodd', namn: 'Roddmaskin', alias: [] }];
  const lista = [{ kalla: 'bib', pass: { id: 'a', namn: 'Nelson', taggar: ['emom'], segment: [] } }, { kalla: 'mina', pass: { id: 'b', namn: 'Mitt', segment: [{ ovningar: [{ id: 'rodd' }] }] } }];
  assert.deepStrictEqual(synligaVal(lista, '', ov), [true, true]);
  assert.deepStrictEqual(synligaVal(lista, 'NELS', ov), [true, false]);
  assert.deepStrictEqual(synligaVal(lista, 'rodd', ov), [false, true]);
  assert.deepStrictEqual(synligaVal(lista, 'emo', ov), [true, false]);
});
