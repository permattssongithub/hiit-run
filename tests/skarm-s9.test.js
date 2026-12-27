/* S9b (D72): skärmlåset under ett pass. Läget "ska vara tänd" sätts vid start (pa) och tas bort vid
   slut (av). Webbläsaren släpper låset när sidan döljs; när sidan blir synlig begärs det igen. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skapaSkarm } from '../js/skarm.js';
import { falsktLas, falsktDokument, tom } from './hjalp/las.js';

function upp(opt = {}) {
  const f = falsktLas(opt);
  const document = falsktDokument();
  const lagen = [];
  const s = skapaSkarm({ navigator: { wakeLock: f.wakeLock }, document, nar: l => lagen.push(l) });
  return { ...f, document, lagen, s };
}

test('pa begär ett lås av typen screen; raden döljs', async () => {
  const u = upp();
  await u.s.pa();
  assert.deepEqual(u.begaran, ['screen']);
  assert.equal(u.lagen.at(-1), 'tand');
});

test('lås, dölj, release, visa: ett nytt lås begärs', async () => {
  const u = upp();
  await u.s.pa();
  u.document.dolj(); u.las[0].slapp(); await tom();
  assert.equal(u.begaran.length, 1, 'ingen begäran medan sidan är dold');
  u.document.visa(); await tom();
  assert.equal(u.begaran.length, 2);
  assert.equal(u.lagen.at(-1), 'tand');
});

test('släppt utan release-händelse (released === true): ny begäran när sidan blir synlig', async () => {
  const u = upp();
  await u.s.pa();
  u.document.dolj(); u.las[0].slapp(true); await tom();
  u.document.visa(); await tom();
  assert.equal(u.begaran.length, 2);
});

test('låset finns och gäller: ingen ny begäran när sidan blir synlig', async () => {
  const u = upp();
  await u.s.pa();
  u.document.dolj(); u.document.visa(); await tom();
  assert.equal(u.begaran.length, 1);
});

test('släppt medan sidan är synlig: ett försök direkt; nekas det visas raden, inget mer förrän nästa synlig', async () => {
  const u = upp({ neka: n => n >= 2 });
  await u.s.pa();
  u.las[0].slapp(); await tom(); await tom();
  assert.equal(u.begaran.length, 2, 'exakt ett direkt försök');
  assert.equal(u.lagen.at(-1), 'kan-slackas');
  await tom(); await tom();
  assert.equal(u.begaran.length, 2, 'ingen loop');
  u.document.dolj(); u.document.visa(); await tom();
  assert.equal(u.begaran.length, 3, 'nytt försök vid nästa synlig');
});

test('släppt medan synlig två gånger i samma synliga period: bara ett direkt försök', async () => {
  const u = upp();
  await u.s.pa();
  u.las[0].slapp(); await tom(); await tom();
  assert.equal(u.begaran.length, 2);
  u.las[1].slapp(); await tom(); await tom();
  assert.equal(u.begaran.length, 2, 'andra släppet ger inget nytt försök');
  assert.equal(u.lagen.at(-1), 'kan-slackas');
});

test('två begäranden samtidigt ger ett lås', async () => {
  const u = upp();
  u.wakeLock.manuell = true;
  const a = u.s.pa();
  u.document.visa();
  const b = u.s.pa();
  assert.equal(u.begaran.length, 1);
  u.wakeLock.svara(); await a; await b;
  assert.equal(u.las.length, 1);
});

test('lås som kommer efter av släpps direkt', async () => {
  const u = upp();
  u.wakeLock.manuell = true;
  const a = u.s.pa();
  u.s.av();
  u.wakeLock.svara(); await a; await tom();
  assert.equal(u.las[0].released, true);
  u.document.dolj(); u.document.visa(); await tom();
  assert.equal(u.begaran.length, 1, 'läget är borta: ingen ny begäran');
});

test('av släpper låset och tar bort läget; raden döljs', async () => {
  const u = upp();
  await u.s.pa();
  u.s.av(); await tom();
  assert.equal(u.las[0].released, true);
  assert.equal(u.lagen.at(-1), 'av');
  u.document.dolj(); u.document.visa(); await tom();
  assert.equal(u.begaran.length, 1);
});

test('nekat lås: raden visas, nytt försök nästa gång sidan blir synlig, och raden döljs när låset kommer', async () => {
  const u = upp({ neka: n => n === 1 });
  await u.s.pa();
  assert.equal(u.lagen.at(-1), 'kan-slackas');
  u.document.dolj(); u.document.visa(); await tom(); await tom();
  assert.equal(u.begaran.length, 2);
  assert.equal(u.lagen.at(-1), 'tand');
});

test('utan wakeLock: raden visas, inget kastas', async () => {
  const document = falsktDokument();
  const lagen = [];
  const s = skapaSkarm({ navigator: {}, document, nar: l => lagen.push(l) });
  await s.pa();
  assert.equal(lagen.at(-1), 'kan-slackas');
  s.av();
  assert.equal(lagen.at(-1), 'av');
});
