import json,unittest,re
from index import ROOT,js_json,load
class Review(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.d=js_json((ROOT/'data.js').read_text(encoding='utf-8'),'window.TILLSYN=')
  cls.idx=load()
 def test_historical_104(self):
  for i in range(7):
   v=self.d['directive_previews'][f'r{490+i}']['items'][0]
   self.assertEqual(v['id'],'Cpre/104')
   self.assertTrue(v['extract'][0].startswith(('2.' if i==0 else chr(96+i)+')')))
   self.assertEqual(len(v['extract']),1 if i else 7)
 def test_27i(self):
  for source in ('comment_reason_sections','prep_material'):
   ids=[r[2] for r in self.d[source]['2025/26:253/7.4.2']['eu']]
   self.assertEqual([x for x in ids if x in ('r284','rev27i4')],['rev27i4','r284'])
   self.assertIn('rev27i5',ids)
   self.assertIn('r204',[r[2] for r in self.d[source]['2025/26:253/6.1.2']['eu']])
   self.assertIn('rev9110',[r[2] for r in self.d[source]['2025/26:253/6.2.3']['eu']])
 def test_sou(self):
  self.assertEqual({v['lydelse'] for v in self.idx['kopplingar'].values() if self.idx['passager'][v['passage']]['rubrik'].startswith('Avsnitt 8.3.7 · Interna modeller')},{'K5P6/2014:968','K5P6/2021:481'})
 def test_backups(self):
  links=re.findall('https://rkrattsdb.gov.se/SFSdoc/[0-9]+/([0-9]+).PDF',(ROOT/'data.js').read_text(encoding='utf-8')+(ROOT/'index.html').read_text(encoding='utf-8'))
  self.assertEqual(len(links),88)
  for n in set(links):
   self.assertTrue((ROOT/'sfs'/(n+('.html' if n=='140969' else '.pdf'))).is_file())
 def test_embedded_prints(self):
  import base64
  offline=(ROOT/'offline.html').read_text(encoding='utf-8')
  copies=js_json(offline,'const embeddedPrints=')
  self.assertEqual(len(copies),7)
  for name,encoded in copies.items():
   self.assertEqual(base64.b64decode(encoded),(ROOT/'sfs'/name).read_bytes())
 def test_belopp(self):
  for n,amount in [(4,'10'),(5,'5')]:
   self.assertIn(amount+' miljarder euro',self.idx['lydelser'][f'K5bP{n}/2026:1072']['lasarens_text'])
   self.assertIn(amount+' miljoner EUR',self.d['directive_articles']['C27/48e']['lines'][n-3])
