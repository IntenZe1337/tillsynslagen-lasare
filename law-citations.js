const lawCitations=window.TILLSYN_LAW_CITATIONS;
const acts=window.TILLSYN_AKTER||{rader:{},utdrag:{}},actLines=acts.rader;
// Samma textnyckel som regulationLinks i app.js.
// "avsnitt 2020/21:36/7.6" finns ofta redan bland läsarens förarbeten.
function prepExtract(id){
 if(acts.utdrag[id])return acts.utdrag[id];
 const key=id.replace(/^avsnitt /,''),rows=[data.comment_reason_sections?.[key],data.prep_material[key]],x=rows.find(x=>x?.text||x?.excerpt)||rows.find(Boolean);
 const [,prop,sec]=key.match(/^(.+)\/([\d.]+)$/),full=data.prep_material[key];
 if(x.unverified){
  const sibling=Object.values(data.comment_reason_sections).find(y=>y.prop===prop&&y.url);
  return ['Prop. '+prop+' avsnitt '+sec,'avsnittsnumret kunde inte beläggas i propositionen',x.note||'Avsnittsnumret står i författningskommentaren men kunde inte beläggas i den publicerade propositionen.',sibling.url.split('#')[0]];
 }
 const text=full?.text||x.excerpt||x.text||'',title=x.title||x.heading?.replace(/^Avsnitt [\d.]+ · /,'')||'';
 return ['Prop. '+prop+' avsnitt '+sec+(title?' · '+title:''),x.excerptTruncated&&!full?.text?'utdrag, avsnittet fortsätter i propositionen':'',text,x.url];
}
// Hänvisningar i förarbetena som inte redan har en länk. Lydelsen anges alltid i rutan.
function prepActs(text,taken){
 return (actLines[textKey(text)]||[]).flatMap(([lo,hi,phrase,ids])=>{
  if(text.slice(lo,hi)!==phrase||taken.some(([a,b])=>a<hi&&lo<b))return [];
  const own=ids.map(x=>x.match(/^2014:968#(K\w+P\w+)@(.+)$/));
  if(own[0]){
   const date=own.map(m=>m[2]).sort().at(-1),targets=own.map(m=>m[1]).filter(id=>showVersion(lookup.get(id),date)?.text);
   return targets.length?[[lo,hi,refAnchor(phrase,['sw',phrase,date,targets],dateLink(targets[0],'~global',date),'act-cite')]]:[];
  }
  const chapters=ids.map(x=>x.match(/^(2014:968#(K\w+))@(.+)$/));
  if(chapters[0])return [[lo,hi,refAnchor(phrase,['akt',phrase,chapters[0][3],chapters.map(m=>m[1])],dateLink(chapters[0][2],'~global',chapters[0][3]),'act-cite')]];
  return [[lo,hi,refAnchor(phrase,['akt',phrase,'',ids],prepExtract(ids[0])[3],'act-cite')]];
 });
}
// Stycken och punkter. "4 § första stycket 2" blir en länk. Ett stycke eller en punkt
// utan paragraf hör till den egna paragrafen, om inte nästa hänvisning tar vid direkt.
const ORDINAL='(?:första|andra|tredje|fjärde|femte|sjätte|sjunde|åttonde|nionde|tionde|sista)';
const PART_NUMBER='\\d+(?!\\d)(?:[a-z](?![a-zåäö])| (?!i [a-zåäö])[a-z](?![a-zåäö]))?';
const PART_LIST=PART_NUMBER+'(?:(?:[–-]|, | och | eller | samt | respektive )'+PART_NUMBER+'(?! ?(?:§|kap\\.)))*';
const styckePattern=ORDINAL+'(?:(?:[–-]|, | och | eller | samt | respektive )'+ORDINAL+')* stycke(?:t|na|n)(?![a-zåäö])(?: '+PART_LIST+'(?! ?(?:§|kap\\.|(?:januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december)))(?![\\d:/.]\\d))?(?: '+ORDINAL+' (?:meningen|strecksatsen))?';
const punktPattern='(?:[Pp]unkt(?:en|erna)? '+PART_LIST+'(?![\\d:/]))';
const attachedPart=new RegExp('^,? (?:'+styckePattern+'|'+punktPattern+')');
const ownPart=new RegExp('(?<![\\wåäö])(?:'+styckePattern+'|'+punktPattern+')','gi');
function partLinks(text,refs,own){
 refs=[...refs].sort((a,b)=>a[0]-b[0]).map(r=>[...r]);
 const out=[];let pos=0;
 refs.forEach((r,i)=>{
  if(r[0]<pos)return;
  const tail=/<\/a>$/.test(r[2])&&/(?:§|\d|\d ?[a-z]|§§)$/.test(text.slice(r[0],r[1]))&&!/\d{4}[:/]\d+$|\/\d+$/.test(text.slice(r[0],r[1]))&&attachedPart.exec(text.slice(r[1],Math.min(r[1]+160,refs[i+1]?.[0]??Infinity)));
  if(tail&&!refs.some(([a,b],j)=>j!==i&&a<r[1]+tail[0].length&&b>r[1])){r[2]=r[2].replace(/<\/a>$/,e(tail[0])+'</a>');r[1]+=tail[0].length;}
  out.push(r);pos=r[1];
 });
 const extra=[];
 for(const m of text.matchAll(ownPart)){
  const lo=m.index,hi=lo+m[0].length;
  if(out.some(([a,b])=>a<hi&&lo<b))continue;
  // "första stycket i 3 §" och "punkt 2 i artikel 4" följer den angivna bestämmelsen.
  const next=out.find(([a])=>a>=hi),gap=next&&text.slice(hi,next[0]);
  if(next&&/^ i (?:den |samma )?$/.test(gap)&&/^<a /.test(next[2])){extra.push([lo,hi,next[2].replace(/>[^<]*<\/a>$/,'>'+e(m[0])+'</a>')]);continue;}
  // "artikel 27j.1 första stycket a och andra stycket i direktivet" gäller samma artikel.
  const before=text.slice(0,lo),last=out.filter(([,b])=>b<=lo).at(-1),link=last&&text.slice(last[1],lo);
  if(last&&/^<a /.test(last[2])&&/^(?: [a-z]\b)?(?:(?:, | och | eller |[–-])[a-z]\b)*(?:,| och| eller| samt) $/.test(link)&&/^(?:[).,;]| i (?!paragrafen|denna))/.test(text.slice(hi))){extra.push([lo,hi,last[2].replace(/>[^<]*<\/a>$/,'>'+e(m[0])+'</a>')]);continue;}
  // En artikel som saknar länk får inte ge stycket ett mål i den egna paragrafen.
  if(/artik(?:el|eln|larna|lar) [\da-z.,–\- ]{1,60}$/.test(before)&&!last)continue;
  const target=own&&own(text,lo,hi,/(?:nuvarande|hittillsvarande) $/i.test(before));
  if(target)extra.push([lo,hi,target(m[0])]);
 }
 return out.concat(extra).sort((a,b)=>a[0]-b[0]);
}
const ownLaw=(ids,date)=>phrase=>refAnchor(phrase,['sw',phrase,date,[].concat(ids)],dateLink([].concat(ids)[0],'~global',date),'act-cite');
// Vilken paragraf en kommentar eller ett yttrande gäller. Lydelsen är den som ändringen gav.
let prepOwners,commentCopies;
const oneLine=s=>s.replace(/\s+/g,' ');
function readPrepOwners(){
 prepOwners=new Map();commentCopies=[];
 const add=(text,id,sfs)=>{
  if(!text)return;
  const v=(lookup.get(id)?.versions||[]).find(x=>x.sfs===sfs&&x.text&&x.change!=='repeal');
  if(!v)return;
  // Samma kommentar kan gälla två paragrafer. Då visas båda.
  const [ids=[]]=prepOwners.get(text)||[];
  prepOwners.set(text,[[...new Set([...ids,id])],v.from]);
 };
 for(const [key,rows] of Object.entries(data.legacy_comments))for(const s of rows){
  // "Avser dåvarande 1 kap. 5 §": paragrafen hade ett annat nummer när kommentaren skrevs.
  const then=/dåvarande (\d+) kap\. (\d+) §/.exec(s.label||'');
  add(s.text,then?'K'+then[1]+'P'+then[2]:key.replace(/-.*/,''),s.sfs);commentCopies.push(s);
 }
 for(const [key,x] of Object.entries(data.comment_source_entries)){
  if(x.targetLawId)add(x.text,x.targetLawId,x.targetSfs);
  // Ett lagförslag som antogs med samma lydelse, till exempel bill:H103228:2.1:K2P1p3.
  const bill=x.kind==='bill'&&x.enacted?.text===x.text&&/:(K\w+?P\d+)p\d+$/.exec(key);
  if(bill)add(x.text,bill[1],x.enacted.source.replace('SFS ',''));
 }
}
function prepOwner(text){
 if(!prepOwners)readPrepOwners();
 const act=acts.egna?.[textKey(text)];
 if(act)return (t,lo,hi,earlier)=>{
  const target=earlier?act[1]:act[0];
  return target?phrase=>refAnchor(phrase,['akt',phrase,'',[target]],acts.utdrag[target][3],'act-cite'):null;
 };
 const [ids,date]=prepOwners.get(text)||[];
 return ids?.length<3?(t,lo,hi,earlier)=>{
  const day=earlier?dateBefore(date):date;
  return ids.every(id=>showVersion(lookup.get(id),day)?.text)?ownLaw(ids,day):null;
 }:null;
}
// En kommentar som öppnas från en annan paragraf har samma EU-länkar som på sin egen plats.
function copiedEu(text){
 if(!prepOwners)readPrepOwners();
 const flat=oneLine(text);
 const s=commentCopies.find(s=>s.eu?.length&&oneLine(s.text).includes(flat));
 if(!s)return [];
 // Läget räknas i tecken utan blanktecken, som är det enda som skiljer texterna åt.
 const bare=t=>t.replace(/\s/g,''),shift=bare(s.text).indexOf(bare(text)),places=[];
 for(let i=0;i<text.length;i++)if(/\S/.test(text[i]))places.push(i);
 return s.eu.flatMap(([lo,hi,k])=>{
  const a=bare(s.text.slice(0,lo)).length-shift,b=a+bare(s.text.slice(lo,hi)).length;
  return a>=0&&b<=places.length?[[places[a],places[b-1]+1,k]]:[];
 });
}
const textKey=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return s.length+'-'+(h>>>0);};
for(const [sfs,entries] of Object.entries(window.TILLSYN_UTDRAG||{})){
 lawCitations.sw[sfs]={...lawCitations.sw[sfs],...entries};
}
const refUrl='https://eur-lex.europa.eu/legal-content/SV/TXT/?uri=CELEX:';
const displayLines=ls=>ls.map(s=>s.replace(/^\x01/,''));
const articleNumber=s=>s.split(/[. ]/)[0];

function euScope(token,lines){
 const [first,qualifier='']=token.match(/^\S+|(?<= )[^]*$/g)||[token];
 const [,point,definition]=first.split('.');
 let selected=lines, narrow=false;
 if(point){
  const starts=lines.map((l,i)=>[l,i]).filter(([l])=>/^\d+[a-z]?\.\s/.test(l));
  const index=starts.findIndex(([l])=>l.startsWith(point+'. '));
  if(index<0)return null;
  selected=lines.slice(starts[index][1],starts[index+1]?.[1]??lines.length);narrow=true;
 }
 // In CRD 48i(2) the second subparagraph includes its list of indicators.
 if(token==='48i.2 andra stycket'&&selected[1]?.startsWith('Vid tillämpning av punkt 1 b och c')&&selected.at(-1)?.startsWith('i) ')){
  return displayLines(selected.slice(1));
 }
 if(definition){
  const idx=selected.findIndex(l=>l.startsWith('('+definition+') ')||l.startsWith('\x01'+definition+'. ')||l.startsWith(definition+') '));
  if(idx<0)return null;
  const end=selected.findIndex((l,i)=>i>idx&&/^\(\d+[a-z]?\) |^\x01\d+[a-z]?\. |^\d+[a-z]?\) /.test(l));
  selected=selected.slice(idx,end<0?undefined:end);narrow=true;
 }
 if(/^[a-z](?:[–-][a-z])?$/.test(qualifier)){
  const [a,b=a]=qualifier.split(/[–-]/);
  const hits=[...selected.join(' ').matchAll(/(?:^|\s)\(?([a-z])\)\s+(?=\S)/g)];
  const starts=hits.filter(m=>m[1]===a),ends=hits.filter(m=>m[1]===b);
  if(starts.length===1&&ends.length===1){
   const start=hits.indexOf(starts[0]),end=hits.indexOf(ends[0]);
   if(start<=end){selected=[selected.join(' ').slice(hits[start].index,hits[end+1]?.index).trim()];narrow=true;}
  }
 }else if(qualifier){
  const n=['första','andra','tredje','fjärde'].findIndex(x=>qualifier.startsWith(x+' stycket'));
  // An article's list items are not separate unnumbered paragraphs.
  if(n>=0&&n<selected.length&&!selected.some(x=>/^\(?[a-z0-9]+\)/.test(x))){selected=[selected[n]];narrow=true;}
 }
 return narrow?displayLines(selected):null;
}
// De svenska lydelserna i 7 kap. 2 och 3 §§ anger intervallet även
// när ett artikelnummer har utgått. Behåll sådana nummer som upplysningar.
function crrRange(code,raw){
 return code==='CRR'&&/^11[–-]24$/.test(raw)?window.TILLSYN_CRR_INTERVAL:null;
}
// En utgången artikel visas i sin sista lydelse, tydligt märkt som äldre.
function olderEU(edition,number){
 const row=edition?.[2][number],article=row&&(lawCitations.articles[row[0]]||window.TILLSYN_CRR_INTERVAL?.articles[row[0]]);
 if(!article)return '';
 return '<p class="eu-meta">Äldre lydelse · '+formatDate(edition[0])+'</p><h4>Artikel '+e(number+(article[0]?' · '+article[0]:''))+'</h4><div class="eu-law">'+
  displayLines(article[1]).map(t=>'<p>'+e(t)+'</p>').join('')+'</div>';
}
// Riksdagens fulltext finns bara i dagens lydelse. Vid andra datum visas den för jämförelse.
function presentLaw(raw){
 return raw?'<p class="eu-meta">Till jämförelse · '+(raw[2]?'Riksdagens fulltext till SFS '+raw[2]+', hämtad 2026-12-19':'utdrag från 2026-12-18')+'. Det kan avvika från lydelsen vid valt datum.</p><div class="eu-law">'+
  raw[1].map(t=>'<p>'+e(t)+'</p>').join('')+'</div>':'';
}
// Lagen anger själv vilken lydelse av vissa direktiv som avses: definitionerna i 1 kap. 1 och 2 §§
// samt hänvisningen till konglomeratdirektivet. Utgåvan är den sista som innehåller den angivna
// ändringsakten men inga senare ändringar.
const lockedEU={
 CRD:[['2020-12-29','02013L0036-20201229','enligt direktiv (EU) 2019/878'],
  ['2021-06-26','02013L0036-20210628','enligt direktiv (EU) 2019/2034'],
  ['2026-07-01','02013L0036-20260711','enligt direktiv (EU) 2024/1619'],
  ['2027-01-11','02013L0036-20270111','enligt direktiv (EU) 2024/1619']],
 IFD:[['2021-06-26','32019L2034',''],['2030-01-10','02019L2034-20240109','enligt direktiv (EU) 2023/2864']],
 FiCo:[['2014-08-02','32002L0087','']]
};
function findEUEdition(code,date,raw=''){
 const [name,versions]=lawCitations.acts[code];
 const editions=crrRange(code,raw)?.editions||versions;
 const locked=lockedEU[code]?.findLast(row=>row[0]<=date);
 return [name,locked?editions.find(row=>row[1]===locked[1]):editions.findLast(row=>row[0]<=date)||editions[0],editions,locked];
}
function lawEUPreview([code,tokens,raw,date]){
 // The statutory reference is printed as 4.1.26. Keep that reference, show
 // the original act named by 1:1 and label the separate comparison explicitly.
 const mixedHolding=code==='IFD'&&raw==='4.1.26';
 const [name,row,editions,locked]=findEUEdition(code,mixedHolding?'2019-12-05':date,raw);
 const [stamp,celex,arts,available]=row;
 const newer=locked&&code!=='FiCo'&&editions.findLast(v=>v[0]<=date&&v[0]>stamp);
 const range=crrRange(code,raw),removed=new Map();
 let notice='';
 if(range){
  if(arts['12a']&&!tokens.includes('12a'))tokens=tokens.flatMap(n=>n==='12'?[n,'12a']:[n]);
  if(date>='2020-12-28')removed.set('12',['2020-12-28','32019R0876','2019/876, artiklarna 1.7 och 3.4']);
  if(date>='2021-06-26')for(const n of ['15','16','17'])removed.set(n,['2021-06-26','32019R2033','2019/2033, artiklarna 62.7 och 66']);
  if(removed.size)notice+='<p class="eu-note">Utgångna artikelnummer i intervallet · '+[...removed.keys()].join(', ')+'. Välj numret för ändringsakt och äldre text.</p>';
  if(date>='2021-06-26'&&date<'2021-06-29')notice+='<p class="eu-note">Konsolideringen föregår valt datum. Kontrollera även '+orig(refUrl+'32019R2033','artikel 62 i 2019/2033')+' och '+orig(refUrl+'32019R0876','tillämpningsdatumen i artikel 3 i 2019/876')+'.</p>';
 }
 const options=[...new Set(tokens.map(articleNumber))].map(num=>{
  const replacement=range&&num==='12a'&&date>='2022-11-14'&&date<'2023-01-01';
  const found=replacement?editions.find(v=>v[0]==='2023-01-01')[2][num]:arts[num];
  const base=refUrl+celex;
  const scoped=tokens.filter(x=>articleNumber(x)===num);
  const label='Artikel '+num;
  if(removed.has(num)){
   const [until,amendment,article]=removed.get(num);
   const previous=editions.findLast(v=>v[0]<until&&v[2][num]);
   const url=refUrl+amendment;
   return {label:label+' · utgått',url,html:'<p class="eu-note">'+label+' har utgått från '+until+'. '+orig(url,'Se förordning (EU) '+article)+'.</p>'+olderEU(previous,num)+'<p>'+orig(refUrl+previous[1]+'#'+previous[2][num][1],'Äldre konsolidering · '+previous[0])+'</p>'};
  }
  if(!found){
   const previous=[...editions].reverse().find(x=>x[0]<stamp&&x[2][num]);
   const prevLink=previous?'<p>'+orig(refUrl+previous[1]+'#'+previous[2][num][1],'Äldre lydelse · '+formatDate(previous[0]))+'</p>':'';
   return {label,url:base,html:'<p class="eu-note">'+(available?'Artikeln finns inte i den valda konsolideringen.':'Artikeltexten har inte kunnat verifieras i denna lydelse.')+'</p><p>'+orig(base,'Kontrollera hos EUR-Lex')+'</p>'+olderEU(previous,num)+prevLink};
  }
  const [title,lines]=range?.articles[found[0]]||lawCitations.articles[found[0]];
  const url=replacement?refUrl+'32022R2036':base+'#'+found[1], clean=displayLines(lines);
  const extract=mixedHolding?[]:scoped.flatMap(t=>euScope(t,lines)||[]);
  const marks=extract.length?markedEUArticle(clean,[...new Set(extract)]):'<div class="eu-law">'+clean.map(t=>'<p>'+e(t)+'</p>').join('')+'</div>';
  const source=replacement?'<p class="eu-note">Ersatt från 2022-11-14 genom förordning (EU) 2022/2036, artiklarna 1.2 och 4.</p>':'';
  return {label,url,html:source+'<h4>'+e(label+(title?' · '+title:''))+'</h4>'+marks+'<p>'+orig(url,replacement?'Öppna ändringsakten hos EUR-Lex':'Öppna artikeln hos EUR-Lex')+'</p>'};
 });
 if(mixedHolding){
  const comparison=data.directive_previews['9'], article=data.directive_articles[comparison.items[0].id];
  options.unshift({label:'Artikel 3.1.26 · jämförelse',url:article.url,html:euArticle(comparison,0)});
 }
 const broad=/^(\d+)[–-](\d+)$/.exec(raw);
 const notes=notice+(mixedHolding?editorialNote('I lagtexten står 4.1.26. Artikel 4 gäller behöriga myndigheter och saknar ett sådant led. Definitionen finns i artikel 3.1.26. Välj artikel 4 för att kontrollera originalhänvisningen.','deviation'):'')+
  (code==='FiCo'?'<p class="eu-note">Lagtexten hänvisar uttryckligen till direktivets ursprungliga lydelse. '+orig(refUrl+'02002L0087-20240109','Se även den senare konsolideringen hos EUR-Lex')+'.</p>':'')+
  (locked&&newer?'<p class="eu-note">'+orig(refUrl+newer[1],'Senare konsolidering hos EUR-Lex · '+formatDate(newer[0]))+'</p>':'')+
  (code==='SCE'?'<p class="eu-note">Lagtexten anger 1435/2010. Datumet och titeln i bestämmelsen motsvarar förordning (EG) nr 1435/2003. Lagtexten är återgiven oförändrad.</p>':'')+
  (broad&&+broad[2]-+broad[1]>30?'<p class="eu-note">Första och sista artikelnumret visas här. '+orig(refUrl+celex,'Se hela intervallet i rättsakten')+'.</p>':'');
 return {citation:name+' · '+raw,meta:mixedHolding?'Ursprunglig lydelse · redaktionell jämförelse':locked?(celex.startsWith('3')?'Ursprunglig lydelse, som lagen hänvisar till':'Lydelsen '+locked[2]+', som lagen hänvisar till · konsolidering '+formatDate(stamp)):'EUR-Lex · '+(celex.startsWith('3')?'originalakt ':'konsolidering ')+formatDate(stamp),notes,options};
}

const terrorAct=[/terroristbrottslagen\s*\(2022:666\)/i,'2022:666','Terroristbrottslagen'];
const externalLaws=[
 [/brottsbalken\b/i,'1962:700','Brottsbalken'],
 [/lagen(?: \(2004:297\))? om bank- och finansieringsrörelse/i,'2004:297','Bank- och finansieringsrörelselagen'],
 [/lagen(?: \(2007:528\))? om värdepappersmarknaden/i,'2007:528','Lagen om värdepappersmarknaden'],
 [/lagen(?: \(2014:966\))? om kapitalbuffertar/i,'2014:966','Lagen om kapitalbuffertar'],
 [/lagen(?: \(2004:575\))? om europabolag/i,'2004:575','Lagen om europabolag'],
 [/lagen(?: \(2006:595\))? om europakooperativ/i,'2006:595','Lagen om europakooperativ'],
 [/lagen(?: \(2004:46\))? om värdepappersfonder/i,'2004:46','Lagen om värdepappersfonder'],
 [/lagen(?: \(2010:751\))? om betaltjänster/i,'2010:751','Lagen om betaltjänster'],
 [/lagen(?: \(2013:561\))? om förvaltare av alternativa investeringsfonder/i,'2013:561','Lagen om förvaltare av alternativa investeringsfonder'],
 [/lagen(?: \(2017:630\))? om åtgärder mot penningtvätt/i,'2017:630','Penningtvättslagen'],
 [/aktiebolagslagen\b/i,'2005:551','Aktiebolagslagen'],
 [/lagen(?: \(2018:672\))? om ekonomiska föreningar/i,'2018:672','Lagen om ekonomiska föreningar'],
 [/lagen(?: \(1995:1571\))? om insättningsgaranti/i,'1995:1571','Lagen om insättningsgaranti'],
 [/lagen(?: \(2015:1016\))? om resolution/i,'2015:1016','Lagen om resolution'],
 [/lagen(?: \(2006:531\))? om särskild tillsyn över finansiella konglomerat/i,'2006:531','Lagen om särskild tillsyn över finansiella konglomerat'],
 [/förvaltningslagen\s*\(1986:223\)/i,'1986:223','Förvaltningslagen (1986:223)'],
];
const chapterNo='\\d+\\s*[a-z]?';
const sectionNo='\\d+(?: ?[a-z](?![a-zåäö]))?';
const sectionGroup=new RegExp('(?<![\\d.])(?:(?<chapter>'+chapterNo+')\\s+kap\\.\\s*)?(?<group>'+sectionNo+'(?:[–-]'+sectionNo+')?(?:(?:, | och | eller )'+sectionNo+'(?:[–-]'+sectionNo+')?)*)\\s+§{1,2}','gi');
const qualifierHead=/^(?:\s+(?:första|andra|tredje|fjärde|femte|sjätte)(?: (?:och|eller) (?:första|andra|tredje|fjärde))? stycke(?:t|na))?(?:\s+\d+(?:\s+eller \d+)?)?\s*/i;
function extURL(sfs){return 'https://data.riksdagen.se/dokument/sfs-'+sfs.replace(':','-')+'.html';}
// Daterade hänvisningar som skulle landa i nyare text eller fel nummer i
// den konsoliderade externa lagen. Första dag ingår, sista gränsen ingår inte.
// Varje rad anger ändringsförfattningen, startsidan och för digital SFS även
// utgivningsmånad. Övergångsbestämmelser kan styra tillämpningen.
const historicalLinks={
 '1962:700/K20P3':[['2023-08-01','2026-08-01','2023:494',1,'06']],
 '2004:297/K6P2':[
  ['2007-02-01','2016-02-01','2006:1387',3],
  ['2016-02-01','2020-12-29','2015:1029',4]
 ],
 '2004:297/K6P2a':[
  ['2014-08-02','2018-05-25','2014:982',4],
  ['2018-05-25','2025-01-17','2018:327',1,'04']
 ],
 '2004:297/K6P2b':[['2016-11-01','2025-01-17','2016:893',1]],
 '2004:297/K6P5':[['2007-02-01','2026-07-01','2006:1387',4]],
 '2004:297/K15P8':[['2017-08-02','2026-07-01','2017:691',3]],
 '2004:297/K15P9d':[['2015-05-01','2024-01-01','2015:184',5]],
 '2006:595/P21':[
  ['2011-04-01','2016-07-01','2010:2074',3],
  ['2016-07-01','2018-07-01','2016:119',1],
  ['2018-07-01','2019-12-15','2018:727',1,'06']
 ],
 '2006:595/P26':[['2006-08-18','2018-07-01','2006:595',7]],
 '2007:528/K1P4b':[
  ['2021-06-26','2022-01-01','2021:480',2,'06'],
  ['2022-01-01','2022-02-28','2021:500',1,'06'],
  ['2022-02-28','2022-08-12','2021:967',4,'11'],
  ['2022-08-12','2024-07-01','2022:743',2,'06'],
  ['2024-07-01','2025-09-29','2024:115',2,'03'],
  ['2025-09-29','2026-07-01','2025:316',2,'05']
 ],
 '2007:528/K8P4':[
  ['2007-11-01','2016-02-01','2007:528',22],
  ['2016-02-01','2020-12-29','2015:1032',4],
  ['2020-12-29','2021-06-26','2020:1210',2,'12']
 ],
 '2007:528/K8P4a':[['2014-08-02','2018-05-25','2014:985',5]],
 '2007:528/K8P5':[['2007-11-01','2021-06-26','2007:528',22]],
 '2010:751/K3P2':[
  ['2014-08-02','2018-05-01','2014:988',1],
  ['2018-05-01','2019-12-15','2018:175',9,'04']
 ],
 '2013:561/K7P6':[['2014-08-02','2018-01-01','2014:991',4]],
 '2013:561/K7P6a':[['2014-08-02','2018-01-01','2014:991',4]],
 '2014:966/K1P2':[['2021-06-26','2026-07-01','2021:482',1,'06']],
 '2015:1016/K2P1':[
  ['2021-06-26','2021-07-01','2021:498',1,'06'],
  ['2021-07-01','2022-04-01','2021:504',1,'06'],
  ['2022-04-01','2025-11-01','2022:194',1,'03'],
  ['2025-11-01','2026-07-01','2025:890',1,'10']
 ]
};
function historicalSw(sfs,key,date){
 const row=historicalLinks[sfs+'/'+key]?.find(([from,end])=>from<=date&&date<end);
 if(!row)return;
 const [from,end,number,page,month]=row,[year,n]=number.split(':'),y=year.slice(2);
 const pdf=month?'https://svenskforfattningssamling.se/sites/default/files/sfs/'+
  year+'-'+month+'/SFS'+year+'-'+n+'.pdf':'https://rkrattsdb.gov.se/SFSdoc/'+y+'/'+y+n.padStart(4,'0')+'.PDF';
 return {from,end,number,page,url:pdf+'#page='+page};
}
function existedInRange(sfs,key,date){
 const since={
  '2007:528/K8P4b':'2016-11-01','2007:528/K8P4c':'2021-06-26',
  '2004:297/K6P2b':'2016-11-01','2004:297/K6P2c':'2025-01-17'
 };
 return (since[sfs+'/'+key]||'')<=date;
}


function swTarget(sfs,target,date){
 const history=historicalSw(sfs,target,date);
 if(history)return history.url;
 if(sfs==='2004:46'&&date<'2018-01-01'&&['K2P10','K2P10a'].includes(target))
  return 'https://rkrattsdb.gov.se/SFSdoc/14/140981.PDF#page=1';
 const row=lawCitations.sw?.[sfs]?.[target];
 return branchResolution(sfs,target,date)||extURL(sfs)+
  (row||sfs===terrorAct[1]?'#'+(row?.[3]||target):'');
}
function sectionNums(group,candidates=[]){
 const nums=[];
 const order=(x,y)=>x.localeCompare(y,'sv',{numeric:true});
 for(const raw of group.split(/, | och | eller /)){
  const [a,b]=raw.replace(/ /g,'').split(/[–-]/);
  if(!b){nums.push(a);continue;}
  const within=candidates.filter(n=>order(a,n)<=0&&order(n,b)<=0).sort(order);
  if(within.length)nums.push(...within);
  else nums.push(a,b);
 }
 return [...new Set(nums)];
}
function refAnchor(label,spec,href,kind){
 return '<a class="'+kind+'" data-law-cite="'+e(JSON.stringify(spec))+'" href="'+e(href)+'" aria-haspopup="dialog">'+e(label)+'</a>';
}
// The consolidated act uses the same anchor for the outgoing and incoming texts.
function branchResolution(sfs,target,date){
 return sfs==='2015:1016'&&target==='K8P12'&&date>='2027-01-11'?
  'https://svenskforfattningssamling.se/sites/default/files/sfs/2026-06/SFS2026-1073.pdf#page=5':'';
}
const swNumber=target=>target.replace(/^K(\w+)P(\w+)$/,'$1 kap. $2 §').replace(/^P/,'')+(target.startsWith('P')?' §':'');
function comparisonLbf(target,date,published){
 const renumbered=historicalSw('2004:297',target,date)&&/^K6P2[ab]$/.test(target);
 const key=renumbered?(target==='K6P2a'?'K6P2b':'K6P2c'):target;
 return '<p><button data-lbf="'+e(key)+'">Visa LBF intill'+(renumbered?' · nytt nummer '+e(published[key][0]):'')+' · 2026-12-18</button></p>';
}
// Paragrafen i den lydelse som gäller den dag läsaren visar, ur svenska-lydelser.js.
function datedSw(sfs,target,date){
 const rows=window.TILLSYN_SVENSKA_LYDELSER?.[sfs]?.[target]||[],n=rows.findIndex(([from,end])=>from<=date&&(!end||date<end));
 if(n<0)return '';
 const [from,end,act,url,text]=rows[n],next=rows[n+1],print=historicalSw(sfs,target,date);
 const first=from==='2014-08-02'?'Gällde den 2 augusti 2014':'Från '+formatDate(from);
 const later=next?' Ändras från '+formatDate(next[0])+' genom SFS '+next[2]+'.':'';
 const site=url.includes('riksdagen')?'Öppna författningen hos Riksdagen':url.includes('lagen.nu')?'Öppna lydelsen hos lagen.nu':url.includes('svenskforfattningssamling')?'Öppna SFS '+act:'Öppna i Bankrätt';
 return '<p class="eu-meta">Lydelse den '+e(formatDate(date))+' · '+(act===sfs?'ursprunglig lydelse':'SFS '+e(act))+'</p><p class="eu-note">'+e(first+(end?' till '+formatDate(dateBefore(end)):'')+'.'+later)+'</p>'+
  '<div class="eu-law">'+text.map(t=>'<p>'+e(t)+'</p>').join('')+'</div><p>'+orig(url,site)+(print?' · '+orig(print.url,'SFS '+print.number+' · s. '+print.page):'')+' · '+orig('https://rkrattsbaser.gov.se/sfsr?bet='+encodeURIComponent(sfs),'SFS-register och ändringar')+'</p>';
}
function swLawPreview([scope,date,targets,sfs,name]){
 const resolution=targets.length===1&&branchResolution(sfs,targets[0],date);
 if(resolution){
  const html='<p class="eu-note">Riksgäldskontoret får under särskilda förutsättningar vidta åtgärder mot en EES-filial. Bestämmelsen omfattar flera åtgärder. Kontrollera särskilt om verksamheten upphör enligt 5 b kap. 7 § tillsynslagen.</p>'+
   (acts.utdrag['2015:1016#K8P12@2027-01-11']?'<p class="eu-meta">Kommande lydelse från 2027-01-11</p><div class="eu-law">'+acts.utdrag['2015:1016#K8P12@2027-01-11'][2].split('\n').map(t=>'<p>'+e(t)+'</p>').join('')+'</div>':'')+
   '<p>'+orig(resolution,'Öppna 8 kap. 12 § i SFS 2026:1073, s. 5')+' · '+orig(extURL(sfs),'Kontrollera senare ändringar hos riksdagen')+'</p>';
  return {citation:name,meta:'Redaktionellt förtydligande · ändringen den 11 januari 2027',notes:'',options:[{label:'8 kap. 12 §',html}]};
 }
 const published=lawCitations.sw?.[sfs];
 const url=sfs?extURL(sfs):'';
 const options=targets.map(target=>{
  if(sfs){
   const raw=published?.[target],link=swTarget(sfs,target,date);
   if(raw?.[2]==='2014:981'&&date>='2014-08-02'&&date<'2018-01-01'){
    const note=target==='K2P10a'?'Beteckningen ändrades till 2 kap. 11 §.':'Bestämmelsen upphävdes. Numret återanvändes.';
    return {label:raw[0],html:'<p class="eu-note">SFS 2014:981 · 2014-08-02–2017-12-31</p>'+
     '<div class="eu-law">'+raw[1].map(t=>'<p>'+e(t)+'</p>').join('')+'</div><p>'+
     orig(link,'Original med fotnoter')+'</p><p class="eu-note">Ändring 2018-01-01 · '+note+' '+
     orig('https://rkrattsbaser.gov.se/sfsr?bet=2004%3A46','Kontrollera SFS 2017:1143')+'</p>'};
   }
   const lbf=sfs==='2004:297'&&raw;
   const dated=datedSw(sfs,target,date);
   if(dated)return {label:raw?.[0]||swNumber(target),html:dated+(lbf?comparisonLbf(target,date,published):'')};
   const haveText=raw&&!['2014:981','2014:991'].includes(raw[2])&&
    (sfs==='1986:223'?date<'2018-07-01':date===TODAY||lbf&&date==='2026-12-18');
   const notice=lbf?'Utdrag för jämförelse med LBF den 18 december 2026.':
    (raw?.[2]?'Riksdagens fulltext till SFS '+raw[2]+' · hämtad 2026-12-19. ':'Sparat utdrag från Riksdagen. ')+
     'Kontrollera lydelsen för valt datum i originalet.';
   const register=orig('https://rkrattsbaser.gov.se/sfsr?bet='+encodeURIComponent(sfs),'SFS-register och ändringar');
   const previous=historicalSw(sfs,target,date);
   const renumbered=previous&&sfs==='2004:297'&&/^K6P2[ab]$/.test(target);
   const compareKey=renumbered?(target==='K6P2a'?'K6P2b':'K6P2c'):target;
   const comparison=lbf?comparisonLbf(target,date,published):'';
   if(previous){
    const oldAif=raw?.[2]==='2014:991';
    const status=oldAif?(target==='K7P6'?'Paragrafen upphävdes.':
     'Paragrafen fick det nya numret 7 kap. 6 §.'):renumbered?'Numreringen ändrades.':'Lydelsen ändrades.';
    return {label:raw[0],html:'<p class="eu-note">Vid uppslagsdatum '+e(date)+
     ' · äldre lydelse från '+previous.from+'</p>'+
     (oldAif?'<div class="eu-law">'+raw[1].map(t=>'<p>'+e(t)+'</p>').join('')+'</div>':'')+
     '<p>'+orig(link,'SFS '+previous.number+' · s. '+previous.page+' · öppna originalet')+'</p>'+
     '<p class="eu-note">'+previous.end+' · '+status+' Kontrollera övergångsreglerna.</p>'+
     (oldAif?'':presentLaw(published?.[compareKey]).replace('Till jämförelse',renumbered?'Till jämförelse · nytt nummer '+e(published[compareKey][0]):'Till jämförelse'))+comparison+'<p>'+register+'</p>'};
   }
   const expired=sfs==='1986:223';
   const datedNote=expired?'Förvaltningslagen (1986:223) upphävdes 2018-07-01.':notice;
   return {label:raw?.[0]||swNumber(target),
    html:(haveText?'<p class="eu-note">'+datedNote+'</p><div class="eu-law">'+raw[1].map(t=>'<p>'+e(t)+'</p>').join('')+'</div>':
     '<p class="eu-note">Uppslagsdatum '+e(date)+'. Kontrollera lydelsen och övergångsreglerna. Riksdagens fulltext visar inte en separat version för valt datum.</p>'+(['2014:981','2014:991'].includes(raw?.[2])?'':presentLaw(raw)))+
     comparison+'<p>'+orig(link,'Öppna författningen hos Riksdagen')+' · '+register+'</p>'};
  }
  const row=lookup.get(target),v=showVersion(row,date),link=dateLink(target,'~global',date);
  if(!v&&row?.versions[0]?.from>date){
   const future=row.versions[0];
   return {label:label(row),html:'<p class="eu-note">Bestämmelsen har ännu inte trätt i kraft vid valt datum. '+
    'Se även övergångsreglerna.</p><p><a data-law-go href="'+e(dateLink(target,'~global',future.from))+
    '">Visa från '+e(future.from)+'</a> · '+orig(future.url,'SFS '+future.sfs)+'</p>'+
    (future.text?'<p class="eu-meta">Kommande lydelse från '+e(future.from)+'</p><div class="eu-law">'+displayLaw(future).split('\n').map(t=>'<p>'+e(t)+'</p>').join('')+'</div>':'')};
  }
  return {label:label(row),html:(v?.text?'<div class="eu-law">'+displayLaw(v).split('\n').map(t=>'<p>'+e(t)+'</p>').join('')+'</div>':'<p class="eu-note">Bestämmelsen saknas i den valda lydelsen.</p>')+'<p><a href="'+e(link)+'" data-law-go>Gå till bestämmelsen</a>'+(v?.url?' · '+orig(v.url,'SFS '+v.sfs):'')+'</p>'};
 });
 return {citation:sfs?name:scope,meta:sfs?'Extern lag · SFS '+sfs:'Tillsynslagen · '+formatDate(date),notes:'',options};
}
function sourceReferences(t,date,provisionId){
 const refs=[];
 const eu=lawCitations.lines[provisionId]?.[t]||[];
 for(const [lo,hi,code,tokens,raw] of eu){
  const [,row]=findEUEdition(code,code==='IFD'&&raw==='4.1.26'?'2019-12-05':date,raw);
  const art=row[2][articleNumber(tokens[0])];
  const href=refUrl+row[1]+(art?'#'+art[1]:'');
  refs.push([lo,hi,refAnchor(t.slice(lo,hi),['eu',code,tokens,raw,date],href,'eu-cite')]);
 }
 const current=lookup.get(provisionId)?.c;
 const groups=[...t.matchAll(sectionGroup)].map(m=>{
  const end=m.index+m[0].length,rest=t.slice(end).replace(qualifierHead,'');
  let ext=externalLaws.find(([pattern])=>rest.search(pattern)===0);
  // Both references in this limb belong to the same external act.
  if(/^K1aP(?:11|30|40|49|58)$/.test(provisionId)&&
     (rest.search(terrorAct[0])===0||(/^samma lag\b/.test(rest)&&terrorAct[0].test(t.slice(0,m.index)))))ext=terrorAct;
  // In this provision both conditions explicitly refer to the same external act.
  if(!ext&&provisionId==='K1aP27'&&/^3 kap\. 2 §$/.test(m[0]))
   ext=externalLaws.find(row=>row[1]==='2004:297');
  if(!ext&&/^K1aP(?:36|47)$/.test(provisionId)&&m[0]==='27 kap. 3 §'&&
     /^samma lag\b/.test(rest)&&/aktiebolagslagen/.test(t.slice(0,m.index)))
   ext=externalLaws.find(row=>row[1]==='2005:551');
  if(!ext&&/^K1aP(?:37|55)$/.test(provisionId)&&m[0]==='7 kap. 51 §'&&
     /^och (23 kap\. 56|24 kap\. 61) § första stycket aktiebolagslagen/.test(rest))
   ext=externalLaws.find(row=>row[1]==='2005:551');
  return {m,end,rest,ext,cap:m.groups.chapter?.replace(/\s/g,'')};
 });
 const joined=(a,b)=>{const gap=t.slice(a.end,b.m.index).replace(qualifierHead,'').trim();return /^(?:,|och|eller|samt)$/.test(gap);};
 for(let j=groups.length-2;j>=0;j--){
  const a=groups[j],b=groups[j+1];
  if(!a.ext&&b.ext&&!b.cap&&joined(a,b))a.ext=b.ext;
 }
 for(let j=0;j<groups.length;j++){
  const g=groups[j], previous=groups[j-1];
  if(!g.cap&&previous?.cap&&g.ext===previous.ext&&joined(previous,g))g.cap=previous.cap;
  const {m,end,rest,ext}=g,cap=g.cap||(!ext?current:'');
  if(ext){
   const [,sfs,name]=ext;
   const prefix=(cap?'K'+cap:'')+'P';
   const known=Object.keys(lawCitations.sw?.[sfs]||{})
    .filter(k=>k.startsWith(prefix)&&existedInRange(sfs,k,date)).map(k=>k.slice(prefix.length));
   const targets=sectionNums(m.groups.group,known).map(n=>prefix+n);
   if(targets.length){
    const target=targets[0],link=swTarget(sfs,target,date);
    refs.push([m.index,end,refAnchor(m[0],['sw',m[0],date,targets,sfs,name],link,'xref')]);
   }
  }else if(cap&&!/^(?:lagen|förordningen|kapitaltäckningslagen|aktiebolagslagen|offentlighets- och sekretesslagen|rättegångsbalken)\b/i.test(rest)){
   const known=data.lawrecords.filter(row=>row.c===cap&&showVersion(row,date)?.text&&showVersion(row,date).change!=='repeal').map(row=>row.n.replace(/\s/g,''));
   const targets=sectionNums(m.groups.group,known).filter(n=>known.includes(n)).map(n=>id(cap,n));
   if(targets.length)refs.push([m.index,end,refAnchor(m[0],['sw',m[0],date,targets],dateLink(targets[0],'~global',date),'xref')]);
   else if(provisionId==='K10P2'&&cap==='5b'&&date>='2026-07-01'&&date<'2027-01-11'){
    const later=sectionNums(m.groups.group).map(n=>id(cap,n));
    if(later.every(k=>showVersion(lookup.get(k),'2027-01-11')?.text))
     refs.push([m.index,end,refAnchor(m[0],['sw',m[0],date,later],dateLink(later[0],'~global',date),'xref')]);
   }
  }
 }
 if(t.includes('rådets förordning (EG) nr 1435/2010 av den 22 juli 2003')){
  const lo=t.indexOf('(EG) nr 1435/2010');
  refs.push([lo,lo+'(EG) nr 1435/2010'.length,refAnchor('(EG) nr 1435/2010',['eu','SCE',['37','38','39','40','41'],'37–41',date],refUrl+'32003R1435','eu-cite')]);
 }
 const taken=(lo,hi)=>refs.some(([a,b])=>a<hi&&lo<b);
 // Samma text kan stå i flera lydelser av paragrafen och då avse olika lydelser av en akt.
 const version=showVersion(lookup.get(provisionId)||{versions:[]},date),shown=version?.from,old=!!version?.until&&version.until<=TODAY;
 for(const [lo,hi,phrase,ids] of actLines[textKey(t)+'@'+shown]||actLines[textKey(t)]||[]){
  if(t.slice(lo,hi)!==phrase||taken(lo,hi))continue;
  const own=ids.map(x=>x.match(/^2014:968#K(\w+)$/)?.[1]);
  if(own[0]&&!own.some(c=>chapterRows(c,date).length))continue;
  const href=own[0]?dateLink('K'+own[0],'~global',date):acts.utdrag[ids[0]][3];
  refs.push([lo,hi,refAnchor(phrase,['akt',phrase,date,ids,old],href,'act-cite')]);
 }
 const own=lookup.has(provisionId)&&(()=>ownLaw(provisionId,date));
 return partLinks(t,refs,own);
}
function chapterRows(chapter,date){
 return data.lawrecords.filter(row=>row.c===chapter).map(row=>[row,showVersion(row,date)]).filter(([,v])=>v?.text&&v.change!=='repeal');
}
// Hela lagar, kapitel och rättsakter. Utdragen skapas av granskning/hanvisningar.py.
function actPreview([phrase,date,ids,old]){
 const options=ids.map(key=>{
  const chapter=key.match(/^2014:968#K(\w+)$/)?.[1];
  if(chapter){
   // Ett kapitel som ännu inte gäller visas från den dag det träder i kraft.
   const now=chapterRows(chapter,date),starts=data.lawrecords.filter(row=>row.c===chapter).flatMap(row=>row.versions.map(v=>v.from)).filter(d=>d>date).sort();
   const day=now.length?date:starts[0]||date,rows=now.length?now:chapterRows(chapter,day);
   const name=chapterTitle(chapter,day)+(day===date?'':' · från '+day);
   return {label:name,html:'<h4>'+e(name)+'</h4><div class="eu-law">'+rows.map(([row,v])=>'<p><a data-law-go href="'+e(dateLink(row.id,'~global',day))+'">'+e(row.n)+' §</a>'+(v.h?' · '+e(v.h):'')+'</p>').join('')+'</div>'};
  }
  const [name,state,text,url]=prepExtract(key);
  const site=url.includes('riksdagen')?'hos riksdagen':url.includes('eur-lex')?'i EUR-Lex':url.includes('fi.se')?'hos Finansinspektionen':url.includes('eba.europa')?'hos EBA':url.includes('rkrattsdb')||url.includes('svenskforfattningssamling')?'i SFS':'i Bankrätt';
  const older=!date?!/^\d{4}:\d+#/.test(key)||state.includes('upphävd')?'':'<p class="eu-note">Förarbetet kan avse en annan lydelse än den som visas.</p>':date<TODAY?'<p class="eu-note">'+(old?'Utdraget visar lydelsen när paragrafen fick den här ordalydelsen, om inget annat anges.':'Utdraget visar den angivna lydelsen, inte lydelsen den '+e(date)+'.')+'</p>':'';
  return {label:name,html:'<h4>'+e(name)+'</h4><p class="eu-meta">'+e(/^\d{4}-/.test(state)?'lydelse '+state:state||'ordagrant ur originalet')+'</p>'+older+
   '<div class="eu-law">'+text.split('\n').filter(Boolean).map(x=>'<p>'+e(x)+'</p>').join('')+'</div><p>'+orig(url,'Öppna '+site)+'</p>'};
 });
 return {citation:phrase,meta:/^(Prop|avsnitt|SOU|bet|rskr)/.test(ids[0].replace('not ',''))?'Hänvisat förarbete':/^lagrådet/.test(ids[0])?'Lagrådets förslag':/^SOU-förslag/.test(ids[0])?'Utredningens förslag':ids[0].startsWith('remiss')?'Förslag i lagrådsremiss':/^(?:(?:not |FFFS )?\d{4}:\S*P|not tillsynslagen )/.test(ids[0])?'Hänvisad paragraf':ids[0].startsWith('2014:968#')?'Tillsynslagen · '+formatDate(date):'Hänvisad rättsakt',notes:'',options};
}
function rawLawText(t,date,provisionId){
 const refs=sourceReferences(t,date,provisionId);
 let html='',pos=0;
 for(const [a,b,tag] of refs){
  if(a<pos)continue;
  html+=legislationLinks(e(t.slice(pos,a)))+tag;pos=b;
 }
 return html+legislationLinks(e(t.slice(pos)));
}
