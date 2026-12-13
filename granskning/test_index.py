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

    def test_directives_in_5_2_reason_excerpt(self):
        data = self.inputs
        reason = data["comment_reason_sections"]["2013/14:228/9.8"]
        previews = [data["directive_previews"][ident] for _, _, ident in reason["eu"]]
        self.assertEqual([x["citation"] for x in previews],
                         ["101.1–101.4", "101.1", "101.3", "101.4", "101.5", "101", "84", "85", "85.5"])
        self.assertEqual({y["id"] for x in previews[:6] for y in x["items"]}, {"C14/101"})
        self.assertEqual({y["id"] for x in previews[6:] for y in x["items"]}, {"K13/84", "K13/85"})
        self.assertIn("artikel 366", " ".join(previews[2]["items"][0]["extract"]))
        self.assertTrue(any(x["lydelse"] == "K5P2/2014:968" and x["citatoverskrift"] == "101.3"
                            and x["ursprung"] == "Uttrycklig hänvisning i regeringens överväganden"
                            and x["via_passage"] for x in self.index["kopplingar"].values()
                            if x["kalltyp"] == "EU-hänvisning"))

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
            self.assertEqual(json.loads((Path(out)/"index.json").read_text(encoding="utf-8")), self.index)
            self.assertEqual(json.loads((Path(out)/"kapitel/5.json").read_text(encoding="utf-8")), pack)

    def test_changes_ignore_order_and_track_source_edit(self):
        j = self.index
        self.assertFalse(any(v for d in changes(j, j).values() for v in d.values()))
        ident = next(iter(j["kallor"]))
        new = {**j, "kallor": {**j["kallor"], ident:{**j["kallor"][ident], "url":"https://example.com"}}}
        self.assertEqual(len(changes(j, new)["kallor"]["andrade"]), 1)
        self.assertEqual(stable({"a": 1, "b": 2}), stable({"b": 2, "a": 1}))

    def test_parallel_tables_and_review_corrections(self):
        links = self.index["kopplingar"].values()
        rows = {x["omfang"] for x in links if x["lydelse"] == "K6P3/2020:1213" and x["kalltyp"] == "Parallelluppställning"}
        self.assertIn("115.3", rows)
        eu = [self.index["passager"][x["passage"]] for x in links
              if x["lydelse"] == "K6P3/2020:1213" and x["kalltyp"] == "EU-hänvisning"]
        self.assertTrue({"115", "116", "125", "133"} <= {p["avsnitt"] for p in eu})
        art65 = [x for x in links if x["lydelse"] == "K6P7/2014:968" and x.get("citatoverskrift") == "65.3"]
        self.assertTrue(art65 and all(self.index["passager"][x["passage"]]["kalla"] == "celex:02013L0036-20140320"
                                      and x["kalla_avvikelse"] for x in art65))
        heading = self.index["lydelser"]["K6P11/2024:876"]
        self.assertEqual(heading["rubrikhistorik"], [["2025-04-01", "Uppgiftsskyldighet"]])

    def test_index_follows_what_the_reader_shows(self):
        links = list(self.index["kopplingar"].values())
        # Avsnitt som läsaren redan visar genom kommentarens panel kopplas inte en gång till.
        self.assertFalse([x for x in links if x["kalltyp"] == "Regeringens överväganden"
                          and x["ursprung"] == "Förarbetskoppling i läsaren"
                          and x["lydelse"] == "K10P1/2020:1213"
                          and self.index["passager"][x["passage"]]["avsnitt"] == "5.2"])
        # Den ursprungliga kommentaren (2014) visas under senare lydelse med gemensam kommentar.
        original = [x for x in links if x["lydelse"] == "K5P1/2021:481" and x["kalltyp"] == "Författningskommentar"
                    and x.get("visas_som") == "Ursprunglig författningskommentar"]
        self.assertTrue(original)
        # Tabellrader visas även vid senare lydelser fram till omnumrering eller upphävande.
        later = [x for x in links if x["ursprung"] == "Tabellrad som läsaren visar vid senare lydelse"]
        self.assertTrue(later)
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertNotIn("sfst?bet=2020%3A1213", html)
        app = (ROOT / "app.js").read_text(encoding="utf-8")
        self.assertIn('"K6P3/2026:1072":[{"prop":"2025/26:253","sec":"5.5","page":139', app)

    def test_eu_references_point_to_the_cited_act_and_paragraph(self):
        # Körning 9: tre deterministiska kontroller av EU-hänvisningarna. En förhandsvisning
        # med "correction" har en granskad anmärkning och undantas från de två sista.
        import re
        arts, previews = self.inputs["directive_articles"], self.inputs["directive_previews"]
        links = js_json((ROOT / "app.js").read_text(encoding="utf-8"), "const reviewedPropLinks=")
        acts = {"Kapitaltäckningsdirektivet": r"kapitaltäckningsdirektiv|kapitalkravsdirektiv|2013/36/EU",
                "Värdepappersbolagsdirektivet": r"värdepappersbolagsdirektiv|2019/2034",
                "2006 års kreditinstitutsdirektiv": r"2006/48/EG|kreditinstitutsdirektiv|2006 års direktiv",
                "Direktivet om en europeisk utredningsorder": r"utredningsorder|2014/41/EU",
                "Krishanteringsdirektivet": r"krishanteringsdirektiv|2014/59/EU",
                "MiFID II": r"MiFID|2014/65/EU",
                None: r"tillsynsförordning|575/2013|värdepappersbolagsförordning|2019/2033|1093/2010"}
        cont = (r"(?:\s*(?:,|och|eller|–|-|samt)?\s*(?:\d+[a-z]?(?:\.\d+[a-z]?)*|första|andra|tredje|fjärde"
                r"|femte|sjätte|stycket|styckena|led|leden|punkt|punkterna|[a-hj-zå]\)?|i\)|[vx]+\)|ii+\)?|iv|vi+))*")
        refs = []
        def walk(o):
            if isinstance(o, dict):
                if isinstance(o.get("eu"), list):
                    text = o.get("text") or o.get("excerpt") or ""
                    raw = text.encode("utf-16-le")
                    for lo, hi, pid in o["eu"]:
                        refs.append((raw[:lo*2].decode("utf-16-le"), raw[lo*2:hi*2].decode("utf-16-le"),
                                     raw[hi*2:].decode("utf-16-le"), pid))
                for v in o.values(): walk(v)
            elif isinstance(o, list):
                for v in o: walk(v)
        walk(self.inputs); walk(links)
        self.assertGreater(len(refs), 1900)
        for before, cited, after, pid in refs:
            p = previews[pid]
            names = set()
            for item in p["items"]:
                self.assertIn(item["id"], arts, pid)
                names.add(arts[item["id"]]["name"])
            if "correction" in p:
                continue
            rest = after[re.match(cont, after).end():]
            if m := re.match(r"\s*i\s+(.{0,40})", rest, re.S):
                named = [a for a, pat in acts.items() if re.match(rf"(?:samma\s+|\d{{4}}\s+års\s+)?(?:{pat})", m[1], re.I)]
                if named:
                    self.assertIn(named[0], names, f"{pid} «{cited}» följs av {m[1][:30]!r}")
        for pid, p in previews.items():
            m = re.fullmatch(r"(\d+[a-z]?)\.(\d+)(?:\s.*)?", p["citation"])
            if not m or "correction" in p:
                continue
            for item in p["items"]:
                lines = arts[item["id"]]["lines"] + (item.get("extract") or [])
                self.assertTrue(any(re.match(rf"\s*{m[2]}\.\s", l) for l in lines),
                                f"{pid}: punkt {m[2]} saknas i {item['id']}")

    def test_offline_copy_is_built_from_sources(self):
        from bygg_offline import build
        self.assertEqual(build(), (ROOT / "offline.html").read_text(encoding="utf-8"))

if __name__ == "__main__":
    unittest.main()
