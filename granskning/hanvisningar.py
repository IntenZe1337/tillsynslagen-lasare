"""Bygg länkar och utdrag för lagtextens hänvisningar till hela lagar, kapitel och EU-akter.

    python granskning/hanvisningar.py ../bankrattsportalen --cache MAPP [--lista]

Hänvisningar till paragrafer och artiklar finns redan i law-citations-data.js och har
företräde. Här tillkommer det som saknas där. Hänvisningarna läses ut och texten hämtas
med portalens verktyg, ordagrant från riksdagen och EU:s publikationsbyrå. Ett mål som
inte finns i källan länkas inte utan skrivs ut. Resultatet är akter.js.
"""

import argparse
import json
from pathlib import Path
import re
import sys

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


def bracketed(tool, build, text, day):
    """"… i lagen om bank- och finansieringsrörelse för bankaktiebolag (10 kap. 24 § och 11 kap. 1 §)".

    Paragrafer inom parentes hör till den lag som samma mening nämner före parentesen.
    """
    for group in re.finditer(r"\(([^()]*§[^()]*)\)", text):
        inner = group[1]
        before = re.split(r"(?<=[a-zåäö)])\.\s+(?=[A-ZÅÄÖ])|\n", text[: group.start()])[-1]
        laws = [m for m in tool.LAW.finditer(before) if m["sfs"] or m["bare"]]
        if not laws or tool.LAW.search(inner) or tool.EU.search(inner) or re.search("prop|avsnitt|SFS", inner):
            continue
        sfs = laws[-1]["sfs"] or tool.NAMED[laws[-1]["bare"]]
        law = sfs != OWN and build.law(sfs)
        if not law:
            continue
        hits = []
        for m in tool.ATOM.finditer(inner):
            names = not m["kaps"] and tool.spread(m["list"] or m["alone"], law.order, m["kap"])
            ids = [build.section(sfs, name, day) for name in names or []]
            if ids and all(ids):
                hits.append((group.start(1) + m.start(), m[0].rstrip(), ids))
        yield group.start(), group.end(), hits


def annex(texts, section):
    """Ett avsnitt i bilaga I till direktiv 2014/65/EU."""
    code = "32014L0065"
    rows = [t for _, t in texts.load(code)[1]["bI"]]
    start = next(i for i, t in enumerate(rows) if re.match(rf"(?i)avsnitt {section}\b", t))
    end = next(i for i, t in enumerate(rows) if i > start and re.match(r"(?i)avsnitt [A-D]\b", t))
    url = "https://eur-lex.europa.eu/legal-content/SV/TXT/?uri=CELEX:" + SOURCES[code]
    name = f"Bilaga I, avsnitt {section}, till direktiv 2014/65/EU"
    return [name, texts.state(code), "\n".join(rows[start + 1 : end]), url]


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
    return tool, eurattsakter


def last_wording(portal, name):
    """[SFS, ikraftträdande, text] för en upphävd paragraf i LBF, ur portalens SFS-utdrag."""
    source = (portal / "lagar" / "lbf.kallor.js").read_text("utf-8")
    acts = json.JSONDecoder().raw_decode(source[source.index("{\n") :])[0]["history"].get(name, {})
    rows = [(x["effective"], act, x["extract"]) for act, x in acts.items() if x.get("extract") and x.get("effective") and not x.get("superseded")]
    ended = [x["effective"] for x in acts.values() if x.get("repeal")]
    return (*max(rows), max(ended)) if rows and ended else None


def passages(data):
    """[(text, paragraf, propositionens SFS, är författningskommentar)] utan dubbletter."""
    laws, out = {}, {}
    for name, rows in data["legacy_comments"].items():
        for x in rows:
            laws.setdefault(x["prop"], x["sfs"])
            out.setdefault(x["text"], (name, x["sfs"], True, x.get("eu") or [], x["prop"], False))
    number = lambda x: (re.search(r"\d{4}/\d{2}:\d+", x.get("prop") or x.get("source") or "") or [""])[0]
    for x in data["comment_source_entries"].values():
        if x["kind"] == "comment":
            out.setdefault(x["text"], (x.get("targetLawId") or "", x.get("targetSfs"), bool(x.get("targetLawId")), x.get("eu") or [], number(x), False))
    for x in [*data["comment_source_entries"].values(), *data["prep_material"].values(), *data["comment_reason_sections"].values()]:
        prop = number(x)
        council = x.get("kind") == "council" or "agråd" in json.dumps([x.get(k) for k in ("kind", "label", "title", "heading", "source")], ensure_ascii=False) or "Lagrådet föreslår" in (x.get("text") or "")
        for field in ("text", "excerpt"):
            if x.get(field):
                out.setdefault(x[field], ("", laws.get(prop), False, x.get("eu") or [], prop, council))
    return [(text, *rest) for text, rest in out.items()]


def lines(data):
    for row in data["lawrecords"]:
        for version in row["versions"] + row["superseded"]:
            yield row, (version.get("text") or "").split("\n")


def main():
    cli = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    cli.add_argument("portal", type=Path)
    cli.add_argument("--cache", type=Path, required=True)
    cli.add_argument("--day", default="2026-12-24")
    cli.add_argument("--lista", action="store_true")
    options = cli.parse_args()
    options.cache.mkdir(parents=True, exist_ok=True)
    tool, acts = portal(options.portal.resolve())
    source = (ROOT / "data.js").read_text("utf-8")
    data = json.loads(source[source.index("=") + 1 : source.rindex("}") + 1])
    build = tool.Builder(options.cache, options.day, acts.Texts(options.cache))
    own = tool.Law(OWN, tool.download(OWN, options.cache))
    found, seen, shown = {}, set(), {}
    for row, texts in lines(data):
        context = {}
        for text in texts:
            place = {"id": row["id"], "chapter": "K" + row["c"], "text": text}
            links, end = [], 0
            hits = build.line(text, place, own, options.day, context)
            for phrase, ident in SPECIAL.items():
                for m in re.finditer(r"(?<![\w/])" + re.escape(phrase) + r"(?!\w)", text):
                    card = annex(build.texts, ident[-1]) if "|" in ident else build.texts.card(*ident.split("#"))
                    if not card:
                        raise SystemExit("Saknas i källan: " + phrase)
                    build.external[ident] = card
                    hits.append((m.start(), phrase, [ident]))
            for start, phrase, ids in sorted(hits, key=lambda x: (x[0], -len(x[1]))):
                # Paragrafer och artiklar har redan daterade länkar i läsaren.
                if start < end or not all(re.search(r"#(?:K\d+[a-z]?|h\|.*)?$", i) for i in ids):
                    continue
                ids = list(dict.fromkeys(ids))
                links.append([start, start + len(phrase), phrase, ids])
                end = start + len(phrase)
                seen.update(ids)
            if links:
                found[fingerprint(text)] = links
                shown[text] = (row["id"], links)
    # Förarbetena. Utan lagnamn är målet säkert bara i författningskommentaren till lagen själv.
    prep = (ROOT / "law-citations-prep.js").read_text("utf-8")
    regulations = json.JSONDecoder().raw_decode(prep.split("TILLSYN_PREP_REGULATIONS=", 1)[1])[0]["rows"]
    start_of = {v["sfs"]: v["from"] for row in data["lawrecords"] for v in row["versions"]}
    first = {row["id"]: min(v["from"] for v in row["versions"]) for row in data["lawrecords"] if row["versions"]}
    every = tool.Law.__new__(tool.Law)
    every.sfs, every.chapters = OWN, {row["c"]: 1 for row in data["lawrecords"]}
    every.order = [row["id"] for row in data["lawrecords"]]
    prepared = 0
    for text, name, sfs, comment, eu, prop, council in passages(data):
        key = fingerprint(text)
        taken = [(a, b) for a, b, *_ in [*eu, *regulations.get(key, [])]]
        links, context, at, named = [], {}, 0, set()
        chapter = (re.match(r"K(\w+?)P", name) or ["", ""])[1]
        for part in re.split(r"(\n{2,})", text):
            place = {"id": name or "förarbete", "chapter": "K" + chapter, "text": part}
            hits = build.line(part.replace("[", "(").replace("]", ")"), place, every, options.day, context)
            for low, high, better in bracketed(tool, build, part, options.day):
                hits = [x for x in hits if not low < x[0] < high] + better
            for start, phrase, ids in sorted(hits, key=lambda x: (x[0], -len(x[1]))):
                low, high = at + start, at + start + len(phrase)
                own = any("#" not in i or i.startswith(OWN) for i in ids)
                if own:
                    if any("#" in i for i in ids) or not sfs or sfs not in start_of or not (
                        comment or named_own(tool, text[high:]) or lettered(tool, text, low, high, ids, council)
                    ):
                        continue
                    # En paragraf kan träda i kraft senare än resten av ändringslagen.
                    ids = [f"{OWN}#{i}@{max(start_of[sfs], first[i])}" for i in ids]
                if any(prop[:7] < FIRST.get(i.split("#")[0], "") for i in ids):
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
        if links:
            found[key] = links
            shown[text] = ("förarbete " + name, links)
            prepared += len(links)
    print(prepared, "i förarbetena")
    ident = build.section(*RESOLUTION)
    if not ident or not ident.endswith("@" + RESOLUTION[2]):
        raise SystemExit("Den kommande lydelsen av 8 kap. 12 § lagen om resolution saknas.")
    seen.add(ident)
    external = {}
    for ident in sorted(seen):
        if ident.startswith(OWN + "#"):
            continue
        label, state, text, url = build.external[ident]
        if ident.startswith("2004:297#") and text.startswith("Har upphävts"):
            old = last_wording(options.portal.resolve(), ident.split("#")[1])
            if old:
                state, text = f"upphävd {old[3]}, sista lydelse enligt SFS {old[1]}", old[2]
        external[ident] = [label, state, text, url if url.startswith("http") else SITE + url]
    out = {"rader": found, "utdrag": external}
    (ROOT / "akter.js").write_text(
        "// Skapad av granskning/hanvisningar.py. Utdragen är ordagranna.\nwindow.TILLSYN_AKTER="
        + json.dumps(out, ensure_ascii=False, indent=0) + ";\n",
        "utf-8", newline="\n",
    )
    print(sum(map(len, found.values())), "hänvisningar,", len(external), "utdrag")
    print("\n".join(dict.fromkeys(build.missing)))
    if options.lista:
        for ident, links in shown.values():
            for start, _, phrase, ids in links:
                print(ident, start, repr(phrase), *ids)


if __name__ == "__main__":
    main()
