"""Riktade kontroller av direktivhänvisningar i 1 a och 5 a kap."""
import unittest
from index import ROOT, js_json


class Direktivkontroll(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")
        cls.refs = cls.data["directive_previews"]
        cls.arts = cls.data["directive_articles"]

    def kontrollera(self, key, article, indexes):
        part, = self.refs[key]["items"]
        self.assertEqual(part["id"], article)
        lines = self.arts[article]["lines"]
        self.assertEqual(part["extract"], [lines[i] for i in indexes])
        body = " ".join(lines)
        if body.count(" ".join(part["extract"])) != 1:
            for line in part["extract"]:
                self.assertEqual(body.count(line), 1)

    def test_tidsfrister_och_overforingar(self):
        self.kontrollera("compare27a11", "C26/27a", [11, 12, 13])
        self.assertIn("förvärvade enheten", self.arts["C26/27a"]["lines"][12])
        for key, idx in {"89": [0, 2], "r268": [4], "r269": [3], "r270": range(5, 10)}.items():
            self.kontrollera(key, "C26/27f", idx)
        self.kontrollera("r273", "C26/66", [0, 9])

    def test_fusion_delning_och_lamplighet(self):
        for key in ("103", "124", "137"):
            self.kontrollera(key, "C26/27j", range(6))
        for i in range(3):
            self.kontrollera(f"r{209+i}", "C26/91", [33+i])
        for i in range(2):
            self.kontrollera(f"r{226+i}", "C26/91a", [21+i])

    def test_sidbrytningar_och_led(self):
        for field, attr in (("prep_material", "text"), ("comment_reason_sections", "excerpt")):
            for sec, keys in (("7.3", ["r273"]), ("8.3", ["rev21c2a", "r302", "rev21c2c"])):
                source = self.data[field]["2025/26:253/" + sec]
                raw = source[attr].encode("utf-16-le")
                spans = [(a, b, k) for a, b, k in source["eu"] if k in keys]
                self.assertEqual([k for _, _, k in spans], keys)
                for a, b, key in spans:
                    self.assertEqual(raw[a*2:b*2].decode("utf-16-le"), self.refs[key]["citation"])
        for i, key in enumerate(("rev21c2a", "r302", "rev21c2c")):
            self.kontrollera(key, "C27/21c", [1, i+2])
        self.kontrollera("r305", "C27/21c", [5])
        self.kontrollera("compare21c5", "C27/21c", [9])

    def test_tredjelandsfilialer(self):
        for key, idx in {"174": [0, 1], "175": [4, 7, 8, 9, 10, 11], "176": [0, 2],
                         "181": [0, 2], "182": [3], "r322": [0, 1], "r323": [0, 2]}.items():
            self.kontrollera(key, "C27/48d", idx)
        for i, key in enumerate(("r324", "r325", "r326", "r327", "r328", "r330", "r331")):
            self.kontrollera(key, "C27/48d", [4, 5+i])
        for key in ("177", "178", "179", "180"):
            self.kontrollera(key, "C27/48d", [4, 6 if key == "177" else 5])

    def test_plan_och_aterkallelse(self):
        obj = self.data["legacy_comments"]["K5aP4"][0]
        a, b, _ = next(r for r in obj["eu"] if r[2] == "337")
        self.assertEqual(obj["text"][a:b], "37.3 första stycket andra meningen och andra stycket")
        ref, = self.refs["337"]["items"]
        self.assertEqual(ref["id"], "I21/37")
        sentence, paragraph = ref["extract"]
        lines = self.arts["I21/37"]["lines"]
        self.assertTrue(sentence.startswith("Behöriga myndigheter ska kräva förbättringar"))
        self.assertTrue(lines[2].endswith(sentence))
        self.assertEqual(paragraph, lines[3])
        self.assertIn("återkallar", paragraph)
