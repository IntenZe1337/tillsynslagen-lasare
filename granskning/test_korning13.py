"""Körning 13. Förordningshänvisningar i de lagrade förarbetsutdragen."""
import base64
from collections import Counter
import re
import unittest

from index import ROOT, js_json


def text_key(text):
    """Samma FNV-1a över UTF-16-kodenheter som i regulationLinks."""
    raw = text.encode("utf-16-le")
    h = 2166136261
    for i in range(0, len(raw), 2):
        h = ((h ^ (raw[i] | raw[i+1] << 8)) * 16777619) & 0xffffffff
    return f"{len(raw)//2}-{h}"


def passages(obj):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in ("text", "excerpt", "title", "heading") and isinstance(v, str) and "artik" in v.lower():
                yield v, obj if k in ("text", "excerpt") else {}
            elif isinstance(v, (list, dict)):
                yield from passages(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from passages(v)


class Forordningar(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        data = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")
        cls.pool = {}
        for field in ("legacy_comments", "prep_material", "comment_reason_sections", "comment_source_entries"):
            for text, obj in passages(data[field]):
                cls.pool.setdefault(text_key(text), []).append((text, obj))
        cls.reg = js_json((ROOT / "law-citations-prep.js").read_text(encoding="utf-8"),
                          "window.TILLSYN_PREP_REGULATIONS=")
        cls.refs = cls.reg["refs"]
        cls.arts = cls.reg["articles"]

    def test_offsets_and_overlaps(self):
        seen = []
        self.assertEqual(len(self.reg["rows"]), 99)
        for key, rows in self.reg["rows"].items():
            self.assertEqual(len({t for t, _ in self.pool[key]}), 1)
            for text, obj in self.pool[key]:
                raw = text.encode("utf-16-le")
                end = 0
                for lo, hi, rid in rows:
                    self.assertLessEqual(end, lo)
                    self.assertLess(lo, hi)
                    self.assertEqual(raw[2*lo:2*hi].decode("utf-16-le"), self.refs[rid]["label"])
                    for name in ("eu", "reasonRefs", "sourceRefs"):
                        for start, stop, *_ in obj.get(name, []):
                            self.assertTrue(stop <= lo or start >= hi, (rid, name))
                    end = hi
            seen.extend(rid for _, _, rid in rows)
        self.assertCountEqual(seen, list(self.refs))
        self.assertEqual(Counter(r["code"] for r in self.refs.values()), {"CRR": 182, "IFR": 97})

    def test_article_versions_and_ranges(self):
        used = set()
        later = []
        for rid, ref in self.refs.items():
            self.assertTrue(ref["items"])
            for item in ref["items"]:
                used.add(item["id"])
                stamp, num = item["id"].split("/")
                self.assertEqual(ref["code"] == "IFR", stamp in ("20191205", "20240109"))
                if ref["date"] and stamp > ref["date"].replace("-", ""):
                    later.append((rid, num))
                a = self.arts[item["id"]]
                self.assertTrue(a["title"] and a["lines"])
                self.assertTrue(a["fragment"].startswith(("art_"+num, "id-", ":~:text=Artikel%20"+num+",")))
                end = 0
                for lo, offset, hi in item.get("marks", []):
                    self.assertTrue(end <= lo < hi <= len(a["lines"]), rid)
                    self.assertTrue(0 <= offset < len(a["lines"][lo]), rid)
                    end = hi
        self.assertEqual(len(later), 18)
        self.assertEqual(set(self.arts), used)
        self.assertEqual(len(used), 449)
        self.assertEqual([x["id"] for x in self.refs["reg243"]["items"]],
                         [f"20130628/{i}" for i in range(92, 387)])
        self.assertIn("20260101/433c", [x["id"] for x in self.refs["reg383"]["items"]])

    def marked(self, rid, idx=0):
        item = self.refs["reg"+str(rid)]["items"][idx]
        lines = self.arts[item["id"]]["lines"]
        return " ".join(" ".join(lines[lo:hi])[offset:] for lo, offset, hi in item["marks"])

    def test_same_number_different_act_or_date(self):
        self.assertIn("clearingmedlem", self.marked(12))
        self.assertIn("eller ett värdepappersföretag", self.marked(164))
        self.assertIn("auktoriserats enligt artikel 8", self.marked(176))
        self.assertEqual(self.refs["reg70"]["items"][1]["id"], "20230628/104a")
        self.assertIn("Omklassificering", self.arts["20230628/104a"]["title"])
        self.assertIn("bruttosoliditetsbuffert", self.marked(39))
        self.assertIn("offentligt utvecklingskreditinstitut", self.marked(220))

    def test_points_and_subpoints(self):
        self.assertTrue(self.marked(24).startswith("i) Det finns ingen preferens"))
        self.assertTrue(self.marked(325).startswith("v) De villkor"))
        self.assertTrue(self.marked(150).startswith("a) i avdelning III"))
        self.assertNotIn("b) vid tillämpningen", self.marked(150))
        self.assertIn("volatilitetsjustering", self.marked(137))
        self.assertIn("Led 3 ska ersättas", self.marked(165))
        self.assertIn("kreditförpliktelser", self.marked(119))
        self.assertEqual(self.refs["reg240"]["label"], "artikel 4.22")
        self.assertIn("4.1 led 22", self.refs["reg240"]["note"])
        self.assertTrue(self.marked(240).startswith("(22) holdingföretag med blandad verksamhet"))

    def test_offline_assets(self):
        assets = self.reg["assets"]
        self.assertNotIn("Bild saknas", str(self.arts))
        used = set(re.findall("⟦([^⟧]+)⟧", str(self.arts)+str(assets)))
        self.assertEqual(used, set(assets))
        for key, asset in assets.items():
            if key.startswith("F"):
                self.assertTrue(base64.b64decode(asset, validate=True).startswith(b"\xff\xd8"))
            if key.startswith("T"):
                self.assertTrue(asset)
                for row in asset:
                    self.assertTrue(row)
                    for _, h, w in row:
                        self.assertGreaterEqual(min(h, w), 1)

    def test_continuations(self):
        data = js_json((ROOT / "data.js").read_text(encoding="utf-8"), "window.TILLSYN=")
        for section in ("2020/21:173/7.2", "2020/21:173/11.3", "2020/21:36/11.2.2"):
            short = data["comment_reason_sections"][section]["excerpt"]
            full = data["prep_material"][section]["text"]
            self.assertTrue(full.startswith(short))
            self.assertTrue(any(lo >= len(short.encode("utf-16-le"))//2
                                for lo, _, _ in self.reg["rows"][text_key(full)]))
