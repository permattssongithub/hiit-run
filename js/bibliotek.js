/* Laddar passbiblioteket (pass/*.json) och kontrollerar det med samma regler som
   verktyg/kontrollera_bibliotek.py. Pass med fel hoppas över; ett laddningsfel blir
   ett fel i resultatet, aldrig ett undantag. */
import { kontrollera } from './kontroll.js';

export const FILER = { schema: 'pass/schema.json', ovningar: 'pass/ovningar.json', bibliotek: 'pass/bibliotek.json' };

async function hamtaJson(hamta, url) {
  const svar = await hamta(url);
  if (!svar.ok) throw new Error(`${url}: HTTP ${svar.status}`);
  return svar.json();
}

/** → {pass, ovningar, fel, antal}. `antal` = antal pass i filen, `pass` = de giltiga. */
export async function laddaBibliotek(hamta = url => fetch(url)) {
  let schema, ovningar, bibliotek;
  try {
    [schema, ovningar, bibliotek] = await Promise.all(
      [FILER.schema, FILER.ovningar, FILER.bibliotek].map(u => hamtaJson(hamta, u)));
  } catch (e) {
    return { pass: [], ovningar: [], fel: [{ sokvag: '', kod: 'laddning', text: String(e?.message ?? e) }], antal: 0 };
  }
  const fel = kontrollera(bibliotek, schema, ovningar);
  const trasiga = new Set();
  for (const f of fel) {
    const m = /^pass\/(\d+)(?:\/|$)/.exec(f.sokvag);
    if (m) trasiga.add(Number(m[1]));
  }
  const alla = Array.isArray(bibliotek?.pass) ? bibliotek.pass : [];
  return {
    pass: alla.filter((p, i) => !trasiga.has(i)),
    ovningar: Array.isArray(ovningar?.ovningar) ? ovningar.ovningar : [],
    fel,
    antal: alla.length,
  };
}

/** Texten för diagnosraden i appen. */
export function diagnosText(r) {
  if (r.fel.some(f => f.kod === 'laddning')) return 'Bibliotek: kunde inte läsas';
  return `Bibliotek: ${r.pass.length} pass · ${r.fel.length} fel`;
}
