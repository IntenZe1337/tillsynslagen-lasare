"""Bygg tillsynslagsläsarens reproducerbara granskningsindex (Python 3.10+)."""
import argparse
from collections import Counter, defaultdict
import csv
import hashlib
from html import unescape
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
PAGES = "https://intenze1337.github.io/tillsynslagen-lasare/"
CSV_FIELDS = {
    "kallor": "id typ beteckning url alternativa_lankar",
    "lydelser": "id paragraf kapitel overordnad_rubrik rubrik sfs dokument_sfs fran till change url soklank text_sha256",
    "passager": "id kalla typ talare sida_tom sida_fran avsnitt url text_sha256",
    "kopplingar": "id paragraf lydelse passage kalltyp ursprung citatoverskrift omfang kalla_avvikelse",
    "tackning": "id kalla underlag sfs omfang indexstatus granskningsstatus",
}


def stable(*parts):
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:24]


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest() if text else ""


def fail(condition, message):
    if not condition:
        raise ValueError(message)


def original(url):
    return url.split("#", 1)[0] if url else ""


def txt(html):
    return " ".join(unescape(re.sub("<[^>]+>", " ", html)).split())


def pdf_page(url):
    m = re.search(r"#page=(\d+)$", url)
    return int(m[1]) if m else None


def js_json(raw, marker):
    fail(raw.count(marker) == 1, f"Förväntade en datadeklaration: {marker}")
    return json.JSONDecoder().raw_decode(raw.split(marker, 1)[1].lstrip())[0]


def data_at(ref, path):
    return subprocess.check_output(["git", "show", f"{ref}:{path}"], cwd=ROOT, stderr=subprocess.DEVNULL).decode()


def source_key(label, url):
    celex = re.search(r"CELEX[:=]([A-Z0-9-]+)", unquote(url or ""), re.I)
    if celex:
        return "celex:" + celex[1].upper(), "EU-rättsakt", celex[1].upper()
    for pat, key, kind in [
        (r"\bProp\.\s*(\d{4}/\d{2}:\d+)", "prop", "Proposition"),
        (r"\bBet\.\s*(\d{4}/\d{2}:[A-Za-z]+\d+)", "bet", "Utskottsbetänkande"),
        (r"\bRskr\.\s*(\d{4}/\d{2}:\d+)", "rskr", "Riksdagsskrivelse"),
        (r"\bSFS\s+(\d{4}:\d+)", "sfs", "Författning"),
        (r"\bSOU\s+(\d{4}:\d+)", "sou", "SOU"),
        (r"\bDs\s+(\d{4}:\d+)", "ds", "Ds"),
    ]:
        m = re.search(pat, label, re.I)
        if m:
            return f"{key}:{m[1]}", kind, m[1]
    if "Lagråd" in label:
        # Keep distinct opinions distinct, including those cited by appendix only.
        return "lr:" + stable(original(url), label), "Lagrådsyttrande", label
    return "ovr:" + stable(original(url), label.split(" · ")[0]), "Övrig källa", label


def extract(data, supplements, html, registry, tables=None):
    documents, versions, passages, links, coverage = {}, {}, {}, {}, {}
    observations = []
    by_comment, by_row_sfs = defaultdict(list), defaultdict(list)

    def document(label, url="", **meta):
        key, kind, name = source_key(label, url)
        row = documents.setdefault(key, dict(id=key, typ=kind, beteckning=name,
                                            url=original(url), alternativa_lankar=[]))
        base = original(url)
        if base:
            fail(urlsplit(base).scheme == "https" and urlsplit(base).hostname, f"Ogiltig URL: {base}")
            if not row["url"]:
                row["url"] = base
            if row["url"] != base and base not in row["alternativa_lankar"]:
                row["alternativa_lankar"].append(base)
        row.update(meta)
        return key

    def passage(kind, item, label=None, section="", speaker=None, variant=""):
        url = item.get("url") or ""
        title = item.get("title") or item.get("heading") or ""
        label = label or item.get("source") or ""
        key = document(label, url) if label or url else None
        section = section or item.get("sec", "")
        p, q = item.get("page"), item.get("end")
        fail(not (p and q and int(p) > int(q)), f"Sidintervall: {label} {p}–{q}")
        ident = "p:" + stable(kind, key, section, p, q, title, variant)
        body = item.get("text") or item.get("excerpt") or "\n".join(item.get("lines", []))
        info = dict(id=ident, kalla=key, typ=kind, talare=speaker, rubrik=title,
                    sida_fran=p, sida_tom=q, avsnitt=section, url=url, text_sha256=digest(body),
                    oidentifierad=bool(item.get("unverified")),
                    sammanfattning=bool(item.get("summary")), anmarkning=item.get("note") or None,
                    sidparameter_i_lank=pdf_page(url), lydelsedatum_i_kallan=item.get("when"),
                    lasarens_utdrag=body or None)
        if ident in passages:
            fail(passages[ident]["text_sha256"] == info["text_sha256"],
                 f"Kollision för två olika passager: {label} {title} {p}; välj en exaktare locator.")
        else:
            passages[ident] = info
        return ident

    def link(row, version, p, kind, origin, **meta):
        semantic_extra = [meta.get(k, "") for k in ("via_kommentar", "citatoverskrift", "omfang", "referenstyp")]
        if origin == "Uttrycklig hänvisning i regeringens överväganden":
            semantic_extra.append(meta.get("via_passage"))
        stem = stable(row, version, p, kind, origin, semantic_extra)
        ident = "k:" + stem
        item = dict(id=ident, paragraf=row, lydelse=version, passage=p,
                    kalltyp=kind, ursprung=origin, **meta)
        if ident in links:
            fail(links[ident] == item,
                 f"Dubbla kopplingar med olika metadata: {row} {version} {p} {kind}")
        links[ident] = item

    for number, item in data["register"].items():
        document("SFS " + number, item["url"])
    for prop, entry in data["props"].items():
        document("Prop. " + prop, "https://data.riksdagen.se/dokument/" + entry["id"] + ".html")
        document("Prop. " + prop, entry["url"])

    cat = html.split('<section class="catalog"', 1)
    fail(len(cat) == 2, "Förarbetsförteckningen saknas i index.html.")
    cat = cat[1].split("</section>", 1)[0]
    anchors = re.findall(r'<a href="([^"]+)"[^>]*>(.*?)</a>', cat, re.S)
    cat_urls = {txt(title).lower(): unescape(url) for url, title in anchors}
    for ref, item in registry["sfs"].items():
        sid = "sfs:" + ref
        coverage["reg:" + sid] = dict(id="reg:" + sid, kalla=sid, sfs=[ref],
                                     underlag="SFS-registret", original=registry["original"],
                                     omfang=item["forarbeten_enligt_registret"])
        for typ, number in item["referenser"].items():
            label = {"prop":"Prop.", "bet":"Bet.", "rskr":"Rskr."}[typ] + " " + number
            url = cat_urls.get(label.lower(), "")
            src = document(label, url)
            ident = "reg:" + src
            coverage.setdefault(ident, dict(id=ident, kalla=src, sfs=[], underlag="SFS-registret",
                                            original=registry["original"], omfang=""))["sfs"].append(ref)

    for code, block in re.findall(r'<li id="forarbete-([A-Z]\d+)">(.*?)</li>', cat, re.S):
        head = re.search(r'<h3>\s*<a href="([^"]+)"[^>]*>(.*?)</a>\s*</h3>', block, re.S)
        fail(head is not None, f"Saknar källa i förarbetsförteckningen: {code}")
        url, label = unescape(head[1]), txt(head[2])
        src = document(label, url)
        scope = re.search(r'<p class="catalog-scope">(.*?)</p>', block, re.S)
        coverage["kat:" + code] = dict(id="kat:" + code, kalla=src,
                                      sfs=[], underlag="Förarbetsförteckningen",
                                      original=url, omfang=txt(scope[1]) if scope else "",
                                      ledtradar=[txt(p) for p in re.findall(r"<p>(.*?)</p>", block, re.S)])
    # Retain catalogue-only links to opinions/appendices even if not mapped to a provision.
    prop_ctx = None
    for url, title in anchors:
        label = txt(title)
        if re.fullmatch(r"Prop\. \d{4}/\d{2}:\d+", label):
            prop_ctx = label
        if label == "Lagrådets yttrande" and prop_ctx and url.startswith("https://"):
            src = document("Lagrådets yttrande via " + prop_ctx, unescape(url), indirekt_lank=True)
            ident = "kat:" + src
            coverage[ident] = dict(id=ident, kalla=src, sfs=[], underlag="Förarbetsförteckningen",
                                   original=unescape(url), omfang=prop_ctx)
    fail(len([k for k in coverage if re.fullmatch(r"kat:[A-Z]\d+", k)]) >= 45,
         "Förväntade att hela förarbetsförteckningen kunde läsas.")

    records = {row["id"]: row for row in data["lawrecords"]}
    for row in data["lawrecords"]:
        rid = row["id"]
        for v in row["versions"] + row["superseded"]:
            ident = f"{rid}/{v['sfs']}"
            fail(ident not in versions, f"Lydelsen är inte unik: {ident}")
            key = v.get("commentKey")
            sfs = v.get("commentSfs")
            versions[ident] = dict(id=ident, paragraf=rid, kapitel=row["c"], nummer=row["n"],
                                  rubrik=v["h"], rubrikhistorik=v.get("hh"), sfs=v["sfs"], dokument_sfs=v.get("docSfs"),
                                  fran=v.get("from"), till=v.get("until"), change=v["change"],
                                  sida_i_sfs=v.get("page"), url=v.get("url"), textlank=v.get("textUrl"),
                                  text_sha256=digest(v["text"]), lasarens_text=v["text"],
                                  soklank=(None if v["change"] in ("repeal","superseded") else
                                           f"{PAGES}?lydelse={v['from']}#{rid}"),
                                  historiklank=f"{PAGES}#{rid}~versions", lasarvy_paragraf_id=rid,
                                  kommentarsnyckel=key, kommentar_sfs=sfs)
            if v.get("parentHeading"):
                versions[ident]["overordnad_rubrik"] = v["parentHeading"]
            by_row_sfs[(rid, v["sfs"])].append(ident)
            if key and sfs and v["change"] != "repeal":
                by_comment[f"{key}/{sfs}"].append(ident)
            if v.get("url") and v["text"]:
                label = "SFS " + (v.get("docSfs") or v["sfs"])
                # Vid omnumrering står texten i ett tidigare tryck; ingressen finns i v["url"].
                p = passage("Laglydelse", dict(title=rid, url=v.get("textUrl") or v["url"], page=v.get("page"), text=v["text"]), label, v["sfs"])
                link(rid, ident, p, "Laglydelse", "SFS")
    # Läsaren visar den ursprungliga kommentaren (2014:968) under senare lydelser vars kommentar
    # är en gemensam kommentar (getComments i app.js). Samma lydelser får då också den
    # ursprungliga kommentarens överväganden och övriga förarbeten.
    by_original = defaultdict(list)
    for row in data["lawrecords"]:
        for v in row["versions"] + row["superseded"]:
            key, sfs = v.get("commentKey"), v.get("commentSfs")
            if not key or not sfs or v["change"] == "repeal":
                continue
            source = data["legacy_comments"].get(key, [])
            exact = next((s for s in source if s["sfs"] == sfs), None)
            first = next((s for s in source if s["sfs"] == "2014:968" and not s["label"].startswith("Gemensam")), None)
            if exact and first and exact["label"].startswith("Gemensam") and first is not exact:
                by_original[f"{key}/2014:968"].append(f"{row['id']}/{v['sfs']}")
    fail(len(set(registry["sfs"]) - set(data["register"])) == 0,
         "SFS i det officiella registret saknas i läsaren; kontrollera nya författningar.")
    for ref, entry in registry["sfs"].items():
        fail(data["register"][ref]["prop"] == entry["referenser"].get("prop", ""),
             f"Propositionsuppgift avviker från ändringsregistret: {ref}")

    def linked_to_comment(c_key, p, kind, origin, **meta):
        locations = by_comment.get(c_key, [])
        for v in locations or [None]:
            row = versions[v]["paragraf"] if v else c_key.split("/")[0]
            link(row, v, p, kind, origin, via_kommentar=c_key, **meta)
        for v in by_original.get(c_key, []):
            if v not in locations:
                link(versions[v]["paragraf"], v, p, kind, origin, via_kommentar=c_key,
                     visas_som="Ursprunglig författningskommentar", **meta)
        if not locations:
            observations.append(dict(typ="kommentar_utan_direkt_lydelse", kommentar=c_key))

    speaker = {"reason":"Regeringen", "comment":"Regeringen", "bill":"Förslagsställaren",
               "council":"Lagrådet", "later":"Regeringen", "committee":"Utskottet",
               "investigation":"Utredningen", "memo":"Promemorians författare"}
    names = {"reason":"Regeringens överväganden", "council":"Lagrådets yttrande",
             "comment":"Författningskommentar", "bill":"Lagförslag", "later":"Uttalande om befintlig rätt",
             "committee":"Utskottsbetänkande", "investigation":"Utredningsbetänkande",
             "memo":"Departementspromemoria"}
    mapped_sources = {}
    for key, x in data["comment_source_entries"].items():
        k = x["kind"]
        p = passage(names[k], x, speaker=speaker[k])
        related = {}
        for field, role, who in [("response", "Regeringens svar", "Regeringen"),
                                 ("enacted", "Antagen lydelse i jämförelse", None)]:
            if x.get(field):
                related[role] = passage(role, x[field], section=key, speaker=who)
        mapped_sources[key] = (p, related, x)

    reasons = {k: passage("Regeringens överväganden", x, "Prop. " + x["prop"], x["sec"], "Regeringen")
               for k, x in data["comment_reason_sections"].items()}
    articles = {k: passage("EU-artikel", x, x["name"], k.split("/")[-1], "EU-lagstiftaren", k)
                for k, x in data["directive_articles"].items()}

    def quoted(x, lo, hi):
        raw = x["text"].encode("utf-16-le")
        fail(0 <= lo < hi <= len(raw)//2, f"Hänvisning utanför kommentaren: {x['heading']} ({lo}, {hi})")
        return raw[lo*2:hi*2].decode("utf-16-le")

    def reason_eu(entries, field):
        for lo, hi, ident in entries.get("eu", []):
            ev = data["directive_previews"][str(ident)]
            literal = quoted({"text": entries[field], "heading": entries.get("title", "")}, lo, hi)
            fail(literal == ev["citation"], f"EU-hänvisningen motsvarar inte originaltexten: {literal}")
            for part in ev["items"]:
                yield part, ev, literal

    for key, items in data["legacy_comments"].items():
        for x in items:
            c_key = f"{key}/{x['sfs']}"
            p = passage("Författningskommentar", x, "Prop. " + x["prop"], x["section"], "Regeringen", key)
            linked_to_comment(c_key, p, "Författningskommentar", "Läsarens koppling till lydelse",
                              citatoverskrift=x["heading"], omfang=x["label"])
            for lo, hi, ids in x.get("reasonRefs", []):
                for ident in ids:
                    linked_to_comment(c_key, reasons[ident], "Regeringens överväganden",
                                      "Uttrycklig hänvisning i författningskommentaren",
                                      citatoverskrift=quoted(x, lo, hi),
                                      kalla_avvikelse=supplements["warnings"].get(c_key, {}).get(ident))
                    for part, ev, literal in reason_eu(data["comment_reason_sections"][ident], "excerpt"):
                        linked_to_comment(c_key, articles[part["id"]], "EU-hänvisning",
                                          "Uttrycklig hänvisning i regeringens överväganden",
                                          via_passage=reasons[ident], citatoverskrift=literal,
                                          omfang=part.get("scope"), propositionens_datum=ev["date"])
            for lo, hi, ids in x.get("sourceRefs", []):
                for ident in ids:
                    p2, related, target = mapped_sources[ident]
                    linked_to_comment(c_key, p2, names[target["kind"]],
                                      "Uttrycklig hänvisning i författningskommentaren",
                                      citatoverskrift=quoted(x, lo, hi),
                                      mal_lydelse=target.get("targetSfs"), mal_paragraf=target.get("targetLawId"))
                    for role, p3 in related.items():
                        linked_to_comment(c_key, p3, role, "Tillagd koppling via hänvisad passage",
                                          citatoverskrift=quoted(x, lo, hi), via_passage=p2)
            for lo, hi, ident in x.get("eu", []):
                ev = data["directive_previews"][str(ident)]
                literal = quoted(x, lo, hi)
                if not ev["items"]:
                    observations.append(dict(typ="oidentifierad_eu_hanvisning", kommentar=c_key, citat=literal))
                for part in ev["items"]:
                    linked_to_comment(c_key, articles[part["id"]], "EU-hänvisning",
                                      "Uttrycklig hänvisning i författningskommentaren",
                                      citatoverskrift=literal, omfang=part.get("scope"),
                                      propositionens_datum=ev["date"], kalla_avvikelse=ev.get("correction"),
                                      artikel_not=data["directive_articles"][part["id"]]["note"])
    for key, ids in data["prep_index"].items():
        cid, sfs = key.split("/")
        targets = set(by_comment.get(key, []))
        if not targets:
            targets.update(by_row_sfs.get((cid, sfs), []))
        originals = set(by_original.get(key, [])) - targets
        comment = next((c for c in data["legacy_comments"].get(cid, []) if c["sfs"] == sfs), None)
        # Avsnitt som redan visas genom kommentarens avsnittspaneler visas inte en gång till (prepNotInline).
        shown = {data["comment_reason_sections"][k]["sec"] for _, _, keys in (comment or {}).get("reasonRefs", [])
                 for k in keys if k in data["comment_reason_sections"]
                 and not data["comment_reason_sections"][k].get("unverified")}
        for index in ids:
            x = data["prep_material"][index]
            sec = re.match(r"Avsnitt (\d+(?:\.\d+)*) · ", x.get("heading") or "")
            if (x["kind"] == "reason" and comment and x.get("source") == "Prop. " + comment["prop"]
                    and sec and sec[1] in shown):
                observations.append(dict(typ="avsnitt_visas_via_kommentarens_panel", nyckel=key, post=index))
                continue
            p = passage(names[x["kind"]], x, section=index.split("/")[-1] if "/" in index else "",
                        speaker=speaker[x["kind"]], variant=index)
            for v in (sorted(targets) or [None]) + sorted(originals):
                row = versions[v]["paragraf"] if v else cid
                extra = dict(visas_som="Ursprunglig proposition") if v in originals else {}
                link(row, v, p, names[x["kind"]], "Förarbetskoppling i läsaren",
                     referens_sfs=sfs, omfang=x.get("note"), **extra)
                if x["kind"] == "reason":
                    for part, ev, literal in reason_eu(x, "text"):
                        link(row, v, articles[part["id"]], "EU-hänvisning",
                             "Uttrycklig hänvisning i regeringens överväganden",
                             via_passage=p, citatoverskrift=literal, omfang=part.get("scope"),
                             propositionens_datum=ev["date"], **extra)
    origins = {
        "unlinked":"Överväganden utan hänvisning i författningskommentaren",
        "chapter":"Hänvisning i kapitelinledningen",
        "pinpoint":"Preciserad hänvisning",
        "related":"Relaterade överväganden",
        "existing":"Bedömning av befintlig rätt",
    }
    for key, entries in supplements["extras"].items():
        for x in entries:
            p = passage("Kompletterande propositionspassage", x, speaker="Regeringen")
            linked_to_comment(key, p, "Regeringens överväganden", origins.get(x["kind"], x["kind"]),
                              omfang=x["note"], referenstyp=x["kind"])
    for key, entries in supplements["later"].items():
        rid, _ = key.split("/")
        fail(key in versions, f"Senare uttalande knyts till obefintlig lydelse: {key}")
        for x in entries:
            p = passage("Uttalande om befintlig rätt", x, speaker="Regeringen")
            same = data["register"][versions[key]["sfs"]]["prop"] == x["prop"]
            if same:
                observations.append(dict(typ="senare_etikett_men_samma_proposition", lydelse=key, passage=p))
            link(rid, key, p, "Uttalande om befintlig rätt", "Tillagd koppling",
                 referenstyp="samma_proposition" if same else "senare_proposition",
                 omfang=x["note"])
    tran = {key: passage("Övergångsregel", x, section=key, speaker=None)
            for key, x in data["transition_rules"].items()}
    for rid, entries in data["transition_by_provision"].items():
        for x in entries:
            link(rid, None, tran[x["rule"]], "Övergångsbestämmelse",
                 "Läsarens tillämpningskoppling på paragrafnivå", villkor=x)

    for x in data.get("lawOverview", []):
        item = dict(x, text=x["text"] + "\n\n" + x["conclusion"])
        p = passage("Lagrådets yttrande", item, "Lagrådet · " + x["source"],
                    x["section"], "Lagrådet")
        link(None, None, p, "Förarbeten på lagnivå", "Förarbetsförteckningen")

    # Propositionernas parallelluppställningar (tabeller.js). Utredningars och promemoriors
    # tabeller avser förslag med egen numrering och knyts därför inte till lydelser.
    for t in (tables or {}).get("tabeller", []):
        rows = t.get("rader") or []
        if not t.get("datum") or t.get("forslag") or not rows or "artikel" not in rows[0]:
            continue
        base = (t.get("lank") or "").split("#")[0]
        for i, x in enumerate(rows):
            if not x.get("tillsynslagen"):
                continue
            item = dict(title=f"{t['bilaga']} · artikel {x['artikel']}", url=f"{base}#page={x['sida']}",
                        page=x["sida"], end=x.get("sida_tom", x["sida"]), text=x["svenska_bestammelser"])
            # Behåll tidigare radnycklar även när saknade sidor skjuts in i en tabell.
            row_key = x.get("indexnyckel", i)
            p = passage("Parallelluppställning", item, t["dokument"], x["artikel"], "Regeringen", f"{t['id']}#{row_key}")
            for rid in x["tillsynslagen"]:
                # Samma urval som tableRowsFor i app.js: lydelsen som tabellens ärende gav paragrafen,
                # annars den som gällde vid tabellens datum, och därefter senare lydelser fram till
                # en omnumrering eller ett upphävande.
                seq = records[rid]["versions"] if rid in records else []
                at = next((v for v in seq if v["sfs"] == t.get("tillsynslag_sfs") and v["change"] != "repeal"), None) or \
                     next((v for v in seq if v.get("from") and v["from"] <= t["datum"]
                           and (not v.get("until") or t["datum"] < v["until"])), None)
                if not at:
                    observations.append(dict(typ="tabellrad_utan_lydelse", tabell=t["id"], artikel=x["artikel"], paragraf=rid))
                    continue
                i0 = seq.index(at)
                for i in range(i0, len(seq)):
                    v = seq[i]
                    if i > i0 and (v["change"] in ("renumber", "repeal") or v.get("movedFrom")):
                        break
                    if v["change"] == "repeal":
                        continue
                    link(rid, f"{rid}/{v['sfs']}", p, "Parallelluppställning",
                         "Tabellrad i propositionens bilaga" if i == i0 else "Tabellrad som läsaren visar vid senare lydelse",
                         omfang=x["artikel"], citatoverskrift=t["id"])
                    # Skilj tabelluppgifter från uttryckliga hänvisningar i motivtext.
                    for part in x.get("euRows", []):
                        article = part["id"]
                        fail(article in articles, f"Okänd direktivartikel {article}")
                        link(rid, f"{rid}/{v['sfs']}", articles[article], "Direktivartikel i tabell",
                             "Parallelluppställning", via_passage=p, citatoverskrift=t["id"],
                             omfang=part["label"], referenstyp=p, markering=part.get("mark"),
                             forsta_meningen=part.get("firstSentence", False), anmarkning=x.get("euNote"))

    missing = set(data["register"]) ^ set(registry["sfs"])
    if missing:
        observations.append(dict(typ="skillnad_i_forfattningslista", sfs=sorted(missing)))
    for k, item in passages.items():
        if item["oidentifierad"]:
            observations.append(dict(typ="passage_ej_belagd_i_lasaren", passage=k))
        if item["kalla"] and not item["url"]:
            observations.append(dict(typ="passage_utan_egen_originallank", passage=k))
    for k, item in links.items():
        fail(item["passage"] in passages, f"Okänd källa i koppling {k}")
        if item["lydelse"] is not None:
            fail(item["lydelse"] in versions, f"Okänd lydelse i koppling {k}")
        target = item.get("mal_paragraf")
        target_sfs = item.get("mal_lydelse")
        if target and target_sfs and f"{target}/{target_sfs}" not in versions:
            observations.append(dict(typ="mal_lydelse_saknas", koppling=k))
    docs_linked = {passages[x["passage"]]["kalla"] for x in links.values()}
    existing = {x["kalla"] for x in coverage.values()}
    for key, val in documents.items():
        if key not in existing:
            ident = "lasare:" + key
            coverage[ident] = dict(id=ident, kalla=key, underlag="Läsarens data",
                                   sfs=[], original=val["url"], omfang="")
    for x in coverage.values():
        doc = documents.get(x["kalla"])
        x.update(kopplingar_i_lasaren=sum(passages[v["passage"]]["kalla"] == x["kalla"]
                                           for v in links.values()),
                 indexstatus="kopplad" if x["kalla"] in docs_linked else "ingen_paragrafkoppling",
                 granskningsstatus="inte_bedomd", original=x["original"] or (doc or {}).get("url"),
                 verifieringspunkt="Kontrollera originalet; katalogträff är inte fulltextgranskning.")
    for row in versions.values():
        if row["change"] != "repeal" and not row["kommentarsnyckel"]:
            observations.append(dict(typ="lydelse_utan_kommentarsnyckel", lydelse=row["id"]))
    output = dict(schema=1, kallor=documents, lydelser=versions, passager=passages,
                  kopplingar=links, tackning=coverage,
                  observationer=[json.loads(s) for s in sorted({json.dumps(x, sort_keys=True) for x in observations})])
    output["antal"] = {k: len(v) for k, v in output.items() if isinstance(v, (dict,list))}
    output["antal_kopplingar_per_typ"] = dict(Counter(x["kalltyp"] for x in links.values()))
    return output


def load(ref=None):
    if ref:
        read = lambda path: data_at(ref, path)
    else:
        read = lambda path: (ROOT / path).read_text(encoding="utf-8")
    inputs = {path: read(path) for path in ["data.js", "app.js", "index.html", "granskning/sfs-register.json"]}
    try:
        inputs["tabeller.js"] = read("tabeller.js")
    except (OSError, subprocess.CalledProcessError):
        pass  # Äldre versioner saknar tabellsamlingen.
    try:
        inputs["law-citations-prep.js"] = read("law-citations-prep.js")
    except (OSError, subprocess.CalledProcessError):
        if "law-citations-prep.js" in inputs["index.html"]:
            raise
    index = extract(js_json(inputs["data.js"], "window.TILLSYN="),
                    js_json(inputs["app.js"], "const reviewedPropLinks="), inputs["index.html"],
                    json.loads(inputs["granskning/sfs-register.json"]),
                    js_json(inputs["tabeller.js"], "window.TILLSYN_TABELLER=") if "tabeller.js" in inputs else None)
    index["underlag_sha256"] = {p: digest(t) for p,t in inputs.items()}
    return index


def changes(old, new):
    result = {}
    for field in ("lydelser", "kallor", "passager", "kopplingar", "tackning"):
        a, b = old[field], new[field]
        result[field] = {
            "tillagda": [b[k] for k in sorted(b.keys() - a.keys())],
            "borttagna": [a[k] for k in sorted(a.keys() - b.keys())],
            "andrade": [{"fore":a[k], "efter":b[k]} for k in sorted(a.keys() & b.keys()) if a[k] != b[k]],
        }
    return result


def chapter(index, c):
    versions = {k:v for k,v in index["lydelser"].items() if v["kapitel"] == c}
    fail(bool(versions), f"Okänt kapitel: {c}")
    provisions = {x["paragraf"] for x in versions.values()}
    links = {k:v for k,v in index["kopplingar"].items() if v["paragraf"] in provisions}
    passages = {k:index["passager"][k] for k in {v["passage"] for v in links.values()}}
    sources = {k:index["kallor"][k] for k in {v["kalla"] for v in passages.values()} if k}
    return dict(schema=index["schema"], kapitel=c, underlag_sha256=index["underlag_sha256"],
                lydelser=versions, kopplingar=links, passager=passages, kallor=sources)


def write_json(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, sort_keys=True, indent=2) + "\n", encoding="utf-8")


def export(index, out):
    out.mkdir(parents=True, exist_ok=True)
    write_json(out/"index.json", index)
    write_json(out/"sammanfattning.json", {k:v for k,v in index.items() if k.startswith("antal") or k in
                                          ("underlag_sha256", "observationer", "genererad_for_commit")})
    for key, columns in CSV_FIELDS.items():
        columns = columns.split()
        with (out / f"{key}.csv").open("w", encoding="utf-8-sig", newline="") as fp:
            writer = csv.DictWriter(fp, fieldnames=columns, delimiter=";")
            writer.writeheader()
            for item in sorted(index[key].values(), key=lambda x:x["id"]):
                writer.writerow({k: json.dumps(v, ensure_ascii=False) if isinstance(v, (dict,list))
                                 else ("'" + v if isinstance(v,str) and v.startswith(("=", "+", "-", "@", "\t", "\r")) else v)
                                 for k in columns if (v := item.get(k)) is not None})
    chapters = out / "kapitel"
    chapters.mkdir(exist_ok=True)
    for c in sorted({v["kapitel"] for v in index["lydelser"].values()}):
        write_json(chapters / f"{c}.json", chapter(index, c))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ut", type=Path, default=ROOT/"granskningspaket")
    parser.add_argument("--kontroll", action="store_true", help="Validera utan att skriva filer.")
    parser.add_argument("--mot", help="Jämför med ett tidigare exporterat index.json eller en Git-commit.")
    opts = parser.parse_args()
    idx = load()
    try:
        # HEAD does not identify a dirty working tree; inputs always have individual hashes.
        clean = subprocess.check_output(["git", "status", "--porcelain", "--untracked-files=all", "--",
                                         "app.js", "data.js", "index.html", "tabeller.js", "law-citations-prep.js", "granskning"], cwd=ROOT,
                                        stderr=subprocess.DEVNULL).strip() == b""
        if clean:
            idx["genererad_for_commit"] = subprocess.check_output(["git","rev-parse","HEAD"], cwd=ROOT).decode().strip()
    except subprocess.CalledProcessError:
        pass
    if not opts.kontroll:
        export(idx, opts.ut)
    if opts.mot:
        p = Path(opts.mot)
        previous = json.loads(p.read_text(encoding="utf-8")) if p.is_file() else load(opts.mot)
        result = changes(previous, idx)
        if not opts.kontroll:
            write_json(opts.ut/"andringar.json", dict(
                aktuell=idx.get("genererad_for_commit"), tidigare=previous.get("genererad_for_commit"),
                tidigare_underlag_sha256=previous["underlag_sha256"],
                aktuellt_underlag_sha256=idx["underlag_sha256"], andringar=result))
        print(json.dumps({k:{t:len(v) for t,v in values.items()} for k,values in result.items()}))
    print(json.dumps(idx["antal"], ensure_ascii=False))


if __name__ == "__main__":
    main()
