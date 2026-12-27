/* S9b (D72): skärmlåset under ett pass. navigator och document injiceras; ingen annan DOM.
   pa() sätter läget "ska vara tänd" och begär låset, av() tar bort läget och släpper låset.
   Webbläsaren släpper låset när sidan döljs (release-händelsen nollställer det); när sidan blir synlig
   begärs det igen så länge läget gäller – även om låset finns kvar men har released === true (om
   händelsen uteblev). Släpps låset medan sidan är synlig görs ett enda försök direkt per synlig period,
   aldrig en loop. En pågående begäran återanvänds (inga dubbla lås), och ett lås som kommer efter av()
   släpps direkt. nar(läge) meddelar vyn: 'tand', 'kan-slackas' (nekat eller saknas) eller 'av'.
   S9h: nekas låset efter av() visas inte raden. Blir sidan synlig medan en begäran pågår och nekas den
   begäran sedan, begärs låset en gång till (sidan kan ha varit dold när den nekades); markeringen gäller
   bara den pågående begäran, så det blir aldrig en loop. */

export function skapaSkarm({ navigator, document, nar = () => {} }) {
  let onskas = false, las = null, begaran = null, direktForsokt = false, synligUnder = false;

  function begar() {
    if (!onskas || document.hidden) return Promise.resolve();
    if (las && !las.released) return Promise.resolve();
    if (begaran) return begaran;
    const wl = navigator?.wakeLock;
    if (!wl || typeof wl.request !== 'function') { nar('kan-slackas'); return Promise.resolve(); }
    begaran = (async () => {
      let igen = false;
      try {
        const l = await wl.request('screen');
        if (!onskas) { try { await l.release(); } catch { /* redan släppt */ } return; }
        las = l;
        l.addEventListener?.('release', () => { if (las === l) { las = null; slapptSynlig(); } });
        nar('tand');
      } catch {
        las = null;
        if (!onskas) return;
        if (synligUnder && !document.hidden) igen = true;
        else nar('kan-slackas');
      } finally {
        begaran = null;
        synligUnder = false;
      }
      if (igen) await begar();
    })();
    return begaran;
  }

  /* Släppt medan sidan är synlig: ett försök direkt, sedan först vid nästa synlig. */
  function slapptSynlig() {
    if (!onskas || document.hidden) return;
    if (direktForsokt) { nar('kan-slackas'); return; }
    direktForsokt = true;
    begar();
  }

  document.addEventListener?.('visibilitychange', () => {
    if (document.hidden) return;
    direktForsokt = false;
    if (begaran) synligUnder = true;
    begar();
  });

  return {
    pa() { onskas = true; direktForsokt = false; return begar(); },
    av() {
      onskas = false;
      const l = las;
      las = null;
      nar('av');
      if (l && !l.released) { try { l.release()?.catch?.(() => {}); } catch { /* redan släppt */ } }
    },
  };
}
