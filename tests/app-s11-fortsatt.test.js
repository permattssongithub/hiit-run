/* S11 (D81 "1a", "2a"; krav 5, 8): ett pågående pass från för 10 minuter sedan. Frågan kommer före Hem med passets
   namn och var det är; Fortsätt startar klockan från det sparade värdet, ljudet (nytt i klicket) och skärmlåset,
   tiden när appen var stängd blir paus, och kuvertet godkänns av båda kontrollerna (G1). Falsk DOM och klocka. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vantaTills } from './hjalp/k9ui.js';
import { medPass } from './hjalp/s9.js';
import { PASS, NU, pagaende, forbered, miljoS11 } from './hjalp/s11.js';
import { oppna as oppnaUtkast } from '../js/utkastlagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';
import { kontrolleraSet } from '../js/kontroll-set.js';

test('frågan före Hem, Fortsätt: klockan där den var, stängd tid som paus, ljud och skärmlås; kuvertet godkänt', { timeout: 30000 }, async () => {
  const idb = await medPass([PASS]);
  const post = pagaende({ handelser: [['klar', 5], ['tick', 15]], klockaS: 80, sparadMs: NU - 600000 });
  await forbered(idb, { post });
  const { d, kort, ljud, las, ur, tysta, $ } = miljoS11(idb);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => d.skarm() === 'fortsatt'), 'frågan visas');
  assert.equal($('fortsattText').textContent, 'Syntetisk pågår – Bänkpress, varv 2 av 2');
  assert.ok(await vantaTills(() => kort.onclick), 'appen startar som vanligt bakom frågan');
  assert.equal(d.skarm(), 'fortsatt', 'Hem visas inte förrän frågan är besvarad');
  assert.deepStrictEqual([ljud.kontexter.length, las.begaran.length], [0, 0]);

  tysta(true);   // S11g: skrivningen ska komma ur klicket, inte ur en tick
  $('fortsattKnapp').onclick();
  assert.equal(d.skarm(), 'run');
  assert.equal(ljud.kontexter.length, 1, 'nytt ljud i klicket');
  assert.ok(await vantaTills(() => las.begaran.length === 1), 'skärmlåset');
  const ut = await oppnaUtkast(idb), lg = await oppnaLogg(idb);
  assert.ok(await vantaTills(async () => {
    const p = (await ut.hamtaPagaende()).post;
    return p?.id === post.id && p.klockaS === 80 && p.sparadMs === NU && p.paus.pausMs === 600000;
  }), 'skrivs direkt: samma körning, klockan där den var, den stängda tiden som paus');
  tysta(false);
  $('fortsattKnapp').onclick();   // ett andra tryck gör ingenting
  assert.equal(ljud.kontexter.length, 1);

  ur.fram(10); $('next').onclick();
  assert.equal(d.skarm(), 'done');
  assert.ok(await vantaTills(async () => (await ut.hamta()).lage === 'ok' && (await ut.hamtaPagaende()).lage === 'tom'));
  await $('sparaPass').onclick();
  const [p] = await lg.allaKorningar();
  assert.equal(kontrolleraResultat(p.strang), null);
  assert.equal(kontrolleraSet(p.strang), null);
  assert.equal(p.sandning.lage, 'vantar');
  const k = JSON.parse(p.strang);
  assert.deepStrictEqual([k.total_tid_s, k.paus_s, k.avslut, k.appversion], [90, 600, 'klar', 'hiitrun-v23']);
  assert.deepStrictEqual([Date.parse(k.start), Date.parse(k.slut)], [NU - 600000 - 80000, NU + 10000]);
  assert.ok((k.total_tid_s + k.paus_s) * 1000 <= Date.parse(k.slut) - Date.parse(k.start), 'G1');
  assert.deepStrictEqual(k.ovningar[0].set.map(x => [x.mangd, x.tid_s, x.gjord]), [[5, 5, true], [5, 75, true]], 'setet fortsatte från 65 s');
});
