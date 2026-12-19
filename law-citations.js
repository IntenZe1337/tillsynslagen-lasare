const lawCitations=window.TILLSYN_LAW_CITATIONS;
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
function findEUEdition(code,date,raw=''){
 const [name,versions]=lawCitations.acts[code];
 const editions=crrRange(code,raw)?.editions||versions;
 const pinned=['FiCo','SE','SCE'].includes(code);
 return [name,pinned?editions[0]:editions.findLast(row=>row[0]<=date)||editions[0],editions,pinned];
}
function lawEUPreview([code,tokens,raw,date]){
 // The statutory reference is printed as 4.1.26. Keep that reference, show
 // the original act named by 1:1 and label the separate comparison explicitly.
 const mixedHolding=code==='IFD'&&raw==='4.1.26';
 const [name,row,editions,pinned]=findEUEdition(code,mixedHolding?'2019-12-05':date,raw);
 const [stamp,celex,arts,available]=row;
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
   return {label:label+' · utgått',url,html:'<p class="eu-note">'+label+' har utgått från '+until+'. '+orig(url,'Se förordning (EU) '+article)+'.</p><p>'+orig(refUrl+previous[1]+'#'+previous[2][num][1],'Äldre konsolidering · '+previous[0])+'</p>'};
  }
  if(!found){
   const previous=[...editions].reverse().find(x=>x[0]<stamp&&x[2][num]);
   const prevLink=previous?'<p>'+orig(refUrl+previous[1]+'#'+previous[2][num][1],'Äldre lydelse · '+formatDate(previous[0]))+'</p>':'';
   return {label,url:base,html:'<p class="eu-note">'+(available?'Artikeln finns inte i den valda konsolideringen.':'Artikeltexten har inte kunnat verifieras i denna lydelse.')+'</p><p>'+orig(base,'Kontrollera hos EUR-Lex')+'</p>'+prevLink};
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
  (code==='SCE'?'<p class="eu-note">Lagtexten anger 1435/2010. Datumet och titeln i bestämmelsen motsvarar förordning (EG) nr 1435/2003. Lagtexten är återgiven oförändrad.</p>':'')+
  (broad&&+broad[2]-+broad[1]>30?'<p class="eu-note">Första och sista artikelnumret visas här. '+orig(refUrl+celex,'Se hela intervallet i rättsakten')+'.</p>':'');
 return {citation:name+' · '+raw,meta:mixedHolding?'Ursprunglig lydelse · redaktionell jämförelse':pinned?'Originalakt · '+formatDate(stamp):'EUR-Lex · '+(celex.startsWith('3')?'originalakt ':'konsolidering ')+formatDate(stamp),notes,options};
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
function swTarget(sfs,target,date){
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
function swLawPreview([scope,date,targets,sfs,name]){
 const resolution=targets.length===1&&branchResolution(sfs,targets[0],date);
 if(resolution){
  const html='<p class="eu-note">Riksgäldskontoret får under särskilda förutsättningar vidta åtgärder mot en EES-filial. Bestämmelsen omfattar flera åtgärder. Kontrollera särskilt om verksamheten upphör enligt 5 b kap. 7 § tillsynslagen.</p>'+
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
   const haveText=raw&&raw[2]!=='2014:981'&&sfs!=='1986:223'&&(date===TODAY||lbf&&date==='2026-12-18');
   const notice=lbf?'Utdrag för jämförelse med LBF den 18 december 2026.':
    (raw?.[2]?'Riksdagens fulltext till SFS '+raw[2]+' · hämtad 2026-12-19. ':'Sparat utdrag från Riksdagen. ')+
     'Kontrollera lydelsen för valt datum i originalet.';
   const comparison=lbf?'<p><button data-lbf="'+e(target)+'">Visa LBF intill · 2026-12-18</button></p>':'';
   return {label:raw?.[0]||target.replace(/^K(\w+)P(\w+)$/,'$1 kap. $2 §').replace(/^P/,'')+(target.startsWith('P')?' §':''),
    html:(haveText?'<p class="eu-note">'+notice+'</p><div class="eu-law">'+raw[1].map(t=>'<p>'+e(t)+'</p>').join('')+'</div>':
     '<p class="eu-note">Läs bestämmelsen hos Riksdagen. En separat historisk lydelse visas inte här.</p>')+
     comparison+'<p>'+orig(link,'Öppna författningen hos Riksdagen')+'</p>'};
  }
  const row=lookup.get(target),v=showVersion(row,date),link=dateLink(target,'~global',date);
  if(!v&&row?.versions[0]?.from>date){
   const future=row.versions[0];
   return {label:label(row),html:'<p class="eu-note">Bestämmelsen har ännu inte trätt i kraft vid valt datum. '+
    'Se även övergångsreglerna.</p><p><a data-law-go href="'+e(dateLink(target,'~global',future.from))+
    '">Visa från '+e(future.from)+'</a> · '+orig(future.url,'SFS '+future.sfs)+'</p>'};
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
   const known=Object.keys(lawCitations.sw?.[sfs]||{}).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length));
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
 return refs.sort((a,b)=>a[0]-b[0]);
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
