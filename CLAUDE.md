# CLAUDE.md – SUFFR (repo hiit-run)

Styr Claude Code i repot `permattssongithub/hiit-run`. Svara på svenska.

## Vad appen är
- Statisk PWA på GitHub Pages: `https://permattssongithub.github.io/hiit-run/`. Ingen server, inget byggsteg. Visningsnamn SUFFR (D15); repo och URL oförändrade.
- Installerad på Pers iPhone som hemskärmsapp. Data i telefonens webblagring.
- **v2 (`23ba3d7`, låst):** två lägen, HIIT&Run (AMRAP-block + löpning) och Stationer (Deadly Dozen). Allt sparas i `localStorage['hiitrun2']`. Blir Klassisk vy (`klassisk.html`) i K5 och finns kvar tills Per godkänt pensionering (K9). `CACHE` i `sw.js` följer den senaste driftsättningen.
- **v3 (detta arbete):** passbibliotek för all funktionell träning. Per är mycket nöjd med v2 – inget befintligt beteende får försämras.

## Beslut (Per)
| | Beslut |
|---|---|
| D1 | Importerade pass i `pass/bibliotek.json` (versioneras här). Egna pass, minne (vikter, löptempo) och logg i telefonen (IndexedDB). Export/import av allt som JSON. |
| D2 | Skärmdumpar blir pass via chatten med Claude; repot får **aldrig** innehålla skärmdumparna. Därefter matar Per in nya pass i appen. |
| D3/D6 | Passmodell = lista av segment (`fortime`, `amrap`, `emom`, `intervall`), schema i `pass/schema.json`. Stegar är inbyggda (`mangd` som lista eller `{start, okning}`). |
| D4 | Bibliotek: sök på **delord** (rodd ⇒ Roddmaskin) i namn, övningsnamn, alias och taggar, utan hänsyn till versaler/diakritik; filter på typ/tagg, redskap, längd, favorit; sortering senast kört. |
| D5 | Arbetssätt nedan. |
| D7 | Nedräkningar varar ⌈dur⌉ sekunder (v2 räknar hela tick); migreringen avrundar AMRAP-tid uppåt. (K4) |
| D8 | En v2-station med work 0 blir `enhet: "max"` med `max_enhet` = stationens enhet; `max_enhet` får även värdet `s`. (K4f) |
| D9 | Förfluten tid räknas ur tidsstämplar; v2-pariteten gäller fasstruktur, inte tick. (K4) |
| D10 | AMRAP: *Klar* stegar en övning, *Klar* på sista övningen ger varv+1 och övningar 0; *+Varv* ger varv+1 och nollställer övningar; öppen AMRAP avslutas med `segmentKlar`. Resultat `{varv, ovningar}`. (K4) |
| D11 | Totaltid = all icke-pausad tid inklusive vila; segmentets resultattid = segmentets tid utan dess `vila_efter_s`; passets timecap mäts mot totaltiden. (K4) |
| D12 | Tid bakåt utför händelsen utan att flytta klockan, ogiltig tid ignoreras; under paus gäller bara fortsätt/avsluta/summa; efter avslut ignoreras allt; summa utan index går till senaste summa-segmentet. (K4) |
| D13 | Sammanfaller pass- och segment-timecap går passets först. (K4) |
| D14 | Alternativbyte ger nytt id + `ursprung`; `namn`/`tempo_s` följer inte med (sparat tempo för nya id:t); otillåtet id eller okänd rad ger `otillatet-alternativ` och inga faser; samma id = inget byte. (K4) |
| D15 | "Visningsnamnet byts till SUFFR; repo och URL oförändrade. Alla pass behandlas lika; HIIT&Run och Deadly Dozen är förslag i biblioteket. Redigerade förslag blir mina pass i telefonen; förslag kan döljas. Körvyn för HIIT&Run och Deadly Dozen ska vara som i v2. Synk till AI-PT: resultat ut och Dagens pass in automatiskt (B), kopplat till Garmin i AI-PT (C). v2 finns kvar som Klassisk vy tills jag godkänt." (2026-12-09) |
| Utseende | Logotyp: "SUFFR" i rubriken (`--disp`, versaler) med en rand under i `--warm`, `--amrap`, `--run`, `--hot`. Ikon: "S" på `--ink` med samma rand. v2:s färger oförändrade. Samma pip som v2. |
| Standardval | Kön herr. |
| Tempo | Löptempo lagras i s/km (0,1 s upplösning internt), visas som min/km med växel för löpband i km/h (km/h = 3600 / s/km, en decimal). Sparas per pass och föreslås nästa gång (K6); i K5 frågas tempo vid start. Erg: s/500 m. |
| Logg | Genomförda pass loggas: datum, total tid, resultat per segment (tid/varv/summa), vikter, löpsplittar. |
| Enheter | Allt i SI: m, s, kg. Pund räknas om vid import och originalet sparas inte. |
| Etapper | K5 skal + körning · K6 logg, tempominne, loggformat v1 · K7 skapa/redigera/dölj, mallar, sök · K8 synk B mot AI-PT · K9 Klassisk vy pensioneras efter Pers ok. |

## Regler (alltid)
1. **Plan mode först.** Varje serie börjar med en mätrapport (läs, mät, föreslå) – ingen kod förrän Per godkänt planen.
2. **Test före kod.** `node --test` mot ren logik i ES-moduler. Varje nytt test får ett **mutationsprov**: visa att testet fäller sitt eget fel (redovisa mutationen och utfallet). Tester körs utan nätverk. Mutanter sparas i `verktyg/mutation/` och körs med `node verktyg/mutation/mutera2.mjs . <mut-fil.json>`.
3. **En commit per logisk enhet.** Varje checkpoint redovisar commit-hash och **testantal**. Inga attributionsrader (ingen `Co-Authored-By`, ingen "Generated with").
4. **Push bara efter Pers uttryckliga ok.** GitHub Pages publicerar direkt vid push – push = driftsättning.
5. **Inga externa beroenden i körtid.** Inga CDN, inga npm-paket i appen. Dev-beroenden bara om Per godkänt dem.
6. **`sw.js`:** höj `CACHE` vid varje ändring som når telefonen, och lägg varje ny fil i `FILES`. Annars ligger den gamla versionen kvar offline.
7. **Telefonens data är originalet.** Migreringen från `hiitrun2` får aldrig radera eller skriva över källan; nyckeln står kvar tills Per bekräftat att v3 fungerar. Migreringen ska vara idempotent (två körningar = samma resultat). Nya vyer skriver aldrig `hiitrun2`.
8. **Repot är publikt.** Inga personuppgifter, inga loggdata, inga skärmdumpar, inga hemligheter. Pers exporter ligger bara i `lokalt/` (gitignorerad).
9. **`pass/bibliotek.json` ändras bara via importomgångar som Per granskat.** Den ska alltid passera `verktyg/kontrollera_bibliotek.py` (kod 0) och motsvarande Node-test.
10. **Verifiering från Pers terminal.** Ange exakta kommandon (ett per kodblock). Windows PowerShell 5.1: `>` skriver UTF-16 – använd `cmd /c "… > fil"` för textfiler.
11. Ändra inte filer utanför repot.
12. **Bibliotekets pass-id (`pass/bibliotek.json`) byts aldrig och återanvänds aldrig.** (F5)

## Struktur (mål)
```
index.html          SUFFR-skal + vyer (K5)
klassisk.html       v2, låst (Klassisk vy, K5)
sw.js               cache-först, CACHE-version
manifest.json, icon-*.png, ikon.svg
js/                 ES-moduler: schema, faser (passmotor), visning, knappar, tempo, app, sok, lagring, migrering, logg
js/v2/              v2:s utbrutna logik (låst)
pass/schema.json    passschema, version 1
pass/ovningar.json  övningar med svenska namn och alias (sökning + normalisering)
pass/bibliotek.json importerade pass
verktyg/            kontrollskript (Python/Node) – importomgångar, mutationsprov
tests/              node --test
lokalt/             Pers exporter, gitignorerad
```

## Passmotorn – semantik
- `fortime`: listan i ordning, `varv` gånger, klockan räknar upp; `timecap_s` avbryter.
- `amrap`: listan om och om igen under `tid_s`; utan `tid_s` = tills Per trycker *Klar*. Resultat = hela varv + övningar in i nästa.
- `emom`: varje övning är en lucka på `intervall_s`; cykeln upprepas `varv` gånger. `enhet: "max"` = resten av luckan.
- `intervall`: övningar i `s` räknar ned, övningar i `m`/`reps`/`kcal` räknar upp och avslutas med *Klar*.
- `mangd` som lista = värde per varv. `{start, okning}` = öppen stege.
- `enhet: "partner"` = pågår tills partnern är klar med sin del (Per trycker *Klar*).
- Löpning och erg visar måltempo om `tempo_s` finns, annars Pers sparade tempo för passet.
