"""P6.7. Sakuppgifter och gränser för jämförelser vid tredjelandsfilialer."""
from collections import Counter, defaultdict
import csv
import re
import shutil
import subprocess
import unittest

from index import ROOT, js_json, load


class Filialer22(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = load()
        cls.laws = {k: v for k, v in cls.index["lydelser"].items() if v["kapitel"] == "5b"}
        cls.data = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")
        cls.app = (ROOT / "app.js").read_text(encoding="utf-8")
        with (ROOT / "granskning/sakprovning-22.csv").open(encoding="utf-8-sig", newline="") as f:
            cls.rows = list(csv.DictReader(f, delimiter=";"))

    def law(self, n):
        return self.laws[f"K5bP{n}/2026:1072"]["lasarens_text"]

    def article(self, number):
        return self.data["directive_articles"]["C27/"+number]["lines"]

    def test_tackning_och_matris(self):
        actual = defaultdict(set)
        for link in self.index["kopplingar"].values():
            if link["lydelse"] in self.laws:
                actual[link["passage"]].add(link["lydelse"])
        direct = [r for r in self.rows if r["Kontrolltyp"] not in ("Övergång", "Kapiteljämförelse")]
        self.assertEqual(Counter(x["Passage"] for x in direct), Counter(actual.keys()))
        self.assertEqual(len({x["Passage"] for x in self.rows}), len(self.rows))
        self.assertEqual(Counter(x["Kontrolltyp"] for x in self.rows), {
            "Sakprövning": 60, "Hänvisning": 1, "EU-text": 60, "Lagtext": 14,
            "Övergång": 3, "Kapiteljämförelse": 6})
        for row in self.rows:
            src = self.index["passager"][row["Passage"]]
            self.assertEqual(src["url"], row["Original"])
            self.assertEqual(src["talare"] or "", row["Talare"])
            if row["Passage"] in actual:
                self.assertEqual(actual[row["Passage"]], set(row["Kopplade lydelser"].split(" | ")))
            for key in ("Iakttagelse", "Kontrollpunkt", "Bedömning", "Jämförelse", "Jämförelselänkar"):
                self.assertTrue(row[key].strip(), (key, row["Passage"]))

    def test_ikrafttradande_och_ansokningsregel(self):
        self.assertEqual(set(self.laws), {f"K5bP{n}/2026:1072" for n in range(1, 15)})
        self.assertEqual({v["fran"] for v in self.laws.values()}, {"2027-01-11"})
        tr = self.data["transition_rules"]
        self.assertIn("1 a kap. 56–59 §§", tr["2026:1072-2"]["text"])
        self.assertIn("från och med den 1 juli 2026", tr["2026:1072-2"]["text"])
        self.assertIn("efter den 10 juli 2026", tr["2026:1072-3"]["text"])
        self.assertIn("före den 11 juli 2026", " ".join(self.article("21c")))
        self.assertIn("nya förpliktelser", tr["2026:1072-3"]["text"])

    def test_klassificering(self):
        text = self.law(2)
        for word in ("åtminstone", "minst 5 procent", "överstiger ett belopp", "allmänheten"):
            self.assertIn(word, text)
        self.assertIn("privatpersoner", self.article("48a")[2])
        self.assertIn("i avvaktan på", self.article("48b")[7])
        self.assertIn("först fyra månader", self.law(3))
        self.assertIn("en av tre alternativa grunder", self.app)
        self.assertIn("för att få vara en klass 1-filial", self.data["prep_material"]["2025/26:253/8.6"]["text"])

    def test_utdrag_och_likviditetsundantag(self):
        key = "2025/26:253/8.7"
        short = self.data["comment_reason_sections"][key]["excerpt"]
        full = self.data["prep_material"][key]["text"]
        self.assertTrue(full.startswith(short))
        self.assertIn("bör inte utnyttjas", full[len(short):])
        self.assertIn("får göra undantag", self.article("48f")[3])
        self.assertIn("30 dagar", self.law(6))
        self.assertIn("Sverige har avstått", self.app)
        self.assertIn("medlen", self.law(7).lower())

    def test_bokforing_och_oberoende_granskning(self):
        self.assertIn("1 kap. 2 § bokföringslagen", self.data["legacy_comments"]["K5bP8"][0]["text"])
        self.assertIn("sfs-1999-1078.html#K2P7", self.app)
        self.assertIn("sitt ursprung", self.article("48h")[0])
        self.assertIn("överlämnar en rapport", self.article("48g")[8])
        self.assertIn("skriftligt och motiverat yttrande", self.article("48h")[2])
        self.assertIn("förhandsgodkännande", self.article("48g")[0])
        self.assertIn("bosatta i Sverige", self.law(9))

    def test_frist_och_troskel(self):
        self.assertIn("minst 40 miljarder", self.law(10))
        self.assertIn("överskrider tröskelvärdet", self.data["legacy_comments"]["K5bP11"][0]["text"])
        self.assertIn("inom tre månader", self.law(11))
        self.assertIn("tio arbetsdagar", self.law(13))
        self.assertIn("ensam fatta beslut", self.law(12))
        self.assertIn("tre månader från och med den dag", self.article("48j")[7])
        self.assertIn("första stycket a", self.article("48j")[11])
        self.assertIn("47j.3", self.data["legacy_comments"]["K5bP12"][0]["text"])
        ref = self.data["directive_previews"]["380"]
        self.assertEqual(ref["items"][0]["id"], "C27/48j")
        self.assertIn("47j.3", ref["correction"]["text"])

    def test_samtliga_tabellmarkeringar(self):
        tabs = js_json((ROOT / "tabeller.js").read_text(encoding="utf-8"), "window.TILLSYN_TABELLER=")
        prop = next(t for t in tabs["tabeller"] if t["dokument"] == "prop. 2025/26:253")
        rows = [r for r in prop["rader"] if any(x.startswith("K5bP") for x in r["tillsynslagen"])]
        self.assertEqual(len(rows), 32)
        self.assertIn("K5b", next(r for r in prop["rader"] if r["artikel"] == "47.1")["tillsynslagen"])
        for row in rows:
            ref, = row["euRows"]
            article, point = row["artikel"].split(".")
            self.assertEqual(ref["id"], "C27/"+article)
            lines = self.article(article)
            start = next(j for j, line in enumerate(lines) if line.startswith(point+". "))
            end = next((j for j in range(start+1, len(lines)) if re.match(r"^\d+\. ", lines[j])), len(lines))
            self.assertEqual(ref["mark"], list(range(start, end)), row["artikel"])

    def test_redaktionella_jamforelser(self):
        expected = {
            "branchControls": ("48g", 8), "branchBooks": ("48h", 2),
            "branchAlternative": ("48i", 4), "branchDecision": ("48j", 7), "branchReasons": ("48j", 11)}
        for key, (article, i) in expected.items():
            self.assertRegex(self.app, rf"\['{key}','[^']+','C27/{article}',{i}\]")
            self.assertIn("noteLink('"+key+"'", self.app)
            self.assertTrue(self.article(article)[i])
        self.assertIn("15 april", self.app)
        self.assertIn("12 maj", self.app)
        self.assertIn("11 juni", self.app)

    @unittest.skipUnless(shutil.which("node"), "Länktestet behöver Node.js")
    def test_exakt_stycke_och_resolutionslag(self):
        script = r"""
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const box={window:{},e:s=>s,lookup:new Map(),showVersion:()=>null,orig:(url,label)=>url+label};
for(const file of ['data.js','law-citations-data.js','law-citations.js'])
  vm.runInNewContext(fs.readFileSync(file,'utf8'),box);
const d=box.window.TILLSYN_LAW_CITATIONS;
const key=Object.keys(d.lines.K5bP14).find(t=>t.includes('48i.2 andra stycket'));
const token=d.lines.K5bP14[key][0][3][0];
const ref=box.findEUEdition('CRD','2027-01-11')[1][2]['48i'];
const lines=d.articles[ref[0]][1];
const part=box.euScope(token,lines),full=box.euScope('48i.2',lines);
assert.equal(part.length,10);
assert.match(part[0],/^Vid tillämpning/);
assert.match(part.at(-1),/^i\) volymen/);
assert.match(full[0],/^2\. Innan/);
assert.equal(full.slice(1).join('\n'),part.join('\n'));
assert.equal(box.branchResolution('2015:1016','K8P12','2027-01-10'),'');
assert.equal(box.branchResolution('2015:1016','K8P11','2027-01-11'),'');
const v=box.window.TILLSYN.lawrecords.find(x=>x.id==='K5bP7').versions[0];
const line=v.text.split('\n').find(t=>t.includes('8 kap. 12 §'));
const html=box.sourceReferences(line,v.from,v.id)[0][2];
assert.match(html,/SFS2026-1073\.pdf#page=5/);
const preview=box.swLawPreview(['8 kap. 12 §',v.from,['K8P12'],'2015:1016','Lagen om resolution']);
assert.match(preview.options[0].html,/SFS2026-1073\.pdf#page=5/);
"""
        subprocess.run(["node", "-e", script], cwd=ROOT, check=True)
