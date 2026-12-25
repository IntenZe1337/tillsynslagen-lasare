"""Hämta de EU-artiklar som lagtexten hänvisar till, i varje utgåva som har gällt.

    python granskning/euartiklar.py ../bankrattsportalen --cache MAPP

Hänvisningarna i law-citations-data.js ("lines") är granskade för hand och ändras inte.
Skriptet skriver om "acts" och "articles" ordagrant ur EU:s publikationsbyrås HTML.
"""

import argparse
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
FILE = ROOT / "law-citations-data.js"
# Tillsynsförordningen rättades i EUT innan lagen trädde i kraft. Konsolideringen har den rättade texten.
FIRST = {"CRR": "02013R0575-20130628"}


def numbered(rows):
    """Raderna i en artikel. En numrerad rad inne i en punkt märks så att den inte läses som en egen punkt."""
    top = next((depth for depth, text in rows if re.match(r"\d+[a-z]?\.\s", text)), 0)
    return [("\x01" if depth > top and re.match(r"\d+[a-z]?\.\s", text) else "") + text for depth, text in rows]


def main():
    cli = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    cli.add_argument("portal", type=Path)
    cli.add_argument("--cache", type=Path, required=True)
    options = cli.parse_args()
    options.cache.mkdir(parents=True, exist_ok=True)
    sys.path.insert(0, str(options.portal.resolve() / "verktyg"))
    import eurattsakter

    raw = FILE.read_text("utf-8")
    head = raw[: raw.index("{")]
    data, end = json.JSONDecoder().raw_decode(raw[len(head) :])
    tail = raw[len(head) + end :]
    articles, index = {}, {}
    for name, (title, rows) in data["acts"].items():
        wanted = list(dict.fromkeys(number for row in rows for number in row[2]))
        first_day, first = rows[0][0], FIRST.get(name, rows[0][1])
        code = "3" + rows[0][1].split("-")[0][1:]
        later = [x for x in eurattsakter.editions(code, options.cache) if x[-8:] > first_day.replace("-", "")]
        out = []
        for edition in [first, *later]:
            if not eurattsakter.readable_edition(edition, options.cache):
                print("Saknar text hos publikationsbyrån:", edition)
                continue
            units = eurattsakter.parsed(edition, options.cache)[1]
            page = eurattsakter.fetch(edition, options.cache).read_text("utf-8", "replace")
            found = {}
            for number in wanted:
                if number not in units:
                    continue
                heading = " ".join(text for depth, text in units[number] if depth == -1)
                lines = numbered([row for row in units[number] if row[0] != -1])
                key = json.dumps([heading, lines])
                if key not in index:
                    index[key] = str(len(index) + 1)
                    articles[index[key]] = [heading, lines]
                anchor = f"art_{number}"
                found[number] = [index[key], anchor if f'id="{anchor}"' in page else ":~:text=Artikel%20" + number]
            day = first_day if edition == first else re.sub(r".*-(\d{4})(\d\d)(\d\d)$", r"\1-\2-\3", edition)
            out.append([day, edition, found, True])
        missing = [number for number in wanted if not any(number in row[2] for row in out)]
        if missing:
            raise SystemExit(f"{name}: artiklar saknas hos publikationsbyrån: {missing}")
        print(name, len(out), "utgåvor,", len(wanted), "artiklar")
        data["acts"][name] = [title, out]
    data["articles"] = articles
    FILE.write_text(head + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + tail, "utf-8", newline="\n")
    print(len(articles), "artikellydelser")


if __name__ == "__main__":
    main()
