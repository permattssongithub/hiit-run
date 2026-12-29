/* S10g2 (D79 "5"): ljudet under passet. Bakgrund 2026-12-28: inga pip alls i hörlurarna medan musiken gick;
   misstanken (inte bevisad) är att AudioContext återanvändes från ett tidigare pass och att iOS stängt av det.
   ljudstyrning(env, {tid, vanta, rensa}):
   - starta: varje start av pass stänger det gamla ac och skapar ett nytt synkront i klicket, även med oförändrat
     läge; valet Pip även i tyst läge gäller som förut (startaLjud, D72 "b").
   - avsluta(slutton): ac stängs först när slutpipet spelats färdigt; ett nytt pass som startats under tiden behåller sitt.
   - pip: är ac inte running görs resume (även från interrupted) och pipet spelas inte – inget pip i efterhand.
     Står currentTime still mellan två pip (minst 0,5 s isär) spelas pipet inte, och vid nästa knapptryck (vakna)
     stängs ac och ett nytt skapas.
   - vakna: vid knapptryck och när sidan blir synlig; resume när ac inte går.
   - status → {lage, forsok, senastPip}; ljudText ger raden under Mer (inga adresser, token eller passnamn). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ljudstyrning, ljudText, startaLjud } from '../js/ljud.js';
import { PIP } from '../js/knappar.js';
import { ljudMiljo } from './hjalp/ljud.js';

const typer = env => env.logg.map(x => x[0]);
function styr(opt = {}) {
  const env = ljudMiljo(), klocka = { ms: 1000 }, timers = [];
  const s = ljudstyrning(env, {
    tid: () => klocka.ms,
    vanta: (f, ms) => { const t = { f, ms, aktiv: true }; timers.push(t); return t; },
    rensa: t => { t.aktiv = false; },
    ...opt,
  });
  const korTimers = () => { for (const t of timers.splice(0)) if (t.aktiv) t.f(); };
  return { env, s, klocka, timers, korTimers };
}

test('två pass i rad: två AudioContext, det första stängt, startpipet till det nya (även med samma läge)', () => {
  const { env, s } = styr();
  const ac1 = s.starta(PIP.start, { tystLage: false });
  const ac2 = s.starta(PIP.start, { tystLage: false });
  assert.notEqual(ac2, ac1);
  assert.equal(env.kontexter.length, 2);
  assert.equal(ac1.state, 'closed');
  assert.equal(ac1.oscs.length, 1, 'första passets startpip');
  assert.deepStrictEqual(ac2.oscs.map(o => o.frequency.value), [PIP.start.frek], 'startpipet går till det nya');
  const { env: e2, s: p } = styr();
  p.starta(PIP.start, { tystLage: true });
  e2.logg.length = 0;
  p.starta(PIP.start, { tystLage: true });
  assert.deepStrictEqual(typer(e2), ['blob', 'url', 'audio', 'play', 'close', 'ac', 'resume'], 'PÅ: klippet, sedan stängs det gamla och ett nytt skapas');
  assert.equal(e2.navigator.audioSession.type, 'playback');
});

test('startaLjud med nytt: true stänger även vid oförändrat läge; utan nytt som förut (återanvänds)', () => {
  const env = ljudMiljo();
  const ac1 = startaLjud(env, PIP.start, null, { tystLage: false });
  assert.equal(startaLjud(env, PIP.start, ac1, { tystLage: false }), ac1);
  const ac2 = startaLjud(env, PIP.start, ac1, { tystLage: false, nytt: true });
  assert.notEqual(ac2, ac1);
  assert.equal(ac1.state, 'closed');
});

test('avsluta: ac stängs när slutpipet spelats färdigt, inte före; ett nytt pass under tiden behåller sitt ljud', () => {
  const { env, s, klocka, timers, korTimers } = styr();
  const ac1 = s.starta(PIP.start, { tystLage: false });
  klocka.ms += 1000;
  s.pip(PIP.slut);
  s.avsluta(PIP.slut);
  assert.equal(ac1.state, 'running', 'inte stängt direkt');
  assert.equal(timers.length, 1);
  assert.ok(timers[0].ms >= PIP.slut.len * 1000 && timers[0].ms <= PIP.slut.len * 1000 + 500, `väntar ut slutpipet (${timers[0].ms} ms)`);
  korTimers();
  assert.equal(ac1.state, 'closed');
  const { s: s2, timers: t2, korTimers: kor2 } = styr();
  const a = s2.starta(PIP.start, { tystLage: false });
  s2.pip(PIP.slut);
  s2.avsluta(PIP.slut);
  const b = s2.starta(PIP.start, { tystLage: false });
  assert.equal(a.state, 'closed', 'det gamla stängs av starten');
  assert.equal(t2[0].aktiv, false, 'stängningen avbryts');
  kor2();
  assert.equal(b.state, 'running', 'det nya passets ljud står kvar');
  t2.length = 0;
  const { s: s3, timers: t3 } = styr();
  const c = s3.starta(PIP.start, { tystLage: false });
  s3.avsluta(PIP.slut);
  const nyttAc = s3.starta(PIP.start, { tystLage: false });
  t3[0].f();   // även om timern hinner köras
  assert.equal(c.state, 'closed');
  assert.equal(nyttAc.state, 'running', 'det nya passets ljud stängs inte av den gamla timern');
  assert.equal(env.kontexter.length, 1);
});

test('pip när ac inte går: resume (även från interrupted), pipet spelas inte i efterhand; nästa pip går', () => {
  const { s, klocka } = styr();
  const ac = s.starta(PIP.start, { tystLage: false });
  for (const lage of ['interrupted', 'suspended']) {
    ac.state = lage;
    const fore = ac.oscs.length;
    let resume = 0;
    ac.resume = () => { resume++; return Promise.resolve(); };   // återupptas inte direkt
    klocka.ms += 1000;
    s.pip(PIP.nedrakning);
    assert.equal(resume, 1, `${lage}: resume`);
    assert.equal(ac.oscs.length, fore, `${lage}: inget pip`);
    ac.state = 'running';
    ac.currentTime += 1;
    klocka.ms += 1000;
    s.pip(PIP.nedrakning);
    assert.equal(ac.oscs.length, fore + 1, `${lage}: nästa pip spelas, det försenade inte`);
  }
  assert.equal(s.status().forsok, 2);
});

test('currentTime står still mellan två pip: pipet spelas inte, nästa knapptryck ger ett nytt ac; snabba pip i följd räknas inte', () => {
  const { env, s, klocka } = styr();
  const ac = s.starta(PIP.start, { tystLage: false });
  klocka.ms += 1000;
  s.pip(PIP.nedrakning);
  s.pip(PIP.fas);   // samma ögonblick: inte stilla
  assert.equal(ac.oscs.length, 3);
  klocka.ms += 1000;   // currentTime står kvar på 0
  s.pip(PIP.nedrakning);
  assert.equal(ac.oscs.length, 3, 'stilla: inget pip');
  assert.equal(s.status().lage, 'stilla');
  klocka.ms += 1000;
  s.pip(PIP.nedrakning);
  assert.equal(ac.oscs.length, 3, 'ingen ny kontext utan knapptryck');
  assert.equal(env.kontexter.length, 1);
  ac.currentTime = 2; klocka.ms += 1000;
  s.pip(PIP.nedrakning);
  assert.equal(ac.oscs.length, 3, 'markerat till nästa knapptryck, även om tiden går igen');
  env.logg.length = 0;
  s.vakna();
  assert.deepStrictEqual(typer(env), ['close', 'ac', 'resume'], 'knapptrycket: stäng och skapa nytt');
  const nytt = env.kontexter.at(-1);
  assert.equal(ac.state, 'closed');
  klocka.ms += 1000;
  s.pip(PIP.nedrakning);
  assert.equal(nytt.oscs.length, 1, 'pipet går till det nya (jämförs inte med det gamlas currentTime)');
  assert.deepStrictEqual(s.status(), { lage: 'running', forsok: 1, senastPip: klocka.ms });
  klocka.ms += 1000;
  s.pip(PIP.nedrakning);
  assert.equal(nytt.oscs.length, 1, 'det nya står också still (currentTime 0)');
});

test('vakna: resume när ac inte går, inget när det går; utan pass inget; status och ljudText', () => {
  const { env, s, klocka, timers } = styr();
  assert.doesNotThrow(() => { s.vakna(); s.pip(PIP.fas); s.avsluta(PIP.slut); });
  assert.equal(s.status(), null);
  assert.equal(timers.length, 0, 'utan pass ingen stängning');
  assert.equal(ljudText(null), '');
  const ac = s.starta(PIP.start, { tystLage: false });
  assert.deepStrictEqual(s.status(), { lage: 'running', forsok: 0, senastPip: 1000 }, 'startpipet räknas');
  env.logg.length = 0;
  s.vakna();
  assert.deepStrictEqual(typer(env), []);
  ac.state = 'interrupted';
  s.vakna();
  assert.deepStrictEqual(typer(env), ['resume']);
  assert.deepStrictEqual(s.status(), { lage: 'running', forsok: 1, senastPip: 1000 });
  s.status().forsok = 99;
  assert.equal(s.status().forsok, 1, 'status är en kopia');
  const t = ms => `kl ${ms}`;
  assert.equal(ljudText({ lage: 'running', forsok: 1, senastPip: 5 }, t), 'Senaste passets ljud: igång · 1 återstart · senaste pip kl 5');
  assert.equal(ljudText({ lage: 'interrupted', forsok: 2, senastPip: null }, t), 'Senaste passets ljud: avbrutet · 2 återstarter · senaste pip –');
  assert.equal(ljudText({ lage: 'stilla', forsok: 0, senastPip: 7 }, t), 'Senaste passets ljud: står still · 0 återstarter · senaste pip kl 7');
  assert.equal(ljudText({ lage: 'suspended', forsok: 0, senastPip: 7 }, t), 'Senaste passets ljud: vilande · 0 återstarter · senaste pip kl 7');
  assert.equal(ljudText({ lage: 'inget', forsok: 0, senastPip: 7 }, t), 'Senaste passets ljud: inget ljud · 0 återstarter · senaste pip kl 7');
  assert.equal(ljudText({ lage: 'closed', forsok: 0, senastPip: 7 }, t), 'Senaste passets ljud: stängt · 0 återstarter · senaste pip kl 7');
  assert.match(ljudText({ lage: 'running', forsok: 0, senastPip: new Date(2026, 11, 28, 16, 18, 5).getTime() }), / · senaste pip 16:18:05$/);
  klocka.ms = 9000;
  s.avsluta(PIP.slut);
  assert.equal(s.status().senastPip, 1000, 'statusen står kvar efter passet');
});

test('utan AudioContext: inget kraschar och läget är inget ljud', () => {
  const env = ljudMiljo();
  delete env.AudioContext;
  const s = ljudstyrning(env);
  assert.equal(s.starta(PIP.start, { tystLage: false }), null);
  assert.doesNotThrow(() => { s.pip(PIP.fas); s.vakna(); s.avsluta(PIP.slut); });
  assert.equal(s.status().lage, 'inget');
});

test('standardtimern håller inte processen vid liv (unref)', () => {
  const riktig = globalThis.setTimeout;
  let unref = 0, ms = null;
  globalThis.setTimeout = (f, m) => { ms = m; return { unref: () => { unref++; } }; };
  try {
    const s = ljudstyrning(ljudMiljo());
    s.starta(PIP.start, { tystLage: false });
    s.avsluta(PIP.slut);
  } finally { globalThis.setTimeout = riktig; }
  assert.equal(unref, 1);
  assert.equal(ms, PIP.slut.len * 1000 + 200);
});

/* S10i1: körning 2 på 1d9fb02 – standardvärdet i ljudstyrning.starta prövades inte (mut-S9f överlevde). */
test('starta utan val: Pip även i tyst läge på (standard, som v21) – klippet spelas och ljudsessionen blir playback', () => {
  const { env, s } = styr();
  s.starta(PIP.start);
  assert.deepStrictEqual(typer(env), ['blob', 'url', 'audio', 'play', 'ac', 'resume']);
  assert.equal(env.navigator.audioSession.type, 'playback');
});
