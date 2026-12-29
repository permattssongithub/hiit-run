/* S7a (Per 2026-12-25): timern för midnatt stör inte ett pågående pass – körvyn och alla element är
   oförändrade, ingen hämtning görs, loggposten får passets egen start; när passet är slut visar Hem den nya
   dagen. Synkkonfiguration med falsk fetch (D29). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { dom, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { VARDEN } from './hjalp/k8.js';
import { s4Fetch, levandeHem, langaTimers } from './hjalp/s4.js';

const bild = d => JSON.stringify([...d.el.entries()].map(([id, e]) => [id, e.textContent, e.innerHTML, e.style?.display, e.hidden, e.disabled]));

test('midnatt under ett pass: inget ändras, ingen hämtning; efter passet visar Hem den nya dagen', { timeout: 60000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  const ur = klocka(Date.UTC(2026, 11, 23, 22, 59, 0));   // 23:59 lokal tid
  const timers = langaTimers();
  const idb = new IDBFactory();
  await (await oppnaH3(idb)).skrivAtomiskt({ meta: [{ namn: 'fast', varde: { kalla: 'bib', id: 'nelson', datum: '2026-12-23' } }] });
  await (await oppnaKonfig(idb)).spara(VARDEN);
  const d = dom();
  const hem = levandeHem(d, { lista: ['bib:nelson'] });
  const fetch = s4Fetch([{ status: 204 }, { status: 204 }]);
  miljo({ idb, d, fetch });
  const $ = id => d.$(id);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => fetch.test.length === 1 && $('dagens').innerHTML.includes('data-k="bib:nelson"')));
  await vanta(50);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 61000);

  hem.lista('bib:nelson').onclick();
  $('go').onclick();
  assert.equal(d.skarm(), 'run');
  ur.fram(70);
  await vanta(400);   // körvyn hinner rita den nya tiden
  const fore = bild(d);
  timers[0].f();
  await vanta(100);
  assert.equal(bild(d), fore, 'körvyn och alla element oförändrade');
  assert.equal(d.skarm(), 'run');
  assert.equal(fetch.test.length, 1, 'ingen hämtning under passet');
  assert.equal(timers.length, 2, 'timern sätts på nytt');

  $('quit').onclick();
  assert.equal(d.skarm(), 'done');
  await $('sparaPass').onclick();   // S10h (D78 "6"): posten sparas vid Spara pass (förut direkt när passet slutade)
  const logg = await oppnaLogg(idb);
  assert.ok(await vantaTills(async () => (await logg.allaKorningar()).length === 1));
  const [post] = await logg.allaKorningar();
  const k = JSON.parse(post.strang);
  assert.equal(k.start, '2026-12-23T22:59:00.000Z');
  assert.equal(k.total_tid_s, 70);
  assert.equal(k.avslut, 'avbruten');

  await $('again').onclick();
  assert.equal(d.skarm(), 'skal');
  assert.ok(await vantaTills(() => fetch.test.length === 2 && $('dagensRad').textContent === 'Inget pass planerat i dag'), 'Hem visar den nya dagen');
  assert.ok(!$('dagens').innerHTML.includes('data-k="bib:nelson"'), 'gårdagens fästning syns inte');
});
