/* K8 commit 2 (D45, D48, D52): synkens konfiguration i en egen IndexedDB-databas suffr-synk v1,
   lagret konfig, en post {adress, testadress, token, konfigId}. konfigId är en slumpad UUID som
   byts vid varje ändring av någon adress eller token och vid Ta bort. Konfigurationen exporteras
   inte och räknas inte i återställningens tomkontroll (D35). F6: varken adresser eller token syns
   i exporten, i felen eller i maskeringen. Bara syntetiska adresser under .invalid (D29). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { oppna, DB_NAMN, giltigAdress, maskera, konfigurerad } from '../js/synkkonfig.js';
import { byggExport } from '../js/k3.js';
import { tomOrsak } from '../js/aterstall.js';
import { miljo, fyll, TID } from './hjalp/k6r.js';

const A = 'https://resultat.exempel.invalid/a';
const T = 'https://test.exempel.invalid/b';
const TOKEN = 'syntetisk-token-9f3c1e7a2b';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const raknare = () => { let n = 0; return () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`; };

test('suffr-synk version 1 med exakt lagret konfig; inga andra databaser skapas', async () => {
  const idb = new IDBFactory();
  const k = await oppna(idb);
  assert.equal(DB_NAMN, 'suffr-synk');
  assert.equal(k.db.name, 'suffr-synk');
  assert.equal(k.db.version, 1);
  assert.deepStrictEqual([...k.db.objectStoreNames], ['konfig']);
  assert.deepStrictEqual((await idb.databases()).map(d => d.name), ['suffr-synk']);
  k.stang();
  await assert.rejects(oppna(null), /IndexedDB saknas/);
});

test('tom databas: hamta ger null och konfigurerad ger false', async () => {
  const k = await oppna(new IDBFactory());
  assert.equal(await k.hamta(), null);
  assert.equal(konfigurerad(null), false);
  k.stang();
});

test('spara: exakt fälten adress, testadress, token, konfigId; blanksteg runt texten tas bort; står kvar efter omstart', async () => {
  const idb = new IDBFactory();
  const k = await oppna(idb);
  const r = await k.spara({ adress: ` ${A} `, testadress: `${T}\n`, token: ` ${TOKEN}\n` }, raknare());
  assert.deepStrictEqual(r, { adress: A, testadress: T, token: TOKEN, konfigId: '00000000-0000-4000-8000-000000000001' });
  assert.deepStrictEqual(Object.keys(await k.hamta()), ['adress', 'testadress', 'token', 'konfigId']);
  assert.equal(konfigurerad(r), true);
  k.stang();
  const k2 = await oppna(idb);
  assert.deepStrictEqual(await k2.hamta(), r);
  k2.stang();
});

test('konfigId: slumpad UUID som standard; oförändrad konfiguration behåller den; varje ändrat fält byter den', async () => {
  const k = await oppna(new IDBFactory());
  const forsta = await k.spara({ adress: A, testadress: T, token: TOKEN });
  assert.match(forsta.konfigId, UUID);
  const id = raknare();
  assert.equal((await k.spara({ adress: A, testadress: T, token: ` ${TOKEN}` }, id)).konfigId, forsta.konfigId);
  const ids = [];
  let v = { adress: A, testadress: T, token: TOKEN };
  for (const andring of [{ token: `${TOKEN}2` }, { testadress: `${T}2` }, { adress: `${A}2` }]) {   // ett fält i taget
    v = { ...v, ...andring };
    ids.push((await k.spara(v, id)).konfigId);
  }
  assert.deepStrictEqual(ids, ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003']);
  k.stang();
});

test('taBort: posten står kvar med adresser och token null och nytt konfigId; inte längre konfigurerad', async () => {
  const k = await oppna(new IDBFactory());
  const id = raknare();
  await k.spara({ adress: A, testadress: T, token: TOKEN }, id);
  const r = await k.taBort(id);
  assert.deepStrictEqual(r, { adress: null, testadress: null, token: null, konfigId: '00000000-0000-4000-8000-000000000002' });
  assert.deepStrictEqual(await k.hamta(), r);
  assert.equal(konfigurerad(r), false);
  assert.equal(konfigurerad({ adress: A, testadress: T, token: null, konfigId: 'x' }), false);
  assert.equal(konfigurerad({ adress: null, testadress: T, token: TOKEN, konfigId: 'x' }), false);
  k.stang();
});

test('giltigAdress: bara en hel https-adress, utan inloggningsuppgifter', () => {
  for (const s of [A, T, 'https://exempel.invalid', ' https://exempel.invalid/x ']) assert.equal(giltigAdress(s), true, s);
  for (const s of ['http://exempel.invalid/a', 'exempel.invalid/a', 'ftp://exempel.invalid/', 'https://', 'https://anv:hemligt@exempel.invalid/a',
    'https://anv@exempel.invalid/a', '', '   ', null, undefined, 42]) assert.equal(giltigAdress(s), false, String(s));
});

test('spara vägrar ogiltiga värden med fasta texter (F6) och skriver ingenting', async () => {
  const k = await oppna(new IDBFactory());
  const fall = [
    [{ adress: 'http://resultat.exempel.invalid/a', testadress: T, token: TOKEN }, 'Adressen för resultat måste vara en hel https-adress.'],
    [{ adress: A, testadress: 'https://anv:hemligt@test.exempel.invalid/b', token: TOKEN }, 'Adressen för test måste vara en hel https-adress.'],
    [{ adress: A, testadress: T, token: '   ' }, 'Token saknas.'],
    [{ adress: A, testadress: T, token: null }, 'Token saknas.'],
  ];
  for (const [v, text] of fall) {
    await assert.rejects(k.spara(v), e => {
      assert.equal(e.message, text);
      for (const hemligt of [v.adress, v.testadress, v.token]) if (hemligt?.trim()) assert.ok(!String(e.stack).includes(hemligt.trim()));
      return true;
    });
  }
  assert.equal(await k.hamta(), null);
  k.stang();
});

test('maskera: token visas aldrig, inte heller dess längd; tomt utan token', () => {
  assert.equal(maskera(TOKEN), '••••••••');
  assert.equal(maskera('x'), '••••••••');
  assert.equal(maskera(null), '');
  assert.equal(maskera(''), '');
});

test('F6: exporten efter sparad konfiguration innehåller varken adresser, token eller suffr-synk; samma text som utan', async () => {
  const m = await miljo();
  await fyll(m);
  const utan = (await byggExport({ lasKalla: m.lasKalla, lagring: m.lagring, logglagring: m.logglagring, tid: TID })).fil.text;
  const k = await oppna(m.idb);
  await k.spara({ adress: A, testadress: T, token: TOKEN });
  const med = (await byggExport({ lasKalla: m.lasKalla, lagring: m.lagring, logglagring: m.logglagring, tid: TID })).fil.text;
  assert.equal(med, utan);
  for (const s of [A, T, TOKEN, 'exempel.invalid', 'suffr-synk', 'konfigId']) assert.ok(!med.includes(s), s);
  k.stang();
});

test('D45: en sparad konfiguration gör inte appen icke-tom för återställningen', async () => {
  const m = await miljo();
  const k = await oppna(m.idb);
  await k.spara({ adress: A, testadress: T, token: TOKEN });
  assert.equal(await tomOrsak({ lasKalla: m.lasKalla, lagring: m.lagring, logglagring: m.logglagring }), null);
  k.stang();
});

test('synkkonfig.js: ingen console, ingen localStorage, ingen fetch', () => {
  const kod = readFileSync(new URL('../js/synkkonfig.js', import.meta.url), 'utf8');
  for (const s of ['console', 'localStorage', 'fetch']) assert.ok(!kod.includes(s), s);
});
