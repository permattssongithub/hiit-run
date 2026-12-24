/* js/kontroll.js mot den gemensamma fallsamlingen tests/fall/*.json.
   Samma fall körs mot Python i verktyg/test_kontrollera.py. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { kontrollera } from '../js/kontroll.js';

const las = u => JSON.parse(readFileSync(u, 'utf8'));
const pass = f => las(new URL(`../pass/${f}`, import.meta.url));
const schema = pass('schema.json'), ovningar = pass('ovningar.json');
const katalog = new URL('./fall/', import.meta.url);
const par = fel => fel.map(f => `${f.sokvag}|${f.kod}`).sort();

const filer = readdirSync(katalog).filter(f => f.endsWith('.json')).sort();

test('fallsamlingen finns', () => assert.ok(filer.length >= 48, `${filer.length} fall`));

for (const f of filer) {
  test(`fall ${f}`, () => {
    const c = las(new URL(f, katalog));
    const fel = kontrollera(c.bibliotek, schema, c.ovningar ?? ovningar, { egna: c.egna === true });
    assert.deepStrictEqual(par(fel), c.vantat.map(([s, k]) => `${s}|${k}`).sort());
  });
}

test('varje fel har sokvag, kod och text', () => {
  const c = las(new URL('26-kombinerat.json', katalog));
  for (const f of kontrollera(c.bibliotek, schema, ovningar)) {
    assert.equal(typeof f.sokvag, 'string');
    assert.match(f.kod, /^[a-z:-]+$/i);
    assert.ok(f.text.length > 0);
  }
});

test('de riktiga filerna: alla pass, 0 fel', () => {
  const b = pass('bibliotek.json');
  assert.ok(b.pass.length >= 29);   // S5: alla pass i filen
  assert.deepStrictEqual(kontrollera(b, schema, ovningar), []);
});
