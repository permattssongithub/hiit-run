/* K6R UI (krav 1, tillägg 2): "Återställ från fil" i Mer bredvid Exportera data. Filväljare →
   validering → bekräftelse med antal → återställning → besked. Vägran säger vilken källa som inte
   är tom och, för hiitrun2, att Klassisk vy inte får öppnas före återställningen.
   Fejkad DOM som i diagnos.test; klassisk.html saknar knappen och påverkas inte. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { starta } from '../js/diagnos.js';
import { fragaText, resultatText } from '../js/aterstall.js';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { miljo as fylldMiljo, fyll, exporttext, fejkLs, RAW } from './hjalp/k6r.js';

const las = u => readFileSync(new URL(`../${u}`, import.meta.url), 'utf8');
const exportfil = async (raw = RAW) => exporttext(await fyll(await fylldMiljo(), { raw }));

function ui({ text = null, bekrafta = true, ls = fejkLs(null), utanKnapp = false } = {}) {
  const ids = ['diag', 'k3Export', 'k3Migrera', ...(utanKnapp ? [] : ['k3Aterstall', 'k3Fil'])];
  const el = Object.fromEntries(ids.map(id => [id, { id, textContent: '', value: 'gammalt', disabled: false, onclick: null, onchange: null, style: {}, klick: 0 }]));
  if (el.k3Fil) { el.k3Fil.files = text === null ? [] : [{ name: 'syntetisk.json', text: async () => text }]; el.k3Fil.click = () => { el.k3Fil.klick++; }; }
  const idb = new IDBFactory();
  const fragor = [], meddelanden = [], persist = { n: 0 };
  return {
    el, idb, ls, fragor, meddelanden, persist,
    env: {
      document: { getElementById: id => el[id] ?? null },
      fetch: async u => ({ ok: true, status: 200, json: async () => JSON.parse(las(u)) }),
      indexedDB: idb,
      localStorage: ls,
      navigator: { storage: { persisted: async () => false, persist: async () => { persist.n++; return true; } } },
      dela: async () => true,
      confirm: q => { fragor.push(q); return bekrafta; },
      alert: m => meddelanden.push(m),
    },
  };
}
async function innehall(u) {
  const h3 = await oppnaH3(u.idb), lg = await oppnaLogg(u.idb);
  return { ls: [...u.ls.data], h3: await h3.dumpa(), logg: await lg.dumpa() };
}
const TOM = { ls: [], h3: { pass: [], meta: [] }, logg: { logg: [], tempo: [] } };

test('Mer: knappen ligger bredvid Exportera data, filväljaren tar .json; Klassisk vy har ingen knapp', () => {
  const index = las('index.html');
  assert.match(index, /<button class="pill ghost" id="k3Export">Exportera data<\/button><button class="pill ghost" id="k3Aterstall">Återställ från fil<\/button>/);
  assert.match(index, /<input type="file" id="k3Fil" accept="\.json,application\/json" hidden>/);
  assert.ok(!las('klassisk.html').includes('k3Aterstall'));
});

test('Klassisk vy (ingen knapp): diagnos startar som förut och inget kastar', async () => {
  const u = ui({ utanKnapp: true });
  await starta(u.env);
  assert.match(u.el.diag.textContent, /Egna pass: 0/);
  assert.equal(u.el.k3Export.onclick !== null, true);
});

test('knappen öppnar filväljaren (och nollställer den så samma fil kan väljas igen)', async () => {
  const u = ui();
  await starta(u.env);
  u.el.k3Aterstall.onclick();
  assert.equal(u.el.k3Fil.klick, 1);
  assert.equal(u.el.k3Fil.value, '');
});

test('bekräftelsen visar antal pass, loggposter, tempoposter och v2-data; nej ⇒ inget skrivs', async () => {
  const u = ui({ text: await exportfil(), bekrafta: false });
  await starta(u.env);
  await u.el.k3Fil.onchange();
  assert.deepStrictEqual(u.fragor, [fragaText({ pass: 2, loggposter: 3, tempoposter: 4, v2: true })]);
  assert.match(u.fragor[0], /2 pass, 3 loggposter, 4 tempoposter, v2-data finns/);
  assert.deepStrictEqual(await innehall(u), TOM);
  assert.deepStrictEqual(u.meddelanden, []);
});

test('ogiltig fil: beskedet har felkoden, ingen fråga, inget skrivs', async () => {
  const u = ui({ text: '{"format":"hiitrun-export","version":2}' });
  await starta(u.env);
  await u.el.k3Fil.onchange();
  assert.deepStrictEqual(u.fragor, []);
  assert.equal(u.meddelanden.length, 1);
  assert.match(u.meddelanden[0], /\(version\)/);
  assert.deepStrictEqual(await innehall(u), TOM);
});

test('lyckad återställning: datan på plats, beständig lagring begärd, besked och diagnosraden uppdaterad', async () => {
  const text = await exportfil();
  const u = ui({ text });
  await starta(u.env);
  const fore = u.persist.n;
  await u.el.k3Fil.onchange();
  const o = JSON.parse(text);
  const nu = await innehall(u);
  assert.deepStrictEqual(nu.h3, o.indexeddb);
  assert.deepStrictEqual(nu.logg, { logg: o.logg, tempo: o.tempo });
  assert.deepStrictEqual(nu.ls, [['hiitrun2', RAW]]);
  assert.equal(u.persist.n, fore + 1);
  assert.deepStrictEqual(u.meddelanden, [resultatText({ ok: true, sammanfattning: { pass: 2, loggposter: 3, tempoposter: 4, v2: true }, bestandig: true })]);
  assert.match(u.el.diag.textContent, /Egna pass: 2/);
});

test('icke-tom app (hiitrun2): beskedet nämner hiitrun2 och Klassisk vy, inget skrivs', async () => {
  const u = ui({ text: await exportfil(), ls: fejkLs('{"mode":"hiit"}') });
  await starta(u.env);
  await u.el.k3Fil.onchange();
  assert.equal(u.meddelanden.length, 1);
  assert.match(u.meddelanden[0], /hiitrun2/);
  assert.match(u.meddelanden[0], /Klassisk vy/);
  assert.deepStrictEqual((await innehall(u)).h3, { pass: [], meta: [] });
  assert.deepStrictEqual(u.ls.anrop.filter(([f]) => f !== 'getItem'), []);
});

test('vägranmeddelandet säger vilken källa som inte är tom; bara hiitrun2 nämner Klassisk vy', () => {
  for (const kalla of ['hiitrun2', 'pass', 'meta', 'logg', 'tempo', 'lagring']) {
    const t = resultatText({ ok: false, vagran: kalla });
    assert.ok(t.includes(`(${kalla})`), `${kalla}: ${t}`);
    assert.match(t, /Inget har skrivits/);
    assert.equal(/Klassisk vy/.test(t), kalla === 'hiitrun2', kalla);
  }
});

test('beskeden för skrivfel: städat eller inte', () => {
  assert.match(resultatText({ ok: false, kod: 'skrivning', fel: 'kvoten slut', stadat: true }), /kvoten slut[\s\S]*appen är tom igen/);
  assert.match(resultatText({ ok: false, kod: 'skrivning', fel: 'kvoten slut', stadat: false }), /kvoten slut[\s\S]*inte tom/);
  assert.match(resultatText({ ok: false, kod: 'sha256', fel: 'v2-datans kontrollsumma stämmer inte.' }), /\(sha256\)/);
});
