/* js/schema.js: validator för de nyckelord som pass/schema.json använder.
   Felsemantiken följer jsonschema (Python): sokvag = instansens väg, kod = "schema:<nyckelord>". */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validera, STODDA } from '../js/schema.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const koder = fel => fel.map(f => `${f.sokvag}|${f.kod}`).sort();
const kolla = (schema, varde, vantat) => assert.deepStrictEqual(koder(validera(schema, varde)), [...vantat].sort());

test('type: string, number, integer, boolean, object, array', () => {
  kolla({ type: 'string' }, 'a', []);
  kolla({ type: 'string' }, 1, ['|schema:type']);
  kolla({ type: 'number' }, 1.5, []);
  kolla({ type: 'number' }, true, ['|schema:type']);
  kolla({ type: 'integer' }, 3, []);
  kolla({ type: 'integer' }, 3.5, ['|schema:type']);
  kolla({ type: 'integer' }, false, ['|schema:type']);
  kolla({ type: 'boolean' }, false, []);
  kolla({ type: 'boolean' }, 0, ['|schema:type']);
  kolla({ type: 'object' }, [], ['|schema:type']);
  kolla({ type: 'object' }, null, ['|schema:type']);
  kolla({ type: 'array' }, {}, ['|schema:type']);
  kolla({ type: 'array' }, [], []);
});

test('const och enum skiljer true från 1 och jämför djupt', () => {
  kolla({ const: 1 }, 1, []);
  kolla({ const: 1 }, true, ['|schema:const']);
  kolla({ const: 1 }, '1', ['|schema:const']);
  kolla({ enum: ['a', 1, [1, 2]] }, [1, 2], []);
  kolla({ enum: ['a', 1] }, true, ['|schema:enum']);
  kolla({ enum: [1, 2] }, 3, ['|schema:enum']);
});

test('strängar: pattern (sök, unicode) och minLength', () => {
  kolla({ pattern: '^[a-zåäö0-9-]+$' }, 'löpning', []);
  kolla({ pattern: '^[a-zåäö0-9-]+$' }, 'Löpning', ['|schema:pattern']);
  kolla({ pattern: 'b' }, 'abc', []);
  kolla({ minLength: 1 }, '', ['|schema:minLength']);
  kolla({ minLength: 2 }, 'åä', []);
  kolla({ pattern: 'x', minLength: 3 }, 5, []);   // gäller inte tal
  kolla({ pattern: '^a$' }, 'a\n', []);           // som Pythons re: $ matchar före avslutande radbrytning
  kolla({ pattern: '^a$' }, 'a\nb', ['|schema:pattern']);
  kolla({ pattern: '^[$]$' }, '$', []);           // $ i teckenklass är bokstavligt
});

test('tal: minimum och exclusiveMinimum', () => {
  kolla({ minimum: 1 }, 1, []);
  kolla({ minimum: 1 }, 0.5, ['|schema:minimum']);
  kolla({ exclusiveMinimum: 0 }, 0, ['|schema:exclusiveMinimum']);
  kolla({ exclusiveMinimum: 0 }, 0.1, []);
  kolla({ minimum: 1, exclusiveMinimum: 0 }, 'a', []);   // gäller inte strängar
});

test('listor: items, minItems, maxItems, uniqueItems', () => {
  kolla({ items: { type: 'number' } }, [1, 'a', 2, 'b'], ['1|schema:type', '3|schema:type']);
  kolla({ minItems: 2 }, [1], ['|schema:minItems']);
  kolla({ maxItems: 2 }, [1, 2, 3], ['|schema:maxItems']);
  kolla({ uniqueItems: true }, ['a', 'b', 'a'], ['|schema:uniqueItems']);
  kolla({ uniqueItems: true }, [[1], [1]], ['|schema:uniqueItems']);
  kolla({ uniqueItems: true }, [1, true], []);
  kolla({ minItems: 5, items: { type: 'string' } }, {}, []);   // gäller inte objekt
});

test('objekt: required (ett fel per saknad nyckel), properties, additionalProperties, minProperties', () => {
  kolla({ required: ['a', 'b', 'c'] }, { b: 1 }, ['|schema:required', '|schema:required']);
  kolla({ properties: { a: { type: 'string' } } }, { a: 1, b: 2 }, ['a|schema:type']);
  kolla({ properties: { a: {} }, additionalProperties: false }, { a: 1, b: 2, c: 3 }, ['|schema:additionalProperties']);
  kolla({ additionalProperties: { type: 'number' } }, { a: 1, b: 'x' }, ['b|schema:type']);
  kolla({ minProperties: 1 }, {}, ['|schema:minProperties']);
  kolla({ required: ['a'], minProperties: 1 }, [], []);   // gäller inte listor
});

test('oneOf: ett eget fel när ingen eller flera matchar', () => {
  const s = { oneOf: [{ type: 'number' }, { type: 'array', minItems: 2 }] };
  kolla(s, 3, []);
  kolla(s, [1, 2], []);
  kolla(s, [1], ['|schema:oneOf']);
  kolla({ oneOf: [{ type: 'number' }, { minimum: 0 }] }, 5, ['|schema:oneOf']);
});

test('not: ett eget fel', () => {
  kolla({ not: { required: ['a'] } }, { a: 1 }, ['|schema:not']);
  kolla({ not: { required: ['a'] } }, { b: 1 }, []);
});

test('allOf, if/then och $ref skickar vidare felen inifrån', () => {
  kolla({ allOf: [{ required: ['a'] }, { required: ['b'] }] }, {}, ['|schema:required', '|schema:required']);
  const it = { if: { properties: { t: { const: 'e' } } }, then: { required: ['x'] } };
  kolla(it, { t: 'e' }, ['|schema:required']);
  kolla(it, { t: 'f' }, []);
  kolla({ if: { type: 'string' } }, 1, []);
  const r = { $defs: { n: { type: 'number' } }, properties: { a: { items: { $ref: '#/$defs/n' } } } };
  kolla(r, { a: [1, 'x'] }, ['a/1|schema:type']);
});

test('nästlade vägar med index', () => {
  const s = { properties: { pass: { items: { properties: { id: { type: 'string' } } } } } };
  kolla(s, { pass: [{ id: 'a' }, { id: 2 }] }, ['pass/1/id|schema:type']);
});

test('okänt nyckelord i schemat kastar', () => {
  assert.throws(() => validera({ patternProperties: {} }, {}), /Okänt nyckelord i schemat: patternProperties/);
  assert.throws(() => validera({ properties: { a: { else: {} } } }, {}), /else/);
  assert.throws(() => validera({ $ref: '#/$defs/saknas' }, 1), /saknas/);
});

test('alla nyckelord i schema.json stöds', () => {
  const sedda = new Set();
  const ga = x => {
    if (Array.isArray(x)) return x.forEach(ga);
    if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) {
      sedda.add(k);
      if (k === 'properties' || k === '$defs') Object.values(v).forEach(ga);
      else if (typeof v === 'object') ga(v);
    }
  };
  ga(las('schema.json'));
  for (const k of sedda) assert.ok(STODDA.has(k), k);
  assert.doesNotThrow(() => validera(las('schema.json'), {}));
});

test('pass/bibliotek.json är giltig mot pass/schema.json', () => {
  assert.deepStrictEqual(validera(las('schema.json'), las('bibliotek.json')), []);
});
