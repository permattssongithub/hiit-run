/* K6R: tomOrsak – återställning bara till en tom app (D35). En källa i taget gör appen icke-tom. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tomOrsak } from '../js/aterstall.js';
import { miljo, post } from './hjalp/k6r.js';

const orsak = m => tomOrsak({ lasKalla: m.lasKalla, lagring: m.lagring, logglagring: m.logglagring });

test('tom miljö ger null', async () => {
  assert.equal(await orsak(await miljo()), null);
});

test('hiitrun2 finns (även tom sträng) ger hiitrun2, och den vinner över övriga', async () => {
  assert.equal(await orsak(await miljo({ raw: '' })), 'hiitrun2');
  const m = await miljo({ raw: '{}' });
  await m.lagring.skrivAtomiskt({ pass: [{ id: 'x', pass: { id: 'x' } }] });
  assert.equal(await orsak(m), 'hiitrun2');
});

test('ett pass i hiitrun3 ger pass', async () => {
  const m = await miljo();
  await m.lagring.skrivAtomiskt({ pass: [{ id: 'x', pass: { id: 'x' } }] });
  assert.equal(await orsak(m), 'pass');
});

test('en metapost i hiitrun3 ger meta', async () => {
  const m = await miljo();
  await m.lagring.skrivAtomiskt({ meta: [{ namn: 'senast', varde: [] }] });
  assert.equal(await orsak(m), 'meta');
});

test('en loggpost i suffr-logg ger logg', async () => {
  const m = await miljo();
  await m.logglagring.sparaKorning(post(1));
  assert.equal(await orsak(m), 'logg');
});

test('bara enhetsvalet i suffr-logg ger tempo', async () => {
  const m = await miljo();
  await m.logglagring.sparaEnhet('kmh');
  assert.equal(await orsak(m), 'tempo');
});

test('saknad eller oläsbar lagring ger lagring', async () => {
  const m = await miljo();
  assert.equal(await tomOrsak({ lasKalla: m.lasKalla, lagring: null, logglagring: m.logglagring }), 'lagring');
  assert.equal(await tomOrsak({ lasKalla: m.lasKalla, lagring: m.lagring, logglagring: null }), 'lagring');
  const trasig = { dumpa: async () => { throw new Error('läsfel'); } };
  assert.equal(await tomOrsak({ lasKalla: m.lasKalla, lagring: trasig, logglagring: m.logglagring }), 'lagring');
  assert.equal(await tomOrsak({ lasKalla: () => { throw new Error('SecurityError'); }, lagring: m.lagring, logglagring: m.logglagring }), 'lagring');
});
