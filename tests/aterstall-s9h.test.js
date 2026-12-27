/* S9h (D35): inställningen Pip även i tyst läge och återställningen. PÅ skriver posten global:pip,
   AV tar bort den, så att appen är tom igen när valet står på av. Är posten den enda i tempo säger
   vägran att inställningen är på och ska stängas av under Mer. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tomOrsak, aterstall, resultatText } from '../js/aterstall.js';
import { byggExport } from '../js/k3.js';
import { miljo } from './hjalp/k6r.js';

const orsak = m => tomOrsak({ lasKalla: m.lasKalla, lagring: m.lagring, logglagring: m.logglagring });
const exporttext = async () => {
  const m = await miljo();
  await m.lagring.skrivAtomiskt({ pass: [{ id: 'x', pass: { id: 'x' } }] });
  return (await byggExport({ lasKalla: m.lasKalla, lagring: m.lagring, logglagring: m.logglagring })).fil.text;
};

test('sparaPip: PÅ skriver posten, AV tar bort den; appen är tom igen efter AV', async () => {
  const m = await miljo();
  await m.logglagring.sparaPip(false);
  assert.deepStrictEqual((await m.logglagring.dumpa()).tempo, [], 'AV i en tom app skriver ingenting');
  assert.equal(await orsak(m), null);
  await m.logglagring.sparaPip(true);
  assert.deepStrictEqual((await m.logglagring.dumpa()).tempo, [{ nyckel: 'global:pip', pa: true }]);
  assert.equal(await m.logglagring.hamtaPip(), true);
  await m.logglagring.sparaPip(false);
  assert.deepStrictEqual((await m.logglagring.dumpa()).tempo, [], 'posten är borta');
  assert.equal(await m.logglagring.hamtaPip(), false);
  assert.equal(await orsak(m), null, 'tom igen (D35)');
});

test('AV rör inte enhetsvalet eller tempot', async () => {
  const m = await miljo();
  await m.logglagring.sparaEnhet('kmh');
  await m.logglagring.sparaTempo('mina:x', { lopning: 300 });
  await m.logglagring.sparaPip(true);
  await m.logglagring.sparaPip(false);
  assert.deepStrictEqual((await m.logglagring.dumpa()).tempo.map(t => t.nyckel).sort(), ['global:enhet', 'mina:x']);
});

test('tomOrsak: bara pip ger pip; pip med annat i tempo ger tempo', async () => {
  const m = await miljo();
  await m.logglagring.sparaPip(true);
  assert.equal(await orsak(m), 'pip');
  await m.logglagring.sparaEnhet('kmh');
  assert.equal(await orsak(m), 'tempo');
  const n = await miljo();
  await n.logglagring.sparaTempo('bib:x', { lopning: 300 });
  await n.logglagring.sparaPip(true);
  assert.equal(await orsak(n), 'tempo');
});

test('vägran med bara pip: texten säger att valet är på och ska stängas av under Mer; inget skrivs', async () => {
  const t = resultatText({ ok: false, vagran: 'pip' });
  assert.equal(t, 'Appen är inte tom: Pip även i tyst läge är på (tempo) – stäng av den under Mer och försök igen. Inget har skrivits.');
  const m = await miljo();
  await m.logglagring.sparaPip(true);
  const r = await aterstall({ text: await exporttext(), lasKalla: m.lasKalla, lagring: m.lagring, logglagring: m.logglagring, storage: m.ls });
  assert.deepStrictEqual(r, { ok: false, vagran: 'pip' });
  assert.deepStrictEqual((await m.lagring.dumpa()).pass, []);
  assert.equal(resultatText({ ok: false, vagran: 'tempo' }), 'Appen är inte tom: tempo eller enhetsval finns redan (tempo). Inget har skrivits.', 'tempo oförändrad');
});

test('PÅ och sedan AV före återställningen: återställningen går igenom', async () => {
  const m = await miljo();
  await m.logglagring.sparaPip(true);
  await m.logglagring.sparaPip(false);
  const r = await aterstall({ text: await exporttext(), lasKalla: m.lasKalla, lagring: m.lagring, logglagring: m.logglagring, storage: m.ls });
  assert.equal(r.ok, true);
  assert.equal(r.sammanfattning.pass, 1);
});
