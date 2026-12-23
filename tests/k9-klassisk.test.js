/* K9 10 (D60): Klassisk vy är pensionerad. klassisk.html är en minimal sida som vidarebefordrar till
   ./ (location.replace, meta refresh som reserv och en vanlig länk) utan lagring och utan moduler; den
   står kvar i FILES så att gamla länkar fungerar offline. Mer har ingen länk dit, och vägran för
   hiitrun2 nämner inte Klassisk vy. En äldre export med hiitrun2_raw går fortfarande att återställa.
   Syntetiska data (F8). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aterstall, resultatText } from '../js/aterstall.js';
import { miljo, fyll, exporttext, RAW } from './hjalp/k6r.js';

const fil = u => readFileSync(new URL(`../${u}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const sida = fil('klassisk.html');
const utanKommentarer = sida.replace(/<!--[\s\S]*?-->/g, '');

test('klassisk.html vidarebefordrar till ./ med replace, meta refresh och länk – inget annat lokalt', () => {
  assert.ok(utanKommentarer.includes("<script>location.replace('./');</script>"));
  assert.ok(utanKommentarer.includes('<meta http-equiv="refresh" content="0; url=./">'));
  assert.ok(utanKommentarer.includes('<a href="./">Till SUFFR</a>'));
  const refs = [...utanKommentarer.matchAll(/\b(?:src|href)\s*=\s*"([^"]*)"/gi)].map(m => m[1]);
  assert.deepStrictEqual(refs, ['./'], 'enda lokala referensen är ./');
  assert.equal((utanKommentarer.match(/<script\b/g) ?? []).length, 1, 'ett enda skript');
});

test('klassisk.html rör ingen lagring och laddar ingen modul', () => {
  for (const t of ['localStorage', 'sessionStorage', 'indexedDB', 'hiitrun', 'type="module"', 'src=', 'import', 'serviceWorker', 'cookie'])
    assert.ok(!sida.includes(t), t);
});

test('klassisk.html står kvar i FILES', () => {
  const filer = [...fil('sw.js').matchAll(/^\s*'(\.\/[^']*)',?$/gm)].map(m => m[1]);
  assert.equal(filer.filter(f => f === './klassisk.html').length, 1);
});

test('index.html: ingen länk till Klassisk vy', () => {
  const index = fil('index.html');
  assert.ok(!index.includes('klassisk.html'), 'klassisk.html');
  assert.ok(!/Klassisk vy/i.test(index), 'Klassisk vy');
});

test('vägran för hiitrun2 säger källan men nämner inte Klassisk vy', () => {
  const t = resultatText({ ok: false, vagran: 'hiitrun2' });
  assert.ok(t.includes('(hiitrun2)'), t);
  assert.match(t, /Inget har skrivits/);
  assert.doesNotMatch(t, /Klassisk/i);
  assert.doesNotMatch(fil('js/aterstall.js'), /Klassisk/i);
});

test('en äldre export med hiitrun2_raw återställs: hiitrun2 skrivs exakt en gång med exakt strängen', async () => {
  const text = await exporttext(await fyll(await miljo(), { raw: RAW }));
  const o = JSON.parse(text);
  assert.deepEqual([o.format, o.version, o.hiitrun2_raw], ['hiitrun-export', 1, RAW]);
  const ny = await miljo();
  const r = await aterstall({ text, lasKalla: ny.lasKalla, lagring: ny.lagring, logglagring: ny.logglagring, storage: ny.ls });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepStrictEqual(ny.ls.anrop.filter(([f]) => f !== 'getItem'), [['setItem', 'hiitrun2']]);
  assert.equal(ny.ls.data.get('hiitrun2'), RAW);
});
