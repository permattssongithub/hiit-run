/* S9e (fynd 4 i granskningen av hiitrun-v21): Spara under Synk medan en hämtning av Dagens pass pågår gav
   ingen ny hämtning – dagensHamtar avvisade den, och svaret för den gamla konfigurationen sparas inte
   (sparaDagens, D64), så Hem visade inget nytt förrän spärren släppt. Nu: start under en pågående hämtning
   ger exakt en ny hämtning med start när den är klar. Falsk fetch, syntetiska värden under .invalid (D29). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { dom, klocka, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { VARDEN } from './hjalp/k8.js';
import { dagens, levandeHem, langaTimers } from './hjalp/s4.js';

const NY_TOKEN = 'syntetisk-token-9b7c3e20';

test('Spara under en pågående hämtning: exakt en ny hämtning med den nya konfigurationen; det gamla svaret sparas inte', { timeout: 30000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  klocka(Date.UTC(2026, 11, 23, 7, 0, 0));
  langaTimers();
  const idb = new IDBFactory();
  await (await oppnaKonfig(idb)).spara(VARDEN);
  const d = dom();
  levandeHem(d);
  const repo = repoFetch(), test = [], vantar = [];
  const fetch = async (url, init) => {
    const u = String(url);
    if (u === VARDEN.testadress) { test.push(init); return new Promise(ok => vantar.push(ok)); }
    if (u === VARDEN.adress) return { status: 201 };
    return repo(url);
  };
  miljo({ idb, d, fetch });
  globalThis.confirm = () => true;
  const $ = id => d.$(id);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => test.length === 1), 'hämtningen vid start pågår');

  $('synkAdress').value = VARDEN.adress; $('synkTestadress').value = VARDEN.testadress; $('synkToken').value = NY_TOKEN;
  $('synkSpara').onclick();
  assert.ok(await vantaTills(() => $('synkStatus').textContent.startsWith('Konfigurerad')), 'sparat');
  await vanta(50);
  assert.equal(test.length, 1, 'ingen samtidig hämtning');

  const svar = s => ({ status: s.status, text: async () => s.kropp });
  vantar.shift()(svar(dagens('ok', [{ titel: 'Gammal titel', start: null }])));
  assert.ok(await vantaTills(() => test.length === 2), 'en ny hämtning när den första är klar');
  assert.equal(test[1].headers.Authorization, `Bearer ${NY_TOKEN}`, 'med den nya konfigurationen');
  assert.equal(await (await oppnaKonfig(idb)).hamtaDagens(), null, 'det gamla svaret sparas inte');
  assert.ok(!$('dagens').innerHTML.includes('Gammal titel'));

  vantar.shift()(svar(dagens('ok', [{ titel: 'Nelson', start: '07:30' }])));
  assert.ok(await vantaTills(() => $('dagens').innerHTML.includes('data-k="bib:nelson"')), 'Hem visar det nya svaret');
  await vanta(100);
  assert.equal(test.length, 2, 'exakt en ny hämtning');
});
