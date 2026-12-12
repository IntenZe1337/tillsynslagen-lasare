"""Ö11a. Kontroll av direktivhänvisningar och redaktionella jämförelser."""
import unittest
from index import ROOT, js_json


class Kallanmarkningar(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")
        cls.refs = cls.data["directive_previews"]
        cls.arts = cls.data["directive_articles"]

    def check_extract(self, key, article, indexes):
        part, = self.refs[key]["items"]
        self.assertEqual(part["id"], article)
        lines = self.arts[article]["lines"]
        self.assertEqual(part["extract"], [lines[i] for i in indexes])
        for line in part["extract"]:
            self.assertEqual(" ".join(lines).count(line), 1, (key, line[:30]))

    def test_kapitalbaskrav(self):
        self.check_extract("192", "C20/104a", [3, 4])
        self.assertIn("artikel 101.4", self.refs["192"]["items"][0]["extract"][1])
        self.check_extract("r501", "C20/104a", [1, 3, 4])
        self.check_extract("r499", "C20/104a", [5])
        self.check_extract("rev104ef", "C20/104a", [5, 6])
        for key in ("195", "197"):
            self.check_extract(key, "C20/104a", [6])

    def test_holdingforetag(self):
        self.check_extract("rev21a89", "C20/21a", range(36, 40))
        self.check_extract("r520", "C20/66", [9, 11])
        self.check_extract("rev66ab", "C20/66", [7, 8])
        self.check_extract("rev67ab", "C20/67", [19, 20])
        self.check_extract("r518", "C20/66", [7])
        self.assertIn("samtycke", self.refs["rev21a89"]["items"][0]["extract"][-1])

    def test_aterkallelse_och_atergang(self):
        self.check_extract("r330", "C27/48d", [4, 10])
        self.assertIn("får också återkalla", self.arts["C27/48d"]["lines"][4])
        self.assertIn("artikel 67.1", self.arts["C27/48d"]["lines"][10])
        self.check_extract("r145", "K13/85", [5, 6])

    def test_original_och_jamforelse(self):
        reg = js_json((ROOT / "law-citations-prep.js").read_text(encoding="utf-8"),
                      "window.TILLSYN_PREP_REGULATIONS=")
        original = next(o for o in self.data["legacy_comments"]["K5P3"] if o["sfs"] == "2014:968")
        self.assertIn("artikel 164 i tillsynsförordningen", original["text"])
        self.assertEqual(reg["refs"]["reg51"]["items"], [{"id": "20130628/164"}])
        self.assertIn("oväsentlig", reg["articles"]["20130628/146"]["lines"][2])

    def test_korta_och_langa_utdrag(self):
        self.check_extract("revIFD18", "I21/18", range(12))
        self.assertTrue(self.arts["I21/18"]["lines"][12].startswith("2. "))
        for section, keys in {
            "2020/21:173/13.3": {"revIFD18"},
            "2020/21:36/13.2": {"r518", "r520", "rev21a89"},
            "2020/21:36/11.2.2": {"r499", "rev104ef", "r501"},
        }.items():
            for source, field in (("prep_material", "text"), ("comment_reason_sections", "excerpt")):
                obj = self.data[source][section]
                raw = obj[field].encode("utf-16-le")
                end = 0
                actual = set()
                for a, b, k in obj["eu"]:
                    self.assertLessEqual(end, a)
                    self.assertEqual(raw[a*2:b*2].decode("utf-16-le"), self.refs[str(k)]["citation"])
                    actual.add(k)
                    end = b
                self.assertTrue(keys <= actual)
                if section == "2020/21:36/13.2" and field == "text":
                    self.assertTrue({"rev66ab", "rev67ab"} <= actual)
