"""Källkontroller för tredjelandsfilialernas fasta minimibelopp."""
import unittest
from index import ROOT, js_json, load


class Filialkapital(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")
        cls.versions = load()["lydelser"]
        cls.lines = cls.data["directive_articles"]["C27/48e"]["lines"]

    def test_svensk_lydelse_och_ikrafttradande(self):
        for n, rate, amount in [(4, "2,5", "10"), (5, "0,5", "5")]:
            version = self.versions[f"K5bP{n}/2026:1072"]
            self.assertEqual(version["fran"], "2027-01-11")
            self.assertEqual(version["sida_i_sfs"], 19)
            self.assertIn(f"1. {rate} procent", version["lasarens_text"])
            self.assertIn(f"2. ett belopp som motsvarar {amount} miljarder euro.",
                          version["lasarens_text"])
            self.assertNotIn("miljoner", version["lasarens_text"])
        self.assertIn("5 miljarder euro", self.versions["K5bP2/2026:1072"]["lasarens_text"])

    def test_koppling_till_inledning_och_ratt_led(self):
        self.assertIn("nationell rätt", self.lines[0])
        for i, key, letter, amount in [(1, "r349", "a", "10"), (2, "r350", "b", "5")]:
            ref = self.data["directive_previews"][key]
            self.assertEqual(ref["citation"], "48e.1 " + letter)
            item, = ref["items"]
            self.assertEqual(item["id"], "C27/48e")
            self.assertEqual(item["extract"], [self.lines[0], self.lines[i]])
            self.assertTrue(self.lines[i].startswith(letter + ")"))
            self.assertIn(f"minst {amount} miljoner EUR", self.lines[i])
            self.assertIn(f"klass {i}", self.lines[i])

    def test_propositionens_ordalydelse_och_lankar(self):
        for source, field in (("prep_material", "text"), ("comment_reason_sections", "excerpt")):
            obj = self.data[source]["2025/26:253/8.7"]
            parts = [(a, b, k) for a, b, k in obj["eu"] if k in ("r349", "r350")]
            self.assertEqual([k for _, _, k in parts], ["r349", "r350"])
            for (a, b, key), amount in zip(parts, ["10", "5"]):
                self.assertEqual(obj[field][a:b], self.data["directive_previews"][key]["citation"])
                self.assertTrue(obj[field][:a].endswith(f"{amount} miljarder euro (artikel "))
        for n, amount in [(4, "10"), (5, "5")]:
            comment = self.data["legacy_comments"][f"K5bP{n}"][0]
            self.assertIn(f"{amount} miljarder euro", comment["text"])
            self.assertTrue(comment["url"].endswith("#page=402"))

    def test_instrument(self):
        item, = self.data["directive_previews"]["r351"]["items"]
        self.assertEqual(item["id"], "C27/48e")
        self.assertEqual(item["extract"], self.lines[3:7])
        self.assertIn("kontanter", self.lines[4])
