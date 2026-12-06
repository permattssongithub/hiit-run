# CLAUDE.md – HIIT&Run

Styr Claude Code i repot `permattssongithub/hiit-run`. Svara på svenska.

## Vad appen är
- Statisk PWA på GitHub Pages: `https://permattssongithub.github.io/hiit-run/`. Ingen server, inget byggsteg.
- Installerad på Pers iPhone via Chrome. Data i telefonens webblagring.
- **v2 (i drift, `23ba3d7`):** en fil `index.html` + `sw.js` (`CACHE = 'hiitrun-v3'`). Två lägen: HIIT&Run (AMRAP-block + löpning) och Stationer (Deadly Dozen). Allt sparas i `localStorage['hiitrun2']`.
- **v3 (detta arbete):** passbibliotek för all funktionell träning. Per är mycket nöjd med v2 – inget befintligt beteende får försämras.

## Beslut (Per, 2026-12-06)
| | Beslut |
|---|---|
| D1 | Importerade pass i `pass/bibliotek.json` (versioneras här). Egna pass, minne (vikter, löptempo) och logg i telefonen (IndexedDB). Export/import av allt som JSON. |
| D2 | Skärmdumpar blir pass via chatten med Claude; repot får **aldrig** innehålla skärmdumparna. Därefter matar Per in nya pass i appen. |
| D3/D6 | Passmodell = lista av segment (`fortime`, `amrap`, `emom`, `intervall`), schema i `pass/schema.json`. Stegar är inbyggda (`mangd` som lista eller `{start, okning}`). |
| D4 | Bibliotek: sök på **delord** (rodd ⇒ Roddmaskin) i namn, övningsnamn, alias och taggar, utan hänsyn till versaler/diakritik; filter på typ/tagg, redskap, längd, favorit; sortering senast kört. |
| D5 | Arbetssätt nedan. |
| Tempo | Löptempo (s/km) sparas per pass och föreslås nästa gång. |
| Logg | Genomförda pass loggas: datum, total tid, resultat per segment (tid/varv/summa), vikter, löpsplittar. |
| Enheter | Allt i SI: m, s, kg. Pund räknas om vid import och originalet sparas inte. |

## Regler (alltid)
1. **Plan mode först.** Varje serie börjar med en mätrapport (läs, mät, föreslå) – ingen kod förrän Per godkänt planen.
2. **Test före kod.** `node --test` mot ren logik i ES-moduler. Varje nytt test får ett **mutationsprov**: visa att testet fäller sitt eget fel (redovisa mutationen och utfallet). Tester körs utan nätverk.
3. **En commit per logisk enhet.** Varje checkpoint redovisar commit-hash och **testantal**. Inga attributionsrader (ingen `Co-Authored-By`, ingen "Generated with").
4. **Push bara efter Pers uttryckliga ok.** GitHub Pages publicerar direkt vid push – push = driftsättning.
5. **Inga externa beroenden i körtid.** Inga CDN, inga npm-paket i appen. Dev-beroenden bara om Per godkänt dem.
6. **`sw.js`:** höj `CACHE` vid varje ändring som når telefonen, och lägg varje ny fil i `FILES`. Annars ligger den gamla versionen kvar offline.
7. **Telefonens data är originalet.** Migreringen från `hiitrun2` får aldrig radera eller skriva över källan; nyckeln står kvar tills Per bekräftat att v3 fungerar. Migreringen ska vara idempotent (två körningar = samma resultat).
8. **Repot är publikt.** Inga personuppgifter, inga loggdata, inga skärmdumpar, inga hemligheter.
9. **`pass/bibliotek.json` ändras bara via importomgångar som Per granskat.** Den ska alltid passera `verktyg/kontrollera_bibliotek.py` (kod 0) och motsvarande Node-test.
10. **Verifiering från Pers terminal.** Ange exakta kommandon (ett per kodblock). Windows PowerShell 5.1: `>` skriver UTF-16 – använd `cmd /c "… > fil"` för textfiler.
11. Ändra inte filer utanför repot.

## Struktur (mål)
```
index.html          skal + vyer
sw.js               cache-först, CACHE-version
manifest.json, icon-*.png
js/                 ES-moduler: schema, faser (passmotor), sok, lagring, migrering, logg
pass/schema.json    passschema, version 1
pass/ovningar.json  övningar med svenska namn och alias (sökning + normalisering)
pass/bibliotek.json importerade pass
verktyg/            kontrollskript (Python) – används vid importomgångar
tests/              node --test
```

## Passmotorn – semantik
- `fortime`: listan i ordning, `varv` gånger, klockan räknar upp; `timecap_s` avbryter.
- `amrap`: listan om och om igen under `tid_s`; utan `tid_s` = tills Per trycker *Klar*. Resultat = hela varv + övningar in i nästa.
- `emom`: varje övning är en lucka på `intervall_s`; cykeln upprepas `varv` gånger. `enhet: "max"` = resten av luckan.
- `intervall`: övningar i `s` räknar ned, övningar i `m`/`reps`/`kcal` räknar upp och avslutas med *Klar*.
- `mangd` som lista = värde per varv. `{start, okning}` = öppen stege.
- `enhet: "partner"` = pågår tills partnern är klar med sin del (Per trycker *Klar*).
- Löpning och erg visar måltempo om `tempo_s` finns, annars Pers sparade tempo för passet.
