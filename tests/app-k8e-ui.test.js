/* K8 commit 5 (D50, D48, D52): Synk under Mer i en fejkad DOM. Telefonens läge: tre väntande poster
   (två från 2026-12-12, en från 2026-12-19 med vikter). Första Spara frågar "Skicka även 3 äldre pass?";
   Nej ⇒ alla tre får lage ej och ingen POST går iväg, inte heller med Skicka nu. F6: efter Spara är
   alla tre fälten tomma och statusraden visar bara Konfigurerad · token ••••••••; varken adress,
   testadress eller token finns i fälten, statusraden, #diag, #version, felrutorna eller exporten.
   Testa anslutning visar den fasta texten. Bara falsk fetch. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { starta as startaDiagnos } from '../js/diagnos.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { fejkLs, post } from './hjalp/k6r.js';
import { VARDEN } from './hjalp/k8.js';
import { dom, spionFetch, vanta, vantaTills } from './hjalp/k8ui.js';

const HEMLIGT = [VARDEN.adress, VARDEN.testadress, VARDEN.token, 'exempel.invalid', 'syntetisk-token'];
const utan = (text, var_) => { for (const s of HEMLIGT) assert.ok(!String(text).includes(s), `${var_}: ${s}`); };

test('Spara med Nej, Skicka nu, Testa anslutning, export – inget skickas och inga värden syns', { timeout: 30000 }, async () => {
  const idb = new IDBFactory();
  const logg = await oppnaLogg(idb);
  const poster = [post(1, Date.UTC(2026, 11, 12, 6, 0)), post(2, Date.UTC(2026, 11, 12, 17, 0)), post(3, Date.UTC(2026, 11, 19, 6, 0))];
  poster[0].vikter = []; poster[1].vikter = [];
  for (const p of poster) await logg.sparaKorning(p);
  logg.stang();

  const ls = fejkLs(null);
  const d = dom();
  const fetch = spionFetch((url, init) => (url === VARDEN.testadress && init?.method === 'GET' ? { status: 204 } : { status: 201 }));
  const fragor = [], rutor = [];
  const navigator = { storage: { persisted: async () => false, persist: async () => true } };
  Object.assign(globalThis, { document: d.document, indexedDB: idb, fetch, alert: t => rutor.push(t), confirm: t => { fragor.push(t); return false; } });
  Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true, writable: true });

  await import('../js/app.js');
  assert.ok(await vantaTills(() => d.el.get('synkStatus')?.textContent === 'Inte konfigurerad'));
  let exporten = null;
  await startaDiagnos({ document: d.document, fetch, indexedDB: idb, localStorage: ls, navigator, dela: async f => { exporten = f.text; return true; }, confirm: () => true, alert: t => rutor.push(t) });

  const el = id => d.document.querySelector(`#${id}`);
  el('synkAdress').value = VARDEN.adress; el('synkTestadress').value = VARDEN.testadress; el('synkToken').value = VARDEN.token;
  el('synkSpara').onclick();
  assert.ok(await vantaTills(() => el('synkStatus').textContent.startsWith('Konfigurerad')), 'sparat');
  await vanta(100);

  assert.deepStrictEqual(fragor, ['Skicka även 3 äldre pass?']);
  const konfigDb = await oppnaKonfig(idb), logg2 = await oppnaLogg(idb);
  assert.equal((await konfigDb.hamta()).token, VARDEN.token);
  assert.deepStrictEqual((await logg2.allaKorningar()).map(p => p.sandning.lage), ['ej', 'ej', 'ej']);
  assert.equal(el('synkStatus').textContent, 'Konfigurerad · token ••••••••');
  for (const id of ['synkAdress', 'synkTestadress', 'synkToken']) assert.equal(el(id).value, '', id);

  el('synkSkicka').onclick();
  await vanta(100);
  assert.deepStrictEqual(fetch.ut().filter(a => a.init?.method === 'POST'), [], 'ingen POST');
  assert.equal(el('synkSkicka').textContent, 'Skicka nu (0)');

  el('synkTesta').onclick();
  assert.ok(await vantaTills(() => el('synkSvar').textContent === 'Ansluten – token godtagen'));
  assert.deepStrictEqual(fetch.ut().map(a => [a.url, a.init.method]), [[VARDEN.testadress, 'GET'], [VARDEN.testadress, 'GET']]);   // S4 (D64): Dagens pass efter Spara, sedan Testa anslutning

  await el('k3Export').onclick();
  assert.ok(exporten, 'exporten byggdes');
  for (const [namn, text] of [['exporten', exporten], ['#diag', el('diag').textContent], ['#version', el('version').textContent],
    ['statusraden', el('synkStatus').textContent], ['svarsraden', el('synkSvar').textContent], ['felrutor', rutor.join('\n')],
    ['fälten', ['synkAdress', 'synkTestadress', 'synkToken'].map(i => el(i).value).join('')]]) utan(text, namn);
  assert.deepStrictEqual(rutor, []);
});
