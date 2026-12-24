"""Kontrollen i Python mot den gemensamma fallsamlingen tests/fall/*.json.
Samma fall körs mot js/kontroll.js i tests/kontroll.test.js.

Körs från repots rot:  .venv\\Scripts\\python -m unittest discover -s verktyg -p "test_*.py"
"""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kontrollera_bibliotek import kontrollera, normalisera  # noqa: E402

ROT = Path(__file__).resolve().parent.parent
las = lambda p: json.loads(Path(p).read_text(encoding="utf-8"))  # noqa: E731
SCHEMA = las(ROT / "pass" / "schema.json")
OVNINGAR = las(ROT / "pass" / "ovningar.json")
FALL = sorted((ROT / "tests" / "fall").glob("*.json"))


def par(fel):
    return sorted(f"{f.sokvag}|{f.kod}" for f in fel)


class Fallsamling(unittest.TestCase):
    def test_fallsamlingen_finns(self):
        self.assertGreaterEqual(len(FALL), 48)

    def test_alla_fall(self):
        for f in FALL:
            with self.subTest(fall=f.name):
                c = las(f)
                fel = kontrollera(c["bibliotek"], SCHEMA, c.get("ovningar", OVNINGAR), egna=c.get("egna") is True)
                self.assertEqual(par(fel), sorted(f"{s}|{k}" for s, k in c["vantat"]))

    def test_fel_har_text_och_skrivs_ut_lasbart(self):
        c = las(ROT / "tests" / "fall" / "26-kombinerat.json")
        for f in kontrollera(c["bibliotek"], SCHEMA, OVNINGAR):
            self.assertTrue(f.text)
            self.assertTrue(str(f).startswith(f"{f.sokvag} {f.kod}: "))

    def test_normalisering(self):
        fall = las(ROT / "tests" / "normalisering.json")["fall"]
        self.assertGreaterEqual(len(fall), 13)
        for in_, ut in fall:
            with self.subTest(text=in_):
                self.assertEqual(normalisera(in_), ut)

    def test_riktiga_filerna(self):
        b = las(ROT / "pass" / "bibliotek.json")
        self.assertEqual(len(b["pass"]), 93)
        self.assertEqual(len(OVNINGAR["ovningar"]), 76)
        self.assertEqual(kontrollera(b, SCHEMA, OVNINGAR), [])


if __name__ == "__main__":
    unittest.main()
