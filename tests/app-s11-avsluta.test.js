/* S11 (D81 "1a"; krav 6): Avsluta i frågan avslutar passet vid den sparade tiden, inte nu – slut och paus blir inte
   20 minuter för långa. Passet var pausat när det sparades: pausen räknas fram till den sparade tiden. Sedan Klart
   som vanligt, med utkastet skrivet och det pågående passet borttaget. Falsk DOM och klocka. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vantaTills } from './hjalp/k9ui.js';
import { medPass } from './hjalp/s9.js';
import { PASS, NU, pagaende, forbered, miljoS11 } from './hjalp/s11.js';
import { oppna as oppnaUtkast } from '../js/utkastlagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';
import { kontrolleraSet } from '../js/kontroll-set.js';

test('Avsluta: avslutat vid den sparade tiden, Klart som vanligt, posten avbruten', { timeout: 30000 }, async () => {
  const idb = await medPass([PASS]);
  const sparadMs = NU - 20 * 60000;
  const post = pagaende({ handelser: [['klar', 5], ['tick', 15], ['paus', 70]], klockaS: 100, sparadMs });
  await forbered(idb, { post });
  const { d, ljud, $ } = miljoS11(idb);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => d.skarm() === 'fortsatt'));
  $('avslutaKnapp').onclick();
  assert.equal(d.skarm(), 'done');
  assert.equal($('slutLista').hidden, false, 'slutvyn med seten');
  assert.equal(ljud.kontexter.length, 0, 'inget ljud');
  const ut = await oppnaUtkast(idb), lg = await oppnaLogg(idb);
  assert.ok(await vantaTills(async () => (await ut.hamta()).lage === 'ok' && (await ut.hamtaPagaende()).lage === 'tom'));
  const { utkast } = await ut.hamta();
  assert.deepStrictEqual([utkast.klamt.startMs, utkast.klamt.slutMs, utkast.klamt.total, utkast.klamt.paus], [sparadMs - 100000, sparadMs, 70, 30]);
  $('avslutaKnapp').onclick();   // ett andra tryck gör ingenting
  assert.equal(d.skarm(), 'done');
  await $('sparaPass').onclick();
  const poster = await lg.allaKorningar();
  assert.equal(poster.length, 1);
  const k = JSON.parse(poster[0].strang);
  assert.deepStrictEqual([k.avslut, k.total_tid_s, k.paus_s, Date.parse(k.slut), k.appversion], ['avbruten', 70, 30, sparadMs, 'hiitrun-v23']);
  assert.equal(kontrolleraResultat(poster[0].strang), null);
  assert.equal(kontrolleraSet(poster[0].strang), null);
});
