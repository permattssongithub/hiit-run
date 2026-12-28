/* S9b (D72): skärmlåset genom app.js. Fynd 2 i granskningen av v21: webbläsaren släpper låset när sidan
   döljs, men app.js begärde bara om när wake === null – det släppta låset låg kvar, så telefonen kunde
   släcka skärmen mitt i passet. Raden "Skärmen kan släckas" visas när låset nekas. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dom, element, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { klockaIsar, medPass } from './hjalp/s9.js';
import { falsktLas } from './hjalp/las.js';

const SKI = { id: 'egen-ski', namn: 'SkiErg', segment: [{ typ: 'intervall', ovningar: [{ id: 'skierg', mangd: 900, enhet: 's' }] }] };

test('S9b: lås, dölj, release, visa ger ett nytt lås; nekat lås visar raden; slut släpper låset', { timeout: 30000 }, async () => {
  const idb = await medPass([SKI]);
  const d = dom();
  const kort = element('kort', { dataset: { k: `mina:${SKI.id}` } });
  d.reg.set('.kort', [kort]);
  const m = miljo({ idb, d, fetch: repoFetch() });
  const las = falsktLas({ neka: n => n === 3 });
  m.navigator.wakeLock = las.wakeLock;
  const ur = klockaIsar();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  await vanta(50);
  const synlig = h => { d.document.hidden = h; d.document.dispatchEvent({ type: 'visibilitychange' }); };

  kort.onclick(); d.$('go').onclick();
  assert.ok(await vantaTills(() => las.las.length === 1));
  assert.deepEqual(las.begaran, ['screen']);

  synlig(true); las.las[0].slapp(); await vanta(20);
  synlig(false);
  assert.ok(await vantaTills(() => las.begaran.length === 2), 'nytt lås begärt när sidan blev synlig');
  assert.equal(d.$('skarmRad').hidden, true);

  synlig(true); las.las[1].slapp(); await vanta(20);
  synlig(false);
  assert.ok(await vantaTills(() => las.begaran.length === 3));
  assert.ok(await vantaTills(() => d.$('skarmRad').hidden === false), 'nekat: raden visas');

  synlig(true); synlig(false);
  assert.ok(await vantaTills(() => las.begaran.length === 4 && d.$('skarmRad').hidden === true), 'nytt försök, raden döljs');

  ur.fram(70); await vanta(400);
  d.$('quit').onclick(); await vanta(50);
  assert.equal(d.skarm(), 'done');
  assert.equal(las.las.at(-1).released, true, 'slut släpper låset');
  assert.equal(d.$('skarmRad').hidden, true);
  synlig(true); synlig(false); await vanta(50);
  assert.equal(las.begaran.length, 4, 'efter passet begärs inget lås');
});

test('S9b: index.html har raden i körvyn, dold från början, och [hidden] döljer den även om klassen sätter display', () => {
  const h = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const run = h.slice(h.indexOf('<section id="run"'), h.indexOf('</section>', h.indexOf('<section id="run"')));
  assert.match(run, /<div class="hint" id="skarmRad" hidden>Skärmen kan släckas<\/div>/);
  const mid = run.slice(run.indexOf('<div class="mid">'), run.indexOf('<div class="ctrl">'));
  assert.ok(mid.includes('id="skarmRad"'), 'raden ligger i .mid, inte bland knapparna');
  assert.match(h, /#skarmRad\[hidden\],#nasta\[hidden\]\{display:none\}/);
});

test('S9b: app.js har ingen egen wake-hantering kvar – allt via skarm.js', () => {
  const k = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.ok(!/wakeLock|(?<!ljud\?\.)vakna\(/.test(k));
  assert.match(k, /import \{ skapaSkarm \} from '\.\/skarm\.js';/);
});
