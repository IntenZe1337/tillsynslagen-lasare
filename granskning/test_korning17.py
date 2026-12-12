"""Kontrollera tabellernas sidtäckning och underlaget för källanmärkningarna."""
import unittest
from index import ROOT, js_json, load


class TabellerOchMotiv(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tables = js_json((ROOT / "tabeller.js").read_text(encoding="utf-8"), "window.TILLSYN_TABELLER=")
        cls.tables = [t for t in tables["tabeller"] if t.get("rader") and "artikel" in t["rader"][0]]
        cls.bank = next(t for t in cls.tables if t["dokument"] == "prop. 2025/26:253")
        cls.rows = {r["artikel"]: r for r in cls.bank["rader"]}
        cls.index = load()
        cls.data = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")

    def test_sidor_och_rakneverk(self):
        for t in self.tables:
            with self.subTest(dokument=t["dokument"]):
                pages = [int(s) for s in t["sidor"].split("–")]
                seen = set()
                for r in t["rader"]:
                    seen.update(range(r["sida"], r.get("sida_tom", r["sida"]) + 1))
                self.assertEqual(seen, set(range(pages[0], pages[-1] + 1)))
                self.assertEqual(t["antal_rader"], len(t["rader"]))
                self.assertEqual(t["rader_med_tillsynslagen"], sum(bool(r["tillsynslagen"]) for r in t["rader"]))

    def test_aterstallda_sidor(self):
        draft = next(t for t in self.tables if t["dokument"].startswith("promemoria EU:s bankpaket"))
        for t, page, total, linked in [(self.bank, 747, 26, 19), (self.bank, 755, 10, 9), (draft, 369, 20, 19)]:
            group = [r for r in t["rader"] if r["sida"] == page]
            self.assertEqual(len(group), total)
            self.assertEqual(sum(bool(r["tillsynslagen"]) for r in group), linked)
        self.assertIn("1 a och 5 tillsynslagen", self.rows["91.1c"]["svenska_bestammelser"])
        self.assertEqual(self.rows["91.2b"]["sida_tom"], 756)
        self.assertEqual(self.rows["48e.1"]["tillsynslagen"], ["K5bP4", "K5bP5"])
        self.assertEqual(self.rows["91.1d"]["tillsynslagen"], ["K3P11"])

    def test_nya_kopplingar_och_artiklar(self):
        pairs = {(r["artikel"], k) for r in self.bank["rader"] if r["sida"] in (747, 755)
                 for k in r["tillsynslagen"]}
        self.assertEqual(len(pairs), 45)
        actual = {(z["omfang"], z["paragraf"]) for z in self.index["kopplingar"].values()
                  if z["kalltyp"] == "Direktivartikel i tabell" and z["citatoverskrift"] == self.bank["id"]}
        self.assertFalse(pairs - actual)
        for tag, _ in pairs:
            item, = self.rows[tag]["euRows"]
            self.assertEqual(item["id"].split("/")[0], "C27" if tag.startswith("48") else "C26")

    def test_nyckelpersoner(self):
        law = self.index["lydelser"]
        self.assertIn("b) nyckelperson", law["K1aP2/2026:1072"]["lasarens_text"])
        for article in ("91a.1", "91a.2", "91a.4"):
            self.assertIn("1 a kap. 2 § 3 a", self.rows[article]["svenska_bestammelser"])
        self.assertIn("enligt första stycket 1 ska göras senast 30 arbetsdagar", law["K3P11/2026:1072"]["lasarens_text"])

    def test_filialer(self):
        for num in (2, 10, 12):
            self.assertEqual(self.index["lydelser"][f"K5bP{num}/2026:1072"]["fran"], "2027-01-11")
        for key, word in [("345", "privatpersoner"), ("373", "ECBS-centralbanker"), ("378", "motiverad underrättelse")]:
            item, = self.data["directive_previews"][key]["items"]
            self.assertIn(word, " ".join(item["extract"]))
        self.assertIn("Enligt andra stycket ska Finansinspektionen underrätta",
                      self.data["legacy_comments"]["K5bP12"][0]["text"])
        self.assertIn("Finansinspektionen ska underrätta", self.index["lydelser"]["K5bP12/2026:1072"]["lasarens_text"].splitlines()[-1])
