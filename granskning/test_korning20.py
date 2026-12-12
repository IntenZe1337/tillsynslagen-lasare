"""P6.5. Håll isär lagversion, kommentar, redaktionell jämförelse och EU-text."""
from collections import Counter, defaultdict
import csv
import re
import unittest

from index import ROOT, js_json, load


class Sakprovning20(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = load()
        cls.laws = cls.index["lydelser"]
        cls.data = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")
        cls.app = (ROOT / "app.js").read_text(encoding="utf-8")
        with (ROOT / "granskning/sakprovning-20.csv").open(encoding="utf-8-sig", newline="") as f:
            cls.rows = list(csv.DictReader(f, delimiter=";"))

    def law(self, key):
        return self.laws[key]["lasarens_text"]

    def test_protokoll_bada_riktningarna(self):
        links = defaultdict(set)
        for link in self.index["kopplingar"].values():
            if re.match(r"K[347]P", link["lydelse"] or ""):
                links[link["passage"]].add(link["lydelse"])
        self.assertEqual(len(set().union(*links.values())), 55)
        # Övergångar är kopplade till paragrafen. Två jämförelser avser hela kapitel.
        for link in self.index["kopplingar"].values():
            if link["kalltyp"] == "Övergångsbestämmelse" and re.match(r"K[347]P", link.get("paragraf") or ""):
                links[link["passage"]].add(link["paragraf"])
        for pid, p in self.index["passager"].items():
            if p["kalla"] == "prop:2025/26:253" and p["avsnitt"] in {"5.6", "110a"}:
                links[pid] = {"K3", "K4"}
        self.assertEqual({row["Passage"] for row in self.rows}, set(links))
        self.assertEqual(Counter(r["Kontrolltyp"] for r in self.rows), {
            "Sakprövning": 165, "Hänvisning": 3, "EU-text": 56, "Lagtext": 55,
            "Övergång": 3, "Kapiteljämförelse": 2,
        })
        for r in self.rows:
            src = self.index["passager"][r["Passage"]]
            self.assertEqual(set(r["Kopplade lydelser"].split(" | ")), links[r["Passage"]])
            self.assertEqual(r["Original"], src["url"])
            self.assertEqual(r["Talare"], src["talare"] or "")
            for field in ("Iakttagelse", "Kontrollpunkt", "Bedömning", "Jämförelse", "Jämförelselänkar"):
                self.assertTrue(r[field].strip(), (field, r["Passage"]))

    def test_tillfalligt_ansvar(self):
        for sfs in ("2020:1213", "2021:481"):
            self.assertIn("8 kap. 2 a § första stycket 2 c", self.law("K3P1/"+sfs))
        self.assertIn("8 kap. 2 a § första stycket 2 d", self.law("K3P1/2026:1072"))
        self.assertEqual(self.laws["K3P1/2021:481"]["till"], "2026-07-01")
        for sfs in ("2020:1213", "2026:1072"):
            text = self.law("K8P2a/"+sfs)
            self.assertIn("2. förelägga företaget att", text)
            self.assertIn("c) till sina aktieägare överföra", text)
            self.assertIn("d) utse ett företag som tillfälligt ansvarar", text)

    def test_tillsyn_och_ingripande_har_olika_hanvisningar(self):
        for id_, target in [("K4P11", "1 a kap. 1–3 §§"), ("K8P2a", "1 a kap. 2 eller 3 §"),
                            ("K8P2c", "1 a kap. 1, 2 eller 3 §"), ("K8P2d", "3 kap. 11 §")]:
            self.assertIn(target, self.law(id_+"/2026:1072"))
        self.assertIn("enligt första stycket 1 ska göras senast 30 arbetsdagar", self.law("K3P11/2026:1072"))

    def test_frist_och_hanvisning_skiftar_vid_olika_datum(self):
        for sfs, start, ref, months in [
            ("2014:968", "2014-08-02", "3", "en månad"),
            ("2018:1800", "2019-09-01", "2", "en månad"),
            ("2020:1213", "2020-12-29", "2", "fyra månader"),
            ("2021:481", "2021-06-26", "2", "fyra månader"),
        ]:
            key = "K4P5/"+sfs
            self.assertEqual(self.laws[key]["fran"], start)
            self.assertTrue(self.law(key).startswith("Inom "+months))
            self.assertIn("2 kap. "+ref+" §", self.law(key))
            self.assertIn("fyra månader", self.law(key))
            self.assertIn("försöka komma överens", self.law(key))
        self.assertEqual(self.laws["K2P2/2017:705"]["fran"], "2017-08-01")

    def test_113_2_markera_ratt_stycke_och_bevara_hela_punkten(self):
        links = self.data["directive_previews"]
        lines = self.data["directive_articles"]["C20/113"]["lines"]
        self.assertIn("bedömning av risken hos dotterföretag", lines[8])
        self.assertEqual(links["r561"]["items"][0]["extract"], [lines[8]])
        self.assertEqual(links["r562"]["items"][0]["extract"], lines[4:10])
        section = self.data["prep_material"]["2020/21:36/10.2"]
        for key in ("r561", "r562"):
            self.assertEqual([section["text"][a:b] for a, b, k in section["eu"] if k == key],
                             [links[key]["citation"]])

    def test_tredjeland_och_overgang(self):
        for sfs in ("2014:968", "2020:1213"):
            self.assertIn("4 kap. 2–4 §§", self.law("K7P1/"+sfs))
        self.assertIn("4 kap. 1–3 §§", self.law("K7P1/2021:481"))
        for sfs in ("2020:1213", "2021:481"):
            text = self.law("K7P4/"+sfs)
            for term in ("minst två", "åtminstone ett i Sverige", "minst 40 miljarder euro", "filialernas tillgångar"):
                self.assertIn(term, text)
        rule = self.data["transition_rules"]["2020:1213-3"]["text"]
        self.assertIn("den 27 juni 2019", rule)
        self.assertIn("senast den 30 december 2023", rule)
        self.assertIn("artikel 21b.2", self.law("K7P6/2020:1213"))

    def test_redaktionella_eu_jamforelser(self):
        for key, term in [("temporaryGroup", "Tillfälligt utseende"), ("participation", "ägarintresse"),
                          ("protectionScheme", "institutionella skyddssystem"), ("groupChoice", "inte ingår"),
                          ("groupTiming", "utan dröjsmål"), ("jointEffort", "allt som står i deras makt"),
                          ("liquidityOld", "en månad"), ("referralOld", "perioden på en månad"),
                          ("capitalGuidance", "punkt 1 c"), ("jointReview", "ska uppdateras årligen"),
                          ("groupInsurance", "samförstånd"), ("groupNotification", "punkterna 1 och 2"),
                          ("equivalence", "eget initiativ"), ("alternativeMethods", "andra lämpliga"),
                          ("intermediateFirm", "investeringsverksamhet"), ("intermediateDate", "30 december 2023")]:
            found = re.search(r"\['"+key+r"','[^']+','([^']+)',(\d+)\]", self.app)
            self.assertIsNotNone(found, key)
            text = self.data["directive_articles"][found[1]]["lines"][int(found[2])]
            self.assertIn(term, text, key)
            self.assertIn("noteLink('"+key+"'", self.app)

    def test_artikel_108_sprakjamforelse_och_agarintresse(self):
        sv = self.data["directive_articles"]["C21/108"]["lines"][4]
        self.assertIn("har ett finansiellt institut eller ett kapitalförvaltningsbolag", sv)
        self.assertIn("eller har ett ägarintresse i ett sådant företag", sv)
        self.assertIn("ägarintresse i ett dotterföretag", self.law("K3P3/2021:481"))
        self.assertIn("02013L0036-20260111#art_108", self.app)
        for lang in ("SV", "EN", "DE", "FR"):
            self.assertIn("language('"+lang+"'", self.app)
