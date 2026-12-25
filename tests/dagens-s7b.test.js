/* S7b (D67): hemVy ger raden "Inget pass planerat i dag" för dagens svar ok med tom lista (204 ger samma
   svar); gammal, saknas och misslyckad hämtning har sina rader från v19 och visar aldrig den raden. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hemVy, RAD_TOM } from '../js/dagens.js';

const IDAG = '2026-12-23', P = [{ titel: 'Långpass', start: '07:30' }];
const v = (svar, forsok = null) => hemVy({ svar, idag: IDAG, forsok });

test('hemVy: Inget pass planerat i dag bara för ok med tom lista', () => {
  assert.equal(RAD_TOM, 'Inget pass planerat i dag');
  assert.deepStrictEqual(v({ datum: IDAG, plan: 'ok', pass: [] }), { rad: RAD_TOM, kort: null });
  assert.deepStrictEqual(v({ datum: IDAG, plan: 'ok', pass: [] }, 'fel'), { rad: RAD_TOM, kort: null }, 'sparat svar för i dag gäller');
  assert.deepStrictEqual(v({ datum: IDAG, plan: 'ok', pass: P }), { rad: '', kort: P });
  for (const [svar, forsok, rad] of [
    [{ datum: IDAG, plan: 'gammal', pass: [] }, null, 'Planen kan vara inaktuell'],
    [{ datum: IDAG, plan: 'gammal', pass: P }, null, 'Planen kan vara inaktuell'],
    [{ datum: IDAG, plan: 'saknas', pass: [] }, null, 'Ingen plan hittades'],
    [{ datum: IDAG, plan: 'saknas', pass: P }, null, 'Ingen plan hittades'],
    [null, 'fel', 'Dagens pass kunde inte hämtas'],
    [null, 'ignorerad', 'Dagens pass kunde inte hämtas'],
    [{ datum: '2026-12-22', plan: 'ok', pass: [] }, null, ''],
    [{ datum: '2026-12-22', plan: 'ok', pass: [] }, 'fel', 'Dagens pass kunde inte hämtas'],
    [null, null, ''],
  ]) assert.equal(v(svar, forsok).rad, rad, JSON.stringify([svar, forsok]));
});
