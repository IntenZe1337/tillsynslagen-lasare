import json
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]


def value(name):
    source = (ROOT / name).read_text("utf-8")
    return json.loads(source[source.index("={") + 1 : source.rindex("}") + 1])


def fingerprint(text):
    number = 2166136261
    raw = text.encode("utf-16-le")
    for i in range(0, len(raw), 2):
        number = (number ^ int.from_bytes(raw[i : i + 2], "little")) * 16777619 & 0xFFFFFFFF
    return number


class Hanvisningar(unittest.TestCase):
    """Länkarna i akter.js ska träffa rätt ord och alltid ha ett innehåll att visa."""

    @classmethod
    def setUpClass(cls):
        cls.data, cls.acts = value("data.js"), value("akter.js")
        cls.texts = {}

        def walk(node):
            if isinstance(node, str):
                for text in {node, *node.split("\n")}:
                    cls.texts[f"{len(text)}-{fingerprint(text)}"] = text
            else:
                for x in node.values() if isinstance(node, dict) else node if isinstance(node, list) else ():
                    walk(x)

        for name in ("lawrecords", "legacy_comments", "comment_source_entries", "prep_material", "comment_reason_sections", "transition_rules"):
            walk(cls.data[name])

    def test_varje_lank_traffar_sina_ord(self):
        for key, links in self.acts["rader"].items():
            text, end = self.texts[key.split("@")[0]], 0
            for start, stop, phrase, ids in links:
                self.assertGreaterEqual(start, end, text[:60])
                self.assertEqual(text[start:stop], phrase)
                self.assertTrue(ids)
                end = stop

    def test_varje_mal_har_innehall(self):
        versions = {row["id"]: row["versions"] for row in self.data["lawrecords"]}
        chapters = {"K" + row["c"] for row in self.data["lawrecords"]}
        for links in self.acts["rader"].values():
            for _, _, phrase, ids in links:
                for ident in ids:
                    section = ident.removeprefix("avsnitt ")
                    if section != ident and ident not in self.acts["utdrag"]:
                        # Avsnittet finns redan bland läsarens förarbeten.
                        rows = [self.data[group].get(section, {}) for group in ("comment_reason_sections", "prep_material")]
                        self.assertTrue(any(x.get("text") or x.get("excerpt") or x.get("unverified") for x in rows), ident)
                        self.assertTrue(any(x.get("url") or x.get("unverified") for x in rows), ident)
                        continue
                    own = re.fullmatch(r"2014:968#(K\w+?)(P\w+)?(?:@([\d-]+))?", ident)
                    if not own:
                        label, _, text, url = self.acts["utdrag"][ident]
                        self.assertTrue(label and text.strip(), ident)
                        self.assertTrue(url.startswith("https://"), ident)
                    elif own[2]:
                        self.assertTrue(any(v["from"] <= own[3] for v in versions[own[1] + own[2]]), (phrase, ident))
                    else:
                        self.assertIn(own[1], chapters)

    def test_hanvisning_i_parentes_foljer_lagen_som_namns(self):
        rows = [x for name, xs in self.data["legacy_comments"].items() if name == "K1aP26" for x in xs]
        ids = {i for x in rows for link in self.acts["rader"].get(f"{len(x['text'])}-{fingerprint(x['text'])}", []) for i in link[3]}
        self.assertIn("2004:297@2022:1649#K10P19", ids)
        self.assertFalse([i for i in ids if i.startswith(("2014:968#K10", "2014:968#K12"))])

    def links(self, part):
        """Länkarna i de texter som innehåller part."""
        return {
            link[2]: link[3]
            for key, links in self.acts["rader"].items()
            if part in self.texts[key.split("@")[0]]
            for link in links
        }

    def test_skalen_visar_lydelsen_fore_andringen(self):
        # Prop. 2020/21:173 beskriver 4 kap. före SFS 2021:481, som gäller från 2021-06-26.
        links = self.links("Hänvisningen omfattar dock inte 4 kap. 1 §")
        self.assertEqual(links["4 kap. 1 §"], ["2014:968#K4P1@2021-06-25"])

    def test_kommentaren_avser_direktivet_i_den_genomforda_lydelsen(self):
        # Prop. 2020/21:173 genomför direktiv (EU) 2019/2034 och avser direktiv 2013/36/EU med de ändringarna.
        text = (ROOT / "data.js").read_text("utf-8")
        data = json.JSONDecoder().raw_decode(text[text.index("{"):])[0]
        articles, seen = data["directive_articles"], 0
        for ident in ("3", "51", "53", "66", "76", "84", "86", "98", "110", "111", "114", "116", "125",
                      "128", "129", "130", "131", "143"):
            self.assertIn("02013L0036-20210628", articles["C21/" + ident]["url"], ident)
        for key, preview in data["directive_previews"].items():
            for item in preview["items"]:
                if item["id"] not in articles or not item.get("extract"):
                    continue
                lines = " ".join(" ".join(articles[item["id"]]["lines"]).split())
                for part in item["extract"]:
                    self.assertIn(" ".join(part.split()), lines, f"{key} {item['id']}")
                    seen += 1
        self.assertGreater(seen, 500)

    def test_forslag_ar_markta(self):
        for ident, (_, state, _, _) in self.acts["utdrag"].items():
            if ident.startswith(("lagrådet ", "SOU-förslag ")):
                self.assertIn("inte gällande rätt", state, ident)
        proposals = {k: v for k, v in self.acts["utdrag"].items() if k.startswith("remiss ")}
        self.assertTrue(proposals)
        for ident, (label, state, _, url) in proposals.items():
            self.assertIn("enligt lagrådsremissen", label, ident)
            self.assertIn("inte gällande rätt", state, ident)
            self.assertRegex(url, r"#page=\d+$")

    def test_avvikelser_i_kallan_anges(self):
        for ident, (_, state, _, _) in self.acts["utdrag"].items():
            if ident.startswith("not "):
                self.assertRegex(state, " · (propositionen skriver|betecknades)", ident)
