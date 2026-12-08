import json
import tempfile
import unittest
from pathlib import Path
from index import ROOT, chapter, changes, export, js_json, load, stable
from register import parse

class AuditTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = load()
        cls.inputs = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")

    def test_all_provisions_and_versions(self):
        actual = self.index["lydelser"]
        self.assertEqual(set(actual), {f"{r['id']}/{v['sfs']}"
                                        for r in self.inputs["lawrecords"]
                                        for v in r["versions"] + r["superseded"]})
        for row in actual.values():
            if row["change"] in ("superseded", "repeal"):
                self.assertIsNone(row["soklank"])
            else:
                self.assertIn(f"lydelse={row['fran']}", row["soklank"])

    def test_no_dangling_links(self):
        for link in self.index["kopplingar"].values():
            p = self.index["passager"][link["passage"]]
            self.assertIn(p["kalla"], self.index["kallor"])
            if v := link["lydelse"]:
                self.assertEqual(self.index["lydelser"][v]["paragraf"], link["paragraf"])
        for x in self.index["tackning"].values():
            self.assertIn(x["kalla"], self.index["kallor"])
            self.assertEqual(x["granskningsstatus"], "inte_bedomd")

    def test_5_2_directive_and_chapter_reference(self):
        rows = [x for x in self.index["kopplingar"].values() if x["lydelse"] == "K5P2/2014:968"]
        art = [self.index["passager"][x["passage"]] for x in rows if x["kalltyp"] == "EU-hänvisning"]
        self.assertTrue(any(x["avsnitt"] == "101" and "20140320" in x["url"] for x in art))
        self.assertTrue(any(x["ursprung"] == "Hänvisning i kapitelinledningen" for x in self.index["kopplingar"].values() if x["lydelse"] == "K5P2/2021:481"))

    def test_classifies_later_independently_of_display_label(self):
        links = [x for x in self.index["kopplingar"].values() if x["kalltyp"] == "Uttalande om befintlig rätt"]
        self.assertTrue(any(x["lydelse"] == "K6P1/2026:1072" and x["referenstyp"] == "samma_proposition"
                            for x in links))
        self.assertTrue(any(x["lydelse"] == "K6P1/2021:481" and x["referenstyp"] == "senare_proposition"
                            for x in links))

    def test_registry_independent_baseline(self):
        cov = self.index["tackning"]
        self.assertIn("reg:sfs:2015:557", cov)
        self.assertIn("reg:rskr:2013/14:390", cov)
        self.assertTrue(cov["reg:rskr:2013/14:390"]["indexstatus"] == "ingen_paragrafkoppling")
        self.assertIn("2026:1081", cov["reg:prop:2025/26:253"]["sfs"])
        with self.assertRaises(ValueError):
            parse("<html>Trafikfel</html>")

    def test_chapter_subsets_and_export(self):
        pack = chapter(self.index, "5")
        self.assertTrue(pack["kopplingar"])
        self.assertTrue(all(v["kapitel"] == "5" for v in pack["lydelser"].values()))
        self.assertNotIn("K5aP1/2021:481", pack["lydelser"])
        with tempfile.TemporaryDirectory() as out:
            export(self.index, Path(out))
            self.assertEqual(json.loads((Path(out)/"index.json").read_text()), self.index)
            self.assertEqual(json.loads((Path(out)/"kapitel/5.json").read_text()), pack)

    def test_changes_ignore_order_and_track_source_edit(self):
        j = self.index
        self.assertFalse(any(v for d in changes(j, j).values() for v in d.values()))
        ident = next(iter(j["kallor"]))
        new = {**j, "kallor": {**j["kallor"], ident:{**j["kallor"][ident], "url":"https://example.com"}}}
        self.assertEqual(len(changes(j, new)["kallor"]["andrade"]), 1)
        self.assertEqual(stable({"a": 1, "b": 2}), stable({"b": 2, "a": 1}))

if __name__ == "__main__":
    unittest.main()
