"""Kontrollerar pass/bibliotek.json mot schema.json och mot reglerna som schemat inte kan uttrycka.

Körs från repots rot:  python verktyg/kontrollera_bibliotek.py
Kod 0 = inga fel. Kod 1 = fel (listas).
"""
import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator

ROT = Path(__file__).resolve().parent.parent / "pass"


def kontrollera(bibliotek, schema, ovningar):
    fel = [f"schema: {'/'.join(map(str, e.absolute_path))}: {e.message}"
           for e in Draft202012Validator(schema).iter_errors(bibliotek)]
    kanda = {o["id"] for o in ovningar["ovningar"]}
    if len(kanda) != len(ovningar["ovningar"]):
        fel.append("ovningar.json: dubbla id")
    sedda = set()
    for p in bibliotek.get("pass", []):
        pid = p.get("id", "?")
        if pid in sedda:
            fel.append(f"{pid}: id förekommer två gånger")
        sedda.add(pid)
        for si, seg in enumerate(p.get("segment", []), 1):
            varv = seg.get("varv", 1)
            for oi, ov in enumerate(seg.get("ovningar", []), 1):
                plats = f"{pid} segment {si} övning {oi}"
                if ov.get("id") not in kanda:
                    fel.append(f"{plats}: okänd övning '{ov.get('id')}'")
                m = ov.get("mangd")
                if isinstance(m, list) and len(m) != varv:
                    fel.append(f"{plats}: stegen har {len(m)} värden men segmentet har {varv} varv")
                if isinstance(m, dict) and seg.get("typ") != "amrap":
                    fel.append(f"{plats}: öppen stege är bara tillåten i amrap")
                if ov.get("enhet") == "partner" and not p.get("partner"):
                    fel.append(f"{plats}: enhet partner i ett pass utan partner: true")
            if seg.get("typ") == "intervall" and not any(o.get("enhet") == "s" for o in seg["ovningar"]):
                fel.append(f"{pid} segment {si}: intervall utan någon tidsstyrd övning")
    return fel


def main():
    las = lambda n: json.loads((ROT / n).read_text(encoding="utf-8"))
    fel = kontrollera(las("bibliotek.json"), las("schema.json"), las("ovningar.json"))
    antal = len(las("bibliotek.json").get("pass", []))
    for f in fel:
        print("FEL", f)
    print(f"{antal} pass, {len(fel)} fel")
    return 1 if fel else 0


if __name__ == "__main__":
    sys.exit(main())
