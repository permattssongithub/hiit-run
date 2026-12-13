/* K6R: aterstall – vägran i icke-tom app (D35, krav 5), skrivordning, rollback som bara tar bort
   det återställningen själv lade till (krav 3), begarBestandig efter lyckad återställning (krav 7). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aterstall } from '../js/aterstall.js';
import { miljo, fyll, exporttext, fejkLs, allt, post, RAW } from './hjalp/k6r.js';

const fil = async (raw = RAW) => exporttext(await fyll(await miljo(), { raw }));
function raknare() {
  const f = async () => { f.n++; return true; };
  f.n = 0;
  return f;
}
const kor = (m, text, o = {}) => aterstall({ text, lasKalla: m.lasKalla, lagring: m.lagring, logglagring: m.logglagring, storage: m.ls, ...o });

/* Krav 5: en källa i taget gör appen icke-tom ⇒ vägran och inga skrivningar. */
const KALLOR = {
  hiitrun2: async m => { m.ls.data.set('hiitrun2', '{}'); },
  pass: async m => m.lagring.skrivAtomiskt({ pass: [{ id: 'fore', pass: { id: 'fore' } }] }),
  meta: async m => m.lagring.skrivAtomiskt({ meta: [{ namn: 'senast', varde: [] }] }),
  logg: async m => m.logglagring.sparaKorning(post(9)),
  tempo: async m => m.logglagring.sparaEnhet('minkm'),
};
for (const [kalla, gor] of Object.entries(KALLOR)) {
  test(`icke-tom app (${kalla}): vägran med källan, inget skrivs, ingen beständighetsbegäran`, async () => {
    const text = await fil();
    const m = await miljo();
    await gor(m);
    const fore = await allt(m);
    m.ls.anrop.length = 0;
    const b = raknare();
    assert.deepStrictEqual(await kor(m, text, { begarBestandig: b }), { ok: false, vagran: kalla });
    assert.deepStrictEqual(await allt(m), fore);
    assert.deepStrictEqual(m.ls.anrop.filter(([f]) => f !== 'getItem'), []);
    assert.equal(b.n, 0);
  });
}

test('ogiltig fil: felkoden och texten, inget skrivs', async () => {
  const m = await miljo();
  const b = raknare();
  const r = await kor(m, '{"format":"x"}', { begarBestandig: b });
  assert.equal(r.ok, false);
  assert.equal(r.kod, 'format');
  assert.match(r.fel, /format/);
  assert.deepStrictEqual(await allt(m), { ls: [], h3: { pass: [], meta: [] }, logg: { logg: [], tempo: [] } });
  assert.equal(b.n, 0);
});

test('lyckad återställning: allt på plats, ordningen hiitrun3 → suffr-logg → hiitrun2, begarBestandig en gång', async () => {
  const text = await fil();
  const m = await miljo();
  const steg = [];
  const b = raknare();
  const ls = m.ls, set = ls.setItem;
  ls.setItem = (k, v) => { steg.push('hiitrun2'); return set(k, v); };
  const r = await kor(m, text, { begarBestandig: b, vidSteg: s => { steg.push(s); } });
  assert.deepStrictEqual(r, { ok: true, sammanfattning: { pass: 2, loggposter: 3, tempoposter: 4, v2: true }, bestandig: true });
  assert.deepStrictEqual(steg, ['hiitrun3', 'suffr-logg', 'hiitrun2']);
  assert.equal(b.n, 1);
  const o = JSON.parse(text);
  assert.deepStrictEqual(await m.lagring.dumpa(), o.indexeddb);
  assert.deepStrictEqual(await m.logglagring.dumpa(), { logg: o.logg, tempo: o.tempo });
  assert.equal(ls.data.get('hiitrun2'), RAW);
});

test('fel i suffr-logg: hiitrun3-posterna tas bort, en främmande post står kvar, hiitrun2 skrivs inte', async () => {
  const text = await fil();
  const m = await miljo();
  const trasig = { ...m.logglagring, db: { transaction() { throw new Error('kvoten slut'); } } };
  const b = raknare();
  const r = await kor(m, text, {
    logglagring: trasig, begarBestandig: b,
    vidSteg: async s => { if (s === 'hiitrun3') await m.lagring.skrivAtomiskt({ meta: [{ namn: 'frammande', varde: 1 }] }); },
  });
  assert.deepStrictEqual(r, { ok: false, kod: 'skrivning', fel: 'kvoten slut', stadat: true });
  assert.deepStrictEqual(await allt(m), { ls: [], h3: { pass: [], meta: [{ namn: 'frammande', varde: 1 }] }, logg: { logg: [], tempo: [] } });
  assert.equal(b.n, 0);
});

test('fel i hiitrun2 (kvot): båda databaserna töms på återställningens poster, främmande poster står kvar', async () => {
  const text = await fil();
  const m = await miljo({ ls: fejkLs(null, { kastar: Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' }) }) });
  const r = await kor(m, text, {
    vidSteg: async s => {
      if (s === 'hiitrun3') await m.lagring.skrivAtomiskt({ meta: [{ namn: 'frammande', varde: 1 }] });
      if (s === 'suffr-logg') await m.logglagring.sparaTempo('bib:frammande', { lopning: 333 });
    },
  });
  assert.deepStrictEqual(r, { ok: false, kod: 'skrivning', fel: 'QuotaExceededError', stadat: true });
  assert.deepStrictEqual(await allt(m), {
    ls: [], h3: { pass: [], meta: [{ namn: 'frammande', varde: 1 }] },
    logg: { logg: [], tempo: [{ nyckel: 'bib:frammande', tempo: { lopning: 333 } }] },
  });
});

test('fel i hiitrun3: transaktionen avbryts hel, inget skrivs någonstans', async () => {
  const text = await fil();
  const m = await miljo();
  const halv = { ...m.lagring, db: { transaction: (...a) => {
    const tx = m.lagring.db.transaction(...a);
    const ms = tx.objectStore('meta');
    ms.add({ namn: 'export', varde: 'krock' });   // samma nyckel som filens markör ⇒ add i återställningen fäller allt
    return tx;
  } } };
  const r = await kor(m, text, { lagring: halv });
  assert.equal(r.ok, false);
  assert.equal(r.kod, 'skrivning');
  assert.equal(r.stadat, true);
  assert.deepStrictEqual(await allt(m), { ls: [], h3: { pass: [], meta: [] }, logg: { logg: [], tempo: [] } });
});

test('städningen misslyckas: stadat false och felet rapporteras', async () => {
  const text = await fil();
  const m = await miljo();
  let n = 0;
  const lagring = { ...m.lagring, db: { transaction: (...a) => { if (++n > 1) throw new Error('låst'); return m.lagring.db.transaction(...a); } } };
  const trasig = { ...m.logglagring, db: { transaction() { throw new Error('kvoten slut'); } } };
  const r = await kor(m, text, { lagring, logglagring: trasig });
  assert.deepStrictEqual(r, { ok: false, kod: 'skrivning', fel: 'kvoten slut', stadat: false });
  assert.equal((await m.lagring.dumpa()).pass.length, 2, 'det som inte kunde städas syns i dumpen');
});

test('begarBestandig som kastar ger bestandig null men lyckad återställning', async () => {
  const text = await fil();
  const m = await miljo();
  const r = await kor(m, text, { begarBestandig: async () => { throw new Error('nej'); } });
  assert.equal(r.ok, true);
  assert.equal(r.bestandig, null);
});
