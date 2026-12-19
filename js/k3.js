/* K3: export, status och migrering hiitrun2 → egna pass i IndexedDB.
   Källan läses bara via lasKalla() (i appen: localStorage.getItem('hiitrun2')) och
   skrivs eller raderas aldrig. Exporten fungerar utan IndexedDB och före migreringen. */
import { migrera } from './migrering.js';

/** SHA-256 som hex av strängens UTF-8. null → null. */
export async function sha256(text) {
  if (text === null || text === undefined) return null;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const tva = n => String(n).padStart(2, '0');
const filnamn = t => `hiitrun-export-${t.getFullYear()}-${tva(t.getMonth() + 1)}-${tva(t.getDate())}-${tva(t.getHours())}${tva(t.getMinutes())}.json`;
const forsok = async (f, reserv) => { try { return await f(); } catch { return reserv; } };

const UTAN = Symbol('utan logglagring');

/** Bygger exportfilen. hiitrun2_raw är strängen exakt som den ligger. → {fil: {namn, text}, hash}
    Med logglagring (K6, D20; även null) kommer toppfälten logg och tempo efter indexeddb –
    null om suffr-logg inte gick att öppna eller läsa. Utan nyckeln är formen som före K6. */
export async function byggExport({ lasKalla, lagring, tid = new Date(), logglagring = UTAN }) {
  const raw = lasKalla();
  const hash = await sha256(raw);
  const indexeddb = lagring ? await forsok(() => lagring.dumpa(), null) : null;
  const objekt = { format: 'hiitrun-export', version: 1, skapad: tid.toISOString(), hiitrun2_raw: raw, hiitrun2_sha256: hash, indexeddb };
  if (logglagring !== UTAN) {
    const logg = logglagring ? await forsok(() => logglagring.dumpa(), null) : null;
    objekt.logg = logg?.logg ?? null;
    objekt.tempo = logg?.tempo ?? null;
  }
  return { fil: { namn: filnamn(tid), text: JSON.stringify(objekt, null, 2) }, hash };
}

/** Exporterar via dela(fil) → true när filen sparats. Först då skrivs exportmarkören. */
export async function exportera({ lasKalla, lagring, tid = new Date(), dela, logglagring = UTAN }) {
  const { fil, hash } = await byggExport({ lasKalla, lagring, tid, logglagring });
  const ok = await forsok(() => dela(fil), false) === true;
  if (!ok) return { ok: false, markor: false, hash };
  const markor = lagring
    ? await forsok(() => lagring.skrivAtomiskt({ meta: [{ namn: 'export', varde: { tid: tid.toISOString(), hiitrun2_sha256: hash } }] }).then(() => true), false)
    : false;
  return { ok: true, markor, hash };
}

/* v2 skriver {mode, cfg, blocks, scfg, stations} med JSON.stringify. Samma sträng med det andra läget,
   eller null om strängen inte är v2:s egen (M5: ett flikbyte i v2 ändrar bara mode). */
function medAndraLaget(raw) {
  try {
    const d = JSON.parse(raw);
    const annat = { hiit: 'stations', stations: 'hiit' }[d?.mode];
    return annat && JSON.stringify(d) === raw ? JSON.stringify({ ...d, mode: annat }) : null;
  } catch { return null; }
}

/** Läget för knappar och diagnosrad. */
export async function status({ lasKalla, lagring }) {
  const hash = await sha256(lasKalla());
  const exp = await lagring.hamtaMeta('export');
  const mig = await lagring.hamtaMeta('migrering');
  const harKalla = hash !== null;
  const exportOk = harKalla && exp?.hiitrun2_sha256 === hash;
  const migrerad = harKalla && mig?.hiitrun2_sha256 === hash;
  return {
    hash, harKalla, exportOk, migrerad,
    nyKalla: harKalla && !!mig && !migrerad,
    baraLaget: harKalla && !!mig && !migrerad && await sha256(medAndraLaget(lasKalla())) === mig.hiitrun2_sha256,
    kanMigrera: exportOk && !migrerad,
    antalPass: (await lagring.allaPass()).length,
  };
}

export function statusText(s) {
  const pass = `Egna pass: ${s.antalPass}`;
  if (!s.harKalla) return `${pass} · Ingen v2-data`;
  if (s.migrerad) return `${pass} · Migrerat`;
  if (s.baraLaget) return `${pass} · Migrerat · v2: bara läget bytt`;
  if (s.nyKalla) return `${pass} · v2-data ändrad efter migrering`;
  return `${pass} · Migrering väntar`;
}

/** Migrerar nuvarande hiitrun2. Kräver en export av exakt samma källa. Idempotent: samma
    källa igen gör ingenting. Ett pass som ändrats sedan migreringen skrev det skrivs inte över.
    Allt skrivs i en transaktion. → {status, rapport} */
export async function korMigrering({ lasKalla, lagring, schema, ovningar, tid = new Date(), skickade = new Set() }) {
  const raw = lasKalla();
  if (raw === null || raw === undefined) return { status: 'ingen-kalla', rapport: [] };
  const hash = await sha256(raw);
  const exp = await lagring.hamtaMeta('export');
  if (exp?.hiitrun2_sha256 !== hash) return { status: 'export-saknas', rapport: [] };
  const mig = await lagring.hamtaMeta('migrering');
  if (mig?.hiitrun2_sha256 === hash) return { status: 'redan-migrerad', rapport: mig.rapport ?? [] };

  const r = migrera(raw, { schema, ovningar });
  const rapport = [...r.rapport];
  const tidIso = tid.toISOString();
  const tidigare = mig?.pass_sha256 ?? {};
  const pass_sha256 = {}, poster = [], villkor = {};
  for (const p of r.pass) {
    if (skickade.has(p.id)) {   // K8 (D49): ett låst pass skrivs aldrig, inte heller om det tagits bort lokalt
      rapport.push({ kod: 'skickat', plats: p.namn, text: 'skickat – ej överskrivet' });
      if (tidigare[p.id]) pass_sha256[p.id] = tidigare[p.id];
      continue;
    }
    const nu = await lagring.hamtaPass(p.id);
    if (nu) {
      const nuJson = JSON.stringify(nu.pass);
      if (await sha256(nuJson) !== tidigare[p.id]) {
        rapport.push({ kod: 'redigerat', plats: p.namn, text: 'redigerat – ej överskrivet' });
        if (tidigare[p.id]) pass_sha256[p.id] = tidigare[p.id];
        continue;
      }
      villkor[p.id] = nuJson;
    } else {
      villkor[p.id] = null;
    }
    poster.push({ id: p.id, pass: p, kalla: 'v2', skapad: nu?.skapad ?? tidIso });
    pass_sha256[p.id] = await sha256(JSON.stringify(p));
  }
  const markor = { hiitrun2_sha256: hash, tid: tidIso, pass_id: r.pass.map(p => p.id), pass_sha256, rapport };
  await lagring.skrivAtomiskt({ pass: poster, meta: [{ namn: 'migrering', varde: markor }], villkor });
  return { status: 'migrerad', rapport };
}
