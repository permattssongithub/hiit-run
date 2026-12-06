/* JSON Schema (2020-12) – den delmängd som pass/schema.json använder. Inga beroenden.
   Felsemantiken följer Pythons jsonschema, så att appen och verktyg/kontrollera_bibliotek.py
   ger samma fel: {sokvag: instansens väg med "/", kod: "schema:<nyckelord>"}.
   oneOf och not ger ett eget fel; allOf, if/then, $ref, properties och items skickar vidare
   felen inifrån. Ett nyckelord som inte gäller värdets typ ignoreras. */

export const STODDA = new Set([
  '$schema', '$id', '$defs', '$ref', 'title', 'description', 'default',
  'type', 'const', 'enum',
  'pattern', 'minLength',
  'minimum', 'exclusiveMinimum',
  'items', 'minItems', 'maxItems', 'uniqueItems',
  'properties', 'required', 'additionalProperties', 'minProperties',
  'allOf', 'oneOf', 'not', 'if', 'then',
]);

const arObjekt = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const arTal = v => typeof v === 'number' && Number.isFinite(v);

function arTyp(v, typ) {
  switch (typ) {
    case 'string': return typeof v === 'string';
    case 'number': return arTal(v);
    case 'integer': return arTal(v) && Number.isInteger(v);
    case 'boolean': return typeof v === 'boolean';
    case 'object': return arObjekt(v);
    case 'array': return Array.isArray(v);
    case 'null': return v === null;
    default: throw new Error(`Okänd typ i schemat: ${typ}`);
  }
}

/* Lika enligt JSON: true ≠ 1, djup jämförelse av listor och objekt. */
export function lika(a, b) {
  if (typeof a !== typeof b) return false;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => lika(x, b[i]));
  if (arObjekt(a)) {
    if (!arObjekt(b)) return false;
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every(k => Object.hasOwn(b, k) && lika(a[k], b[k]));
  }
  return a === b;
}

/* Pythons re: $ (utan MULTILINE) matchar i slutet eller före en avslutande radbrytning. */
const regexCache = new Map();
function regex(monster) {
  if (!regexCache.has(monster)) {
    let ut = '', klass = false;
    for (let i = 0; i < monster.length; i++) {
      const c = monster[i];
      if (c === '\\') { ut += c + (monster[++i] ?? ''); continue; }
      if (klass) { if (c === ']') klass = false; ut += c; continue; }
      if (c === '[') { klass = true; ut += c; continue; }
      ut += c === '$' ? '(?=\\n?$)' : c;
    }
    regexCache.set(monster, new RegExp(ut, 'u'));
  }
  return regexCache.get(monster);
}

function kontrolleraSchema(s) {
  if (Array.isArray(s)) return s.forEach(kontrolleraSchema);
  if (!arObjekt(s)) return;
  for (const [k, v] of Object.entries(s)) {
    if (!STODDA.has(k)) throw new Error(`Okänt nyckelord i schemat: ${k}`);
    if (k === 'properties' || k === '$defs') Object.values(v).forEach(kontrolleraSchema);
    else if (['items', 'additionalProperties', 'not', 'if', 'then', 'allOf', 'oneOf'].includes(k)) kontrolleraSchema(v);
  }
}

function slaUpp(rot, ref) {
  if (!ref.startsWith('#/')) throw new Error(`Bara lokala $ref stöds: ${ref}`);
  let s = rot;
  for (const del of ref.slice(2).split('/')) {
    s = s?.[del.replace(/~1/g, '/').replace(/~0/g, '~')];
    if (s === undefined) throw new Error(`$ref saknas: ${ref}`);
  }
  return s;
}

function ga(s, v, vag, fel, rot) {
  const fela = kod => fel.push({ sokvag: vag.join('/'), kod: `schema:${kod}` });
  for (const [k, x] of Object.entries(s)) {
    switch (k) {
      case '$ref': ga(slaUpp(rot, x), v, vag, fel, rot); break;
      case 'type': if (!(Array.isArray(x) ? x : [x]).some(t => arTyp(v, t))) fela(k); break;
      case 'const': if (!lika(v, x)) fela(k); break;
      case 'enum': if (!x.some(e => lika(v, e))) fela(k); break;
      case 'pattern': if (typeof v === 'string' && !regex(x).test(v)) fela(k); break;
      case 'minLength': if (typeof v === 'string' && [...v].length < x) fela(k); break;
      case 'minimum': if (arTal(v) && v < x) fela(k); break;
      case 'exclusiveMinimum': if (arTal(v) && v <= x) fela(k); break;
      case 'items': if (Array.isArray(v)) v.forEach((e, i) => ga(x, e, [...vag, i], fel, rot)); break;
      case 'minItems': if (Array.isArray(v) && v.length < x) fela(k); break;
      case 'maxItems': if (Array.isArray(v) && v.length > x) fela(k); break;
      case 'uniqueItems':
        if (x && Array.isArray(v) && v.some((e, i) => v.slice(i + 1).some(f => lika(e, f)))) fela(k);
        break;
      case 'properties':
        if (arObjekt(v)) for (const [p, ps] of Object.entries(x)) if (Object.hasOwn(v, p)) ga(ps, v[p], [...vag, p], fel, rot);
        break;
      case 'required': if (arObjekt(v)) for (const p of x) if (!Object.hasOwn(v, p)) fela(k); break;
      case 'additionalProperties':
        if (arObjekt(v)) {
          const extra = Object.keys(v).filter(p => !Object.hasOwn(s.properties ?? {}, p));
          if (x === false) { if (extra.length) fela(k); }
          else if (arObjekt(x)) for (const p of extra) ga(x, v[p], [...vag, p], fel, rot);
        }
        break;
      case 'minProperties': if (arObjekt(v) && Object.keys(v).length < x) fela(k); break;
      case 'allOf': for (const d of x) ga(d, v, vag, fel, rot); break;
      case 'oneOf': if (x.filter(d => giltig(d, v, rot)).length !== 1) fela(k); break;
      case 'not': if (giltig(x, v, rot)) fela(k); break;
      case 'if': if (giltig(x, v, rot) && s.then) ga(s.then, v, vag, fel, rot); break;
      default: break;   // then, $defs och anteckningar
    }
  }
}

function giltig(s, v, rot) {
  const fel = [];
  ga(s, v, [], fel, rot);
  return fel.length === 0;
}

/** Validerar `varde` mot `schema`. Returnerar [{sokvag, kod}], tom lista = giltig. */
export function validera(schema, varde) {
  kontrolleraSchema(schema);
  const fel = [];
  ga(schema, varde, [], fel, schema);
  return fel;
}
