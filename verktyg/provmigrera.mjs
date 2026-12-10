/* Provmigrering mot en lokal export från appen (Exportera data). Läser bara filen och
   skriver ut resultatet i terminalen; ingenting sparas. Lägg exporten i lokalt/ (ignoreras av git).
   Användning: node verktyg/provmigrera.mjs lokalt/hiitrun-export-ÅÅÅÅ-MM-DD-TTMM.json */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { migrera } from '../js/migrering.js';
import { kontrollera } from '../js/kontroll.js';

/** → {kod: 0 | 1, text}. kod 1 om exporten är trasig eller ett pass inte klarar kontrollen. */
export function provmigrera(exportText, { schema, ovningar }) {
  const ut = [];
  let e;
  try { e = JSON.parse(exportText); } catch { return { kod: 1, text: 'FEL exportfilen är inte giltig JSON' }; }
  if (e?.format !== 'hiitrun-export' || e?.version !== 1) return { kod: 1, text: 'FEL inte en hiitrun-export version 1' };
  if (typeof e.hiitrun2_raw !== 'string') return { kod: 1, text: 'FEL exporten saknar hiitrun2' };
  const hash = createHash('sha256').update(e.hiitrun2_raw, 'utf8').digest('hex');
  const hashOk = hash === e.hiitrun2_sha256;
  ut.push(`hiitrun2: ${e.hiitrun2_raw.length} tecken, sha256 ${hashOk ? 'stämmer' : 'stämmer INTE'} (${hash.slice(0, 12)}…)`);
  const r = migrera(e.hiitrun2_raw, { schema, ovningar });
  let felTotalt = 0;
  for (const p of r.pass) {
    const fel = kontrollera({ schema: 1, pass: [p] }, schema, ovningar, { egna: true });
    felTotalt += fel.length;
    ut.push(`${p.namn} (${p.id}): ${p.segment.length} segment, ${fel.length} fel`);
    for (const s of p.segment) ut.push(`  ${s.typ.padEnd(9)} ${s.namn ?? ''}: ${s.ovningar.map(o => o.namn ?? o.id).join(', ')}`);
    for (const f of fel) ut.push(`  FEL ${f.sokvag} ${f.kod}: ${f.text}`);
  }
  ut.push(`Rapport (${r.rapport.length}):`);
  for (const x of r.rapport) ut.push(`  ${x.kod} · ${x.plats}: ${x.text}`);
  const kod = hashOk && felTotalt === 0 && !r.rapport.some(x => x.kod === 'kontroll') && r.pass.length > 0 ? 0 : 1;
  return { kod, text: ut.join('\n') };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const fil = process.argv[2];
  if (!fil) { console.error('Användning: node verktyg/provmigrera.mjs <exportfil>'); process.exit(2); }
  const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
  const r = provmigrera(readFileSync(fil, 'utf8'), { schema: las('schema.json'), ovningar: las('ovningar.json') });
  console.log(r.text);
  process.exit(r.kod);
}
