/* S10g (D78, D79, skissen B): körvyn i appen med falsk DOM – reglagen under setet och vilan, ±15, Förra setet med
   Ändra/Färdig och rättning, "Senast" ur loggen (läst när passet öppnas, skickat till starta med redskapen), bytet
   efter uppvärmningen med "Starta →"; hinten döljs utan text. Källtext: index.html (#run, .ctrl, rutorna, måtten). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dom, element, repoFetch, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { klockaIsar, medPass } from './hjalp/s9.js';
import { oppna as oppnaLogg } from '../js/logglagring.js';

const PASS = { id: 'egen-s10g', namn: 'Bänk', segment: [{ typ: 'intervall', varv: 3, ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5 }, { id: 'vila', mangd: 150, enhet: 's' }] }, { typ: 'fortime', ovningar: [{ id: 'burpees', mangd: 10, enhet: 'reps' }] }] };
const knapp = (falt, steg) => ({ target: { closest: () => ({ dataset: { falt, steg: String(steg) }, disabled: false }) } });
const vaxla = { target: { closest: () => ({ dataset: { vaxla: '1' }, disabled: false }) } };

test('S10g: reglagen i körvyn – Senast ur loggen, + på vikten, ±15 på vilan, Förra setet rättas och gäller bara det setet', { timeout: 30000 }, async () => {
  const idb = await medPass([PASS]);
  const logg = await oppnaLogg(idb);
  await logg.sparaKorning({ korning_id: 'k-s10g', start: '2026-12-20T06:00:00.000Z', slut: '2026-12-20T07:00:00.000Z', sandning: { lage: 'ej' },
    ovningar: [{ id: 'bankpress', set: [{ varv: 0, mangd: 5, kg: 75, tid_s: 30, gjord: true }] }], vikter: [] });
  logg.stang?.();
  const d = dom();
  const kort = element('kort', { dataset: { k: `mina:${PASS.id}` } });
  d.reg.set('.kort', [kort]);
  miljo({ idb, d, fetch: repoFetch() });
  klockaIsar();
  const riktig = globalThis.setInterval;   // passets klocka får inte hålla processen vid liv när ett assert faller
  globalThis.setInterval = (...a) => { const x = riktig(...a); x.unref?.(); return x; };
  await import('../js/app.js');
  assert.ok(await vantaTills(() => kort.onclick));
  await vanta(50);
  kort.onclick();
  await vanta(50);   // "Senast" läses när passet öppnas
  d.$('go').onclick();
  assert.equal(d.$('ruta').hidden, false);
  assert.match(d.$('ruta').innerHTML, /<span>77,5 kg<\/span>.*<span>5 reps<\/span>.*Senast: 75 kg.*Gäller det här setet och resten/);
  assert.equal(d.$('what').innerHTML, '<div>Bänkpress</div>', 'under setet bara namnet; mängden står i rutan');
  assert.equal(d.$('hint').hidden, true, 'ingen hint "Tiden räknar upp"');
  assert.equal(d.$('vilaMinus').hidden, true);
  assert.equal(d.$('forra').hidden, true);
  d.$('ruta').onclick(knapp('kg', 1));
  assert.match(d.$('ruta').innerHTML, /<span>80 kg<\/span>/);
  d.$('next').onclick();   // Klar → vilan
  assert.equal(d.$('vilaMinus').hidden, false);
  assert.equal(d.$('vilaPlus').hidden, false);
  assert.match(d.$('ruta').innerHTML, /^<div class="rutrubrik">Nästa · varv 2 av 3<\/div><div class="rutnamn">Bänkpress<\/div>.*<span>80 kg<\/span>.*Gäller resten av seten/);
  assert.equal(d.$('forra').innerHTML, '<div class="forrarad"><span>Förra setet: 5 × 80 kg</span><button class="andra" data-vaxla="1">Ändra</button></div>');
  const fore = d.$('clock').textContent;
  d.$('vilaPlus').onclick();
  assert.ok(d.$('clock').textContent > fore, `+15 förlänger vilan (${fore} → ${d.$('clock').textContent})`);
  d.$('forra').onclick(vaxla);
  assert.match(d.$('forra').innerHTML, /Färdig<\/button><\/div><div class="reglage">/);
  d.$('forra').onclick(knapp('mangd', -1));
  assert.match(d.$('forra').innerHTML, /^<div class="forrarad"><span>Förra setet: 4 × 80 kg<\/span>/);
  d.$('forra').onclick(vaxla);
  assert.match(d.$('ruta').innerHTML, /<span>5 reps<\/span>/, 'rättningen gäller bara förra setet');
  d.$('ruta').onclick(knapp('mangd', 1));
  assert.match(d.$('ruta').innerHTML, /<span>6 reps<\/span>/, 'under vilan ändras nästa set');
  d.$('forra').onclick(vaxla);   // öppet när vilan hoppas över
  d.$('next').onclick();   // Hoppa över vilan
  assert.equal(d.$('forra').hidden, true);
  assert.match(d.$('ruta').innerHTML, /<span>80 kg<\/span>.*<span>6 reps<\/span>/);
  d.$('next').onclick();   // Klar → vilan efter varv 2
  assert.equal(d.$('forra').innerHTML, '<div class="forrarad"><span>Förra setet: 6 × 80 kg</span><button class="andra" data-vaxla="1">Ändra</button></div>', 'stängt i nästa vila');
  for (let i = 0; i < 4; i++) d.$('next').onclick();   // vila, Klar, vila, Klar på burpees
  assert.ok(await vantaTills(() => d.skarm() === 'done'));
});

test('S10g: källtexten – senast och redskap till starta, Senast läses när passet öppnas, rita döljer hinten utan text', () => {
  const k = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(k.includes("kor = { s: starta(b.faser, klocka.las(), { ...b, senast: senastLogg, redskap: redskapAv() }), klocka,"));
  assert.ok(k.includes("const redskapAv = () => Object.fromEntries(bib.ovningar.map(o => [o.id, o.redskap]));"));
  assert.ok(k.includes("  lasSenast();\n  visa('detalj');\n}"));
  assert.ok(k.includes("loggDb.allaKorningar().then(p => { senastLogg = senastUrLoggen(p); }, () => {});"));
  const rita = k.slice(k.indexOf('\nfunction rita() {'), k.indexOf('\n}\n', k.indexOf('\nfunction rita() {')));
  assert.ok(rita.includes("$('#hint').hidden = !v.hint;"));
  assert.ok(rita.includes("$('#nasta').classList.toggle('enrad', oppen);"));
});

test('S10g: index.html – klockraden med −15/+15, rutorna i .mid, måtten, #run i höjdregeln, .ctrl utan safe area', () => {
  const h = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const run = h.slice(h.indexOf('<section id="run"'), h.indexOf('</section>', h.indexOf('<section id="run"')));
  const mid = run.slice(run.indexOf('<div class="mid">'), run.indexOf('<div class="ctrl">'));
  assert.ok(mid.includes('<div class="klockrad"><button class="vilaknapp" id="vilaMinus" hidden>−15</button><div class="clock" id="clock">00:00</div><button class="vilaknapp" id="vilaPlus" hidden>+15</button></div>'));
  assert.ok(mid.includes('<div class="nasta" id="nasta" hidden></div>\n    <div class="ruta" id="ruta" hidden></div>\n    <div class="ruta" id="forra" hidden></div>'));
  const stil = h.slice(h.indexOf('<style>'), h.indexOf('</style>'));
  assert.ok(stil.includes('\n.ctrl{flex:none;display:flex;gap:10px;padding:16px 14px 20px}\n'), 'nedre safe area bara i body');
  assert.ok(!/\.ctrl\{[^}]*safe-area/.test(stil));
  assert.ok(stil.includes('#skal,#detalj,#redigera,#done,#run,#fortsatt{height:calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom))}'));   // S11: förut '…,#done,#run{height:…}'
  assert.ok(stil.includes('\n.reglage .steg{width:56px;height:56px;'), 'vikt- och mängdknappar 56 px');
  assert.ok(stil.includes('\n.reglage{display:flex;align-items:center;gap:10px;min-height:56px}\n'));
  assert.ok(stil.includes('\n.reglage + .reglage,.forrarad + .reglage{margin-top:8px}\n'), 'luft mellan raderna');
  assert.match(stil, /\n\.vilaknapp\{[^}]*min-height:44px/);
  assert.match(stil, /\n\.forrarad \.andra\{min-height:44px;/);
  assert.ok(stil.includes('\n.ruta[hidden],.vilaknapp[hidden],#hint[hidden]{display:none}\n'));
  assert.ok(stil.includes('\n.nasta.enrad{-webkit-line-clamp:1;font-size:15px}\n'));
});
