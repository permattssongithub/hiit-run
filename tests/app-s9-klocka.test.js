/* S9a (D72, D9): körningen i app.js räknar verklig tid även när telefonen sover (performance.now står
   still medan väggklockan går). Pers pass 2026-12-27: SkiErg 900 s redovisades som ungefär 7 min.
   Alla fall i samma app (en import per process), i följd: kort → Starta → … → Tillbaka. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { dom, element, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { klockaIsar, medPass } from './hjalp/s9.js';

const SKI = { id: 'egen-ski900', namn: 'SkiErg 15 min', segment: [{ typ: 'intervall', ovningar: [{ id: 'skierg', mangd: 900, enhet: 's' }] }] };
const FLERA = { id: 'egen-flera', namn: 'Flera faser', segment: [{ typ: 'intervall', ovningar: [
  { id: 'skierg', mangd: 120, enhet: 's' }, { id: 'vila', mangd: 60, enhet: 's' }, { id: 'skierg', mangd: 120, enhet: 's' }, { id: 'vila', mangd: 60, enhet: 's' }] }] };

test('S9a: klockan i app.js räknar verklig tid efter sömn, i paus och när väggklockan går bakåt', { timeout: 60000 }, async () => {
  const idb = await medPass([SKI, FLERA]);
  const d = dom();
  const kSki = element('kSki', { dataset: { k: `mina:${SKI.id}` } });
  const kFlera = element('kFlera', { dataset: { k: `mina:${FLERA.id}` } });
  d.reg.set('.kort', [kSki, kFlera]);
  miljo({ idb, d, fetch: repoFetch() });
  const ur = klockaIsar();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kSki.onclick && kFlera.onclick));
  await vanta(50);
  const lg = await oppnaLogg(idb);
  /* S10h (D78 "6"): posten sparas vid Spara pass (förut direkt när passet slutade). */
  const sista = async n => { await d.$('sparaPass').onclick(); await vantaTills(async () => (await lg.allaKorningar()).length === n); const a = await lg.allaKorningar(); return a.at(-1); };
  const tick = () => vanta(400);   // appens egen tick (250 ms riktig tid) läser klockan
  const tillbaka = async () => { await d.$('again').onclick(); await vanta(50); };

  /* 1. 15 min SkiErg med 8 min sömn mitt i: 900 s, passet slutar av sig självt. */
  kSki.onclick(); d.$('go').onclick();
  ur.fram(300); await tick();
  ur.sov(480); await tick();
  assert.equal(d.skarm(), 'run');
  assert.equal(d.$('clock').textContent, '02:00', 'efter sömnen återstår 120 s');
  ur.fram(120); await tick();
  assert.equal(d.skarm(), 'done');
  const p1 = await sista(1);
  assert.equal(p1.total_tid_s, 900);
  assert.equal(p1.avslut, 'klar');
  assert.equal(JSON.parse(p1.strang).ovningar[0].klara, 1, 'SkiErg räknas som klar');
  await tillbaka();

  /* 2. Sömn över flera faser hamnar i rätt fas: 10 s + 250 s sömn = 260 s → andra SkiErg med 40 s kvar. */
  kFlera.onclick(); d.$('go').onclick();
  ur.fram(10); await tick();
  ur.sov(250); await tick();
  assert.equal(d.$('clock').textContent, '00:40');
  assert.match(d.$('what').innerHTML, /SkiErg/);
  assert.equal(d.$('track').innerHTML.split('<i').filter(Boolean).findIndex(x => x.includes('now')), 2);
  d.$('quit').onclick(); await vanta(50);
  const p2 = await sista(2);
  assert.equal(p2.total_tid_s, 260);
  await tillbaka();

  /* 3. Sömn under paus räknas som paus, inte som passtid. */
  kSki.onclick(); d.$('go').onclick();
  ur.fram(60); await tick();
  d.$('pause').onclick();
  ur.sov(300); await tick();
  assert.equal(d.$('clock').textContent, '14:00', 'pausad: klockan står');
  d.$('pause').onclick();
  ur.fram(30); await tick();
  d.$('quit').onclick(); await vanta(50);
  const p3 = await sista(3);
  assert.equal(p3.total_tid_s, 90);
  assert.equal(p3.paus_s, 300);
  await tillbaka();

  /* 4. Väggklockan bakåt: performance-skillnaden räknas och klockan går framåt som vanligt. */
  kSki.onclick(); d.$('go').onclick();
  ur.fram(100); await tick();
  ur.bakat(50, 10); await tick();
  ur.fram(20); await tick();
  assert.equal(d.$('clock').textContent, '12:50', '900 − 130 s');
  d.$('quit').onclick(); await vanta(50);
  await sista(4);
  await tillbaka();

  /* 5. Vanlig körning utan sömn: som förut. */
  kSki.onclick(); d.$('go').onclick();
  for (let i = 0; i < 13; i++) { ur.fram(5); await vanta(30); }
  await tick();
  assert.equal(d.$('clock').textContent, '13:55');
  d.$('quit').onclick(); await vanta(50);
  const p5 = await sista(5);
  assert.equal(p5.total_tid_s, 65);
  assert.equal(p5.paus_s, 0);
});

test('S9a: app.js räknar inget pass på performance.now direkt – all tid via klocka.js', () => {
  const k = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.ok(!k.includes('performance.now'), 'performance.now i app.js');
  assert.match(k, /import \{ skapaKlocka \} from '\.\/klocka\.js';/);
  assert.match(k, /const nu = \(\) => kor\.klocka\.las\(\);/);
  assert.match(k, /const klocka = skapaKlocka\(\);/);
  assert.match(k, /kor = \{ s: starta\(b\.faser, klocka\.las\(\), \{ \.\.\.b, senast: senastLogg, redskap: redskapAv\(\) \}\), klocka,/);
});
