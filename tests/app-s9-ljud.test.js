/* S9f (D72 "b"): inställningen "Pip även i tyst läge" under Mer, av från början. AV: inget <audio>-klipp,
   audioSession 'auto', startpipet via Web Audio. PÅ: som hiitrun-v21. Värdet läses in vid start och när
   det ändras, och läses synkront i klicket. När sidan blir synlig under ett pass återupptas ljudkontexten
   om den inte går (iOS avbryter den vid appbyte), i båda lägena. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dom, element, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { klockaIsar, medPass } from './hjalp/s9.js';
import { ljudMiljo } from './hjalp/ljud.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';
import { PIP } from '../js/knappar.js';

const PASS = { id: 'egen-pip', namn: 'Pip', segment: [{ typ: 'intervall', ovningar: [{ id: 'burpees', mangd: 5, enhet: 'reps' }] }] };

test('AV från början, PÅ efter ändring, AV igen; resume vid synlig när kontexten inte går', { timeout: 30000 }, async () => {
  const idb = await medPass([PASS]);
  const d = dom();
  const kort = element('kort', { dataset: { k: `mina:${PASS.id}` } });
  d.reg.set('.kort', [kort]);
  miljo({ idb, d, fetch: repoFetch() });
  const env = ljudMiljo();
  globalThis.window = env;
  const ur = klockaIsar();
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  await vanta(50);
  const $ = id => d.$(id);
  const typer = () => env.logg.map(x => x[0]);
  const korPass = async () => {
    env.logg.length = 0;
    kort.onclick(); $('go').onclick();
    /* S10g2: det förra passets AudioContext stängs efter slutpipet (en timer) eller senast här; när det sker beror på
       tiden, så 'close' jämförs inte (förut med), men det förra ska vara stängt. Ordningen med close: ljud-s10. */
    const ut = typer().filter(t => t !== 'close');
    if (env.kontexter.length > 1) assert.equal(env.kontexter.at(-2).state, 'closed', 'det förra passets ljud är stängt');
    ur.fram(1); $('next').onclick();
    assert.ok(await vantaTills(() => d.skarm() === 'done'));
    $('again').onclick(); await vanta(50);
    return ut;
  };

  assert.deepStrictEqual(await korPass(), ['ac', 'resume', 'osc'], 'AV: inget klipp, pipet via Web Audio');
  assert.equal($('pipTyst').checked, false, 'av från början');
  assert.equal(env.navigator.audioSession.type, 'auto');
  assert.equal(env.kontexter[0].oscs[0].frequency.value, PIP.start.frek);

  $('pipTyst').checked = true; await $('pipTyst').onchange();
  assert.equal(await (await oppnaLogg(idb)).hamtaPip(), true, 'sparat');
  assert.deepStrictEqual(await korPass(), ['blob', 'url', 'audio', 'play', 'ac', 'resume'], 'PÅ: klippet som v21');   // S10g2: utan 'close'
  assert.equal(env.navigator.audioSession.type, 'playback');

  $('pipTyst').checked = false; await $('pipTyst').onchange();
  assert.deepStrictEqual(await korPass(), ['ac', 'resume', 'osc'], 'AV igen: inget klipp');   // S10g2: utan 'close'
  assert.equal(env.navigator.audioSession.type, 'auto');

  env.logg.length = 0;
  kort.onclick(); $('go').onclick();
  const ac = env.kontexter.at(-1);
  env.logg.length = 0;
  const synlig = () => { d.document.hidden = false; d.document.dispatchEvent({ type: 'visibilitychange' }); };
  synlig();
  assert.ok(!typer().includes('resume'), 'kontexten går: ingen resume');
  ac.state = 'interrupted';
  synlig();
  assert.deepStrictEqual(typer().filter(t => t === 'resume'), ['resume'], 'avbruten: resume');
  ur.fram(1); $('next').onclick();
  assert.ok(await vantaTills(() => d.skarm() === 'done'));
});

test('index.html: inställningen under Mer med texten, av från början', () => {
  const h = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const mer = h.slice(h.indexOf('<div class="pane mer" id="mer">'), h.indexOf('<!-- ============ DETALJ'));
  assert.match(mer, /<label class="val"><input type="checkbox" id="pipTyst"> Pip även i tyst läge<\/label>/);
  assert.ok(mer.includes('<p class="sub">Behövs bara utan hörlurar. Musik från andra appar stannar när passet startar.</p>'));
  assert.ok(!/id="pipTyst"[^>]*checked/.test(mer));
});

test('app.js: inställningen läses synkront i klicket och skickas till ljudstyrningen (S10g2; förut startaLjud direkt)', () => {
  const k = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(k.includes('  ljud.starta(PIP.start, { tystLage: pipTyst });\n'));   // förut '  ac = startaLjud(window, PIP.start, ac, { tystLage: pipTyst });'
});
