/* K8 commit 5 (D45–D52): Synk under Mer och utlösarna, statiskt. Blocket Synk ligger mellan
   export-raden och Visa borttagna förslag; token-fältet är type=password; app.js öppnar suffr-synk
   vid start, skapar kön och kör den vid start, efter sparad post, online, synlig, backoff-timern och
   Skicka nu; Spara går via aktivera (D50) och tömmer alla tre fälten (D48); FILES har synkmodulerna. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = las('js/app.js'), index = las('index.html'), sw = las('sw.js'), diagnos = las('js/diagnos.js');
function kropp(namn) {
  const m = app.match(new RegExp(`\\n(?:async )?function ${namn}\\([^)]*\\) \\{\\n([\\s\\S]*?)\\n\\}\\n`));
  assert.ok(m, `funktionen ${namn} hittas inte`);
  return m[1];
}

test('index.html: blocket Synk under Mer, före Visa borttagna förslag; token type=password', () => {
  const block = [
    '    <div id="synk" style="margin:24px 0 0">',
    '      <h3 style="margin:0 0 6px">Synk</h3>',
    '      <p class="sub" id="synkStatus">Inte konfigurerad</p>',
    '      <div class="field"><label>Adress för resultat</label><input id="synkAdress" type="url" inputmode="url" autocomplete="off" placeholder="https://…"></div>',
    '      <div class="field"><label>Adress för test</label><input id="synkTestadress" type="url" inputmode="url" autocomplete="off" placeholder="https://…"></div>',
    '      <div class="field"><label>Token</label><input id="synkToken" type="password" autocomplete="off"></div>',
    '      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 0"><button class="pill ghost" id="synkSpara">Spara</button><button class="pill ghost" id="synkTaBort">Ta bort</button><button class="pill ghost" id="synkTesta">Testa anslutning</button><button class="pill ghost" id="synkSkicka">Skicka nu (0)</button></div>',
    '      <p class="sub" id="synkSvar"></p>',
    '    </div>',
  ].join('\n');
  const i = index.indexOf(block);
  assert.ok(i > index.indexOf('id="k3Fil"') && i < index.indexOf('id="visaForslag"'), 'blocket på plats');
});

test('sw.js: FILES har synk.js, synkkonfig.js och sandning.js (importeras via synk.js, inte av app.js)', () => {
  const filer = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  for (const f of ['./js/synk.js', './js/synkkonfig.js', './js/sandning.js']) assert.equal(filer.filter(x => x === f).length, 1, f);
  assert.match(app, /^import \{ oppna as oppnaKonfig, maskera, konfigurerad \} from '\.\/synkkonfig\.js';$/m);
  assert.match(app, /^import \{ skapaKo, aktivera, testaAnslutning, nastaForsok, antalSkickaNu \} from '\.\/synk\.js';$/m);
  assert.match(las('js/synk.js'), /^import \{ attSkicka, skicka, koStoppad, tidsgrans \} from '\.\/sandning\.js';$/m);   // S8a (D69)
});

test('start: suffr-synk öppnas, kön skapas med injicerad fetch, Synk ritas och kön körs', () => {
  const k = kropp('starta2');
  const delar = [
    '  try { konfigDb = await oppnaKonfig(); } catch { konfigDb = null; }',
    '  if (konfigDb && loggDb) ko = skapaKo({ loggDb, konfigDb, fetch: (...a) => fetch(...a) });',
    '  ritaSynk();',
    '  korKo();',
  ].map(d => k.indexOf(d));
  assert.ok(delar.every((x, i) => x > k.indexOf('await lasMina();') && (i === 0 || x > delar[i - 1])), JSON.stringify(delar));
});

test('utlösarna (D47): sparad post, online, synlig, Skicka nu, Mer-fliken ritar Synk', () => {
  assert.match(kropp('sparaPost'), /await loggDb\.sparaKorning\(post\);\n {4}korKo\(\);/);
  const k = kropp('koppla');
  for (const s of [
    "globalThis.addEventListener?.('online', () => korKo());",
    "document.addEventListener('visibilitychange', () => { if (!document.hidden) korKo(); });",
    "$('#synkSpara').onclick = sparaSynk;", "$('#synkTaBort').onclick = taBortSynk;",
    "$('#synkTesta').onclick = testaSynk;", "$('#synkSkicka').onclick = () => korKo({ tvinga: true });",
    "if (b.dataset.flik === 'mer') ritaSynk();",
  ]) assert.ok(k.includes(s), s);
});

test('korKo: en timer i taget; efter körningen ny timer till nastaForsok (högst en timme); fel tyst', () => {
  const k = kropp('korKo');
  assert.ok(k.startsWith('  if (!ko) return;\n  clearTimeout(koTimer); koTimer = null;'));
  assert.ok(k.includes('    await ko.kor({ tvinga });'));
  assert.ok(k.includes('const t = nastaForsok(await loggDb.allaKorningar(), k.konfigId);'));
  assert.ok(k.includes('if (t !== null) koTimer = setTimeout(() => korKo(), Math.min(Math.max(t - Date.now(), 0) + 50, 3600000));'));
  assert.ok(k.includes('catch { /* kön försöker igen vid nästa utlösare */ }'));
});

test('Spara (D50, D48): aktivera med confirm som fråga; alla tre fälten töms; fasta feltexter; Ta bort med bekräftelse', () => {
  const k = kropp('sparaSynk');
  const akt = k.indexOf('await aktivera({ konfigDb, loggDb, varden, fraga: text => confirm(text) });');
  const tom = k.indexOf("for (const id of ['#synkAdress', '#synkTestadress', '#synkToken']) $(id).value = '';");
  assert.ok(akt > 0 && tom > akt);
  assert.ok(k.includes("alert(SYNK_TEXTER.includes(e?.message) ? e.message : 'Konfigurationen kunde inte sparas.');"));
  assert.ok(kropp('taBortSynk').includes("confirm('Ta bort synkens adresser och token? Loggen står kvar.')"));
  assert.ok(kropp('testaSynk').includes('await testaAnslutning({ konfigDb, fetch: (...a) => fetch(...a) })'));
});

test('statusraden: bara Konfigurerad · token maskerad eller Inte konfigurerad; Skicka nu (n)', () => {
  const k = kropp('ritaSynk');
  assert.ok(k.includes('n = antalSkickaNu(await loggDb.allaKorningar(), { nu: Date.now(), konfigId: k.konfigId });'));
  assert.ok(k.includes("status.textContent = konfigurerad(k) ? `Konfigurerad · token ${maskera(k.token)}` : 'Inte konfigurerad';"));
  assert.ok(k.includes("$('#synkSkicka').textContent = `Skicka nu (${n})`;"));
});

test('F6: ingen console i app.js, synk.js och synkkonfig.js; diagnos.js (versionsrad, export) rör inte synken', () => {
  for (const f of ['js/app.js', 'js/synk.js', 'js/synkkonfig.js']) assert.ok(!las(f).includes('console'), f);
  for (const s of ['synk', 'konfigDb']) assert.ok(!diagnos.includes(s), s);
});
