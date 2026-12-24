/* js/bibliotek.js: laddning av pass/*.json med fejkad fetch. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { laddaBibliotek, diagnosText, FILER } from '../js/bibliotek.js';

const riktiga = Object.fromEntries(Object.values(FILER).map(u => [u, JSON.parse(readFileSync(new URL(`../${u}`, import.meta.url), 'utf8'))]));
const svar = data => ({ ok: true, status: 200, json: async () => structuredClone(data) });
const fejk = (filer = riktiga, logg = []) => async u => { logg.push(u); return u in filer ? svar(filer[u]) : { ok: false, status: 404, json: async () => { throw new Error('404'); } }; };

test('hämtar exakt schema, övningar och bibliotek med relativa vägar', async () => {
  const logg = [];
  await laddaBibliotek(fejk(riktiga, logg));
  assert.deepStrictEqual([...logg].sort(), ['pass/bibliotek.json', 'pass/ovningar.json', 'pass/schema.json']);
});

test('de riktiga filerna: 93 pass, 76 övningar, 0 fel', async () => {
  const r = await laddaBibliotek(fejk());
  assert.equal(r.pass.length, 93);
  assert.equal(r.antal, 93);
  assert.equal(r.ovningar.length, 76);
  assert.deepStrictEqual(r.fel, []);
  assert.equal(diagnosText(r), 'Bibliotek: 93 pass · 0 fel');
});

test('ett trasigt pass hoppas över och rapporteras, resten laddas', async () => {
  const bib = structuredClone(riktiga['pass/bibliotek.json']);
  const trasigt = bib.pass[3].id;
  bib.pass[3].segment[0].ovningar[0].id = 'flyga';
  const r = await laddaBibliotek(fejk({ ...riktiga, 'pass/bibliotek.json': bib }));
  assert.equal(r.antal, bib.pass.length);
  assert.equal(r.pass.length, bib.pass.length - 1);
  assert.ok(!r.pass.some(p => p.id === trasigt));
  assert.deepStrictEqual(r.fel.map(f => [f.sokvag, f.kod]), [['pass/3/segment/0/ovningar/0', 'okand-ovning']]);
  assert.equal(diagnosText(r), `Bibliotek: ${bib.pass.length - 1} pass · 1 fel`);
});

test('pass 1 och pass 10 skiljs åt (pass/1 är inte pass/10)', async () => {
  const bib = structuredClone(riktiga['pass/bibliotek.json']);
  bib.pass[10].namn = '';
  const r = await laddaBibliotek(fejk({ ...riktiga, 'pass/bibliotek.json': bib }));
  assert.deepStrictEqual(r.fel.map(f => f.sokvag), ['pass/10/namn']);
  assert.ok(r.pass.some(p => p.id === riktiga['pass/bibliotek.json'].pass[1].id));
  assert.equal(r.pass.length, bib.pass.length - 1);
});

test('fel utan passväg (övningsfilen) stoppar inga pass', async () => {
  const ov = structuredClone(riktiga['pass/ovningar.json']);
  ov.ovningar.push({ id: 'extra', namn: 'Extra', alias: ['löpning'], typ: 'x', redskap: 'Annat' });
  const r = await laddaBibliotek(fejk({ ...riktiga, 'pass/ovningar.json': ov }));
  assert.equal(r.pass.length, riktiga['pass/bibliotek.json'].pass.length);
  assert.deepStrictEqual(r.fel.map(f => f.kod), ['alias-krock']);
});

for (const [namn, hamta] of [
  ['fetch kastar (offline utan cache)', async () => { throw new TypeError('Failed to fetch'); }],
  ['HTTP 404', fejk({})],
  ['HTTP 500 med JSON-kropp', async () => ({ ok: false, status: 500, json: async () => ({}) })],
  ['ogiltig JSON', async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token'); } })],
]) {
  test(`laddningsfel ger fel, inget undantag: ${namn}`, async () => {
    const r = await laddaBibliotek(hamta);
    assert.deepStrictEqual([r.pass, r.ovningar, r.antal], [[], [], 0]);
    assert.equal(r.fel.length, 1);
    assert.equal(r.fel[0].kod, 'laddning');
    assert.equal(diagnosText(r), 'Bibliotek: kunde inte läsas');
  });
}
