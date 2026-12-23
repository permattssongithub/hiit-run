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
| D4 | Bibliotek: sök på **delord** (rodd ⇒ Roddmaskin) i namn, övningsnamn, alias och taggar, utan hänsyn till versaler/diakritik; filter på typ/tagg, redskap, längd, favorit; sortering senast kört. Filter och sortering ingår inte i K7 (D41). |
| D5 | Arbetssätt nedan. |
| D7 | Nedräkningar varar ⌈dur⌉ sekunder (v2 räknar hela tick); migreringen avrundar AMRAP-tid uppåt. (K4) |
| D8 | En v2-station med work 0 blir `enhet: "max"` med `max_enhet` = stationens enhet; `max_enhet` får även värdet `s`. (K4f) |
| D9 | Förfluten tid räknas ur tidsstämplar; v2-pariteten gäller fasstruktur, inte tick. (K4) |
| D10 | AMRAP: *Klar* stegar en övning, *Klar* på sista övningen ger varv+1 och övningar 0; *+Varv* ger varv+1 och nollställer övningar; öppen AMRAP avslutas med `segmentKlar`. Resultat `{varv, ovningar}`. (K4) |
| D11 | Totaltid = all icke-pausad tid inklusive vila; segmentets resultattid = segmentets tid utan dess `vila_efter_s`; passets timecap mäts mot totaltiden. (K4) |
| D12 | Tid bakåt utför händelsen utan att flytta klockan, ogiltig tid ignoreras; under paus gäller bara fortsätt/avsluta/summa; efter avslut ignoreras allt; summa utan index går till senaste summa-segmentet. (K4) |
| D13 | Sammanfaller pass- och segment-timecap går passets först. (K4) |
| D14 | Alternativbyte ger nytt id + `ursprung`; `namn`/`tempo_s` följer inte med (sparat tempo för nya id:t); otillåtet id eller okänd rad ger `otillatet-alternativ` och inga faser; samma id = inget byte. (K4) |
| D15 | "Visningsnamnet byts till SUFFR; repo och URL oförändrade. Alla pass behandlas lika; HIIT&Run och Deadly Dozen är förslag i biblioteket. Redigerade förslag blir mina pass i telefonen; förslag kan döljas. Körvyn för HIIT&Run och Deadly Dozen ska vara som i v2. Synk till extern tjänst: resultat ut och Dagens pass in automatiskt (B), kopplat till Garmin i extern tjänst (C). v2 finns kvar som Klassisk vy tills jag godkänt." (2026-12-09) |
| D16 | Felstart: aktiv tid < 60 s (exkl. paus) ⇒ ingen loggpost, inget kuvert; ≥ 60 s loggas oavsett avslut. (K6, 2026-12-11) |
| D17 | Appversion: APPVERSION = CACHE via js/version.js, låst med test. (K6) |
| D18 | prompt_K0.md flyttas till lokalt\; pass/import/k2_ovningar_forslag.md committas efter R7-sökning. (K6) |
| D19 | Separat DB "suffr-logg" v1 med lagren logg {keyPath korning_id} och tempo; hiitrun3 och tests/lagring.test.js rörs inte. (K6) |
| D20 | Exporten tar med logg och tempo redan i K6 som nya toppfält; test att befintlig import tål/ignorerar dem. (K6) |
| D21 | tempo_s_per_km uppmätt ur löpsplittar enligt förslaget. (K6) |
| D22 | Segment-cap på sista segmentet ger avslut "klar"; "cap" bara för passets timecap. (K6) |
| D23 | Okända fält = segment (typ, resultat, tid_s/varv/summa, cap) + pass {kalla, id, namn}. Inte löpsplittar och vikter (K8). (K6) |
| D24 | 408/429/5xx/nätfel ⇒ "igen" (backoff, samma sträng). Övriga 4xx (t.ex. 400/404) ⇒ "stopp" som 401: strängen behålls, ingen omsändning förrän adress eller token ändrats. (K6) |
| D25 | Tempot sparas vid start, per pass; valet min/km–km/h sparas globalt i suffr-logg. (K6) |
| D26 | Regel 13 (g1) gäller från K6: total_tid_s + paus_s > (slut − start) i verkliga sekunder (bråkdelar räknas, lika godtas) ⇒ "g1". (K6) |
| D27 | slut() ska vara idempotent: andra anropet bygger inget nytt kuvert, inget nytt korning_id och ingen ny loggpost. (K6) |
| D28 | Appen kör kontroll-resultat på det byggda kuvertet innan loggposten sparas. Fäller den ⇒ loggposten sparas med sandning {lage: "ogiltig", fel: <kod>} och skickas aldrig. (K6) |
| D29 | Syntetiska adresser i tester bara under .invalid (t.ex. https://exempel.invalid/), token som ogenomskinlig syntetisk sträng. (K6) |
| D30 | G2-commiten är en release: CACHE och APPVERSION hiitrun-v11, version.js och alla nya moduler som appen importerar i FILES (sandning.js bara om den importeras). (K6) |
| D31 | franMinKm godtar "m:ss", "m,ss", "m.ss" och 3–4 siffror där de två sista är sekunder ("500" → 5:00, "518" → 5:18, "1005" → 10:05); 1–2 siffror ger null (som tidigare). Sekunder 00–59 med två siffror, annars null ("5,6" → null). Blanksteg runt texten ignoreras. Ergtolkningen ändras inte. (K6, 2026-12-12) |
| D32 | Vid enhetsbyte: går texten att läsa räknas den om; annars töms fältet. dataset.fore följer alltid select-värdet efter bytet. Platshållaren följer enheten: "5:18" för min/km, "11,3" för km/h (även vid förifyllning, fyllTempo). (K6) |
| D33 | Godkänt i efterhand: omräkningen vid enhetsbyte (utöver planen i commit 12). (K6) |
| D34 | Återställning byggs som eget steg (K6R) före ikonbytet. Ingen hemskärmsikon tas bort förrän en återställd app är bevisad identisk. (K6R, 2026-12-12) |
| D35 | Återställning bara till en TOM app: ingen localStorage['hiitrun2'], inga poster i hiitrun3 (pass, meta) och inga i suffr-logg (logg, tempo). Annars vägrar den med ett meddelande och skriver ingenting. Ingen sammanslagning. (K6R) |
| D36 | Undantag från regel 7 för återställning: bara js/aterstall.js får skriva localStorage['hiitrun2'], ett enda setItem med hiitrun2_raw exakt, bara i en tom app (D35) och sist; removeItem används aldrig. tests/v2-skal.test.js:103 undantar bara den filen. Exporter utan logg/tempo eller med indexeddb, logg eller tempo null vägras. (K6R) |
| D37 | Förslag tas bort ur listan i telefonen via en id-lista i meta (`borttagna_forslag`); passet finns kvar i biblioteket. Egna pass raderas på riktigt. Ingen 'dold'-status för pass. Ersätter 'förslag kan döljas' i D15 och 'dölj' i etappen K7. (K7, 2026-12-15) |
| D38 | Editorn: passets namn, taggar och tidstak; segmentets typ, tid, varv, intervall, vila efter och resultat; övning (vald via sökning), mängd (tal eller lista per varv), enhet och kg. Segment och övningar kan läggas till, tas bort och flyttas. Alternativ, öppna stegar {start, okning} och partner följer med orörda men skapas inte i editorn. kg per kön: editorn visar och ändrar kg för valt kön (standard herr); den andra nyckeln står orörd. (K7, 2026-12-15) |
| D39 | Egna pass raderas på riktigt, även passets tempominne; loggposterna står kvar. Är passet en kopia av ett förslag frågar appen "Ta även bort förslaget ur listan?". (K7, 2026-12-15) |
| D40 | Under Mer: knappen "Visa borttagna förslag igen (n)" tömmer listan borttagna_forslag efter bekräftelse. (K7, 2026-12-15) |
| D41 | Sökningen i K7 träffar delord i namn, övningsnamn, alias och taggar (D4). D4:s filter och sortering ingår inte i K7. (K7, 2026-12-15) |
| D42 | Mallar = förslagen: Redigera på ett förslag ger ett eget pass; ingen separat mallfunktion. (K7, 2026-12-15) |
| D43 | Versionslåsen går mot CACHE i stället för literaler: låsta tester kräver formatet hiitrun-vNN och APPVERSION = CACHE; en release ändrar bara CACHE och APPVERSION. verktyg/release.mjs kör git fetch origin, redovisar origin/main-hash och ger kod 1 om CACHE är densamma som där; körs vid varje release. (K7, 2026-12-15) |
| D44 | Inför K8: skickade pass ska låsas för redigering (beslut 2026-12-09). I K7 byggs inget lås, men editorn frågar kanRedigera(pass), som i K7 alltid ger true. (K7, 2026-12-15) |
| D45 | Synkens konfiguration ligger i en egen IndexedDB-databas `suffr-synk` v1, lagret `konfig`, en post `{adress, testadress, token, konfigId}` (testadress enligt D52); den exporteras inte och räknas inte i D35:s tomhetskontroll. Adressen anges hel (https). `konfigNr` ersätts av `konfigId`: en slumpad UUID som byts vid varje ändring av adress eller token och vid Ta bort (posten ligger kvar med adress och token null). sandning.js jämför likhet som förut. (K8, 2026-12-18) |
| D46 | 401 stoppar hela kön, inte bara posten. Övriga 4xx som ger stopp enligt D24 stoppar också hela kön. Kön är stoppad så länge någon post har stopp med nuvarande konfigId; ändrad adress eller token startar den igen. (K8, 2026-12-18) |
| D47 | Kön körs efter avslut, vid appstart, vid online, när appen blir synlig, när backoff löper ut medan appen är öppen och vid Skicka nu. Äldst först, en post i taget; ej förfallna hoppas över; första igen eller stopp avslutar körningen. En körning i taget: anrop under pågående körning ger exakt en körning till. fetch med redirect: 'error'. Ingen konfiguration ⇒ ingen körning. Strängen skickas byte-identisk (D27). (K8, 2026-12-18) |
| D48 | F6: adress och token syns aldrig i exporten, diagnos- eller versionsraden, loggposten, kuvertet, konsolen (inget console i de nya modulerna) eller felrutor (bara fasta texter). Token visas maskerad, fältet är type=password och töms efter sparandet. Adresserna visas inte efter sparandet: alla tre fälten töms och statusraden visar bara "Konfigurerad · token ••••••••" eller "Inte konfigurerad" – skäl: skärmdumpar av Mer delas (2026-12-19). Token får aldrig förekomma i URL eller query. (K8, 2026-12-18) |
| D49 | Ändrat 2026-12-19 (Pers val (a)): låset gäller strukturen, inte belastningen. Ett eget pass är låst när någon loggpost för passet (pass.kalla mina, samma id) har lage klar, eller slutgiltig med http 409 (inte 413/422). På ett låst pass får man i editorn ändra mängd, kg, not, tempo_s och segmentens varv på befintliga övningar och segment samt passets taggar; man får INTE ändra namn, tidstak, segmentens antal/ordning/typ, tid, intervall, vila efter, resultat, övningarnas antal/ordning/id eller enhet. Strukturändring ger "Redigera som kopia" (nytt id, fran_forslag följer med om originalet har det; originalet orört). Ta bort tillåts som i D39. korMigrering hoppar över låsta pass med rapporten "skickat – ej överskrivet". kanRedigera delas i två frågor: kanAndraStruktur(pass, skickade) och kanAndraBelastning (alltid true); utan andra argument ger båda true så att K7-testerna står. Skäl: vikter och mängd justeras varje vecka (vårplanen); en ökad vikt gör inte passet till ett annat pass, så historiken hos den externa tjänsten behåller sin innebörd. Varv flyttat till det tillåtna 2026-12-19: planens progression ändrar antal set/intervaller (6 → 7 × 1 km, testveckans 3 × 3); antal set är volym, inte ett annat pass. Taggar öppna och tidstak låst 2026-12-19: taggarna finns inte i kuvertet (bara lokal sökning och ordning); tidstaket påverkar körningen och resultatets innebörd. Går loggen inte att läsa är strukturen låst på alla egna pass och migreringen vägras med fast text; kopian heter "Namn (kopia)". K8 commit 4 byggd efter godkänd plan 2026-12-19. (K8, 2026-12-19) |
| D50 | Första gången synken konfigureras frågar appen en gång "Skicka även n äldre pass?" om väntande poster med slut före aktiveringen. Nej ⇒ lage "ej" (Skickas inte) i posten, följer med exporten och skickas aldrig; Ja ⇒ de väntar. Att återställningen godtar lage "ej" mäts i commit 3. (K8, 2026-12-18) |
| D51 | Vikter och löpsplittar skickas inte i K8; kuvertet ändras inte. (K8, 2026-12-18) |
| D52 | Skicka nu (n) byggs: igen räknas som förfallen, stopp inte så länge konfigurationen är oförändrad. Testa anslutning (låst 2026-12-18 efter svar från tjänstens ägare): GET mot en egen adress för testet, inmatad hel i telefonen (https-URL) och lagrad i suffr-synk bredvid adressen för resultat; appen bygger ingen sökväg, inga sökvägar eller tjänstnamn i repot (R7). Byte av någon av adresserna eller token byter konfigId. Anropet: method GET, Authorization Bearer, redirect: 'error', cache: 'no-store', ingen kropp; testet ändrar aldrig någon post eller kön. Fasta texter, ingen HTTP-status visas: 204 "Ansluten – token godtagen", 401 "Token avvisad", 403 "Adressen eller appens ursprung avvisas", 405 "Fel adress för test", nätfel (inklusive CORS-avvisning och omdirigering) "Nås inte – är WG eller hemmets wifi på?", allt annat "Oväntat svar från tjänsten". Tester med falsk fetch för varje rad och att varken adress eller token finns i texterna (F6); mutanter i mut-K8e. POST-kön oförändrad: 403 är en stopp-4xx och stoppar hela kön (D46). (K8, 2026-12-18) |
| D53 | Loggvyn visar löptempo i min/km bara inom 120–1200 s/km; utanför visas "Tempo: –". Kuvertet ändras inte. (K8, 2026-12-18) |
| D54 | Sändningsläge och tempo läggs i loggHtml; de två låsta asserterna (loggvy.test.js och F3-testet) ändras öppet och gammal och ny assert redovisas i checkpointen. Ingen loggHtmlK8. K8:s release (K8-commit 7) blir hiitrun-v16, eftersom etapp V släpper hiitrun-v15 (D55). Före releasen körs hela mutationsprovet i en ny worktree från Pers terminal. Provpasset P får P9: antal mottagna poster hos tjänsten = antal Skickat, inga poster från 2026-12-12. (K8, 2026-12-18) |
| D55 | Etapp V (vårplan 2027) går före K8 commit 2: V1 12 nya övningar i ovningar.json via importomgång 3 (importera_omgang.py, kontrollera_bibliotek.py, tests/fall, JS-kontrollen); V2 7 förslag i bibliotek.json med taggen "vår2027"; V3 loggvyn visar kg per övning ur postens vikter i den utfällda posten; V4 release hiitrun-v15 enligt D43. Före V4 kör Per hela mutationsprovet i en ny worktree. Mutationsfilerna heter mut-V*.json och torr.mjs tar med dem. K8 commit 6 (loggvyn) bygger på V3:s slutläge. (V, 2026-12-19) |
| D56 | V2: styrkeblock = segment typ intervall, varv = antal set, rader: övningen (reps eller s, Klar) + vila (s); vila styrka 150 s, pull-ups 120 s, bål och grepp 90 s, handstående 60 s, wall walks 90 s. "Vår27 C från v3": EMOM ersatt av fortime varv 2 (rodd 500 m + farmers carry 100 m). "2 rep kvar" i not på de sju styrkeraderna (pull-ups, bänkpress, hantelrodd en arm, box pistols, pistols med stöd, bulgarska utfall, rumänsk marklyft); lådhöjd och zon också i not. kg som tal (som de 14 befintliga raderna), med antal 2 för två redskap. Bara taggen "vår2027". tempo_s följer övningens typ: löpning 245 = 245 s/km (4:05 min/km); rodd 2:05/500 m bara i not. Dead hang max = enhet max med max_enhet s, räknar upp tills Klar. Värden enligt vecka 52. (V, 2026-12-19) |
| D57 | Låsta antal i tester ändras öppet enligt D54 när V1/V2 lägger till övningar och pass (54 → 66 övningar, 22 → 29 pass, JS och py); gammal och ny rad redovisas i checkpointen. (V, 2026-12-19) |
| D58 | Inget test får läsa repots arbetsfiler på ett sätt som en godtycklig mutant kan fälla (torrkörning, hashning eller "allt helt"-kontroller mot repot). Sådana kontroller körs mot en tillfällig kopia eller som separat steg, aldrig inne i node --test. Undantag: låsta sha256-tester för en enskild fil (t.ex. klassisk.html) fäller bara mutanter i just den filen. I varje checkpoint med mutationsprov redovisas antalet mutanter vars fällande tester bara är meta-tester (torr*, urval); det ska vara 0 utom mutanterna som riktar sig mot just mönstret. (K8 fynd, 2026-12-19) |
| D59 | Loggvyn (K8 commit 6): sändningsläget visas med fasta texter – vantar (även utan sandning) "Inte skickat ännu", igen "Skickas igen senare", stopp "Stoppad – se Synk under Mer", klar "Skickat", slutgiltig med http 409 "Annan version finns hos tjänsten" (409 = annat innehåll med samma korning_id enligt tjänstens svar; "Skickat" skulle göra P9 fel), övriga slutgiltig (413/422) "Avvisat av tjänsten", ogiltig "Ogiltig – skickas inte", ej "Skickas inte" (D50); okänt läge visas inte. M2: läget visas även när synken inte är konfigurerad. M3: läget står sist på huvudraden (efter tid och markering); tempot står i den utfällda posten som "Tempo: m:ss min/km", efter segmentraderna och före Vikter; en post med bara tempo går att fälla ut. M4: tempo null (inget löppass) ger ingen rad; utanför 120–1200 s/km "Tempo: –" (D53). Låset enligt D49 är oförändrat. Inga HTTP-statusar, adresser eller token i texterna (D48). (K8, 2026-12-21) |
| D60 | Klassisk vy får försvinna. Den ligger kvar tills "Slumpa alla" är byggd i SUFFR och godkänd av mig i telefonen. Pensioneringen blir en egen release (hiitrun-v18): klassisk.html vidarebefordrar till ./, länken i Mer och knappen Migrera v2-data tas bort, hiitrun2 lämnas orörd, exportformatet förblir v1, js/v2/* behålls. (K9, 2026-12-23) |
| D61 | "Slumpa alla" behålls och byggs i SUFFR. Ett slumpat pass körs utan att sparas i Mina pass. Resultatet loggas och skickas som vanligt. Godkänd plan 2026-12-23: knappen "Slumpa alla" står i detaljvyn efter tempo- och könsfälten, före "Fäst som dagens pass", och syns bara för HIIT&Run (forslagsId hiit-run, minst ett amrap-segment, även v2-hiit-run utan fran_forslag); bara övningarna i amrap-blocken slumpas med v2:s randomBlock, namnet blir "HIIT&Run (slumpad)", nytt id, fran_forslag hiit-run; nytt tryck slumpar om från ursprungspasset och behåller tempofälten (även osparad text), enhetsvalet och tempominnet; informationsraden säger "Slumpat pass – sparas inte i Mina pass" och Fäst, Redigera, Redigera som kopia, Ta bort och Ta bort förslaget döljs; Tillbaka och avslut sätter valt = null; inget skrivs i hiitrun3 (varken pass, senast eller fast); tempot förifylls från och sparas på ursprungspassets nyckel; kuvert och loggpost har pass {kalla: "mina", id: det nya id:t, namn: "HIIT&Run (slumpad)"}, aldrig ursprungets id (D49). Loggposten för ett slumpat pass får det lokala fältet slumpade: [{namn: "Block 1", ovningar: [{id, namn, mangd}]}] – aldrig i kuvertsträngen (D27, D51), följer med exporten och återställningen och står kvar efter satSandning; loggvyn visar en rad per block i den utfällda posten, t.ex. "Block 1: 10 × Goblet squats · 12 × Gorilla rows", direkt efter segmentraderna och före Tempo och Vikter (D59). (K9, 2026-12-23) |
| D62 | När ett tempofält i min/km lämnas (change) skrivs läsbar text om till m:ss med tillMinKm (501 → 5:01, 1005 → 10:05, 5,01 → 5:01); oläsbar text och km/h orörda; ingen omskrivning vid input. Samma omskrivning vid Slumpa alla och Starta (före tolkningen), om fältet inte har lämnats. Minnet (data-minne*) får aldrig ge ett annat värde än texten: är texten samma som minnets gäller det exakta värdet (D25, D32), annars blir minnet {ny text, tolkat värde}. Varje fält följer sin egen enhet. (K9 8, 2026-12-23) |
| D63 | En enda skrollning per vy, utom körvyn: #skal, #detalj, #redigera och #done får höjden calc(100dvh − safe-area top − bottom), så att dokumentet inte skrollar utöver vyns egen skrollning (body har safe-area-padding och .screen 100dvh). #run och v2:s regler är oförändrade (D15), klassisk.html orörd. node --test låser bara CSS-texten; beteendet provas i telefonen. (K9 7, 2026-12-23) |
| Utseende | Logotyp: "SUFFR" i rubriken (`--disp`, versaler) med en rand under i `--warm`, `--amrap`, `--run`, `--hot`. Ikon: "S" på `--ink` med samma rand. v2:s färger oförändrade. Samma pip som v2. |
| Standardval | Kön herr. |
| Tempo | Löptempo lagras i s/km (0,1 s upplösning internt), visas som min/km med växel för löpband i km/h (km/h = 3600 / s/km, en decimal). Sparas per pass och föreslås nästa gång (K6); i K5 frågas tempo vid start. Erg: s/500 m. |
| Logg | Genomförda pass loggas: datum, total tid, resultat per segment (tid/varv/summa), vikter, löpsplittar. |
| Enheter | Allt i SI: m, s, kg. Pund räknas om vid import och originalet sparas inte. |
| Etapper | K5 skal + körning · K6 logg, tempominne, loggformat v1 · K7 skapa/redigera/ta bort, sök · V vårplan 2027 (före K8 commit 2) · K8 synk B mot extern tjänst · K9 del 1 "Slumpa alla" i SUFFR och diagnosraden (D61) · K9 del 2 Klassisk vy pensioneras som egen release hiitrun-v18 efter Pers ok i telefonen (D60). |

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
