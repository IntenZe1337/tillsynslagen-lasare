"""Körning 19. Håll isär lagtext, hänvisningar och juridiska kontrollpunkter."""
import csv
import re
import shutil
import subprocess
import unittest
from collections import Counter, defaultdict
from index import ROOT, js_json, load


class Sakprovning19(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = load()
        cls.laws = {k: v for k, v in cls.index["lydelser"].items() if re.match(r"K1a?P", k)}
        cls.data = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")
        with (ROOT / "granskning/sakprovning-19.csv").open(encoding="utf-8-sig", newline="") as f:
            cls.rows = list(csv.DictReader(f, delimiter=";"))

    def test_protokoll_bada_riktningarna(self):
        links = defaultdict(set)
        for link in self.index["kopplingar"].values():
            if link["lydelse"] in self.laws:
                links[link["passage"]].add(link["lydelse"])
        self.assertEqual(len(self.laws), 104)
        self.assertEqual(len(links), 590)
        self.assertEqual({r["Passage"] for r in self.rows if r["Passage"]}, set(links))
        self.assertEqual(Counter(r["Kontrolltyp"] for r in self.rows), {
            "Sakprövning": 265, "Hänvisning": 40, "EU-text": 201, "Lagtext": 97,
            "Upphävande": 7, "Jämförelsetext": 4, "Länkmål": 5,
        })
        for r in self.rows:
            for field in ("Iakttagelse", "Kontrollpunkt", "Bedömning", "Jämförelse", "Jämförelselänkar"):
                self.assertTrue(r[field], (field, r["Passage"]))
            if not r["Passage"]:
                self.assertEqual(r["Kontrolltyp"], "Upphävande")
                continue
            p = self.index["passager"][r["Passage"]]
            self.assertEqual(set(r["Kopplade lydelser"].split(" | ")), links[p["id"]])
            self.assertEqual((r["Källa"], r["Original"], r["Typ"]), (p["kalla"], p["url"], p["typ"]))
            self.assertEqual(r["Talare"], p["talare"] or "")
        self.assertEqual({r["Kopplade lydelser"] for r in self.rows
                          if r["Kontrolltyp"] in ("Upphävande", "Lagtext")}, set(self.laws))

    def test_alla_direkta_kommentarer_och_upphavanden(self):
        direct = {r["Rubrik"] for r in self.rows if r["Typ"] == "Författningskommentar"
                  and r["Kontrolltyp"] == "Sakprövning"}
        for n in range(1, 60):
            self.assertIn(f"1 a kap. {n} §", direct)
            v = self.laws[f"K1aP{n}/2026:1072"]
            self.assertEqual(v["fran"], "2026-07-01" if n <= 55 else "2027-01-11")
        for n in range(7, 14):
            self.assertEqual(self.laws[f"K1P{n}/2026:1072"]["change"], "repeal")
        self.assertEqual(self.laws["K1P1/2026:637"]["change"], "superseded")
        self.assertEqual(self.laws["K1P1/2026:1081"]["fran"], "2030-01-10")

    def test_sidbrytningen_i_sfs_2022_193(self):
        v = self.laws["K1P2/2022:193"]
        self.assertEqual((v["fran"], v["till"]), ("2022-04-01", "2026-07-01"))
        self.assertEqual(v["text_sha256"], "b67ecf10eaff36dfcf10706ed4d13172007b5e871d779ca970cc3704a76e940e")
        self.assertEqual(re.findall(r"^(\d+)\. ", v["lasarens_text"], re.M), [str(n) for n in range(1, 17)])
        self.assertIn("artikel 4.1.1 b", v["lasarens_text"])
        self.assertNotIn("1 d §", v["lasarens_text"])
        self.assertTrue(v["lasarens_text"].endswith("samma betydelse som i tillsynsförordningen."))
        for key, law in self.laws.items():
            if law["change"] != "repeal":
                self.assertTrue(law["lasarens_text"].endswith("."), key)

    def test_rad_27i_2_i_bada_tabellerna(self):
        tables = js_json((ROOT / "tabeller.js").read_text(encoding="utf-8"), "window.TILLSYN_TABELLER=")
        rows = [x for t in tables["tabeller"] for x in t.get("rader", []) if x.get("artikel") == "27i.2"]
        self.assertEqual({r["sida"]: r["tillsynslagen"] for r in rows}, {
            366: ["K1aP34", "K1aP35", "K1aP38"], 746: ["K1aP32", "K1aP33", "K1aP36"]})
        for n in (32, 33, 36):
            links = [x for x in self.index["kopplingar"].values() if x["lydelse"] == f"K1aP{n}/2026:1072"]
            tab = next(x["passage"] for x in links if x["kalltyp"] == "Parallelluppställning"
                       and self.index["passager"][x["passage"]]["avsnitt"] == "27i.2")
            self.assertTrue(any(x["kalltyp"] == "Direktivartikel i tabell" and x["via_passage"] == tab for x in links))

    def test_original_och_egen_jamforelse(self):
        for sfs in ("2021:481", "2022:193", "2026:1072"):
            self.assertIn("4.1.26", self.laws[f"K1P2/{sfs}"]["lasarens_text"])
        items = self.data["directive_previews"]["9"]["items"]
        self.assertEqual(items[0]["id"], "I21/3")
        self.assertTrue(items[0]["extract"][0].startswith("26. holdingföretag med blandad verksamhet"))
        for key, idx, term in [("C26/21a", 20, "c) De kriterier"), ("C26/66", 6, "f) ett finansiellt"),
                               ("C26/66", 23, "iv) En tillfällig avstängning")]:
            self.assertTrue(self.data["directive_articles"][key]["lines"][idx].startswith(term))
        for key, term in [("74", "30 dagar"), ("r297", "30 arbetsdagar"), ("r248", "reservationer"),
                          ("r240", "gemensam bedömningsmetod"), ("165", "samma huvudföretag")]:
            self.assertIn(term, " ".join(self.data["directive_previews"][key]["items"][0]["extract"]))

    def test_fran_lagradet_till_regeringens_svar(self):
        k = "2025/26:253/7.2.2"
        excerpt = self.data["comment_reason_sections"][k]["excerpt"]
        full = self.data["prep_material"][k]["text"]
        self.assertTrue(excerpt.endswith("hur ett sådant beslut ska överklagas."))
        self.assertTrue(full.startswith(excerpt))
        self.assertIn("fråga för rättstillämpningen", full[len(excerpt):])

    def test_bunden_provning_och_paragrafnummer(self):
        for n, speaker, text in [(33, "Finansinspektionen", "30 § första stycket 1, 3 eller 4"),
                                 (44, "Allmän domstol", "40 § andra stycket 1, 4 eller 5")]:
            v = self.laws[f"K1aP{n}/2026:1072"]["lasarens_text"]
            self.assertTrue(v.startswith(speaker+" ska avslå"))
            self.assertIn(text, v)
            p = next(p for p in self.index["passager"].values() if p["typ"] == "Författningskommentar"
                     and p["rubrik"] == f"1 a kap. {n} §")
            self.assertIn("får avslå", p["lasarens_utdrag"])

    @unittest.skipUnless(shutil.which("node"), "Länktestet behöver Node.js")
    def test_lankmal_i_tio_hanvisningar_och_historiskt_led(self):
        # Kör samma funktion som skapar laglänkarna, på enbart offentliga lagtexter.
        script = r"""
const assert = require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const box={window:{},e:s=>s,lookup:new Map(),showVersion:()=>null};
for(const file of ['data.js','law-citations-data.js','law-citations.js'])
  vm.runInNewContext(fs.readFileSync(file,'utf8'),box);
for (const n of [11,30,40,49,58]){
  const id='K1aP'+n, v=box.window.TILLSYN.lawrecords.find(r=>r.id===id).versions[0];
  const line=v.text.split('\n').find(l=>l.includes('terroristbrottslagen'));
  const refs=box.sourceReferences(line,v.from,id);
  assert.equal(refs.length,2);
  for(const [j,target] of [[0,'P6'],[1,'P4']])
    assert(refs[j][2].includes('sfs-2022-666.html#'+target+'"'));
}
const section=box.window.TILLSYN.lawrecords.find(r=>r.id==='K1P2');
const law=section.versions.find(v=>v.sfs==='2022:193');
const g=law.text.split('\n').find(l=>l.startsWith('g) '));
assert(box.sourceReferences(g,law.from,'K1P2')[0][2].includes('4.1.1 b'));
"""
        subprocess.run(["node", "-e", script], cwd=ROOT, check=True)
