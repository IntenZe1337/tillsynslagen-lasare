"""P6.6. Håll isär lagversion, kommentar, redaktionell jämförelse och EU-text."""
from collections import Counter, defaultdict
import csv
import re
import unittest

from index import ROOT, js_json, load


class Sakprovning21(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = load()
        cls.laws = cls.index["lydelser"]
        cls.data = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")
        cls.app = (ROOT / "app.js").read_text(encoding="utf-8")
        with (ROOT / "granskning/sakprovning-21.csv").open(encoding="utf-8-sig", newline="") as f:
            cls.rows = list(csv.DictReader(f, delimiter=";"))

    def law(self, key):
        return self.laws[key]["lasarens_text"]

    def test_protokoll_bada_riktningarna(self):
        links = defaultdict(set)
        for link in self.index["kopplingar"].values():
            if re.match(r"K(?:6|9|10|11)P", link["lydelse"] or ""):
                links[link["passage"]].add(link["lydelse"])
        self.assertEqual(len(set().union(*links.values())), 51)
        for edge in self.index["kopplingar"].values():
            if not edge["lydelse"] and re.match(r"K(?:6|9|10|11)P", edge.get("paragraf") or ""):
                links[edge["passage"]].add(edge["paragraf"])
        self.assertEqual(Counter(r["Passage"] for r in self.rows), Counter(links.keys()))
        self.assertEqual(Counter(r["Kontrolltyp"] for r in self.rows), {
            "Sakprövning": 271, "Hänvisning": 2, "Lagtext": 51, "Jämförelsetext": 1,
            "EU-text": 167, "Övergång": 2,
        })
        for r in self.rows:
            src = self.index["passager"][r["Passage"]]
            self.assertEqual(set(r["Kopplade lydelser"].split(" | ")), links[r["Passage"]])
            self.assertEqual(r["Original"], src["url"])
            self.assertEqual(r["Talare"], src["talare"] or "")
            for field in ("Iakttagelse", "Kontrollpunkt", "Bedömning", "Jämförelse", "Jämförelselänkar"):
                self.assertTrue(r[field].strip(), (r["Passage"], field))
            if not r["Original"]:
                self.assertTrue(src["oidentifierad"])
                self.assertEqual((r["Källa"], r["Avsnitt eller artikel"]), ("prop:2025/26:253", "4.2"))

    def test_esap_rad_med_tva_lagrum(self):
        row, = [r for r in self.rows if r["Avsnitt eller artikel"] == "44a.1 och 44a.2"]
        self.assertEqual(set(row["Kopplade lydelser"].split(" | ")), {"K6P2/2026:637", "K10P2/2026:1081"})
        self.assertEqual(row["Bedömning"], "Rättad återgivning")
        links = [e for e in self.index["kopplingar"].values()
                 if e["lydelse"] == "K10P2/2026:1081" and e["passage"] in self.index["passager"]
                 and self.index["passager"][e["passage"]]["avsnitt"] == "44a"]
        self.assertGreaterEqual(len(links), 2)
        self.assertIn("samtidigt", self.data["directive_articles"]["I26/44a"]["lines"][0])
        self.assertIn("ska även lämna", self.law("K6P2/2026:637"))
        self.assertNotIn("samtidigt", self.law("K6P2/2026:637"))

    def test_esap_ersatt_lydelse(self):
        self.assertEqual(self.laws["K10P2/2026:637"]["change"], "superseded")
        self.assertEqual(self.laws["K10P2/2026:1072"]["till"], "2030-01-10")
        self.assertEqual(self.laws["K10P2/2026:1081"]["fran"], "2030-01-10")
        self.assertIn("9. vilka åtgärder en tredjelandsfilial", self.law("K10P2/2026:1072"))
        self.assertIn("bankPage(426)", self.app)
        self.assertIn("SFS2026-1093.pdf", self.app)
        self.assertIn("9. vilka åtgärder en filial", self.law("K10P2/2026:1081"))
        self.assertIn("11. information som moderföretag ska offentliggöra och lämna", self.law("K10P2/2026:1081"))

    def test_filial_och_uppdragstagare(self):
        self.assertIn("5. företag som fått i uppdrag", self.law("K6P1/2021:481"))
        self.assertEqual(self.laws["K6P1/2026:1072"]["fran"], "2027-01-11")
        self.assertIn("3. tredjelandsfilialer", self.law("K6P1/2026:1072"))
        self.assertIn("6. företag som fått i uppdrag", self.law("K6P1/2026:1072"))
        self.assertIn("tekniska standarder för genomförande", self.data["directive_articles"]["C26/48l"]["lines"][3])
        self.assertIn("32026R1757", self.app)
        self.assertIn("28 mars 2027", self.app)

    def test_samarbete_och_hanskjutande(self):
        law = self.law("K6P3/2026:1072")
        self.assertLess(law.index("Finansinspektionen ska"), law.index("5. Myndigheten för bekämpning"))
        self.assertIn("Finansinspektionen får, i den utsträckning som följer av artikel 58a", law)
        self.assertEqual(self.laws["K6P5/2014:968"]["fran"], "2015-10-01")
        self.assertIn("artikel 48", self.law("K6P4/2021:481"))
        self.assertIn("artikel 13.5", self.law("K6P5/2021:481"))
        for ref, article, idx, phrase in [
            ("delayedExchange", "I21/49", 6, "hänskjuta ärendet"),
            ("confidentialExchange", "C26/58a", 10, "lokaler"),
            ("authorisationNotice", "C26/8a", 4, "underrätta EBA"),
        ]:
            self.assertRegex(self.app, rf"\['{ref}','[^']+','{article}',{idx}\]")
            self.assertIn(phrase, self.data["directive_articles"][article]["lines"][idx])

    def test_tystnadsplikt_och_beslut(self):
        a = self.law("K6P10a/2025:186")
        self.assertIn("i straffskalan ingår fängelse i ett år eller mer", a)
        self.assertIn("har gjort en begäran", a)
        self.assertIn("20 kap. 3 § brottsbalken", a)
        self.assertIn("självständigt förverkande begärs av åklagaren", self.law("K6P11/2024:876"))
        b = self.law("K6P12/2024:876")
        self.assertIn("begär uppgifter enligt 11 § får besluta", b)
        self.assertIn("samtycker", b)
        self.assertIn("besluta att förbudet ska upphöra", b)
        self.assertIn("6 kap. 12 §", self.law("K8P9/2014:968"))

    def test_avgifter_och_handlaggning(self):
        self.assertIn("särskild fackkunskap", self.law("K9P1/2021:481"))
        law = self.law("K10P3/2026:1072")
        self.assertIn("8, 21, 27, 36, 38 och 47", law)
        self.assertIn("första och andra styckena", law)
        self.assertIn("avyttra", self.law("K1aP20/2026:1072"))
        self.assertIn("Riksbanken får meddela", self.law("K10P4/2022:1584"))
        self.assertIn("SFS2026-1936.pdf#page=3", self.app)

    def test_bevara_kallans_punktfel(self):
        self.assertIn("2. vid vilken tidpunkt", self.law("K10P2/2025:186"))
        law = self.law("K10P2/2026:1072")
        self.assertIn("4. vid vilken tidpunkt", law)
        self.assertIn("5. vilka upplysningar", law)
        self.assertIn("7. vilka poster", law)
        self.assertIn("14. hur uppgifter", law)
        self.assertTrue(any("Nuvarande punkt 2 betecknas punkt 5." in (p["lasarens_utdrag"] or "")
                            for p in self.index["passager"].values()))
        self.assertIn("Offentliggörandet finns i punkt 4", self.app)
        self.assertIn("case '48e.2'", self.app)

    def test_overklagande_och_omedelbar_verkan(self):
        self.assertIn("20 § första stycket 5", self.law("K11P1/2014:968"))
        current = self.law("K11P1/2018:856")
        self.assertNotIn("20 §", current)
        self.assertIn("Prövningstillstånd krävs", current)
        self.assertIn("får bestämma att ett beslut ska gälla omedelbart", current)
        self.assertIn("30 § myndighetsförordningen", self.app)
        self.assertIn("28 § förvaltningsprocesslagen", self.app)
