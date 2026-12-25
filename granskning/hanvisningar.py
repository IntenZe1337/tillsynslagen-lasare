"""Bygg länkar och utdrag för lagtextens hänvisningar till hela lagar, kapitel och EU-akter.

    python granskning/hanvisningar.py ../bankrattsportalen --cache MAPP [--lista]

Hänvisningar till paragrafer och artiklar finns redan i law-citations-data.js och har
företräde. Här tillkommer det som saknas där. Hänvisningarna läses ut och texten hämtas
med portalens verktyg, ordagrant från riksdagen och EU:s publikationsbyrå. Ett mål som
inte finns i källan länkas inte utan skrivs ut. Resultatet är akter.js.

I förarbetena leder hänvisningarna till den lydelse som gällde vid ändringen: den nya i
författningskommentaren och lydelsen dagen före i propositionens skäl. Mål som bara framgår
av sammanhanget står i hanvisade.py. utdrag.json innehåller paragrafer ur lagrådsremissernas
lagförslag och FFFS, ordagrant ur de PDF-filer som anges i varje rad.
"""

import argparse
import contextlib
from datetime import date, timedelta
import json
from pathlib import Path
import re
import sys

import forarbetssidor
from hanvisade import GIVEN, OWNERS

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://intenze1337.github.io/"
OWN = "2014:968"
# Kortnamn som lagen använder utan författningsnummer.
LAWS = {
    "lagen om kapitalbuffertar": "2014:966",
    "lagen om bank- och finansieringsrörelse": "2004:297",
    "lagen om värdepappersfonder": "2004:46",
    "lagen om betaltjänster": "2010:751",
    "lagen om resolution": "2015:1016",
    "konkurrenslagen": "2008:579",
    # Kortnamn i propositionerna.
    "kapitaltäckningslagen": "2006:1371",
    "buffertlagen": "2014:966",
    "tillsynslagen": OWN,
    "LBF": "2004:297",
    "LVM": "2007:528",
    "OSL": "2009:400",
    "förvaltningslagen": "2017:900",
    "penningtvättslagen": "2017:630",
    "dataskyddslagen": "2018:218",
    "filiallagen": "1992:160",
    "sparbankslagen": "1987:619",
    "förordningen om särskild tillsyn och kapitalbuffertar": "2014:993",
}
# Samma kortnamn avsåg en äldre lag i propositioner före det angivna riksmötet.
FIRST = {"2017:900": "2018/19", "2017:630": "2017/18", "2018:218": "2018/19"}
ACTS = {
    "värdepappersbolagsförordningen": "32019R2033",
    "värdepappersbolagsdirektivet": "32019L2034",
}

SOURCES = {"32014L0065": "02014L0065-20260606", "32019R2033": "02019R2033-20240109"}
# Beslut och bilagor som portalens tolk inte läser.
SPECIAL = {
    "716/2009/EG": "32009D0716#",
    "2009/78/EG": "32009D0078#",
    "bilaga I, avsnitt A": "32014L0065#h|bilaga I A",
    "bilaga I, avsnitt B": "32014L0065#h|bilaga I B",
    "bilaga 1": "32013L0036#bI",
    "avdelning I, del 6": "32013R0575#h|prt_VI.tis_I",
}
# Den kommande lydelsen av 8 kap. 12 § lagen om resolution, som 5 b kap. 7 § hänvisar till.
RESOLUTION = ("2015:1016", "K8P12", "2027-01-11")


def named_own(tool, rest):
    """Hänvisningen följs direkt av tillsynslagens namn."""
    return re.match(tool.DETAIL + r"\s*(?:i\s+)?(?:den nya )?(?:tillsynslagen|lagen \(2014:968\)|lagen om särskild tillsyn över kredit)", rest)


def lettered(tool, text, low, high, ids, council):
    """5 b kap. och andra kapitel med bokstav i propositionens skäl avser lagen själv.

    Gäller bara när ingen annan lag nämns i samma mening. Lagrådet kan avse remissens numrering.
    """
    if council or not all(re.match(r"K\d+[a-z]P", i) for i in ids):
        return False
    before = re.split(r"\.\s+(?=[A-ZÅÄÖ])|\n", text[:low])[-1]
    after = re.split(r"\.\s+(?=[A-ZÅÄÖ])|\n", text[high:])[0]
    return not tool.LAW.search(before + " | " + after) and not re.search(r"lag(?:en)?\b(?! och)", before + " " + after)


def bracketed(tool, build, text, own, council):
    """"… i lagen om bank- och finansieringsrörelse för bankaktiebolag (10 kap. 24 § och 11 kap. 1 §)".

    Paragrafer inom parentes hör till den lag som nämns närmast före i samma mening. För
    tillsynslagen räcker det att den är den lag som nämns närmast före i samma stycke.
    """
    for group in re.finditer(r"\(([^()]*§[^()]*)\)", text):
        inner = group[1]
        near = [m for m in tool.LAW.finditer(text[: group.start()]) if m["sfs"] or m["bare"]]
        if not near or tool.LAW.search(inner) or tool.EU.search(inner) or re.search("avsnitt|SFS", inner):
            continue
        sfs = near[-1]["sfs"] or tool.NAMED[near[-1]["bare"]]
        same = not re.search(r"(?<=[a-zåäö)])\.\s+(?=[A-ZÅÄÖ])|\n", text[near[-1].start() : group.start()])
        if sfs == OWN:
            # Lagrådet kan avse lagrådsremissens numrering.
            law = None if council else own
        else:
            law = build.law(sfs) if same and "prop" not in inner else None
        if not law:
            continue
        hits, chapter = [], None
        for m in tool.ATOM.finditer(inner):
            if m["kap"]:
                chapter = m["kap"].replace(" ", "")
            names = not m["kaps"] and tool.spread(m["list"] or m["alone"], law.order, chapter if sfs == OWN else m["kap"])
            ids = [f"{OWN}#{name}" if sfs == OWN else build.section(sfs, name, build.day) for name in names or []]
            if ids and all(ids):
                hits.append((group.start(1) + m.start(), m[0].rstrip(), ids))
        yield group.start(), group.end(), hits


def between(names, order):
    """"K10P18..K10P30f<" skrivs ut som paragraferna i lagens ordning."""
    for name in names:
        low, _, high = name.partition("..")
        if not high:
            yield name
            continue
        mark = "<" if high.endswith("<") else ""
        yield from (x + mark for x in order[order.index(low) : order.index(high.rstrip("<")) + 1])


def given(build, text, used, extracts):
    """Träffarna ur GIVEN i en text."""
    for place, targets, note in GIVEN:
        parts = re.split("[⟦⟧]", place)
        words = lambda x: r"\s+".join(map(re.escape, re.split(r"\s+", x)))
        for m in re.finditer("".join(f"({words(x)})" if x else "()" for x in parts), text):
            used.add(place)
            starred = any(name.endswith("*") for _, *names in targets for name in names)
            for n, (act, *names) in enumerate(targets):
                ids = []
                for name in between(names, build.order(act)):
                    before, mark = name.endswith("<"), name.endswith("*") or not starred
                    name = name.rstrip("<*")
                    if not act:
                        ident = f"{OWN}#{name}" + ("<" if before else "")
                    elif " " in act:
                        ident = f"{act}#{name}"
                        build.external[ident] = extracts[ident]
                    elif ":" in act:
                        with build.on(build.eve if before else None):
                            if name and "P" not in name:
                                ident = build.chapter(act, name[1:])
                            else:
                                ident = build.section(act, name, build.day) if name else build.act(act)
                    else:
                        ident = build.eu_target(act, name)
                    if not ident:
                        build.lost.append(f"Mål saknas: {place} · {act} {name}")
                        continue
                    if note and mark and act:
                        row = build.external[ident]
                        ident = "not " + ident
                        build.external[ident] = [row[0], f"{row[1]} · {note}", *row[2:]]
                    ids.append(ident)
                if ids:
                    yield m.start(2 * n + 2), m[2 * n + 2], ids


def annex(build, section, row, day):
    """Ett avsnitt i bilaga I till direktiv 2014/65/EU, i den lydelse som lagen anger."""
    import eurattsakter

    code = "32014L0065"
    name = eurattsakter.locked(OWN, code, row, day)
    texts = build.edition(code, name) if name else build.texts
    rows = [t for _, t in texts.load(code)[1]["bI"]]
    start = next(i for i, t in enumerate(rows) if re.match(rf"(?i)avsnitt {section}\b", t))
    end = next(i for i, t in enumerate(rows) if i > start and re.match(r"(?i)avsnitt [A-D]\b", t))
    label = f"Bilaga I, avsnitt {section}, till direktiv 2014/65/EU"
    state = f"lydelse {texts.state(code)}, som lagen hänvisar till" if name else texts.state(code)
    url = "https://eur-lex.europa.eu/legal-content/SV/TXT/?uri=CELEX:" + texts.current(code)
    return [label, state, "\n".join(rows[start + 1 : end]), url]


def fingerprint(text):
    """Samma nyckel som i app.js: längd och FNV-1a över UTF-16."""
    raw, value = text.encode("utf-16-le"), 2166136261
    for i in range(0, len(raw), 2):
        value = (value ^ int.from_bytes(raw[i : i + 2], "little")) * 16777619 & 0xFFFFFFFF
    return f"{len(raw) // 2}-{value}"


def portal(path):
    """Portalens tolk med tillsynslagens egna kortnamn."""
    sys.path.insert(0, str(path / "verktyg"))
    import eurattsakter
    import forarbeten
    import hanvisningar as tool

    for names, more, pattern in ((tool.NAMED, LAWS, "LAW"), (tool.EU_NAMED, ACTS, "EU")):
        before = "|".join(names)
        names.update(more)
        after = "|".join(sorted(names, key=len, reverse=True))
        old = getattr(tool, pattern)
        if before not in old.pattern:
            raise SystemExit("Portalens verktyg har ändrats. Kontrollera kortnamnen.")
        setattr(tool, pattern, re.compile(old.pattern.replace(before, after)))
    eurattsakter.SOURCE.update(SOURCES)
    forarbeten.SHORT += [(name, sfs, "", forarbeten.LONG) for name, sfs in LAWS.items() if name not in {x[0] for x in forarbeten.SHORT}]
    return tool, eurattsakter, forarbeten


def preparations(forarbeten, portal, cache, day, texts, data):
    """Verktyget som hämtar andra författningar i lydelsen vid ändringen."""

    class Builder(forarbeten.Builder):
        eve, before, ended, lost = "", False, {}, []

        def moment(self, day, reasons):
            super().moment(day, reasons)
            self.eve = str(date.fromisoformat(day) - timedelta(days=1))

        @contextlib.contextmanager
        def on(self, day):
            kept, self.then = self.then, day or self.then
            try:
                yield
            finally:
                self.then = kept

        def order(self, act):
            """Paragraferna i lagens ordning, även de som har upphävts."""
            law = self.law(act) if re.fullmatch(r"\d+:\d+", act) else None
            rows = [*self.archive.get(act, {}), *(law.order if law else [])]
            place = lambda x: [(int(n), x) for n, x in re.findall(r"(\d+)([a-z]?)", x)]
            return sorted(dict.fromkeys(rows), key=place)

        def law(self, sfs):
            """Lagen med de paragrafer som har upphävts på sin plats."""
            known, law = sfs in self.laws, super().law(sfs)
            if law and not known and sfs == "2004:297":
                law.order = self.order(sfs)
            return law

        def section(self, sfs, name, day):
            # 1 a kap. har de upphävda fusionsreglerna i LBF som förebild.
            with self.on(self.eve if self.before and sfs == "2004:297" else None):
                ident = super().section(sfs, name, day)
            end = self.ended.get(name)
            if ident and sfs == "2004:297" and "@" in ident and end:
                self.external[ident][1] = self.external[ident][1].split(", upphävd ")[0] + f", upphävd {end}"
            return ident

    build = Builder(cache, day, texts)
    source = (portal / "lagar" / "lbf.kallor.js").read_text("utf-8")
    history = json.JSONDecoder().raw_decode(source[source.index("{\n") :])[0]
    build.archive = forarbeten.archives(ROOT, {"lbf": history})
    for name, acts in history["history"].items():
        rows = sorted((x["effective"], bool(x.get("repeal"))) for x in acts.values() if x.get("effective") and not x.get("superseded"))
        if rows and rows[-1][1]:
            build.ended[name] = rows[-1][0]
    # Paragrafer ur SFS 2014:981 och 2014:991, som gällde till och med 2017.
    source = (ROOT / "hanvisningar.js").read_text("utf-8")
    old = json.JSONDecoder().raw_decode(source[source.index("{") :])[0]
    for sfs, name, url in (
        ("2004:46", "K2P10", "14/140981.PDF#page=1"), ("2004:46", "K2P10a", "14/140981.PDF#page=1"),
        ("2013:561", "K7P6", "14/140991.PDF#page=4"), ("2013:561", "K7P6a", "14/140991.PDF#page=4"),
    ):
        _, lines, act, *_ = old[sfs][name]
        build.archive.setdefault(sfs, {})[name] = [("2014-08-02", act, "\n".join(lines), "https://rkrattsdb.gov.se/SFSdoc/" + url, "2018-01-01")]
    return build


# Utredningar och utskottsbetänkanden med den ändringsförfattning som de ledde till.
LED_TO = {"SOU 2013:65": "2014:968", "SOU 2020:12": "2021:481", "Bet. 2025/26:FiU41": "2026:1072", "Fi2025/01199": "2026:1072"}


def passages(data, start_of):
    """[(text, paragraf, propositionens SFS, är författningskommentar, …, dag)] utan dubbletter."""
    laws, out = {}, {}
    for name, rows in data["legacy_comments"].items():
        for x in rows:
            laws[x["prop"]] = min(x["sfs"], laws.get(x["prop"], x["sfs"]), key=start_of.get)
    for name, rows in data["legacy_comments"].items():
        for x in rows:
            out.setdefault(x["text"], (name, x["sfs"], True, x.get("eu") or [], x["prop"], "kommentar", x["sfs"]))
    number = lambda x: (re.search(r"\d{4}/\d{2}:\d+", x.get("prop") or x.get("source") or "") or [""])[0]
    for x in data["comment_source_entries"].values():
        if x["kind"] == "comment":
            out.setdefault(x["text"], (x.get("targetLawId") or "", x.get("targetSfs"), bool(x.get("targetLawId")), x.get("eu") or [], number(x), "kommentar", x.get("targetSfs") or laws[number(x)]))
    for x in [*data["comment_source_entries"].values(), *data["prep_material"].values(), *data["comment_reason_sections"].values()]:
        prop = number(x)
        council = x.get("kind") == "council" or "agråd" in json.dumps([x.get(k) for k in ("kind", "label", "title", "heading", "source")], ensure_ascii=False) or "Lagrådet föreslår" in (x.get("text") or "")
        origin = json.dumps(x, ensure_ascii=False)
        act = laws.get(prop) or next((sfs for name, sfs in LED_TO.items() if name in origin), None)
        for field in ("text", "excerpt"):
            if x.get(field):
                out.setdefault(x[field], ("", laws.get(prop), False, x.get("eu") or [], prop, "lagrådet" if council else "förslag" if x.get("kind") == "bill" else "skäl", act))
    # Övergångsbestämmelserna. Paragraferna avser den lag som ändras.
    for key, x in data["transition_rules"].items():
        sfs = key.rpartition("-")[0]
        sfs = "2014:968" if sfs == "2014:969" else sfs
        out.setdefault(x["text"], ("", sfs, True, [], "", "kommentar", sfs))
    return [(text, *rest) for text, rest in out.items()]


def lines(data):
    for row in data["lawrecords"]:
        for version in row["versions"] + row["superseded"]:
            yield row, version, (version.get("text") or "").split("\n")


def main():
    cli = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    cli.add_argument("portal", type=Path)
    cli.add_argument("--cache", type=Path, required=True)
    cli.add_argument("--day", default="2026-12-24")
    cli.add_argument("--lista", action="store_true")
    cli.add_argument("--behov", type=Path, help="samla kapitel och dagar till portalens aldre_innehall.py")
    options = cli.parse_args()
    options.cache.mkdir(parents=True, exist_ok=True)
    tool, acts, forarbeten = portal(options.portal.resolve())
    source = (ROOT / "data.js").read_text("utf-8")
    data = json.loads(source[source.index("=") + 1 : source.rindex("}") + 1])
    build = tool.Builder(options.cache, options.day, acts.Texts(options.cache, day=options.day))
    own = tool.Law(OWN, tool.download(OWN, options.cache))
    # Äldre lagtext avser andra författningar i lydelsen när paragrafen fick sin lydelse.
    # Gällande och kommande lagtext avser dem i dagens lydelse, om lagen inte anger en annan.
    aid = preparations(forarbeten, options.portal.resolve(), options.cache, options.day, build.texts, data)
    found, seen, shown = {}, set(), {}
    for row, version, texts in lines(data):
        context = {}
        old = (version.get("until") or "9999") <= options.day
        source = aid if old else build
        if old:
            aid.moment(version["from"], False)
        source.place = (OWN, row["id"], version["from"])
        for text in texts:
            place = {"id": row["id"], "chapter": "K" + row["c"], "text": text}
            links, end = [], 0
            hits = source.line(text, place, own, options.day, context)
            for phrase, ident in SPECIAL.items():
                for m in re.finditer(r"(?<![\w/])" + re.escape(phrase) + r"(?!\w)", text):
                    if "h|bilaga" in ident:
                        source.external[ident] = annex(source, ident[-1], row["id"], version["from"])
                    else:
                        ident = source.eu_target(*ident.split("#"))
                        if not ident:
                            raise SystemExit("Saknas i källan: " + phrase)
                    hits.append((m.start(), phrase, [ident]))
            for start, phrase, ids in sorted(hits, key=lambda x: (x[0], -len(x[1]))):
                # Paragrafer och artiklar har redan daterade länkar i läsaren.
                if start < end or not all(re.search(r"#(?:K\d+[a-z]?|h\|.*|b[IVX]+)?$", i) for i in ids):
                    continue
                ids = list(dict.fromkeys(ids))
                links.append([start, start + len(phrase), phrase, ids])
                end = start + len(phrase)
                seen.update(ids)
            if links:
                # Samma text kan stå i flera lydelser. Länkarna följer då den lydelse som visas.
                key = fingerprint(text)
                if key in found and found[key] != links:
                    key += "@" + version["from"]
                found[key] = links
                shown[key] = (row["id"] + "@" + version["from"], links)
    build.place = aid.place = None
    # Förarbetena. Utan lagnamn är målet säkert bara i författningskommentaren till lagen själv.
    prep = (ROOT / "law-citations-prep.js").read_text("utf-8")
    regulations = json.JSONDecoder().raw_decode(prep.split("TILLSYN_PREP_REGULATIONS=", 1)[1])[0]["rows"]
    start_of = {v["sfs"]: v["from"] for row in data["lawrecords"] for v in row["versions"]}
    versions = {row["id"]: row["versions"] for row in data["lawrecords"]}
    every = tool.Law.__new__(tool.Law)
    every.sfs, every.chapters = OWN, {row["c"]: 1 for row in data["lawrecords"]}
    every.order = [row["id"] for row in data["lawrecords"]]
    extracts = json.loads((ROOT / "granskning" / "utdrag.json").read_text("utf-8"))
    for _, targets, _ in GIVEN:
        for act, *names in targets:
            if act.startswith("tillsynslagen "):
                # En egen paragraf som förarbetet anger med fel nummer. Lydelsen är den som gällde den dagen.
                day = act.split()[1]
                for name in names:
                    text = next(v["text"] for v in versions[name] if v["from"] == day)
                    extracts[f"{act}#{name}"] = [f"{tool.number(name)} tillsynslagen", f"lydelse från {day}", text, "https://data.riksdagen.se/dokument/sfs-2014-968.html"]
    prepared, used = 0, set()
    pages, own_text = forarbetssidor.Sources(options.cache), {}
    known = {key for group in ("prep_material", "comment_reason_sections") for key, x in data[group].items() if x.get("text") or x.get("excerpt") or x.get("unverified")}
    # Målet för en felskriven hänvisning i prop. 2020/21:36, se hanvisade.py.
    extracts["avsnitt 2018/19:150#11.2"] = pages.external[pages.section("2018/19:150", "11.2", known)]
    entries = {**data["comment_source_entries"], **data["prep_material"]}
    owned = {entries[key]["text"]: target for key, target in OWNERS.items()}
    for row in data["lawrecords"]:
        # En ändring som ersattes innan den trädde i kraft.
        for v in row["superseded"]:
            for x in data["legacy_comments"].get(row["id"], []):
                if x["sfs"] == v["sfs"] and not any(o["sfs"] == v["sfs"] for o in row["versions"]):
                    name = re.sub(r"K(\d+)([a-z]?)P(\d+)([a-z]?)", lambda m: f"{m[1]} {m[2]} kap. {m[3]} {m[4]} §".replace("  ", " "), row["id"])
                    extracts[f"ersatt {row['id']}@{v['sfs']}"] = [f"{name} tillsynslagen enligt SFS {v['sfs']}", "trädde inte i kraft i denna lydelse", v["text"], x["url"]]
                    owned[x["text"]] = ("ersatt", f"{row['id']}@{v['sfs']}")

    def dated(ident, day, reasons):
        """Paragrafen i lydelsen den dagen. En ny paragraf som skälen nämner visas i sin första lydelse."""
        name, _, fixed = ident.split("#")[-1].partition("@")
        at = lambda x: any(v["from"] <= x < (v.get("until") or "9999") and v.get("text") and v.get("change") != "repeal" for v in versions[name])
        eve = str(date.fromisoformat(day) - timedelta(days=1))
        early = reasons or name.endswith("<")
        found = next((x for x in ([fixed] if fixed else [eve, day] if early else [day]) if at(x)), None)
        later = [v["from"] for v in versions[name] if v["from"] > day and v.get("text")]
        # En paragraf kan träda i kraft senare än resten av ändringslagen.
        found = found or (min(later) if later and not fixed else None)
        return found and f"{OWN}#{name}@{found}"

    for text, name, sfs, comment, eu, prop, kind, act in passages(data, start_of):
        council = kind == "lagrådet"
        key = fingerprint(text)
        taken = [(a, b) for a, b, *_ in [*eu, *regulations.get(key, [])]]
        links, context, at, named = [], {}, 0, set()
        chapter = (re.match(r"K(\w+?)P", name) or ["", ""])[1]
        if not act:
            raise SystemExit("Ändringsförfattning saknas för: " + text[:80])
        day = start_of[act]
        forarbeten.names("tillsyn", day)
        if day >= "2018-07-01":
            tool.NAMED["FL"] = "2018:672"
        # Kommentarerna till andra lagar beskriver, liksom lagförslagen, den nya lydelsen.
        reasons = kind in ("skäl", "lagrådet")
        aid.moment(day, reasons)
        aid.before = chapter == "1a" and sfs == "2026:1072"
        for part in re.split(r"(\n{2,})", text):
            flat = part.replace("[", "(").replace("]", ")")
            place = {"id": name or "förarbete", "chapter": "K" + chapter, "text": part}
            hits = aid.line(flat, place, every, options.day, context)
            sure = set()
            for low, high, better in bracketed(tool, aid, flat, every, council):
                hits = [x for x in hits if not low < x[0] < high or "#" in x[2][0] and not better] + better
                sure.update(start for start, _, ids in better if ids[0].startswith(OWN + "#"))
            fixed = list(given(aid, flat, used, extracts))
            hits = [x for x in hits if not any(a < x[0] + len(x[1]) and x[0] < a + len(p) for a, p, _ in fixed)] + fixed
            settled = {a for a, _, _ in fixed}
            for start, phrase, ids in sorted(hits, key=lambda x: (x[0], -len(x[1]))):
                low, high = at + start, at + start + len(phrase)
                own = any("#" not in i or re.match(OWN + r"[^#]*#K\w+P", i) for i in ids)
                if own:
                    if not (start in settled or start in sure or sfs in start_of and (
                        comment or named_own(tool, text[high:]) or lettered(tool, text, low, high, ids, council)
                    )):
                        continue
                    early = start not in settled and (reasons or bool(re.search(r"[Nn]uvarande $", text[:low])))
                    marks = ["<" if i.endswith("<") else "" for i in ids]
                    ids = [dated(i.rstrip("<"), day, early or bool(m)) for i, m in zip(ids, marks)]
                    if re.search(r"\d(?: ?[a-z])?\s*[-–]\s*\d", phrase) and ids[0] and ids[-1]:
                        # Paragrafer som inte fanns inom intervallet den dagen utelämnas.
                        ids = [i for i in ids if i]
                    if not all(ids):
                        continue
                if start in settled and all(re.match(OWN + r"#K\w+<?$", i) and "P" not in i for i in ids):
                    # Hela kapitel i lydelsen den dagen. Läsaren visar ett senare kapitel från dess första dag.
                    at_day = str(date.fromisoformat(day) - timedelta(days=1)) if ids[0].endswith("<") else day
                    ids = [f"{i.rstrip('<')}@{at_day}" for i in ids]
                    empty = [i for i in ids if not any(
                        name.startswith(i[len(OWN) + 1 :].partition("@")[0] + "P") and at_day < (v.get("until") or "9999") and v.get("text")
                        for name, rows in versions.items() for v in rows
                    )]
                    if empty:
                        raise SystemExit(f"Kapitlet finns inte från {at_day}: {empty}")
                elif any(i.startswith(OWN) and not re.search("#K.+P", i) for i in ids):
                    continue
                if any(prop[:7] < FIRST.get(re.sub("^not ", "", i)[:8], "") for i in ids) and start not in settled:
                    continue
                if any(a < high and low < b for a, b in taken):
                    continue
                # Ett kortnamn som återkommer länkas en gång per utdrag.
                if ids[0].endswith("#") and not re.search(r"\d", phrase):
                    if ids[0] in named:
                        continue
                    named.add(ids[0])
                taken.append((low, high))
                links.append([low, high, text[low:high], list(dict.fromkeys(ids))])
                seen.update(ids)
            at += len(part)
        # Lagen själv nämnd med nummer visas med sin första paragraf.
        for m in re.finditer(r"[Ll]agen\s+\(2014:968\)", text):
            if not any(a < m.end() and m.start() < b for a, b in taken):
                taken.append(m.span())
                links.append([*m.span(), m[0], [dated("K1P1", day, reasons)]])
        for start, phrase, ids in pages.links(text, prop, known, extracts):
            low, high = start, start + len(phrase)
            if not any(a < high and low < b for a, b in taken):
                taken.append((low, high))
                links.append([low, high, phrase, ids])
                seen.update(i for i in ids if i in pages.external)
        if text in owned:
            act_of, target = owned[text]
            if ":" in act_of and " " not in act_of:
                now = aid.section(act_of, target, day)
                with aid.on(aid.eve):
                    before = aid.section(act_of, target, day)
                idents = [now, before]
            else:
                idents = [f"{act_of}{' ' if act_of == 'ersatt' else '#'}{target}"]
                aid.external[idents[0]] = extracts[idents[0]]
            if not idents[0]:
                raise SystemExit(f"Paragrafen saknas: {act_of} {target}")
            own_text[key] = [i for i in idents if i]
            seen.update(own_text[key])
        if links:
            links.sort()
            found[key] = links
            shown[text] = ("förarbete " + name + " " + act, links)
            prepared += len(links)
    unused = [place for place, _, _ in GIVEN if place not in used]
    if unused or aid.lost:
        raise SystemExit("\n".join(["Oanvända rader i hanvisade.py:", *unused, *dict.fromkeys(aid.lost)]))
    if options.behov:
        forarbeten.note_wanted(aid, options.behov)
    print(prepared, "i förarbetena")
    ident = build.section(*RESOLUTION)
    if not ident or not ident.endswith("@" + RESOLUTION[2]):
        raise SystemExit("Den kommande lydelsen av 8 kap. 12 § lagen om resolution saknas.")
    seen.add(ident)
    external = {}
    for ident in sorted(seen):
        if ident.startswith(OWN + "#"):
            continue
        label, state, text, url = (build.external.get(ident) or aid.external.get(ident) or pages.external[ident])
        external[ident] = [label, state, text, url if url.startswith("http") else SITE + url]
    out = {"rader": found, "egna": own_text, "utdrag": external}
    (ROOT / "akter.js").write_text(
        "// Skapad av granskning/hanvisningar.py. Utdragen är ordagranna.\nwindow.TILLSYN_AKTER="
        + json.dumps(out, ensure_ascii=False, indent=0) + ";\n",
        "utf-8", newline="\n",
    )
    print(sum(map(len, found.values())), "hänvisningar,", len(external), "utdrag")
    print("\n".join(dict.fromkeys(build.missing + aid.missing + pages.missing)))
    if options.lista:
        for ident, links in shown.values():
            for start, _, phrase, ids in links:
                print(ident, start, repr(phrase), *ids)


if __name__ == "__main__":
    main()
