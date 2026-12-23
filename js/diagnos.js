/* Diagnosraden i byggvyn plus K3:s knappar (Exportera data, Migrera v2-data) och K6R:s
   Återställ från fil (bara i SUFFR-skalet; Klassisk vy har ingen sådan knapp).
   Eget skript, skilt från v2: alla fel fångas här och visas på raden, så att v2-vyn aldrig
   påverkas. hiitrun2 läses bara (getItem) och skrivs eller raderas aldrig. */
import { laddaBibliotek, diagnosText } from './bibliotek.js';
import { APPVERSION } from './version.js';

/* Webbläsarens delning: delningsbladet ("Spara i Filer"), annars nedladdning + fråga. */
function webbDela(env) {
  return async fil => {
    const f = new env.File([fil.text], fil.namn, { type: 'application/json' });
    if (env.navigator?.canShare?.({ files: [f] })) {
      try { await env.navigator.share({ files: [f], title: fil.namn }); return true; } catch (e) { if (e?.name === 'AbortError') return false; }
    }
    const url = env.URL.createObjectURL(f);
    const a = env.document.createElement('a');
    a.href = url; a.download = fil.namn;
    env.document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => env.URL.revokeObjectURL(url), 30000);
    return env.confirm(`Sparades ${fil.namn}? Tryck OK först när filen finns i Filer.`);
  };
}

export async function starta(env = globalThis) {
  const rad = env.document?.getElementById('diag');
  if (!rad) return;
  /* K7 a: versionen på egen rad under #diag (bara i SUFFR-skalet), före allt som kan misslyckas. */
  const versionRad = env.document.getElementById('version');
  if (versionRad) versionRad.textContent = `Version ${APPVERSION}`;
  const exportKnapp = env.document.getElementById('k3Export');
  const migreraKnapp = env.document.getElementById('k3Migrera');
  const aterKnapp = env.document.getElementById('k3Aterstall');
  const filFalt = env.document.getElementById('k3Fil');
  const hamta = u => env.fetch(u);
  const lasKalla = () => { try { return env.localStorage.getItem('hiitrun2'); } catch { return null; } };
  const dela = env.dela ?? webbDela(env);

  let bibText;
  try { bibText = diagnosText(await laddaBibliotek(hamta)); } catch { bibText = 'Bibliotek: kunde inte läsas'; }
  let k3 = null, lagring = null, lagringText = '', egnaText = 'Egna pass: kunde inte läsas';
  const visa = () => { rad.textContent = [bibText, egnaText, lagringText].filter(Boolean).join(' · '); };
  const satt = (knapp, aktiv) => { if (knapp) { knapp.disabled = !aktiv; knapp.style.opacity = aktiv ? '' : '.4'; } };
  satt(migreraKnapp, false);

  try {
    k3 = await import('./k3.js');
    const { oppna, begarBestandig } = await import('./lagring.js');
    const b = await begarBestandig(env.navigator);
    lagringText = b === true ? 'Lagring: beständig' : b === false ? 'Lagring: ej beständig' : '';
    try { lagring = await oppna(env.indexedDB); } catch { lagring = null; }
  } catch { k3 = null; }
  /* K6: loggen och tempominnet följer med i exporten (D20). Går suffr-logg inte att öppna
     blir fälten null – exporten fungerar ändå, även i Klassisk vy. */
  let logglagring = null;
  try { logglagring = await (await import('./logglagring.js')).oppna(env.indexedDB); } catch { logglagring = null; }

  const uppdatera = async () => {
    satt(migreraKnapp, false);
    if (k3 && lagring) {
      try {
        const s = await k3.status({ lasKalla, lagring });
        egnaText = k3.statusText(s);
        satt(migreraKnapp, s.kanMigrera);
      } catch { egnaText = 'Egna pass: kunde inte läsas'; }
    }
    visa();
  };
  await uppdatera();
  /* K9 enhet 4: app.js meddelar när passlistan lästs om efter en ändring; fel stör aldrig appen. */
  env.document.addEventListener?.('suffr-passlista', () => { uppdatera().catch(() => {}); });

  if (exportKnapp) exportKnapp.onclick = async () => {
    try {
      if (!k3) throw new Error('exportmodulen kunde inte laddas');
      await k3.exportera({ lasKalla, lagring, dela, logglagring });
    } catch (e) { env.alert?.(`Exporten misslyckades: ${e?.message ?? e}`); }
    await uppdatera();
  };

  /* K6R: återställning till en tom app (D35). Valideras helt och bekräftas innan något skrivs. */
  if (aterKnapp && filFalt) {
    aterKnapp.onclick = () => { filFalt.value = ''; filFalt.click(); };
    filFalt.onchange = async () => {
      const f = filFalt.files?.[0];
      if (!f) return;
      try {
        const at = await import('./aterstall.js');
        const text = await f.text();
        let last;
        try { last = await at.lasAterstallning(text); } catch (e) {
          env.alert?.(at.resultatText({ ok: false, kod: e?.kod ?? 'json', fel: e?.message ?? String(e) }));
          return;
        }
        if (!env.confirm(at.fragaText(last.sammanfattning))) return;
        const { begarBestandig } = await import('./lagring.js');
        const r = await at.aterstall({ text, lasKalla, lagring, logglagring, storage: env.localStorage, begarBestandig: () => begarBestandig(env.navigator) });
        env.alert?.(at.resultatText(r));
      } catch (e) { env.alert?.(`Återställningen misslyckades: ${e?.message ?? e}`); }
      await uppdatera();
    };
  }

  if (migreraKnapp) migreraKnapp.onclick = async () => {
    if (!env.confirm('Migrera v2-data till två egna pass? hiitrun2 lämnas orörd.')) return;
    /* K8 (D49): låsta pass (skickade) skrivs aldrig; utan läsbar logg görs ingen migrering. */
    let skickade;
    try { skickade = logglagring ? (await import('./redigera.js')).skickadePass(await logglagring.allaKorningar()) : null; } catch { skickade = null; }
    if (skickade === null) { env.alert?.('Loggen kunde inte läsas – migreringen görs inte.'); return; }
    try {
      const [schema, ovningar] = await Promise.all(['pass/schema.json', 'pass/ovningar.json'].map(async u => {
        const s = await hamta(u);
        if (!s.ok) throw new Error(`${u}: HTTP ${s.status}`);
        return s.json();
      }));
      const r = await k3.korMigrering({ lasKalla, lagring, schema, ovningar, skickade });
      const notiser = r.rapport.map(x => `• ${x.plats}: ${x.text}`).join('\n');
      env.alert?.(r.status === 'migrerad' ? `Migrerat.${notiser ? `\n\n${notiser}` : ''}` : `Ingen migrering (${r.status}).`);
    } catch (e) { env.alert?.(`Migreringen misslyckades: ${e?.message ?? e}`); }
    await uppdatera();
  };
}

if (globalThis.document) starta().catch(() => {});
