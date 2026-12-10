"""Kontrollerar pass/bibliotek.json mot schema.json och mot reglerna som schemat inte kan uttrycka.

Körs från repots rot:  python verktyg/kontrollera_bibliotek.py
Kod 0 = inga fel. Kod 1 = fel (listas som "FEL <sokvag> <kod>: <text>").

Varje fel har sokvag (JSON-väg med "/", index från 0), kod och text. Schemafel har
kod "schema:<nyckelord>". Samma regler och koder finns i js/kontroll.js; facit för
båda är tests/fall/*.json. Reglerna tål trasig struktur (den fångas av schemat).
"""
import json
import re
import sys
import unicodedata
from pathlib import Path
from typing import NamedTuple

from jsonschema import Draft202012Validator

ROT = Path(__file__).resolve().parent.parent / "pass"


class Fel(NamedTuple):
    sokvag: str
    kod: str
    text: str

    def __str__(self):
        return f"{self.sokvag} {self.kod}: {self.text}"


def _lista(x):
    return x if isinstance(x, list) else []


def _objekt(x):
    return x if isinstance(x, dict) else {}


def _heltal(x):
    return isinstance(x, int) and not isinstance(x, bool)


def _tal(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def _text(x):
    return isinstance(x, str) and x.strip() != ""


def normalisera(text):
    """Gemener, diakritik bort, apostrof bort, allt annat än a–z0–9 blir ett mellanslag.
    Samma som normalisera() i js/ovningar.js; facit i tests/normalisering.json."""
    t = unicodedata.normalize("NFD", text.lower())
    t = "".join(c for c in t if not unicodedata.category(c).startswith("M"))
    t = re.sub("['’]", "", t)
    return " ".join(re.sub("[^a-z0-9]+", " ", t).split())


def _kontrollera_ovningar(ovningar, schema, fel):
    """Regler för ovningar.json. Returnerar mängden kända övnings-id."""
    redskap = set(_lista(_objekt(_objekt(_objekt(schema).get("$defs")).get("redskap")).get("enum")))
    kanda, agare = set(), {}
    for i, o in enumerate(_lista(_objekt(ovningar).get("ovningar"))):
        vag = f"ovningar/{i}"
        if not isinstance(o, dict):
            fel.append(Fel(vag, "ovning-falt", "övningen är inte ett objekt"))
            continue
        oid = o.get("id")
        if isinstance(oid, str):
            if oid in kanda:
                fel.append(Fel(vag, "ovningar-dubbelt-id", f"övnings-id '{oid}' förekommer två gånger"))
            kanda.add(oid)
        alias = o.get("alias")
        saknas = [f for f in ("id", "namn", "typ") if not _text(o.get(f))]
        if not (isinstance(alias, list) and all(isinstance(a, str) for a in alias)):
            saknas.append("alias")
        if not isinstance(o.get("redskap"), str):
            saknas.append("redskap")
        if saknas:
            fel.append(Fel(vag, "ovning-falt", f"{oid!r}: saknar eller har fel typ på {', '.join(saknas)}"))
        if isinstance(o.get("redskap"), str) and o["redskap"] not in redskap:
            fel.append(Fel(vag, "ovning-redskap", f"{oid!r}: okänt redskap {o['redskap']!r}"))
        sedda = set()
        for j, a in enumerate(_lista(alias)):
            k = normalisera(a) if isinstance(a, str) else ""
            if k and k in sedda:
                fel.append(Fel(f"{vag}/alias/{j}", "alias-dubbelt", f"{oid!r}: aliaset {a!r} finns redan i samma övning"))
            sedda.add(k)
        nycklar = []
        for t in [oid, o.get("namn"), *_lista(alias)]:
            k = normalisera(t) if isinstance(t, str) else ""
            if k and k not in nycklar:
                nycklar.append(k)
        for k in nycklar:
            if k in agare:
                annan = agare[k]
                fel.append(Fel(vag, "alias-krock", f"{oid!r}: '{k}' används redan av {annan!r}"))
            else:
                agare[k] = oid if isinstance(oid, str) else f"övning {i + 1}"
    return kanda


def kontrollera(bibliotek, schema, ovningar, egna=False):
    """egna=True = egna pass (telefonen), där fran_forslag är tillåtet. Standard = bibliotek.json."""
    fel =[Fel("/".join(map(str, e.absolute_path)), f"schema:{e.validator}", e.message)
           for e in Draft202012Validator(schema).iter_errors(bibliotek)]

    kanda = _kontrollera_ovningar(ovningar, schema, fel)

    sedda = set()
    for pi, p in enumerate(_lista(_objekt(bibliotek).get("pass"))):
        if not isinstance(p, dict):
            continue
        pid = p.get("id")
        if isinstance(pid, str):
            if pid in sedda:
                fel.append(Fel(f"pass/{pi}", "pass-dubbelt-id", f"pass-id '{pid}' förekommer två gånger"))
            sedda.add(pid)
        namn = pid if isinstance(pid, str) else f"pass {pi + 1}"
        if not egna and "fran_forslag" in p:
            fel.append(Fel(f"pass/{pi}/fran_forslag", "fran-forslag-i-bibliotek",
                           f"{namn}: fran_forslag hör till egna pass, inte till biblioteket"))
        for si, seg in enumerate(_lista(p.get("segment"))):
            if not isinstance(seg, dict):
                continue
            varv = seg.get("varv") if _heltal(seg.get("varv")) else 1
            ovs = [o for o in _lista(seg.get("ovningar")) if isinstance(o, dict)]
            for oi, ov in enumerate(_lista(seg.get("ovningar"))):
                if not isinstance(ov, dict):
                    continue
                vag = f"pass/{pi}/segment/{si}/ovningar/{oi}"
                plats = f"{namn} segment {si + 1} övning {oi + 1}"
                oid = ov.get("id")
                if not (isinstance(oid, str) and oid in kanda):
                    fel.append(Fel(vag, "okand-ovning", f"{plats}: okänd övning {oid!r}"))
                m = ov.get("mangd")
                if isinstance(m, list) and len(m) != varv:
                    fel.append(Fel(vag, "stege-langd", f"{plats}: stegen har {len(m)} värden men segmentet har {varv} varv"))
                if isinstance(m, dict) and seg.get("typ") != "amrap":
                    fel.append(Fel(vag, "oppen-stege-ej-amrap", f"{plats}: öppen stege är bara tillåten i amrap"))
                if ov.get("enhet") == "partner" and p.get("partner") is not True:
                    fel.append(Fel(vag, "partner-utan-flagga", f"{plats}: enhet partner i ett pass utan partner: true"))
                if oid == "egen" and not _text(ov.get("namn")):
                    fel.append(Fel(vag, "egen-utan-namn", f"{plats}: egen övning utan namn"))
                if isinstance(m, dict) and _tal(m.get("okning")) and m["okning"] <= 0:
                    fel.append(Fel(vag, "okning-ej-positiv", f"{plats}: öppen stege med okning {m['okning']}"))
                lucka = seg.get("intervall_s")
                if seg.get("typ") == "emom" and _tal(lucka) and ov.get("enhet") == "s":
                    varden = [m] if _tal(m) else [x for x in _lista(m) if _tal(x)]
                    if any(x > lucka for x in varden):
                        fel.append(Fel(vag, "emom-s-over-lucka", f"{plats}: {max(varden)} s är längre än luckan {lucka} s"))
                if ov.get("enhet") == "max" and "max_enhet" not in ov:
                    fel.append(Fel(vag, "max-utan-enhet", f"{plats}: enhet max utan max_enhet"))
                if "enhet" in ov and ov["enhet"] != "max" and "max_enhet" in ov:
                    fel.append(Fel(vag, "max-enhet-utan-max", f"{plats}: max_enhet utan enhet max"))
            if seg.get("typ") == "intervall" and not any(o.get("enhet") == "s" for o in ovs):
                fel.append(Fel(f"pass/{pi}/segment/{si}", "intervall-utan-tid",
                               f"{namn} segment {si + 1}: intervall utan någon tidsstyrd övning"))
    return fel


def main():
    las = lambda n: json.loads((ROT / n).read_text(encoding="utf-8"))  # noqa: E731
    bibliotek = las("bibliotek.json")
    fel = kontrollera(bibliotek, las("schema.json"), las("ovningar.json"))
    for f in fel:
        print("FEL", f)
    print(f"{len(_lista(_objekt(bibliotek).get('pass')))} pass, {len(fel)} fel")
    return 1 if fel else 0


if __name__ == "__main__":
    sys.exit(main())
