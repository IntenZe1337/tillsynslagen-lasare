"""Sök efter hänvisningar som står utan länk i läsaren.

Sökningen i olankade.js är fristående från koden som skapar länkarna. Träffar som inte
kan länkas står i UNDANTAG med skälet. Ett undantag som inte längre behövs ger också fel.
I GitHub Actions är Playwright ett krav. Lokalt redovisas testet som överhoppat om Playwright saknas.
"""
import os
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
# (del av läsaren, sammanhang med träffen inom ⟦ ⟧, skäl)
UNDANTAG = [
    (r"avsnitt 2013/14:228/6\.5", r"⟦SFS 2013:1112⟧", "Ändringsförfattningen finns bara i det tryckta SFS-registret"),
]
SAMLA = r"""()=>{
  const out=[],errors=[];let units=0;
  const scan=(name,html)=>{const d=document.createElement('div');d.innerHTML=html;units++;for(const x of olankade(d,'sv'))out.push([name,x.c])};
  for(const r of data.lawrecords)for(const v of [...r.versions,...(r.superseded||[])])if(v.text)
    try{for(const line of displayLaw(v).split('\n'))scan('lagtext '+r.id+' '+v.from,readText(line,v.from,r.id))}catch(e){errors.push(r.id+' '+v.from+': '+e.message)}
  for(const [id,rows] of Object.entries(data.legacy_comments))for(const s of rows){const h=linkedComment(s);scan('kommentar '+id+' '+s.sfs,h.html||h)}
  const seen=new Set();
  for(const group of [data.comment_source_entries,data.prep_material,data.comment_reason_sections])for(const [id,x] of Object.entries(group))
    for(const text of [x.text,x.excerpt])if(text&&!seen.has(text)){seen.add(text);scan('avsnitt '+id,linkedReasonText(text,x.eu))}
  for(const [id,rule] of Object.entries(data.transition_rules))scan('övergång '+id,linkedReasonText(rule.text));
  return {units,out,errors}
}"""
# Varje länk som finns i akter.js måste ha ett mål med text.
MAL = r"""()=>{const lost=[];
  for(const rows of Object.values(acts.rader))for(const [,,phrase,ids] of rows)for(const id of ids){
    const own=id.match(/^2014:968#(K\w+P\w+)@(.+)$/);
    if(own?!showVersion(lookup.get(own[1]),own[2])?.text:!/^2014:968#/.test(id)&&!prepExtract(id)[2])lost.push(phrase+' '+id)}
  for(const ids of Object.values(acts.egna))for(const id of ids)if(!prepExtract(id)[2])lost.push(id);
  return lost}"""


class Olankade(unittest.TestCase):
    def test_alla_hanvisningar_har_lank(self):
        try:
            from playwright.sync_api import sync_playwright
        except ImportError as error:
            if os.getenv("CI"):
                raise
            self.skipTest(str(error))
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROME"))
            for name in ("index.html", "offline.html"):
                with self.subTest(name):
                    page = browser.new_page()
                    page.goto((ROOT / name).as_uri())
                    page.wait_for_function("typeof prepExtract==='function'&&typeof linkedReasonText==='function'")
                    page.add_script_tag(path=str(ROOT / "granskning/olankade.js"))
                    result = page.evaluate(SAMLA)
                    self.assertEqual([], result["errors"])
                    self.assertGreater(result["units"], 1500)
                    used, gaps = set(), []
                    for unit, around in result["out"]:
                        hit = next((i for i, (u, c, _) in enumerate(UNDANTAG) if re.fullmatch(u, unit) and re.search(c, around)), None)
                        gaps.append(f"{unit}: {around.strip()}") if hit is None else used.add(hit)
                    self.assertEqual([], gaps[:40], f"{len(gaps)} hänvisningar utan länk")
                    self.assertEqual(set(range(len(UNDANTAG))), used, "Undantag som inte behövs")
                    self.assertEqual([], page.evaluate(MAL)[:20])
                    page.close()
            browser.close()


if __name__ == "__main__":
    unittest.main()
