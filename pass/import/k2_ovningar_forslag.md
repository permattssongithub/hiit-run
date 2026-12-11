# K2 – förslag till ovningar.json (godkänt med ⚑1–⚑3 enligt Per)

Utgångsläge: `3e3f56a`, 32 övningar och 20 pass. Visningsnamn (Pers beslut): svenska namn där ett vedertaget finns, annars den gängse termen (Burpees, Wall balls, Thrusters). Engelska namn blir alias. Normalisering för uppslag och krockkontroll: gemener, diakritik bort, apostrof bort, allt annat än a–z0–9 blir mellanslag.

Efter K2: **54 övningar** (32 + 22 nya). Inga befintliga id eller namn byts.

Kontrollerat i minnet mot `3e3f56a` med A–E tillämpade: 54 övningar, 0 alias-krockar, 0 dubbla alias, och alla 40 v2-namn ger exakt ett id.

## A. Alias-krockar
| Normaliserat | Krock | Åtgärd |
|---|---|---|
| knaboj | air-squats, back-squat | `knäböj` tas bort från back-squat |
| lunges | lunges, reverse-lunges | `lunges` tas bort från reverse-lunges |
| push press | push-press, db-push-press | `push press` tas bort från db-push-press |
| slade | sled-push, sled-pull | `släde` tas bort från båda (namnen "Släde – push/pull" hittas ändå med delordssökning) |
| marklyft | db-deadlift (alias), marklyft (namn) | `marklyft` tas bort från db-deadlift ⚑1a |
| clean and press | hang-clean-press, clean-press | `clean and press` tas bort från hang-clean-press (⚑2) |

## B. Dubbla alias i samma övning (efter normalisering)
| Övning | Alias | Åtgärd |
|---|---|---|
| sit-ups | `situps` ×2 | den ena tas bort |
| push-ups | `push-ups`, `push ups` | `push ups` tas bort |
| devil-press | `devils press`, `devil's press` | `devil's press` tas bort |

## C. v2:s namn → id (det K3 migrerar mot)
| v2-namn | Källa | id | Åtgärd |
|---|---|---|---|
| Goblet squats | BANK | goblet-squat | ny |
| Weighted lunges | BANK | lunges | alias `weighted lunges` |
| Jump squats | BANK | jumping-squats | alias `jump squats` |
| Sandbag lunges | BANK | sandbag-lunges | finns |
| Box step-ups | BANK | box-step-ups | ny |
| Wall balls | BANK | wall-balls | finns |
| Gorilla rows | BANK | gorilla-rows | ny |
| Bent-over rows | BANK | bent-over-rows | ny |
| Renegade rows | BANK | renegade-rows | ny |
| Kettlebell swings | BANK | kb-swings | finns |
| Deadlifts | BANK | marklyft | ny (⚑1) |
| Upright rows | BANK | upright-rows | ny |
| Push-ups | BANK | push-ups | finns |
| Thrusters | BANK | thrusters | finns |
| Push press | BANK, DD | push-press | entydig efter A |
| Dips | BANK | dips | ny |
| Pike push-ups | BANK | pike-push-ups | ny |
| Burpee box jumps | BANK | burpee-box-jumps | ny |
| Burpees | BANK | burpees | finns |
| Devil's press | BANK | devil-press | finns |
| Man makers | BANK | man-makers | ny |
| Box jumps | BANK | box-jumps | finns |
| Sit-ups | BANK | sit-ups | finns |
| Russian twists | BANK | russian-twists | ny |
| Mountain climbers | BANK | mountain-climbers | ny |
| Plank shoulder taps | BANK | plank-shoulder-taps | ny |
| Hollow rocks | BANK | hollow-rocks | ny |
| V-ups | BANK | v-ups | ny |
| Farmers carry | DD | farmers-carry | finns |
| Marklyft | DD | marklyft | ny (⚑1; redskap Kettlebell sätts per övning i K3) |
| Lunges | DD | lunges | entydig efter A |
| Snatch (alt.) | DD | db-snatch | alias `snatch alt` |
| Burpee broad jump | DD | burpee-broad-jumps | finns |
| Goblet squat | DD | goblet-squat | ny (samma som BANK) |
| Front carry | DD | front-carry | ny |
| Bear crawl | DD | bear-crawl | ny |
| Clean & press | DD | clean-press | ny (⚑2) |
| Overhead carry | DD | overhead-carry | ny |
| Devil press | DD | devil-press | finns |
| (uppvärmning) | warm | uppvarmning | ny |
| (fritext) | – | egen | ny |

⚑1 (Per) Ny övning **marklyft**: namn "Marklyft", standardredskap Skivstång, alias `deadlift` och `deadlifts`. db-deadlift behåller namnet "Marklyft hantlar", och aliaset `deadlift` flyttas till marklyft. Deadlifts (BANK) och Marklyft (DD) mappas till marklyft.
⚑1a Följdändring: db-deadlift hade aliaset `marklyft`, som krockar med den nya övningens namn. Därför tas det bort. db-deadlift behåller `db deadlift` och `dumbbell deadlift`.
⚑2 (Per) Ny övning **clean-press**: namn "Clean & press", standardredskap Viktskiva, alias `clean and press`. Clean & press (DD) mappas dit, och `clean and press` tas bort från hang-clean-press.
⚑3 (Per) hang-clean-press får standardredskapet Hantlar.

## D. Nya övningar (22)
| id | namn | alias | redskap | typ |
|---|---|---|---|---|
| uppvarmning | Uppvärmning | warm up, warmup, uppvärmning | Kroppsvikt | uppvarmning |
| egen | Egen övning | – | Annat | egen |
| goblet-squat | Goblet squat | goblet squats, bägarknäböj | Kettlebell | ben |
| box-step-ups | Step-ups på låda | box step-ups, step ups, uppkliv | Annat | ben |
| gorilla-rows | Gorillarodd | gorilla rows, gorilla row | Kettlebell | drag |
| bent-over-rows | Framåtböjd rodd | bent-over rows, bent over row, bb row | Hantlar | drag |
| renegade-rows | Renegade rows | renegade row, plankrodd | Hantlar | drag |
| upright-rows | Upprätt rodd | upright rows, upright row | Hantlar | drag |
| marklyft | Marklyft | deadlift, deadlifts | Skivstång | drag |
| dips | Dips | dip, triceps dips | Kroppsvikt | tryck |
| pike-push-ups | Pike-armhävningar | pike push-ups, pike pushups | Kroppsvikt | tryck |
| burpee-box-jumps | Burpee box jumps | burpee box jump, burpee lådhopp | Annat | helkropp |
| man-makers | Man makers | man maker | Hantlar | helkropp |
| clean-press | Clean & press | clean and press | Viktskiva | helkropp |
| russian-twists | Ryska vridningar | russian twists, russian twist | Kroppsvikt | core |
| mountain-climbers | Bergsklättrare | mountain climbers, mountain climber | Kroppsvikt | core |
| plank-shoulder-taps | Planka med axelklapp | plank shoulder taps, shoulder taps | Kroppsvikt | core |
| hollow-rocks | Hollow rocks | hollow rock, gungande båt | Kroppsvikt | core |
| v-ups | Fällkniv | v-ups, jackknife | Kroppsvikt | core |
| front-carry | Frontbärning | front carry, front rack carry | Viktskiva | helkropp |
| bear-crawl | Björngång | bear crawl, björnkrypning | Kroppsvikt | helkropp |
| overhead-carry | Bärning över huvudet | overhead carry, overhead walk | Viktskiva | helkropp |

## E. Befintliga övningar (32): standardredskap och nya alias
| Redskap | id |
|---|---|
| Kroppsvikt | lopning, vila, burpees, burpee-broad-jumps, push-ups, hrpu, air-squats, jumping-squats, jumping-lunges, sit-ups, lunges, reverse-lunges |
| Maskin | rodd, skierg, cykel |
| Medicinboll | wall-balls, wall-ball-squats |
| Annat | box-jumps |
| Sandsäck | sandbag-lunges |
| Släde | sled-push, sled-pull |
| Hantlar | db-deadlift, db-push-press, db-snatch, thrusters, hang-clean-jerk, hang-clean-press, devil-press |
| Kettlebell | kb-swings, farmers-carry |
| Skivstång | push-press, back-squat |

Nya alias: lunges `weighted lunges`, jumping-squats `jump squats`, db-snatch `snatch alt`. Inga namnbyten.

## F. max_enhet (nytt fält, krävs när enhet = max)
| Pass | Segment | Övning | max_enhet |
|---|---|---|---|
| ram-session | 1–6 | push-press, back-squat, reverse-lunges, thrusters, hang-clean-press, devil-press | reps |
| survive-55 | 1 | skierg | kcal |
| survive-55 | 2 | cykel | kcal |
| survive-55 | 3 | lopning (löpband, "max kcal") | kcal |
| survive-55 | 4 | wall-balls | reps |
