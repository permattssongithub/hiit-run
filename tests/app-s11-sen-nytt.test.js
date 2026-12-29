/* S11 (Pers ändring 3): har ett nytt pass hunnit starta innan startkontrollen svarat gäller det nya – frågan visas
   inte, och det nya passet står som pagaende efteråt. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vanta, vantaTills } from './hjalp/k9ui.js';
import { medPass } from './hjalp/s9.js';
import { PASS, NU, pagaende, forbered, hall, miljoS11 } from './hjalp/s11.js';
import { oppna as oppnaUtkast } from '../js/utkastlagring.js';

test('ett nytt pass före svaret: det nya gäller', { timeout: 40000 }, async () => {
  const idb = await medPass([PASS]);
  const post = pagaende({ handelser: [['klar', 5], ['tick', 15]], klockaS: 80, sparadMs: NU - 600000 });
  await forbered(idb, { post });
  const slapp = await hall(idb);
  const { d, kort, ur, $ } = miljoS11(idb);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick, 15000));
  kort.onclick(); $('go').onclick();
  assert.equal(d.skarm(), 'run');
  ur.fram(5); $('next').onclick();
  await slapp();
  const ut = await oppnaUtkast(idb);
  assert.ok(await vantaTills(async () => {
    const p = (await ut.hamtaPagaende()).post;
    return p && p.id !== post.id && p.klockaS === 5;
  }), 'det nya passet är pagaende');
  await vanta(300);
  assert.equal(d.skarm(), 'run', 'ingen fråga mitt i det nya passet');
});
