"""Slår ihop en granskad importomgång med pass/bibliotek.json och pass/ovningar.json.

Körs från repots rot:
    python verktyg/importera_omgang.py pass/import/omgang2.json pass/import/omgang2_ovningar.json [--torr]

Stoppar utan att skriva om ett pass-id eller övnings-id redan finns, eller om resultatet
inte klarar kontrollera_bibliotek (schema + regler). --torr = kontrollera men skriv inget.
Filerna skrivs med LF och UTF-8, ordningen behålls (befintligt först, nytt sist).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kontrollera_bibliotek import kontrollera  # noqa: E402

PASS = Path(__file__).resolve().parent.parent / "pass"


def las(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


def skriv(p, data):
    Path(p).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def main(argv):
    torr = "--torr" in argv
    filer = [a for a in argv if a != "--torr"]
    if len(filer) != 2:
        print("Användning: importera_omgang.py <omgang.json> <omgang_ovningar.json> [--torr]")
        return 2
    omg, omg_ov = las(filer[0]), las(filer[1])
    bib, ov, schema = las(PASS / "bibliotek.json"), las(PASS / "ovningar.json"), las(PASS / "schema.json")

    krock = sorted({p["id"] for p in bib["pass"]} & {p["id"] for p in omg["pass"]})
    krock_ov = sorted({o["id"] for o in ov["ovningar"]} & {o["id"] for o in omg_ov["ovningar"]})
    if krock or krock_ov:
        print("STOPP – id finns redan:", krock + krock_ov)
        return 1

    ny_bib = {**bib, "pass": bib["pass"] + omg["pass"]}
    ny_ov = {**ov, "ovningar": ov["ovningar"] + omg_ov["ovningar"]}
    fel = kontrollera(ny_bib, schema, ny_ov)
    for f in fel:
        print("FEL", f)
    print(f"{len(bib['pass'])} + {len(omg['pass'])} = {len(ny_bib['pass'])} pass, "
          f"{len(ov['ovningar'])} + {len(omg_ov['ovningar'])} = {len(ny_ov['ovningar'])} övningar, {len(fel)} fel")
    if fel:
        return 1
    if torr:
        print("Torrkörning – inget skrivet.")
        return 0
    skriv(PASS / "bibliotek.json", ny_bib)
    skriv(PASS / "ovningar.json", ny_ov)
    print("Skrivet: pass/bibliotek.json, pass/ovningar.json")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
