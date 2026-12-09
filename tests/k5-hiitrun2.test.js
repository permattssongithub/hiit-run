/* K5c (T4, M5): nya skalet skriver aldrig hiitrun2, v2:s eget sparande karaktäriseras,
   och statusen skiljer ett rent lägesbyte i v2 från ändrat innehåll. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startaV2 } from './hjalp/v2korvy.js';
import { status, statusText, sha256 } from '../js/k3.js';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('nya skalet (index.html, app, visning, knappar, tempo) varken läser eller skriver hiitrun2', () => {
  for (const f of ['index.html', 'js/app.js', 'js/visning.js', 'js/knappar.js', 'js/tempo.js']) {
    const kod = las(f);
    for (const forbjudet of ['hiitrun2', 'setItem', 'removeItem', 'store.set', 'localStorage'])
      assert.ok(!kod.includes(forbjudet), `${f}: ${forbjudet}`);
  }
});

test('M5: v2 skriver tillbaka sin egen sträng oförändrad vid omstart; flikbyte ändrar bara mode', () => {
  const forsta = startaV2(null);
  assert.equal(forsta.skrivningar.length, 1);
  const s1 = forsta.lagrat();
  const om = startaV2(s1);
  assert.equal(om.lagrat(), s1);
  const fore = JSON.parse(s1);
  om.el(fore.mode === 'hiit' ? '#tabSt' : '#tabHiit').onclick();
  const efter = JSON.parse(om.lagrat());
  assert.notEqual(om.lagrat(), s1);
  assert.deepStrictEqual({ ...efter, mode: fore.mode }, fore);
  assert.notEqual(efter.mode, fore.mode);
});

test('status: bara läget bytt i v2 skiljs från ändrat innehåll; ingen uppmaning att migrera igen', async () => {
  const s1 = startaV2(null).lagrat();
  const d = JSON.parse(s1);
  const meta = new Map([['migrering', { hiitrun2_sha256: await sha256(s1) }]]);
  const lagring = { hamtaMeta: async n => meta.get(n), allaPass: async () => [{}, {}] };
  const st = async raw => status({ lasKalla: () => raw, lagring });

  const lika = await st(s1);
  assert.deepStrictEqual([lika.migrerad, lika.baraLaget], [true, false]);
  assert.equal(statusText(lika), 'Egna pass: 2 · Migrerat');

  const laget = await st(JSON.stringify({ ...d, mode: d.mode === 'hiit' ? 'stations' : 'hiit' }));
  assert.deepStrictEqual([laget.migrerad, laget.nyKalla, laget.baraLaget], [false, true, true]);
  assert.equal(statusText(laget), 'Egna pass: 2 · Migrerat · v2: bara läget bytt');

  const innehall = await st(JSON.stringify({ ...d, cfg: { ...d.cfg, laps: d.cfg.laps + 1 } }));
  assert.deepStrictEqual([innehall.nyKalla, innehall.baraLaget], [true, false]);
  assert.equal(statusText(innehall), 'Egna pass: 2 · v2-data ändrad efter migrering');

  const bada = await st(JSON.stringify({ ...d, mode: d.mode === 'hiit' ? 'stations' : 'hiit', cfg: { ...d.cfg, laps: d.cfg.laps + 1 } }));
  assert.equal(bada.baraLaget, false);

  const formaterad = await st(JSON.stringify({ ...d, mode: d.mode === 'hiit' ? 'stations' : 'hiit' }, null, 1));   // inte v2:s egen sträng
  assert.deepStrictEqual([formaterad.nyKalla, formaterad.baraLaget], [true, false]);
});
