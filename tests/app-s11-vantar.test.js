/* S11 (Pers ändring 3): ett läsbart pågående pass skrivs aldrig över av ett nytt pass. Här står ett oläsbart avslutat
   pass kvar i aktuellt, så det gamla pågående passet (över 3 timmar) kan inte avslutas ('vantar'); ett nytt pass
   startar och körs, men skriver inte över den gamla posten. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vanta, vantaTills } from './hjalp/k9ui.js';
import { medPass } from './hjalp/s9.js';
import { PASS, NU, pagaende, forbered, miljoS11 } from './hjalp/s11.js';
import { oppna as oppnaUtkast } from '../js/utkastlagring.js';

test('vantar: texterna under Mer, det nya passet skriver inte över den gamla posten', { timeout: 30000 }, async () => {
  const idb = await medPass([PASS]);
  const post = pagaende({ handelser: [['klar', 5], ['tick', 15]], klockaS: 80, sparadMs: NU - 4 * 3600000 });
  await forbered(idb, { post, rattAktuellt: { version: 9 } });
  const { d, kort, ur, $ } = miljoS11(idb);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  assert.ok(await vantaTills(() => $('pagaendeStatus').hidden === false));
  assert.equal($('pagaendeStatus').textContent, 'Ett pågående pass väntar på att sparas – appen försöker igen nästa gång den öppnas.');
  assert.equal($('utkastStatus').textContent, 'Ett avslutat pass kunde inte läsas – appen försöker igen nästa gång den öppnas.');
  assert.notEqual(d.skarm(), 'fortsatt');
  kort.onclick(); $('go').onclick();
  ur.fram(5); $('next').onclick();
  await vanta(400);
  assert.equal(d.skarm(), 'run', 'det nya passet körs');
  const ut = await oppnaUtkast(idb);
  assert.deepStrictEqual(await ut.hamtaPagaende(), { lage: 'ok', post }, 'den gamla posten står kvar');
});
