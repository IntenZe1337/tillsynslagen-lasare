"""Regressionstester för rubriknivåer, lagövergripande material och direktivtabeller."""
import json
import re
import unittest

from index import ROOT, js_json, load


class EtappEtt(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = load()
        cls.data = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")
        tables = js_json((ROOT / "tabeller.js").read_text(encoding="utf-8"), "window.TILLSYN_TABELLER=")
        cls.rows = [(t, r) for t in tables["tabeller"] if t.get("datum") and not t.get("forslag")
                    for r in t.get("rader", []) if "artikel" in r and r.get("tillsynslagen")]

    def test_heading_levels(self):
        for n in range(1, 60):
            v = self.index["lydelser"][f"K1aP{n}/2026:1072"]
            expected = ("Godkännande av finansiella holdingföretag och blandade finansiella holdingföretag"
                        if n <= 7 else "Väsentligt innehav" if n <= 20 else None if n <= 37 else
                        "Delning" if n <= 55 else "Utländska företag hemmahörande utanför EES")
            self.assertEqual(v.get("overordnad_rubrik"), expected, n)
            self.assertTrue(v["rubrik"])
            self.assertNotEqual(v["rubrik"], expected)
            if n >= 56:
                self.assertEqual(v["fran"], "2027-01-11")

    def test_law_overview(self):
        link = next(x for x in self.index["kopplingar"].values() if x["kalltyp"] == "Förarbeten på lagnivå")
        self.assertIsNone(link["paragraf"])
        p = self.index["passager"][link["passage"]]
        self.assertEqual((p["talare"], p["sida_fran"], p["sida_tom"]), ("Lagrådet", 3, 4))
        self.assertTrue(p["sammanfattning"])
        self.assertIn("www.lagradet.se/", p["url"])

    def test_all_91_pairs(self):
        # De 90 paren i 6c och tillägget 3.1 i 6d. Flera punkter kan stå på samma rad.
        pairs = json.loads((ROOT / "granskning/tabellpar-6c.json").read_text(encoding="utf-8"))
        self.assertEqual(len(set(map(tuple, pairs))), 91)
        links = {(x["citatoverskrift"].split("#")[0], x["paragraf"], x["omfang"])
                 for x in self.index["kopplingar"].values() if x["kalltyp"] == "Direktivartikel i tabell"}
        for prop, rid, label in pairs:
            self.assertIn(("prop:" + prop, rid, label), links, (prop, rid, label))

    def test_each_table_target(self):
        self.assertGreaterEqual(len(self.rows), 297)
        for t, x in self.rows:
            self.assertTrue(x.get("euRows"), x["artikel"])
            position = 0
            for item in x["euRows"]:
                tag = item["label"]
                pos = x["artikel"].index(tag, position)
                position = pos + len(tag)
                a = self.data["directive_articles"][item["id"]]
                self.assertTrue(a["url"].startswith("https://eur-lex.europa.eu/"))
                article = re.match(r"[0-9]+[a-z]?", tag)[0]
                self.assertEqual(item["id"].split("/")[1], article)
                if tag == article:
                    continue
                marks = item["mark"]
                self.assertTrue(marks and 0 <= marks[0] <= marks[-1] < len(a["lines"]))
                self.assertEqual(marks, list(range(marks[0], marks[-1] + 1)))
                if re.fullmatch(r"\d+[a-z]?\.\d+[a-z]?", tag):
                    self.assertRegex(a["lines"][marks[0]], "^" + tag.split(".")[1] + r"[.)] ")
            self.assertEqual(position, len(x["artikel"]))

    def test_versions_and_wrapped_lines(self):
        targets = {(t["dokument"].split()[1], item["label"]): (x, item)
                   for t, x in self.rows for item in x["euRows"]}
        for tag in ("103", "108.3"):
            x, item = targets["2020/21:36", tag]
            self.assertTrue(item["id"].startswith("Cpre/"))
            self.assertIn("utgick", x["euNote"])
        self.assertEqual(targets["2025/26:253", "47.1"][1]["id"], "C27/47")
        self.assertEqual(targets["2025/26:253", "66.2 första stycket c iv"][1]["mark"], [23])
        self.assertIn("K10P2", targets["2025/26:253", "98.10"][0]["tillsynslagen"])
        self.assertEqual(targets["2025/26:253", "104a.8"][0]["tillsynslagen"], ["K2P1", "K10P2"])
        self.assertEqual(targets["2013/14:228", "106.1"][0]["tillsynslagen"], ["K10P2"])
