/* S11 (krav 8; Pers ändring 3): startkontrollen får aldrig hindra appen från att starta. suffr-utkast hålls
   upptagen, så att svaret kommer efter gränsen på 3 s: Hem ritas ändå, och när svaret kommer visas frågan, eftersom
   inget pass har startats. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vantaTills } from './hjalp/k9ui.js';
import { medPass } from './hjalp/s9.js';
import { PASS, NU, pagaende, forbered, hall, miljoS11 } from './hjalp/s11.js';

test('svaret efter gränsen: Hem först, sedan frågan', { timeout: 40000 }, async () => {
  const idb = await medPass([PASS]);
  const post = pagaende({ handelser: [['klar', 5], ['tick', 15]], klockaS: 80, sparadMs: NU - 600000 });
  await forbered(idb, { post });
  const slapp = await hall(idb);
  const { d, kort, $ } = miljoS11(idb);
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick, 15000), 'Hem ritas trots att lagret är upptaget');
  assert.notEqual(d.skarm(), 'fortsatt');
  await slapp();
  assert.ok(await vantaTills(() => d.skarm() === 'fortsatt', 10000), 'frågan när svaret kommer');
  assert.equal($('fortsattText').textContent, 'Syntetisk pågår – Bänkpress, varv 2 av 2');
});
