"""Bygg svenska-lydelser.js: andra svenska författningars paragrafer dag för dag.

    python granskning/svenska_lydelser.py ../bankrattsportalen --cache MAPP

Lagtextens hänvisningar till andra lagar är normalt dynamiska: de avser paragrafen som den
lyder den dag som läsaren visar. svenska-lydelser.json anger varje lydelse från den
2 augusti 2014 med första dag, dagen då den upphörde och den författning som gav lydelsen.
Äldre texter står i filen med länk till SFS-trycket eller lagen.nu. Gällande och kommande
texter hämtas här från riksdagen. Skriptet stannar om riksdagens text har en annan
ändringsförfattning än den som filen anger, så att en ny ändring läggs in med rätt dag.
"""

import argparse
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
STAMP = re.compile(r"\s*(?:Lag|Förordning) \((\d{4}:\d+)\)\.?\s*$")


def main():
    cli = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    cli.add_argument("portal", type=Path)
    cli.add_argument("--cache", type=Path, required=True)
    cli.add_argument("--day", default="2026-12-24")
    options = cli.parse_args()
    sys.path.insert(0, str(options.portal.resolve() / "verktyg"))
    import hanvisningar as tool

    source = json.loads((ROOT / "granskning" / "svenska-lydelser.json").read_text("utf-8"))
    laws, out, faults = {}, {}, []
    for key, rows in source.items():
        sfs, name = key.split("#")
        for before, after in zip(rows, rows[1:]):
            if before["until"] != after["from"]:
                print("Uppehåll:", key, before["until"], after["from"])
        for row in rows:
            text, url = row.get("text"), row.get("url")
            if text is None:
                if sfs not in laws:
                    laws[sfs] = tool.Law(sfs, tool.download(sfs, options.cache))
                law = laws[sfs]
                found = law.at(name, max(row["from"], options.day))
                text = found[1] if found else ""
                stamp = STAMP.search(text)
                if (stamp[1] if stamp else sfs) != row["sfs"]:
                    faults.append(f"{key} från {row['from']}: riksdagen anger {stamp and stamp[1]}, filen {row['sfs']}")
                url = tool.RIKSDAGEN.format(sfs.replace(":", "-")) + "#" + law.anchors.get(name, name)
                text = STAMP.sub("", text)
            out.setdefault(sfs, {}).setdefault(name, []).append([row["from"], row["until"] or "", row["sfs"], url, text.split("\n")])
    if faults:
        raise SystemExit("\n".join(faults))
    (ROOT / "svenska-lydelser.js").write_text(
        "// Skapad av granskning/svenska_lydelser.py. [från, till, SFS, källa, [rader]]. Texten är ordagrann.\n"
        "window.TILLSYN_SVENSKA_LYDELSER=" + json.dumps(out, ensure_ascii=False, indent=0) + ";\n",
        "utf-8",
        newline="\n",
    )
    print(sum(len(x) for x in out.values()), "paragrafer,", sum(len(r) for x in out.values() for r in x.values()), "lydelser")


if __name__ == "__main__":
    main()
