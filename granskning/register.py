"""Läs in den oberoende kontrollistan från Regeringskansliets SFS-register."""
import argparse
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.request import urlopen

REGISTER = "https://rkrattsbaser.gov.se/sfsr?bet=2014%3A968"
BASE = "2014:968"


class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        data = " ".join(data.split())
        if data:
            self.parts.append(data)


def parse(html):
    parser = Text()
    parser.feed(html)
    raw = "\n".join(parser.parts)
    core = raw.split("Förarbeten:", 1)
    if len(core) != 2 or not re.search(r"SFS-nummer.*?2014:968", core[0], re.S):
        raise ValueError("Kunde inte identifiera tillsynslagens register.")
    groups = re.split(r"Ändring, SFS (\d{4}:\d+)\b", "Förarbeten:" + core[1])
    result = {}
    for number, body in [(BASE, groups[0]), *zip(groups[1::2], groups[2::2])]:
        if number in result:
            raise ValueError(f"Dubblett i ändringsregistret: {number}")
        m = re.search(r"Förarbeten:\s*([^\n]+)", body)
        line = m[1] if m else ""
        pattern = r"\b(Prop\.|bet\.|rskr\.)\s+(\d{4}/\d{2}:[A-Za-z]*\d+)"
        refs = {tag.lower().strip("."): ref for tag, ref in re.findall(pattern, line, re.I)}
        result[number] = {"forarbeten_enligt_registret": line, "referenser": refs}
    if len(result) < 18 or result[BASE]["referenser"].get("prop") != "2013/14:228":
        raise ValueError("Oväntat eller ofullständigt register. Ingen lista uppdaterades.")
    return {"original": REGISTER, "sfs": result}


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--html", type=Path, help="Använd sparad officiell HTML i stället för nätverk.")
    cli.add_argument("--uppdatera", action="store_true", help="Skriv ny kontrollista efter kontroll av källan.")
    args = cli.parse_args()
    if args.html:
        html = args.html.read_text(encoding="utf-8-sig")
    else:
        with urlopen(REGISTER, timeout=30) as reply:
            html = reply.read().decode("utf-8")
    latest = parse(html)
    dest = Path(__file__).with_name("sfs-register.json")
    if args.uppdatera:
        dest.write_text(json.dumps(latest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    else:
        old = json.loads(dest.read_text(encoding="utf-8"))
        changes = sorted(k for k in old["sfs"].keys() | latest["sfs"].keys()
                         if old["sfs"].get(k) != latest["sfs"].get(k))
        if changes:
            raise SystemExit("Officiella registerposter avviker: " + ", ".join(changes))
    print(f"{len(latest['sfs'])} poster i Regeringskansliets register.")


if __name__ == "__main__":
    main()
