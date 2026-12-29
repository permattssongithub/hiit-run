/* S11 (D81 "3a"; krav 7; Pers ändring 2): ordningen vid start är sparaVidStart, det pågående passet och, om det
   avslutades, sparaVidStart en gång till. Ett avslutat pass i aktuellt och ett pågående pass äldre än 3 timmar ger
   därför två poster i loggen efter en enda start, ingen fråga och inget kvar i suffr-utkast. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vanta, vantaTills } from './hjalp/k9ui.js';
import { medPass } from './hjalp/s9.js';
import { PASS, NU, pagaende, avslutat, forbered, miljoS11 } from './hjalp/s11.js';
import { oppna as oppnaUtkast } from '../js/utkastlagring.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';

test('aktuellt och ett gammalt pagaende ⇒ två poster efter en start, ingen fråga', { timeout: 30000 }, async () => {
  const idb = await medPass([PASS]);
  const aktuellt = avslutat({ startMs: NU - 5 * 3600000 });
  const post = pagaende({ handelser: [['klar', 5], ['tick', 15]], klockaS: 80, sparadMs: NU - 4 * 3600000 });
  await forbered(idb, { aktuellt, post });
  const { d, kort, $ } = miljoS11(idb);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  const lg = await oppnaLogg(idb), ut = await oppnaUtkast(idb);
  assert.ok(await vantaTills(async () => (await lg.allaKorningar()).length === 2), 'två poster');
  await vanta(100);
  const poster = await lg.allaKorningar();
  const gammal = poster.find(p => p.korning_id !== aktuellt.korning_id);
  assert.ok(poster.some(p => p.korning_id === aktuellt.korning_id));
  const k = JSON.parse(gammal.strang);
  assert.deepStrictEqual([k.avslut, k.total_tid_s, Date.parse(k.slut)], ['avbruten', 80, NU - 4 * 3600000], 'avbrutet vid den sparade tiden');
  assert.deepStrictEqual([await ut.hamta(), await ut.hamtaPagaende()], [{ lage: 'tom' }, { lage: 'tom' }]);
  assert.notEqual(d.skarm(), 'fortsatt');
  assert.deepStrictEqual([$('pagaendeStatus').hidden, $('utkastStatus').hidden], [true, true]);
});
