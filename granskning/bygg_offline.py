"""Bygg offline.html av index.html och de filer som sidan laddar.

Körs efter ändringar i index.html, style.css, data.js, law-citations-data.js,
law-citations.js, akter.js, app.js, utredningar.js eller underlag.dat samt vid ändringar av reservkopior i sfs/:

    python granskning/bygg_offline.py
    python granskning/bygg_offline.py --kontrollera   # avvikelse ger felkod 1
"""
import base64
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LINK = ('<a href="offline.html" download="tillsynslagen-offline.html">'
        'Hämta hela läsaren som offlinefil</a>')
OFFLINE_TEXT = 'Den här kopian fungerar offline. Källornas original kräver internet.'


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


def build():
    html = read("index.html")

    def style(m):
        return "<style>" + read(m[1]) + "</style>"

    def script(m):
        body = read(m[1])
        if m[1] == "utredningar.js":
            marker = "const embeddedStudies = null;"
            if body.count(marker) != 1:
                raise SystemExit("Platsen för krypterade dokument saknas.")
            encrypted = base64.b64encode((ROOT / "underlag.dat").read_bytes()).decode("ascii")
            body = body.replace(marker, "const embeddedStudies = " + json.dumps(encrypted) + ";")
        if m[1] == "app.js":
            if LINK not in body:
                raise SystemExit("Länken till offlinefilen saknas i app.js.")
            body = body.replace(LINK, OFFLINE_TEXT)
            files = sorted((ROOT / "sfs").glob("[0-9]" * 6 + ".*"))
            copies = {p.name: base64.b64encode(p.read_bytes()).decode("ascii")
                      for p in files if p.suffix in (".pdf", ".html")}
            marker = "const embeddedPrints=null;"
            if body.count(marker) != 1:
                raise SystemExit("Platsen för inbäddade SFS-kopior saknas i app.js.")
            body = body.replace(marker, "const embeddedPrints=" + json.dumps(copies) + ";")
        return "<script>" + body + "</script>"

    html = re.sub(r'<link rel="stylesheet" href="([^"?]+)(?:\?[^"]*)?">', style, html)
    html = re.sub(r'<script src="([^"?]+)(?:\?[^"]*)?"></script>', script, html)
    return html


def main():
    out = build()
    target = ROOT / "offline.html"
    if "--kontrollera" in sys.argv:
        if target.read_text(encoding="utf-8") != out:
            print("offline.html är inte byggd från aktuella filer. Kör python granskning/bygg_offline.py.")
            return 1
        print("offline.html stämmer med källfilerna.")
        return 0
    target.write_text(out, encoding="utf-8")
    print(f"Skrev {target.name} ({len(out.encode('utf-8'))} byte).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
