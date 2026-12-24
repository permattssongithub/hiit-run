/* S4 (D45, D64): senast hämtade Dagens pass i suffr-synk, lagret konfig, nyckeln dagens. Sparas bara
   om konfigId är detsamma som när hämtningen startade (kontroll och skrivning i en transaktion);
   ändrar inte konfigId; Ta bort skriver bort det; lagret är fortfarande bara konfig. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { miljoK8, VARDEN } from './hjalp/k8.js';

const SVAR = { datum: '2026-12-23', plan: 'ok', pass: [{ titel: 'Långpass', start: '07:30' }] };

test('sparaDagens med rätt konfigId sparar och ändrar inte konfigurationen', async () => {
  const m = await miljoK8();
  assert.equal(await m.konfigDb.hamtaDagens(), null);
  const k = await m.konfigDb.spara(VARDEN);
  assert.equal(await m.konfigDb.sparaDagens(SVAR, k.konfigId), true);
  assert.deepStrictEqual(await m.konfigDb.hamtaDagens(), SVAR);
  assert.deepStrictEqual(await m.konfigDb.hamta(), k);
  assert.deepStrictEqual([...m.konfigDb.db.objectStoreNames], ['konfig']);
});

test('sparaDagens med annat konfigId eller utan konfiguration sparar inget', async () => {
  const m = await miljoK8();
  assert.equal(await m.konfigDb.sparaDagens(SVAR, undefined), false);
  const k = await m.konfigDb.spara(VARDEN);
  assert.equal(await m.konfigDb.sparaDagens(SVAR, 'annat-id'), false);
  assert.equal(await m.konfigDb.hamtaDagens(), null);
  await m.konfigDb.taBort();
  const borta = await m.konfigDb.hamta();
  assert.equal(await m.konfigDb.sparaDagens(SVAR, borta.konfigId), false, 'borttagen konfiguration (null) sparar inget');
  assert.notEqual(k.konfigId, borta.konfigId);
});

test('Ta bort skriver bort det sparade svaret; ny konfiguration lämnar det', async () => {
  const m = await miljoK8();
  const k = await m.konfigDb.spara(VARDEN);
  await m.konfigDb.sparaDagens(SVAR, k.konfigId);
  await m.konfigDb.spara({ ...VARDEN, token: 'syntetisk-token-ny' });
  assert.deepStrictEqual(await m.konfigDb.hamtaDagens(), SVAR);
  await m.konfigDb.taBort();
  assert.equal(await m.konfigDb.hamtaDagens(), null);
  assert.equal((await m.konfigDb.hamta()).adress, null);
});
