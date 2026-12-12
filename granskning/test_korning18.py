"""Lås protokollets urval och de källställen som jämförelserna bygger på."""
import csv
import re
import unittest
from collections import defaultdict
from index import ROOT, js_json, load


class Sakprovning(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = load()
        cls.data = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")
        with (ROOT / "granskning/sakprovning-18.csv").open(encoding="utf-8-sig", newline="") as f:
            cls.rows = list(csv.DictReader(f, delimiter=";"))

    def test_sparbarhet(self):
        scope = {k for k in self.index["lydelser"] if re.match(r"K[258]P", k)}
        passages = self.index["passager"]
        links = defaultdict(set)
        for link in self.index["kopplingar"].values():
            key = link["passage"]
            if link["lydelse"] in scope and not passages[key]["kalla"].startswith(("celex:", "sfs:")):
                links[key].add(link["lydelse"])
        self.assertEqual((len(scope), len(links), len(self.rows)), (52, 173, 191))
        self.assertEqual(set(links), {r["Passage"] for r in self.rows})
        self.assertEqual(scope, set.union(*links.values()))
        for row in self.rows:
            p = passages[row["Passage"]]
            self.assertEqual(row["Källa"], p["kalla"])
            self.assertEqual(row["Original"], p["url"])
            self.assertEqual(set(row["Kopplade lydelser"].split(" | ")), links[p["id"]])
            self.assertIn(row["Bedömning"], ("Hänvisning", "Konstaterad avvikelse", "Tolkningsfråga", "Förtydligande"))
            self.assertTrue(row["Kontrollpunkt"] and row["Jämförelse"] and row["Iakttagelse"])

    def test_ursprungliga_hanvisningar_och_jamforelser(self):
        for given, ref, actual, term in [("K2P1c", "2 a kap. 2 §", "K2aP3", "kapitalbasnivå"),
                                        ("K2P1e", "2 a kap. 1 §", "K2aP2", "får avstå")]:
            src = next(c for c in self.data["legacy_comments"][given] if c["sfs"] == "2021:481")
            self.assertIn(ref, src["text"])
            rec = next(r for r in self.data["lawrecords"] if r["id"] == actual)
            self.assertIn(term, next(v["text"] for v in rec["versions"] if v["sfs"] == "2021:481"))

    def test_kort_och_langt_utdrag(self):
        key = "2020/21:36/11.2.2"
        excerpt = self.data["comment_reason_sections"][key]["excerpt"]
        self.assertTrue(excerpt.endswith("vid behov."))
        self.assertTrue(self.data["prep_material"][key]["text"].startswith(excerpt + " Regeringen konstaterar"))

    def test_direktivjamforelser(self):
        articles = self.data["directive_articles"]
        for key, i, start, term in [("C26/104a", -1, "8.", "dubbelräkning"),
                                    ("C26/104b", 6, "4a.", "får"),
                                    ("C26/101", 2, "3.", "handlarbord")]:
            line = articles[key]["lines"][i]
            self.assertTrue(line.startswith(start))
            self.assertIn(term, line)

    def test_varje_tidsversion(self):
        laws = self.index["lydelser"]
        self.assertIn("1 kap. 7 eller 8 §", laws["K8P2a/2020:1213"]["lasarens_text"])
        self.assertIn("1 a kap. 2 eller 3 §", laws["K8P2a/2026:1072"]["lasarens_text"])
        self.assertEqual(laws["K8P1a/2026:1072"]["fran"], "2027-01-11")
        for sfs in ["2020:1213", "2026:1072"]:
            self.assertIn("i ett kreditinstitut", laws["K8P2c/"+sfs]["lasarens_text"])
