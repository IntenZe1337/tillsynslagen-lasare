"""Länkar från förarbetena till sidor och avsnitt i propositioner, betänkanden och FFFS.

"prop. 2006/07:5 s. 356 ff." visar sidorna ordagrant ur riksdagens PDF. En hänvisning
utan sida visar propositionens huvudsakliga innehåll. "avsnitt 7.6" visar avsnittet i
samma proposition; text som redan finns i data.js hämtas därifrån av läsaren.
"""

import functools
import html
import re
import subprocess
import sys



def session(year):
    """Riksdagens beteckning för riksmötet: 1975/76 är FZ, 1976/77 är G0 och 2025/26 är HD.
    Riksmöten före 1975/76 följer kalenderåret: 1973 är FW."""
    n = int(year[:4]) - 1975 + 15 * 36 + 35 - ("/" not in year)
    signs = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    return signs[n // 36] + signs[n % 36]


# Propositioner som riksdagen har delat upp i flera filer.
PARTS = {"2002/03:139": ["", "d2", "d3"]}
PAGES = r"\d+(?:\s?[–-]\s?\d+)?(?:\s+ff?\b\.?)?"
LIST = rf"{PAGES}(?:(?:,\s+|\s+(?:och|samt)\s*){PAGES}(?!\d|/|:|\s+(?:§|kap\.)))*"
SEC = r"\d+(?:\.\d+)*"
SECS = rf"{SEC}(?:(?:,\s+|\s+(?:och|samt|eller)\s+|\s?[–-]\s?){SEC}(?!\s*(?:§|kap\.)))*"
NUMBER = r"\d{4}(?:/(?:\d{4}|\d{2}))?:\d+"
WHERE = rf"(?:\s+\(?s\.\s*(?P<pages>{LIST})|,?\s+avsnitt\s+(?P<secs>{SECS}))?"
PROP = re.compile(rf"(?P<kind>[Pp]rop\.\s+)(?P<number>{NUMBER}){WHERE}")
NEXT = re.compile(rf"(?P<kind>\s+(?:och|samt)\s+)(?P<number>{NUMBER}){WHERE}")
OTHER = re.compile(r"(?:bet\.\s+\d{4}/\d{2}:\w+|rskr\.\s+\d{4}/\d{2}:\d+|SOU\s+\d{4}:\d+(?:\s+s\.\s*" + PAGES + r")?|FFFS\s+\d{4}:\d+)")
SECTION = re.compile(rf"[Aa]vsnitt(?:en|et)?\s+(?P<secs>{SECS})")
LONGEST = 9000


def numbers(text):
    """"169–174", "356 ff." och "168 och 169" som sidnummer."""
    out = []
    for m in re.finditer(r"(\d+)(?:\s?[–-]\s?(\d+))?(?:\s+(ff?)\b)?", text):
        first = int(m[1])
        last = int(m[2]) if m[2] else first + {"f": 1, "ff": 2}.get(m[3], 0)
        out += range(first, last + 1)
    return list(dict.fromkeys(out))


class Paper:
    """En PDF med tryckta sidnummer och hela stycken."""

    def __init__(self, path):
        import pymupdf

        self.pdf, self.printed = pymupdf.open(path), {}
        votes = {}
        for i, page in enumerate(self.pdf):
            for n in re.findall(r"(?m)^\s*(\d{1,4})\s*$", page.get_text()):
                votes.setdefault(i - int(n), set()).add(i)
        if not votes:
            raise ValueError(f"Sidnummer saknas i {path}")
        self.shift = max(votes, key=lambda k: len(votes[k]))

    def index(self, number):
        # Sidan måste själv bära det tryckta numret. Tomma sidor kan saknas i filen.
        for i in sorted(range(number + self.shift - 12, number + self.shift + 13), key=lambda i: abs(i - number - self.shift)):
            if 0 <= i < len(self.pdf) and re.search(rf"(?m)^\s*{number}\s*$", self.pdf[i].get_text()):
                return i
        return None

    def paragraphs(self, i):
        """Sidans stycken. Sidhuvud, sidnummer och marginaltext följer inte med."""
        page, rows = self.pdf[i], []
        for block in page.get_text("dict")["blocks"]:
            for line in block.get("lines", []):
                text = "".join(s["text"] for s in line["spans"])
                # Propositionens nummer står i marginalen, ibland på samma rad som texten.
                text = re.sub(rf"^\s*Prop\. ?{NUMBER}\s+(?=\S)|\s+Prop\. ?{NUMBER}\s*$", "", text)
                if text.strip() and not re.fullmatch(rf"\s*(?:Prop\. ?{NUMBER}|Bilaga \d+)\s*", text):
                    rows.append([line["bbox"][1], line["bbox"][0], line["bbox"][2], text, max(s["size"] for s in line["spans"])])
        # Delar av samma rad kan ligga i olika block.
        rows.sort(key=lambda r: (round(r[0] / 3), r[1]))
        merged = []
        for top, left, right, text, size in rows:
            if merged and abs(merged[-1][0] - top) < 3 and left >= merged[-1][2] - 1:
                gap = "" if left - merged[-1][2] < 1 or merged[-1][3].endswith(" ") else " "
                merged[-1][3] += gap + text
                merged[-1][2] = right
            else:
                merged.append([top, left, right, text, size])
        for row in merged:
            row[3] = re.sub(rf"^\s*Prop\. ?{NUMBER}\s+(?=\S)|\s+Prop\. ?{NUMBER}\s*$", "", row[3])
        rows = [r for r in merged if not re.fullmatch(rf"\s*(?:\d{{1,4}}|(?:Prop\. ?)?{NUMBER}|Prop\.|SOU \d{{4}}:\d+|Bilaga \d+)\s*", r[3])]
        rows = [r for r in rows if not (re.match(r"SOU \d{4}:\d+|\d+ +SOU", r[3]) and r[0] < 90)]
        if not rows:
            return []
        lefts = [round(r[1]) for r in rows]
        base = max(set(lefts), key=lefts.count)
        wide = max(r[2] for r in rows)
        out, before = [], None
        for row in rows:
            top, left, right, text, size = row
            new = (
                before is None or left > base + 5 and before[1] <= base + 5 or top - before[0] > 1.7 * max(size, 9)
                or abs(size - before[4]) > 0.9 or before[2] < wide - 60 and re.match(r"\s*(?:[A-ZÅÄÖ–−•\d])", text)
                or re.match(r"\s*(?:[–−•] |\d{1,2}\. |[a-z]\) )", text)
            )
            if new:
                out.append(text.strip())
            else:
                last = out[-1]
                if re.search(r"[a-zåäö][-\u00ad]$", last) and re.match(r"\s*[a-zåäö]", text) and not re.match(r"\s*(?:och|eller|samt|respektive)\b", text):
                    out[-1] = last[:-1] + text.strip()
                elif last.endswith("-") and not re.match(r"\s*(?:och|eller|samt|respektive)\b", text):
                    out[-1] = last + text.strip()
                else:
                    out[-1] = last + " " + text.strip()
            before = row
        return [re.sub(r"\s+", " ", x) for x in out]


class Sources:
    def __init__(self, cache):
        self.cache, self.papers, self.external, self.missing = cache, {}, {}, []

    def fetch(self, name, kind):
        path = self.cache / f"{name}.{kind}"
        if not path.exists() or path.stat().st_size < 3000:
            subprocess.run(["curl", "-sSL", "-m", "90", "-o", str(path), f"https://data.riksdagen.se/dokument/{name}.{kind}"], check=True)
        return path

    def files(self, number):
        year, serial = number.split(":")
        name = f"{session(year)}03{int(serial)}"
        return [name + part for part in PARTS.get(f"{year}:{int(serial)}", [""])]

    def paper(self, name):
        if name < "GG":
            # Tryck före 1992/93 är inskannade. Webbtexten används i stället för de stora filerna.
            return None
        if name not in self.papers:
            path = self.fetch(name, "pdf")
            try:
                self.papers[name] = Paper(path) if path.read_bytes()[:5] == b"%PDF-" else None
            except ValueError:
                # Inskannad utan textlager.
                self.papers[name] = None
        return self.papers[name]

    def page(self, title, files, number):
        """En tryckt sida. Målet utelämnas om sidan inte bär det numret i originalet."""
        ident = f"{title} s. {number}"
        if ident in self.external:
            return ident
        for name in files:
            paper = self.paper(name)
            i = paper.index(number) if paper else None
            if i is not None:
                rows = paper.paragraphs(i)
                self.external[ident] = [ident, "", "\n".join(rows), f"https://data.riksdagen.se/dokument/{name}.pdf#page={i + 1}"]
                return ident
        for name in files:
            if self.paper(name) is None:
                rows = self.webpage(name, number)
                if rows:
                    self.external[ident] = [ident, "riksdagens webbtext, inskannad", "\n".join(rows), f"https://data.riksdagen.se/dokument/{name}.html"]
                    return ident
            if name < "GG" and self.whole(title, files):
                _, note, text, url = self.external[title]
                self.external[ident] = [ident, note + f". Sidan {number} finns bara inskannad i riksdagens PDF", text, url]
                return ident
        self.missing.append("Sidan saknas: " + ident)
        return None

    def webtext(self, name):
        """Styckena i riksdagens webbtext."""
        raw = self.fetch(name, "html").read_text("utf-8", "replace")
        rows = []
        for part in re.findall(r"(?s)<(?:p|h\d)>(.*?)</(?:p|h\d)>", raw):
            part = re.sub(r"Prop\.\s*\d{4}/\d{2,4}:\d+", " ", html.unescape(re.sub(r"<(?!br)[^>]+>", " ", part)))
            part = re.sub(r"(?<=[a-zåäö])-\s*<br>\s*(?!och\b|eller\b)(?=[a-zåäö])", "", part)
            rows.append(re.sub(r"\s+", " ", part.replace("<br>", " ")).strip())
        if len(rows) < 5:
            # Av riksdagstrycket före 1975/76 finns ofta bara inledningen, med radbrytningar i stället för stycken.
            rows = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x))).strip() for x in re.split(r"<br\s*/?>", raw)]
        return rows

    def webpage(self, name, number):
        """Äldre propositioner finns bara som webbtext, där sidnumren står på egna rader."""
        rows = self.webtext(name)
        marks = {}
        for n, x in enumerate(rows):
            if re.fullmatch(r"\d{1,3}", x) and int(x) not in marks:
                marks[int(x)] = n
        if number not in marks or number - 1 not in marks or marks[number] < marks[number - 1]:
            return None
        # Sidnumret och tryckarkets nummer står först på sidan.
        body = [re.sub(rf"^{number}\b\s*", "", x) for x in rows[marks[number - 1] + 1 : marks[number]]]
        return [x for x in body if x and not re.match(r"\d* ?Riksdagen \d{4}.*saml", x)]

    def whole(self, title, files):
        """Titeln och "Propositionens huvudsakliga innehåll"."""
        if title in self.external:
            return title
        for name in files[:1]:
            paper = self.paper(name)
            rows = [x for i in range(4) for x in paper.paragraphs(i)] if paper else self.webtext(name)
            at = next((n for n, x in enumerate(rows) if re.match(r"Propositionens huvudsakliga", x)), None)
            if at is None:
                self.missing.append("Innehållet saknas: " + title)
                return None
            body = []
            for x in rows[at + 1 :]:
                if re.match(r"(?:Innehållsförteckning|1 Förslag till|Innehåll$|\d+ (?:Förslag|Författning))", x):
                    break
                if not re.match(r"\d* ?Riksdagen \d{4}", x):
                    body.append(x)
            note = "propositionens huvudsakliga innehåll" + ("" if paper else ", riksdagens webbtext, inskannad")
            self.external[title] = [title, note, "\n".join(body), f"https://data.riksdagen.se/dokument/{name}.{'pdf' if paper else 'html'}"]
        return title

    @functools.cache
    def contents(self, name):
        """Innehållsförteckningen: [(avsnitt, rubrik, sida)]."""
        paper, rows = self.paper(name), []
        flat = "\n".join(paper.pdf[i].get_text() for i in range(1, 26))
        for m in re.finditer(rf"(?m)^\s*({SEC})\s+((?:(?!^\s*{SEC}\s*$).)+?)\s*\.{{3,}}[\s.]*(\d+)\s*$", flat, re.S):
            rows.append((m[1], re.sub(r"-\s*\n\s*(?!och|eller)", "", m[2]).replace("\n", " "), int(m[3])))
        rows = [(a, re.sub(r"\s+", " ", b), c) for a, b, c in rows]
        return rows

    def section(self, prop, number, known):
        """Avsnittet i propositionen. Långa avsnitt slutar vid ett styckeslut."""
        ident = f"avsnitt {prop}/{number}"
        if f"{prop}/{number}" in known or ident in self.external:
            return ident
        for name in self.files(prop):
            rows = self.contents(name)
            at = next((n for n, r in enumerate(rows) if r[0] == number), None)
            if at is None:
                continue
            title, first = rows[at][1:]
            following = next((r for r in rows[at + 1 :] if r[0] != number), None)
            paper, body = self.paper(name), []
            clean = lambda x: re.sub(r"\W+", "", x).lower()
            for page in range(first, (following[2] if following else first) + 1):
                # Innehållsförteckningen i den första filen gäller alla delar.
                for other in self.files(prop):
                    part = self.paper(other)
                    i = part.index(page)
                    if i is not None:
                        break
                else:
                    other, part, i = name, paper, page + paper.shift
                if not 0 <= i < len(part.pdf):
                    continue
                if not body:
                    source, begins = other, i
                body += part.paragraphs(i)
                if sum(map(len, body)) > 3 * LONGEST:
                    break
            found = lambda n, heading, size: clean(" ".join(body[n : n + 3])).startswith(clean(heading)[:size])
            begin = next((n for n in range(len(body)) if found(n, number + title, 40)), None)
            if begin is None:
                break
            state = ""
            # Rubriken kan stå på flera rader.
            heading = clean(number + title)
            while body and heading.startswith(clean(body[begin])) and clean(body[begin]):
                heading = heading[len(clean(body.pop(begin))) :]
            body = body[begin:]
            if following:
                end = next((n for n in range(len(body)) if found(n, following[0] + following[1], 30)), len(body))
                body = body[:end]
            columns = next((n for n, x in enumerate(body) if x.startswith("Nuvarande lydelse")), None)
            if columns is not None and title.startswith("Förslag till"):
                # Lagförslaget står i två spalter. Bara ingressen återges.
                body = body[:columns]
                state = "ingressen till lagförslaget, inte gällande rätt"
            if not body:
                # Ett huvudavsnitt utan egen text. Underavsnitten räknas upp.
                body = [f"{a} {b}, s. {c}" for a, b, c in rows if a.startswith(number + ".") and a.count(".") == number.count(".") + 1]
            text, cut = [], False
            for x in body:
                if sum(map(len, text)) + len(x) > LONGEST:
                    cut = True
                    break
                text.append(x)
            if cut:
                state = "utdrag, avsnittet fortsätter i propositionen"
            self.external[ident] = [f"Prop. {prop} avsnitt {number} · {title}", state, "\n".join(text), f"https://data.riksdagen.se/dokument/{source}.pdf#page={begins + 1}"]
            return ident
        self.missing.append("Avsnittet saknas: " + ident)
        return None

    def targets(self, number, pages, secs, known):
        number = re.sub(r":0+", ":", number)
        if pages:
            ids = [self.page("Prop. " + number, self.files(number), n) for n in numbers(pages)]
        elif secs:
            ids = [self.section(number, n, known) for n in sections(secs, known, number)]
        else:
            ids = [self.whole("Prop. " + number, self.files(number))]
        return ids if ids and all(ids) else None

    def links(self, text, prop, known, extracts):
        """Träffar i en text: (läge, fras, mål)."""
        taken = []
        for m in PROP.finditer(text):
            while m:
                ids = self.targets(m["number"], m["pages"], m["secs"], known)
                start = m.start() if m["kind"].lower().startswith("prop") else m.start("number")
                taken.append((start, m.end()))
                if ids:
                    yield start, text[start : m.end()], ids
                m = NEXT.match(text, m.end())
        for m in OTHER.finditer(text):
            words = re.sub(r"\s+", " ", m[0])
            key = re.sub(r"\s+s\..*", "", words)
            pages = re.search(r"s\.\s*(.+)", words)
            if key == "SOU 2013:65":
                # Utan sidhänvisning visas sammanfattningens första sidor.
                ids = [self.page(key, ["H1B365"], n) for n in (numbers(pages[1]) if pages else (16, 17))]
            else:
                ids = [key] if key in extracts else [None]
                if key in extracts:
                    self.external[key] = extracts[key]
            if all(ids):
                yield m.start(), m[0], ids
            else:
                self.missing.append("Källan saknas: " + words)
        for m in SECTION.finditer(text) if prop else []:
            if any(a < m.end() and m.start() < b for a, b in taken):
                continue
            ids = [self.section(prop, n, known) for n in sections(m["secs"], known, prop)]
            if all(ids):
                yield m.start(), m[0], ids


def sections(text, known, prop):
    """"6.2.1 och 6.2.2" och "7.4.1–7.4.3"."""
    out = []
    for m in re.finditer(rf"({SEC})(?:\s?[–-]\s?({SEC}))?", text):
        out.append(m[1])
        if m[2]:
            stem, low = m[1].rpartition(".")[::2]
            other, high = m[2].rpartition(".")[::2]
            out += [f"{stem}.{n}" for n in range(int(low) + 1, int(high) + 1)] if stem == other and stem else [m[2]]
    return list(dict.fromkeys(out))
