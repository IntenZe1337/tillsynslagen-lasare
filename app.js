'use strict';
const data=window.TILLSYN, law=document.querySelector('#law'), dates=document.querySelector('#date'), lookup=new Map(data.lawrecords.map(x=>[x.id,x]));
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), e=esc;
const commentLabel='Författningskommentar';
const localVersions=new Map();
const STORE='tillsyn-968-v1', TODAY=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
// Set to null to restore the saved theme and show the theme picker.
const THEME_LOCK=null;
let saved={}, theme='light', side=false, toast, searchValue='';
let previous=null,locked=false;
try{
 previous=localStorage.getItem(STORE);
 const q=JSON.parse(previous??'{}');
 if(!q||typeof q!=='object'||Array.isArray(q)||('saved' in q&&(!q.saved||typeof q.saved!=='object'||Array.isArray(q.saved))))throw Error();
 saved=q.saved||{};theme=['light','dark','christmas'].includes(q.theme)?q.theme:'light';side=!!q.side;
}catch{locked=true;}
document.documentElement.dataset.theme=THEME_LOCK||theme;document.documentElement.dataset.side=String(side);
const countPins=()=>{$('#pin-count').textContent=Object.keys(saved).length||''};
function save(entries=saved){
 try{
  if(locked||localStorage.getItem(STORE)!==previous)throw Error();
  const raw=JSON.stringify({...JSON.parse(previous??'{}'),saved:entries,theme,side});
  localStorage.setItem(STORE,raw);previous=raw;saved=entries;countPins();return true;
 }catch{
  const msg='Inget sparat. Lagringen är otillgänglig eller ändrad i en annan flik. Ta en säkerhetskopia och ladda om.';
  if($('#dialog').open){
   $('#save-error')?.remove();
   $('#dialog-body').insertAdjacentHTML('beforeend','<p role="alert" id="save-error">'+msg+'</p>');
  }else toastText(msg);
  return false;
 }
}
const page=s=>s.page?'s. '+s.page+(s.end>s.page?'–'+s.end:''):'';
const label=x=>x.c.replace(/([a-z])/,' $1')+' kap. '+x.n.replace(/(\d)([a-z])/,'$1 $2')+' §';
const id=(c,p)=>'K'+c.replace(/\s/g,'')+'P'+p.replace(/\s/g,'');
const paragraph=(c,p)=>lookup.get(id(c,p));
const formatDate=d=>new Intl.DateTimeFormat('sv-SE',{dateStyle:'long',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
const dateBefore=d=>new Date(Date.parse(d)-86400000).toISOString().slice(0,10);
function showVersion(r,date=dates.value){
 return r?.versions.find(v=>v.from<=date&&(!v.until||date<v.until));
}
// Rubriker som ändrats genom ingressen utan att paragrafen ändrats ligger i v.hh som [från, rubrik].
const headingAt=(v,date)=>(v.hh||[]).reduce((h,[from,title])=>from<=date?title:h,v.h);
const period=v=>v.change==='superseded'?'Trädde aldrig i kraft':v.change==='repeal'?'Upphävd från '+formatDate(v.from):formatDate(v.from)+(v.until?'–'+formatDate(dateBefore(v.until)):' och framåt');
const chapterTitle=(c,date)=>[...(data.chapters_by_date[c]||[])].reverse().find(x=>x.from<=date)?.title||data.chapters[c];
function dateLink(k,suffix='',date=dates.value,line=0){
 const u=new URL(location.href);
 u.search='';u.searchParams.set('lydelse',date);
 if(line)u.searchParams.set('rad',line);
 u.hash=k+suffix;return u.href;
}
function validDate(d){
 return /^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&
  new Date(d).toISOString().slice(0,10)===d&&d>=Object.keys(data.dated_changes)[0];
}
const displayLaw=v=>v.change==='repeal'?'Har upphävts genom SFS '+v.sfs+'.':v.text;
const statusText=v=>v.change==='superseded'?'Trädde aldrig i kraft':v.change==='repeal'?'Upphävd från '+formatDate(v.from):'Gäller från '+formatDate(v.from);
function chooseDate(d){
 if(!validDate(d))return false;
 if(![...dates.options].some(o=>o.value===d))dates.add(new Option(formatDate(d),d),1);
 dates.value=d;document.querySelector('#any-date').value=d;return true;
}
function toastText(t){$('#toast').textContent=t;clearTimeout(toast);toast=setTimeout(()=>$('#toast').textContent='',2900)}
async function copy(t){try{await navigator.clipboard.writeText(t);toastText('Kopierat')}catch{popup('Kopiera','<textarea readonly>'+e(t)+'</textarea>');$('#dialog-body textarea').select()}}
const orig=(u,t)=>'<a href="'+e(u)+'" target="_blank" rel="noopener">'+e(t)+'</a>';
function cite(r,v){return label(lookup.get(v.id)||r)+' lagen (2014:968) om särskild tillsyn över kreditinstitut och värdepappersbolag'+(v.sfs!=='2014:968'?', lydelse enligt SFS '+v.sfs:'')+(v.change==='superseded'?' (trädde aldrig i kraft)':'')}
function getComments(r,v){
 if(!v||v.change==='repeal')return [];
 const source=data.legacy_comments[v.commentKey]||[];
 const exact=source.find(s=>s.sfs===v.commentSfs);
 if(!exact)return [];
 const original=exact.label.startsWith('Gemensam')&&source.find(s=>
   s.sfs==='2014:968'&&!s.label.startsWith('Gemensam'));
 return original?[exact,original]:[exact];
}
const commentSourceKeys=new WeakMap();
for(const [key,items] of Object.entries(data.legacy_comments))for(const item of items)commentSourceKeys.set(item,key);
const commentLawVersions=new Map();
for(const row of data.lawrecords)for(const v of [...row.versions,...row.superseded]){
 if(v.change==='repeal'||!v.text||!v.commentKey||v.sfs!==v.commentSfs)continue;
 const key=v.commentKey+'/'+v.commentSfs;
 const list=commentLawVersions.get(key)||[];
 list.push(v);commentLawVersions.set(key,list);
}
function exactCommentLaw(s,v){
 const key=commentSourceKeys.get(s);
 if(v?.commentKey===key&&v.sfs===s.sfs&&v.change!=='repeal')return v;
 const options=commentLawVersions.get(key+'/'+s.sfs)||[];
 return options.length===1?options[0]:null;
}
function sourceNotice(v){
 if(v.sfs!=='2026:1072'||!['K5bP4','K5bP5'].includes(v.id))return '';
 const first=v.id==='K5bP4';
 const amount=first?'10':'5',ref=first?'r349':'r350',letter=first?'a':'b';
 const sec=data.comment_reason_sections['2025/26:253/8.7'];
 return '<div class="editorial-note capital-note review-deviation" role="note"><strong>Konstaterad avvikelse · fast minimibelopp</strong>'+
  orig(v.url,'SFS 2026:1072')+' anger '+amount+' miljarder euro. I '+noteLink(ref,'artikel 48e.1 '+letter)+' i kapitaltäckningsdirektivet anges '+amount+' miljoner euro.'+
  '<details><summary>Jämför beloppen och förarbetena</summary>'+
  '<p>Båda texterna anger '+(first?'2,5':'0,5')+' procent av skuldunderlaget. Det högsta av procentbeloppet och respektive minimibelopp gäller. Skillnaden på 1 000 gånger avser de fasta beloppen. Direktivet anger miniminivåer. Skillnaden ger inte i sig stöd att ersätta det svenska beloppet med direktivets.</p>'+
  '<p>I '+orig(sec.url.replace(/#page=\d+$/,'#page=214'),'prop. 2025/26:253 s. 214')+' återges även direktivets belopp i miljarder. Direktivet anger miljoner i både den svenska och den engelska versionen. Se även '+orig('https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024L1619','direktiv (EU) 2024/1619, artikel 1.13')+'.</p></details></div>';
}
function framedLaw(v){
 if(!v)return '<p class="notice">Ingen exakt laglydelse kunde knytas till den här kommentaren.</p>';
 const provision=label(lookup.get(v.id));
 const date=v.change==='superseded'?'Antagen lydelse som aldrig trädde i kraft':period(v);
 return '<section class="law-frame" aria-label="Laglydelse · '+e(provision)+'">'+
  '<div class="law-frame-meta"><strong>Laglydelse</strong><span>'+e(provision)+' · '+orig(v.url,'SFS '+v.sfs)+'</span><span>'+e(date)+'</span></div>'+
  sourceNotice(v)+'<div class="legal preserve">'+v.text.split('\n').map(l=>readText(l,v.from,v.id)).join('\n')+'</div>'+notesHtml(printNotes(v))+'</section>';
}
// These links identify the acts themselves, not a presumed consolidated
// version. Where the Swedish text names an amendment, it has its own link.
const modernEUActs={
 '2017/2402':'R','2019/2033':'R','2019/2034':'L','2019/878':'L',
 '2019/879':'L','2023/2864':'L','2024/1619':'L','2024/790':'L'
};
const legacyNumberedActs={'2009/78/EG':'32009D0078','716/2009/EG':'32009D0716'};
function actLink(reference){
 const sfs=reference.match(/^\((\d{4}):(\d+)\)$/);
 if(sfs)return ['https://data.riksdagen.se/dokument/sfs-'+sfs[1]+'-'+sfs[2]+'.html','Riksdagen · författning'];
 let code=legacyNumberedActs[reference];
 if(!code){
  const old=reference.match(/^(\d{2}|\d{4})\/(\d{1,4})\/(?:EEG|EG|EU)$/);
  const reg=reference.match(/^\((?:EU|EG)\) nr (\d{1,4})\/(\d{4})$/);
  const modern=reference.match(/^(?:\(EU\) )?(\d{4}\/\d{1,4})$/);
  if(old){const year=old[1].length===2?'19'+old[1]:old[1];code='3'+year+'L'+old[2].padStart(4,'0');}
  else if(reg)code='3'+reg[2]+'R'+reg[1].padStart(4,'0');
  else if(modern&&Object.hasOwn(modernEUActs,modern[1])){
   const [year,num]=modern[1].split('/');code='3'+year+modernEUActs[modern[1]]+num.padStart(4,'0');
  }
 }
 return code?['https://eur-lex.europa.eu/legal-content/SV/TXT/?uri=CELEX:'+code,'EUR-Lex · originalakt']:null;
}
function legislationLinks(s){
 return s.replace(/\(\d{4}:\d+\)|\((?:EU|EG)\) (?:nr )?\d{1,4}\/\d{1,4}|\b\d{2,4}\/\d{1,4}\/(?:EEG|EG|EU)\b|\b(?:2017\/2402|2019\/(?:2033|2034|878|879)|2023\/2864|2024\/(?:1619|790))\b/g,reference=>{
  const target=actLink(reference);
  return target?'<a class="act-cite" href="'+e(target[0])+'" title="'+e(target[1])+'" target="_blank" rel="noopener">'+reference+'</a>':reference;
 });
}
function chapterLinks(s,historicalDate,provisionId){
 if(provisionId!=='K1P1')return s;
 // In 1:1 these enumerations explicitly refer to chapters of this law.
 return s.replace(/(\bfinns i )((?:\d+(?: [ab])?(?:, | och ))*\d+(?: [ab])?)( kap\.)/g,(_match,before,list,after)=>
  before+list.replace(/\d+(?: [ab])?/g,n=>{
   const chapter=n.replace(/ /g,'');
   const d=historicalDate||dates.value;
   if(!data.lawrecords.some(r=>r.c===chapter&&showVersion(r,d)?.text&&showVersion(r,d).change!=='repeal'))return n;
   const href=historicalDate?dateLink('K'+chapter,'',historicalDate):'#K'+chapter;
   return '<a class="chapter-cite" href="'+e(href)+'" title="'+e(n+' kap.')+'"'+(historicalDate?' data-date-go':'')+'>'+n+'</a>';
  })+after);
}
function readText(t,historicalDate='',provisionId=''){
 const date=historicalDate||dates.value;
 return chapterLinks(typeof rawLawText==='function'&&window.TILLSYN_LAW_CITATIONS?rawLawText(t,date,provisionId):legislationLinks(e(t)),historicalDate,provisionId);
}
const versionKey=v=>v.from+'_'+v.sfs;
const versionsFor=r=>[...r.versions].reverse().concat(r.superseded);
const activeVersion=r=>localVersions.get(r?.id)||showVersion(r);
const versionDate=(r,v)=>v===showVersion(r)?dates.value:v.from;
const shortDate=d=>new Intl.DateTimeFormat('sv-SE',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
function versionRail(r,v){
 const all=versionsFor(r);if(all.length<2)return '';
 return '<div class="edition-picker"><span class="edition-label" id="'+r.id+'-editions">Lydelse</span>'+
 '<div class="edition-rail" role="group" aria-labelledby="'+r.id+'-editions">'+all.map(opt=>{
   const full='SFS '+opt.sfs+' · '+period(opt);
   const text=opt.change==='superseded'?'Ej i kraft':shortDate(opt.from);
   return '<button type="button" class="edition-option" data-act="edition" data-id="'+r.id+'" data-version="'+e(versionKey(opt))+'" aria-label="'+e(full)+'" title="'+e(full)+'" aria-pressed="'+(v===opt)+'">'+e(text)+(opt.change==='repeal'?' <span>Upphävd</span>':opt.change==='superseded'?' <span>'+e(opt.sfs)+'</span>':'')+'</button>';
 }).join('')+'</div></div>';
}
function transitionHtml(r,open=false){
 const rows=data.transition_by_provision[r.id];
 if(!rows?.length)return '';
 return '<details class="transitions" id="'+r.id+'-transitions"'+(open?' open':'')+'><summary>Övergångsbestämmelser</summary>'+
 '<div class="transition-body">'+[...rows].sort((a,b)=>b.rule.slice(0,4).localeCompare(a.rule.slice(0,4))).map(({rule,older,relevant})=>{
  const tr=data.transition_rules[rule], link=older||relevant;
  const href=link?dateLink(link.id,older?'~edition='+older.key:'',link.date):'';
  const attrs=older?.id===r.id?' data-act="edition" data-id="'+r.id+'" data-version="'+e(older.key)+'"':'';
  const labelLink=link?(older?'Visa tidigare lydelse':'Visa dåvarande lydelse')+' av '+label(lookup.get(link.id)):'';
  return '<section class="transition-rule"><h4>'+e(tr.title)+'</h4><p>'+e(tr.summary)+'</p>'+
   '<blockquote>'+linkedReasonText(tr.text)+'</blockquote>'+
   '<p class="transition-links">'+orig(tr.url,tr.source)+[].concat(tr.prop||[]).map(p=>' · '+orig(p.url,p.label)).join('')+
   (href?' · <a href="'+e(href)+'"'+attrs+'>'+e(labelLink)+'</a>':'')+'</p></section>';
 }).join('')+'</div></details>';
}
// Parallelluppställningar, jämförelsetabeller och rättsdatablad (tabeller.js).
const tableData=window.TILLSYN_TABELLER||{tabeller:[]};
const parLabel=id=>{const m=id.match(/^K(\d+[a-z]?)P(\d+[a-z]?)$/);const sp=s=>s.replace(/(\d)([a-z])$/,'$1 $2');return m?sp(m[1])+' kap. '+sp(m[2])+' §':(id.match(/^K(\d+[a-z]?)$/)?sp(id.slice(1))+' kap.':id);};
function tableRowsFor(r,v){
 if(!v||v.change==='repeal')return [];
 const idx=r.versions.indexOf(v);
 if(idx<0)return [];
 return tableData.tabeller.filter(t=>t.datum&&!t.forslag&&t.rader?.length).flatMap(t=>{
  const at=r.versions.find(x=>x.sfs===t.tillsynslag_sfs&&x.change!=='repeal')||r.versions.find(x=>x.from<=t.datum&&(!x.until||t.datum<x.until));
  if(!at)return [];
  const i0=r.versions.indexOf(at);
  // Visa bara rader som avser samma bestämmelse: ingen omnumrering eller upphävande efter tabellens datum.
  if(idx<i0||r.versions.slice(i0+1,idx+1).some(x=>x.change==='renumber'||x.change==='repeal'||x.movedFrom))return [];
  return t.rader.filter(x=>(x.tillsynslagen||[]).includes(r.id)).map(x=>({t,x}));
 });
}
const tablePages=x=>x.sida_tom?x.sida+'–'+x.sida_tom:String(x.sida);
const tablePage=(t,page)=>t.lank?t.lank.split('#')[0]+'#page='+page:'';
const tableArticle=x=>'Artikel '+x.artikel+(x.direktiv?' i direktiv '+x.direktiv:'')+(x.ovriga_artikelkolumner?.length?' ('+x.ovriga_artikelkolumner.join(', ')+')':'');
// Håll tabellhänvisningarna åtskilda från citaten i propositionernas löptext.
const tablePreviews=new Map(),tableLinkKeys=new WeakMap();
tableData.tabeller.forEach((t,ti)=>(t.rader||[]).forEach((x,ri)=>{
 if(!x.euRows)return;
 const keys=x.euRows.map((item,i)=>{
  const key='tbl-'+ti+'-'+ri+'-'+i;
  tablePreviews.set(key,{t,x,item});
  return key;
 });
 tableLinkKeys.set(x,keys);
}));
// Keep the original table cell intact in both views. The draft's numbering
// is assessed against its own proposal, not against the later SFS alone.
function tableSourceNote(t,x){
 if(t.dokument==='prop. 2025/26:124'&&x.artikel==='44a.1 och 44a.2'){
  return editorialNote('I den ursprungliga ändringslagen stod bemyndigandet i 10 kap. 2 § 3. När uppgiftskravet börjar gälla den 10 januari 2030 finns det i punkt 11 enligt SFS 2026:1081.','clarify');
 }
 if(t.dokument==='prop. 2025/26:253'){
  switch(x.artikel){
   case '27a.13':
    return editorialNote('Vid invändning kräver artikel 27a.13 skriftlig underrättelse inom två arbetsdagar efter avslutad bedömning och före bedömningsperiodens slut. '+supervisionOrder('9 e § förordningen (2014:993)')+' räknar två arbetsdagar för expediering från beslutet. Hur ska kraven förenas om FI beslutar sista dagen? Se 1 a kap. 14 §.','question');
   case '48g.8':
    return editorialNote('I '+branchRules(2,'4 kap. 1 § FFFS 2026:10')+' gäller granskningen 2 och 3 kap. Rapporten lämnas på FI:s begäran. Artikel 48g.8 avser kraven i hela artikeln och nämner inte detta villkor. Hur säkerställs att kraven täcks?','question');
   case '48j.3':
    return editorialNote('Läs 11 § när FI gör bedömningen, 13 § när FI invänder mot en annan myndighets bedömning och 12 § andra stycket när enighet uteblir. Se även '+bankPage(740)+' om Lagrådets förslag.','clarify');
   case '48e.2':
    return editorialNote('Tabellen anger punkt 8 om depositionskontot. Vilka poster som får räknas in regleras med stöd av 10 kap. 2 § 7. Jämför '+bankPage(413)+' och '+orig('https://www.fi.se/contentassets/83f6ac75c1174fd3a2708adaf1fd8405/fs2610.pdf#page=3','6 kap. 1–2 §§ FFFS 2026:10')+'.','deviation');
   case '65.4a vi':
    return editorialNote('Uppdragstagare står i 6 kap. 1 § första stycket 5 till och med den 10 januari 2027 och i punkt 6 från den 11 januari. Undersökningsbefogenheten står kvar i 8 § 2.','clarify');
   case '97.4, 98.1 k, 98.9 och 98.10':
    return editorialNote('Punkt 11 avser information från moderföretag. För översyn och utvärdering enligt artiklarna 97–101, se '+supervisionOrder('9 § förordningen (2014:993)')+'.','deviation');
   case '104b.4a':
    return editorialNote('Artikel 104b.4a gäller översyn av vägledningen om ytterligare kapitalbas när kapitalgolvet binder. Punkt 12 gäller särskilda kapitalbaskrav. Se även 2 kap. 1 c § och '+supervisionOrder('9 § andra stycket förordningen (2014:993)')+'.','question');
  }
 }
 if(t.dokument==='prop. 2020/21:173'&&x.artikel==='12'){
  return editorialNote('Artikel 12 gäller hemlandstillsyn. I 1 kap. 6 § står en upplysning om betalningsinstitut. För FI:s behörighet, jämför 1 kap. 4 § och '+orig(tablePage(t,263),'kommentaren på s. 263')+'.','deviation');
 }
 if(t.dokument==='prop. 2020/21:173'&&x.artikel==='3.1.21'){
  return editorialNote('Artikel 3.1.21 avser värdepappersinriktade holdingföretag. Definitionen av värdepappersföretag finns i '+noteLink('17','artikel 3.1.19')+'. Jämför '+orig(tablePage(t,262),'s. 262')+'.','clarify');
 }
 if(t.dokument==='prop. 2025/26:253'&&x.artikel==='3.1.29a'){
  return editorialNote('Tabellen hänvisar till 8 kap. 2 c § vid definitionen av fristående institut i unionen. Sambandet med sanktionsavgiften i den paragrafen är oklart. För lämplighetsprövningen av personer som avses i 3 kap. 11 §, jämför 8 kap. 2 d §.','question');
 }
 if(!['91a.1','91a.2','91a.4'].includes(x.artikel)||!x.svenska_bestammelser?.includes('1 a kap. 2 § 3 a'))return '';
 const draft=t.dokument==='promemoria EU:s bankpaket (Fi2025/01199)';
 if(!draft&&t.dokument!=='prop. 2025/26:253')return '';
 return editorialNote('Tabellen anger 3 a. Artikel '+e(x.artikel)+' gäller nyckelpersoner. I '+orig(tablePage(t,draft?74:363),draft?'promemorians lagförslag, s. 74':'propositionens författningskommentar, s. 363')+' finns nyckelpersonerna i 1 a kap. 2 § 3 b.'+(x.artikel==='91a.4'?' Artikel 91a.4 avser uppdatering och utlämnande av uppgifter om lämplighet.':''),'deviation');
}
function tableArticleHtml(x){
 const title=tableArticle(x),keys=tableLinkKeys.get(x);
 if(!keys)return e(title);
 let pos=0,html='';
 x.euRows.forEach((item,i)=>{
  const a=data.directive_articles[item.id],at=title.indexOf(item.label,pos);
  html+=e(title.slice(pos,at))+'<a class="eu-cite" data-eu-ref="'+keys[i]+'" href="'+e(a.url)+
   '" aria-haspopup="dialog" aria-label="'+e('Artikel '+item.label+' · '+a.name+' · '+a.when)+'">'+e(item.label)+'</a>';
  pos=at+item.label.length;
 });
 return html+e(title.slice(pos));
}
function tablePreview({t,x,item}){
 const a=data.directive_articles[item.id],num=item.id.split('/')[1];
 const text=a.lines.map((line,i)=>{
  if(!item.mark?.includes(i))return '<p>'+e(line)+'</p>';
  const stop=item.firstSentence?line.indexOf('. ',3):-1;
  const end=stop<0?line.length:stop+1;
  return '<p><mark class="eu-highlight">'+e(line.slice(0,end))+'</mark>'+e(line.slice(end))+'</p>';
 }).join('');
 const notes=(x.euNote?'<p class="eu-note">'+e(x.euNote)+'</p>':'')+
  '<p class="eu-meta">'+orig(tablePage(t,x.sida),t.dokument+', '+t.bilaga+' s. '+tablePages(x))+'</p>';
 const html='<h4>'+e('Artikel '+num+(a.title?' · '+a.title:''))+'</h4>'+
  '<div class="eu-primary"><div class="eu-law">'+text+'</div></div><p>'+orig(a.url,'Öppna lydelsen i EUR-Lex')+'</p>';
 return {citation:'Artikel '+(x.euScope||item.label),meta:a.name+' '+a.number+' · '+a.when,notes,options:[{html}]};
}
function tableRowsHtml(r,v){
 const rows=tableRowsFor(r,v);
 if(!rows.length)return '';
 return '<details class="transitions impl-tables"><summary>Parallelluppställningar ('+rows.length+')</summary><div class="transition-body">'+
  '<p>Regeringens tabeller över vilka svenska bestämmelser som genomför direktivet. Raderna gäller lydelsen när tabellen togs fram. Öppna artikelnumret för att läsa direktivtexten.</p>'+
  rows.map(({t,x})=>'<section class="transition-rule"><h4>'+tableArticleHtml(x)+'</h4><p>'+e(x.svenska_bestammelser)+'</p>'+
   (x.anmarkning?'<p class="notice">'+e(x.anmarkning)+'</p>':'')+tableSourceNote(t,x)+
   '<p class="transition-links">'+orig(tablePage(t,x.sida),t.dokument+', '+t.bilaga+' s. '+tablePages(x))+' · '+e(t.avser)+'</p></section>').join('')+
  '<p class="transition-links"><button type="button" data-act="tables" data-id="'+r.id+'">Visa hela tabellsamlingen</button></p></div></details>';
}
function articleTable(t,list,showLaw){
 const lawHead=showLaw?'<th>Tillsynslagen</th>':'';
 return '<table><thead><tr><th>Artikel</th><th>Svenska bestämmelser</th>'+lawHead+'<th>Sida</th></tr></thead><tbody>'+list.map(x=>{
  const lawCell=showLaw?'<td>'+e((x.tillsynslagen||[]).map(parLabel).join(', '))+'</td>':'';
  return '<tr'+(showLaw&&x.tillsynslagen?.length?' class="tl"':'')+'><td>'+tableArticleHtml(x)+'</td><td>'+e(x.svenska_bestammelser)+(x.anmarkning?'<br><em>'+e(x.anmarkning)+'</em>':'')+tableSourceNote(t,x)+'</td>'+lawCell+'<td>'+(t.lank?orig(tablePage(t,x.sida),tablePages(x)):e(tablePages(x)))+'</td></tr>';
 }).join('')+'</tbody></table>';
}
function tableSource(t){
 return '<p class="source-meta">'+(t.lank?orig(t.lank,t.dokument+', '+t.bilaga+(t.sidor?' s. '+t.sidor:'')):e(t.dokument+', '+t.bilaga))+' · '+e(t.avser)+'</p>';
}
function tableBody(t,only){
 const rows=t.rader||[];
 if(!rows.length)return '<p class="notice">'+e(t.status)+'.</p>';
 const head=tableSource(t)+'<p class="notice">'+e(t.status)+'.</p>';
 let html;
 if('artikel' in rows[0]){
  const list=rows.filter(x=>!only||(x.tillsynslagen||[]).length);
  html=articleTable(t,list,true);
 }else if('forfattning' in rows[0]){
  const list=rows.filter(x=>!only||x.tillsynslagen);
  html='<table><thead><tr><th>Författning</th><th>Bemyndiganden</th><th>CELEX</th></tr></thead><tbody>'+list.map(x=>'<tr'+(x.tillsynslagen?' class="tl"':'')+'><td>'+e(x.forfattning.replace(/^Lag /,'Lagen '))+'</td><td>'+e(x.bemyndiganden)+'</td><td>'+e(x.celex)+'</td></tr>').join('')+'</tbody></table>';
 }else{
  html='<table><thead><tr>'+(t.kolumner||[]).map(c=>'<th>'+e(c)+'</th>').join('')+(rows[0].sida?'<th>Sida</th>':'')+'</tr></thead><tbody>'+rows.map(x=>'<tr>'+x.kol.map(c=>'<td>'+e(c)+'</td>').join('')+(x.sida?'<td>'+orig(tablePage(t,x.sida),String(x.sida))+'</td>':'')+'</tr>').join('')+'</tbody></table>';
 }
 return head+'<div class="tbl-wrap">'+html+'</div>';
}
// I vissa bilagor avser "FL" lagen om ekonomiska föreningar. Äldre
// parallelluppställningar hänvisar också uttryckligen till 1986 års lag.
const parallelLaws={
 lbf:x=>/\bLBF\b|2004:297|bank- och finansieringsrörelse/i.test(x.svenska_bestammelser),
 tillsynslagen:x=>x.tillsynslagen?.length||/\btillsynslagen\b|\bLST\b|2014:968/i.test(x.svenska_bestammelser),
 fl:x=>/förvaltningslagen(?!\s*\(1986:223\))|2017:900/i.test(x.svenska_bestammelser)
};
const readerTitle=document.title;
function parallelView(key){
 const match=/^parallelluppstallningar\/(lbf|tillsynslagen|fl|alla)$/.exec(key);
 const view=$('#parallel-view');
 if(!match&&view.hidden)return false;
 view.hidden=!match;
 document.body.classList.toggle('parallel-mode',!!match);
 document.title=match?'Parallelluppställningar · Bankrätt':readerTitle;
 const skip=$('.skip');
 skip.textContent=match?'Till tabellvalet':'Till lagtexten';
 skip.onclick=match?ev=>{ev.preventDefault();$('#parallel-law').focus()}:null;
 if(!match){$('#parallel-body').replaceChildren();return false}
 const lawPick=$('#parallel-law'),pick=$('#parallel-table'),only=$('#parallel-only'),body=$('#parallel-body');
 lawPick.value=match[1];
 lawPick.onchange=()=>{location.hash='parallelluppstallningar/'+lawPick.value};
 const applies=parallelLaws[lawPick.value];
 // Svenska jämförelsetabeller har samma funktion. EU:s egna tabeller
 // och rättsdatabladen finns kvar i lagläsarens fullständiga samling.
 const tables=tableData.tabeller.filter(t=>/^(parallelluppställning|jämförelsetabell)/.test(t.typ)&&
  (!applies||t.rader.some(applies)));
 pick.replaceChildren(...tables.map(t=>{
  const suffix=t.typ.startsWith('jämförelsetabell')?' – jämförelsetabell':'';
  return new Option(t.dokument+', '+t.bilaga+suffix,t.id);
 }));
 only.checked=!!applies;
 $('#parallel-filter').hidden=!applies;
 function draw(){
  const t=tables[pick.selectedIndex];
  if(!t){body.textContent='Inga tabeller kunde läsas in.';return}
  const list=only.checked?t.rader.filter(applies):t.rader;
  body.innerHTML=tableSource(t)+(list.length?
   '<details><summary>Om tabellen</summary>'+e(t.status)+'.</details><div class="tbl-wrap">'+articleTable(t,list,false)+'</div>':
   '<p class="notice">'+e(t.status)+'.</p>');
 }
 pick.onchange=draw;only.onchange=draw;draw();
 return true;
}
function tablesDialog(){
 const T=tableData.tabeller;
 if(!T.length){popup('Tabellsamling','<p class="notice">Tabellsamlingen kunde inte läsas in.</p>');return}
 popup('Parallelluppställningar och jämförelsetabeller','<p>'+e(Object.entries(tableData.forklaring||{}).map(([k,v])=>k[0].toUpperCase()+k.slice(1)+': '+v).join(' '))+'</p><p class="notice">'+e(tableData.ej_funna||'')+'</p>'+
  '<div class="tbl-filter"><label for="tbl-pick">Tabell</label><select id="tbl-pick">'+T.map((t,i)=>'<option value="'+i+'">'+e(t.dokument+', '+t.bilaga+' – '+t.typ)+'</option>').join('')+'</select><label class="tbl-check"><input type="checkbox" id="tbl-only"> Bara rader om tillsynslagen</label></div><div id="tbl-body"></div>');
 const draw=()=>{$('#tbl-body').innerHTML=tableBody(T[+$('#tbl-pick').value],$('#tbl-only').checked)};
 $('#tbl-pick').onchange=draw;$('#tbl-only').onchange=draw;draw();
}
function headingsHtml(v,d){
 const h=headingAt(v,d);
 if(!h)return '';
 const parent=v.parentHeading?'<span class="parent-heading">'+e(v.parentHeading)+'</span>':'';
 return '<div class="sub">'+parent+e(h)+'</div>';
}
function articleHtml(r,open=false,transitionOpen=false){
 const v=activeVersion(r),repealed=v.change==='repeal',comments=getComments(r,v),d=versionDate(r,v);
 const historical=v!==showVersion(r),hasHistory=versionsFor(r).length>1||r.versions.some(x=>x.movedFrom||x.movedTo);
 const btn=(act,txt)=>'<button data-act="'+act+'" data-id="'+r.id+'">'+txt+'</button>';
 const allComments=(hasHistory||relatedOld(r.id))?'<button class="all-comments" data-act="all-comments" data-id="'+r.id+'" title="Läs alla författningskommentarer">Alla författningskommentarer</button>':'';
 const additional=otherMaterials(r,v), committee=additional.some(group=>group.sfs===v.sfs&&group.items.some(x=>x.kind==='committee'&&x.changed!==false));
 const otherButton=additional.length?'<button type="button" class="other-prep" data-act="other-prep" data-id="'+r.id+'" aria-haspopup="dialog">Övriga förarbeten</button>':'';
 return '<article id="'+r.id+'"'+(repealed?' class="repealed"':'')+'><div class="art-head"><div><h3>'+e(label(r))+(repealed?'<span class="chip">Upphävd</span>':'')+'</h3>'+
 headingsHtml(v,d)+'</div><div class="art-actions">'+(hasHistory?btn('history','Jämför'):'')+
 (repealed?'':btn('copylaw','Kopiera'))+
 (v.change==='superseded'||repealed?'':btn('note',saved[r.id+'@'+d]?'Sparad':'Spara')+btn('quote','Citera')+btn('parallel','Fäst intill'))+'</div></div>'+
 versionRail(r,v)+
 '<p class="metadata edition-source" aria-live="polite">'+orig(v.url,'SFS '+v.sfs)+(v.textUrl?' · '+orig(v.textUrl,'texten tryckt i SFS '+v.docSfs):'')+' · '+e(historical?period(v):statusText(v))+' · '+btn('link','Kopiera länk')+'</p>'+transitionHtml(r,transitionOpen)+tableRowsHtml(r,v)+
 sourceNotice(v)+'<div class="legal">'+lawLines(v,d)+'</div>'+notesHtml(printNotes(v))+
 '<div class="prep" id="'+r.id+'-prep"'+(open?' data-open':'')+'><div class="prep-actions">'+
 '<button type="button" class="prep-toggle" data-act="toggle-comment" data-id="'+r.id+'" aria-expanded="'+open+'" aria-controls="'+r.id+'-materials">'+
 '<span class="prep-arrow" aria-hidden="true"></span>'+commentLabel+' m.m.'+
 (comments.length?' <span class="chip">Prop. '+e(comments[0].prop)+' · '+page(comments[0])+'</span>':'')+'</button>'+
 allComments+otherButton+'</div>'+
 (committee?'<p class="prep-committee-note">Utskottet ändrade lydelsen i förhållande till regeringens förslag.</p>':'')+
 '<div class="materials" id="'+r.id+'-materials"'+(open?'':' hidden')+'>'+(open?propositionHtml(r,v):'')+'</div></div></article>';
}
function setCommentOpen(k,open){
 const panel=document.getElementById(k+'-prep'),body=document.getElementById(k+'-materials');
 if(!panel||!body)return;
 if(open&&!body.firstChild)fill(k);
 panel.toggleAttribute('data-open',open);
 panel.querySelector('.prep-toggle').setAttribute('aria-expanded',String(open));
 body.hidden=!open;
}
function setEdition(r,key,focus=false){
 const v=versionsFor(r).find(x=>versionKey(x)===key),card=document.getElementById(r.id);
 if(!v||!card)return false;
 const rail=card.querySelector('.edition-rail');
 const offset=rail?.scrollLeft||0,wasOpen=!!card.querySelector('.prep[data-open]');
 if(v===showVersion(r))localVersions.delete(r.id);else localVersions.set(r.id,v);
 const transitionOpen=!!card.querySelector('.transitions[open]');
 card.outerHTML=articleHtml(r,wasOpen,transitionOpen);
 const fresh=document.getElementById(r.id),newRail=fresh.querySelector('.edition-rail');
 if(newRail)newRail.scrollLeft=offset;
 if(focus)fresh.querySelector('.edition-option[aria-pressed="true"]')?.focus({preventScroll:true});
 return true;
}
function render(){
 let active=[];
 law.innerHTML=Object.keys(data.chapters).sort((a,b)=>a.localeCompare(b,'sv',{numeric:true})).map(c=>{
  const heading=chapterTitle(c,dates.value);
  const items=data.lawrecords.filter(r=>r.c===c&&showVersion(r)).sort((a,b)=>a.n.localeCompare(b.n,'sv',{numeric:true}));if(!items.length)return '';
  active.push([c,heading]);
  return '<section class="chapter" id="K'+c+'"><h2>'+e(heading)+'</h2>'+items.map(r=>articleHtml(r)).join('')+'</section>';
 }).join('');
 $('#chapters').innerHTML=active.map(([c,t])=>'<a href="#K'+c+'">'+e(t)+'</a>').join('');
 search(false);
}
function refText(s){return 'Prop. '+s.prop+', '+page(s)+', avsnitt '+s.section+' ('+s.heading+'). '+s.url}
let reasonPanelSerial=0;
// Passages shared by different views must retain the same editorial choice of act and date.
// Match the entire UTF-16 text first, then check the literal citation before using its offsets.
const prepReg=window.TILLSYN_PREP_REGULATIONS;
// Editorial cross-reference. The proposition itself still links to CRR 164.
const irkComparison={code:'CRR',source:'Redaktionell källanmärkning',label:'artikel 146',
 items:[{id:'20130628/146',scope:'leden a och b',marks:[[1,0,3]]}]};
function regulationRef(key){
 return key==='compare146'?irkComparison:prepReg?.refs[key];
}
function regulationLinks(text){
 if(!prepReg||!text)return [];
 let hash=2166136261;
 for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);
 const rows=prepReg.rows[text.length+'-'+(hash>>>0)]||[];
 return rows.flatMap(([lo,hi,key])=>{
  const ref=prepReg.refs[key];
  if(!ref||ref.label!==text.slice(lo,hi))return [];
  const url=regulationUrl(ref,ref.items[0]);
  return [[lo,hi,'<a class="eu-cite" data-eu-ref="'+e(key)+'" href="'+e(url)+'" aria-haspopup="dialog">'+e(ref.label)+'</a>']];
 });
}
function regulationText(text){
 return linkedRange(text,0,text.length,regulationLinks(text));
}
function regulationUrl(ref,item){
 const number=ref.code==='CRR'?'02013R0575':'02019R2033';
 return 'https://eur-lex.europa.eu/legal-content/SV/TXT/HTML/?uri=CELEX:'+number+'-'+item.id.split('/')[0]+'#'+prepReg.articles[item.id].fragment;
}
function regulationLine(line){
 return e(line).replace(/⟦([FTUD])([a-f0-9]+)⟧/g,(_,kind,key)=>{
  const asset=prepReg.assets[kind+key];
  if(kind==='F')return '<img class="reg-formula" src="data:image/jpeg;base64,'+asset+'" alt="Formel från EUR-Lex">';
  if(kind==='T')return '<div class="reg-table" tabindex="0"><table>'+asset.map(row=>'<tr>'+row.map(([cell,h,w])=>
   '<td rowspan="'+h+'" colspan="'+w+'">'+regulationLine(cell)+'</td>').join('')+'</tr>').join('')+'</table></div>';
  const tag=kind==='U'?'sup':'sub';
  return '<'+tag+'>'+e(asset)+'</'+tag+'>';
 });
}
function regulationArticle(ref,item){
 const a=prepReg.articles[item.id];
 const [stamp,num]=item.id.split('/');
 const date=stamp.slice(0,4)+'-'+stamp.slice(4,6)+'-'+stamp.slice(6);
 const note=ref.date&&date>ref.date?'<p class="eu-note">Förarbetet från '+formatDate(ref.date)+' behandlar en ändring som syns i en senare konsolidering.</p>':'';
 const body=a.lines.map((line,i)=>{
  const hit=item.marks?.find(([start,,end])=>i>=start&&i<end);
  const x=hit&&hit[0]===i?hit[1]:0;
  if(line.startsWith('⟦T'))return regulationLine(line);
  return '<p>'+(hit?regulationLine(line.slice(0,x))+'<mark class="eu-highlight">'+regulationLine(line.slice(x))+'</mark>':regulationLine(line))+'</p>';
 }).join('');
 const url=regulationUrl(ref,item);
 return note+'<p class="eu-meta">'+orig(url,'EUR-Lex · konsolidering '+formatDate(date))+'</p>'+
  '<h4>Artikel '+e(num)+' · '+e(a.title)+'</h4>'+
  (item.scope?'<p class="eu-scope">Markerat · '+e(item.scope)+'</p>':'')+
  '<div class="eu-primary"><div class="eu-law">'+body+'</div></div><p>'+orig(url,'Öppna lydelsen i EUR-Lex')+'</p>';
}
function regulationMeta(ref,item){
 const name=ref.code==='CRR'?'Tillsynsförordningen (EU) nr 575/2013':'Värdepappersbolagsförordningen (EU) 2019/2033';
 const stamp=item.id.split('/')[0];
 const date=stamp.slice(0,4)+'-'+stamp.slice(4,6)+'-'+stamp.slice(6);
 return name+' · '+ref.source+' · '+(ref.date&&date>ref.date?'Senare konsolidering ':'EU-text ')+formatDate(date);
}
function regulationPreview(ref){
 return {citation:ref.code+' · '+ref.label,meta:regulationMeta(ref,ref.items[0]),
  notes:ref===prepReg.refs.reg51?editorialNote('Propositionen hänvisar till artikel 164. För IRK, jämför artikel 146 i den redaktionella källanmärkningen till 5 kap. 3 §.'):
        ref.note?'<p class="eu-note">'+e(ref.note)+'</p>':'',
  // A range can comprise 295 articles. Only render the selected one.
  options:ref.items.map(item=>({label:'Artikel '+item.id.split('/')[1],get html(){return regulationArticle(ref,item);}}))};
}
function euLinks(text,refs=[]){
 const directives=(refs?.length?refs:copiedEu(text)).flatMap(([lo,hi,k])=>{
  const ref=data.directive_previews[k],first=ref?.items?.[0],source=first?data.directive_articles[first.id]?.url:ref?.url;
  return source?[[lo,hi,'<a class="eu-cite" data-eu-ref="'+e(k)+'" href="'+e(source)+'" aria-haspopup="dialog">'+e(text.slice(lo,hi))+'</a>']]:[];
 });
 const known=directives.concat(regulationLinks(text));
 return partLinks(text,known.concat(prepActs(text,known)),prepOwner(text));
}
function linkedRange(text,lo,hi,refs){
 let html='',pos=lo;
 for(const [a,b,tag] of refs){
  if(a<pos||b>hi||b<=a)continue;
  html+=e(text.slice(pos,a))+tag;
  pos=b;
 }
 return html+e(text.slice(pos,hi));
}
function linkedReasonText(text,eu,from=0){
 const refs=euLinks(text,eu);
 let start=from,html='';
 // A page break in the PDF may fall inside a single reference.
 const paragraph=end=>end>start?'<p>'+linkedRange(text,start,end,refs.filter(([lo,hi])=>lo>=start&&hi<=end))+'</p>':'';
 for(const gap of text.slice(from).matchAll(/\n{2,}/g)){
  const end=from+gap.index;
  if(refs.some(([lo,hi])=>lo<end&&hi>end))continue;
  html+=paragraph(end);
  start=end+gap[0].length;
 }
 html+=paragraph(text.length);
 return html;
}
function linkedComment(s){
 const reasons=[...(s.reasonRefs||[]),...(s.sourceRefs||[])].map(([lo,hi,keys])=>{
  const panel='comment-reason-'+ ++reasonPanelSerial;
  const tag='<button type="button" class="reason-cite" aria-expanded="false" aria-controls="'+panel+'" data-reason-panel="'+panel+'">'+e(s.text.slice(lo,hi))+'</button>';
  return [lo,hi,tag,panel,keys];
 });
 // Knappar till överväganden och kommentarer går före en länk på samma plats.
 const eu=euLinks(s.text,s.eu).filter(([a,b])=>!reasons.some(([lo,hi])=>lo<b&&a<hi));
 const refs=[...eu,...reasons].sort((a,b)=>a[0]-b[0]);
 const render=(lo,hi,rs)=>linkedRange(s.text,lo,hi,rs);
 if(!reasons.length)return render(0,s.text.length,refs);
 // Offsets are measured in the original UTF-16 string, including blank lines.
 let pos=0,html='';
 for(const part of s.text.matchAll(/[^]*?(?=\n{2,}|$)(?:\n{2,}|$)/g)){
   const raw=part[0]; if(!raw)continue;
   const content=raw.replace(/\n{2,}$/,'');const end=pos+content.length;
   const hits=refs.filter(([lo,hi])=>lo>=pos&&hi<=end);
   html+='<div class="comment-paragraph">'+render(pos,end,hits)+'</div>';
   for(const [,,,panel,keys] of hits)if(panel)
    html+='<div id="'+panel+'" class="reason-preview" hidden data-reason-keys="'+e(JSON.stringify(keys))+'" data-comment-url="'+e(s.url)+'"></div>';
   pos+=raw.length;
 }
 return html;
}
function reasonPreview(x,commentUrl){
 const citation='Prop. '+x.prop+' · avsnitt '+x.sec;
 if(x.unverified)return '<section class="reason-section"><p class="reason-label">'+e(citation)+'</p><p class="notice">'+e(x.note||'Avsnittsnumret står i författningskommentaren men kunde inte beläggas i den publicerade propositionen.')+'</p>'+orig(commentUrl,'Öppna författningskommentaren i original')+'</section>';
 const title=e('Avsnitt '+x.sec+' · ')+regulationText(x.title);
 const pages='s. '+x.page+(x.end>x.page?'–'+x.end:'');
 const chunks=linkedReasonText(x.excerpt||'',x.eu);
 // A shorter inline excerpt can hide citations found in the longer extract from the same section.
 const full=data.prep_material[x.prop+'/'+x.sec];
 const limit=x.excerpt?.length;
 const more=x.excerptTruncated&&limit&&full?.text?.startsWith(x.excerpt)&&
  (x.prop+'/'+x.sec===decisionSection||full.eu?.some(([lo])=>lo>=limit)||regulationLinks(full.text).some(([lo])=>lo>=limit));
 const continuation=more?'<details class="reason-related"><summary>Fortsätt läsa utdraget'+(x.prop+'/'+x.sec===decisionSection?' med regeringens svar':' med fler EU-hänvisningar')+'</summary>'+
  '<p class="notice">'+prepSource(full)+'</p>'+linkedReasonText(full.text,full.eu,limit)+'</details>':'';
 const excerpt=chunks?'<p class="notice">'+e(x.excerptKind+(x.excerptPage&&x.excerptPage!==x.page?' · från s. '+x.excerptPage:''))+'</p><blockquote>'+chunks+continuation+(x.excerptTruncated&&!more?'<p class="notice">[Utdraget fortsätter i propositionen.]</p>':'')+'</blockquote>':'';
 const guide=x.children?.length&&!excerpt?'<p class="notice">Det här är ett huvudavsnitt med flera underavsnitt. Öppna propositionen för att läsa dem i sitt sammanhang.</p>':'';
 return '<section class="reason-section"><p class="reason-label">'+title+'</p><div class="reason-source">'+orig(x.url,'Öppna Prop. '+x.prop+', '+pages)+'</div>'+excerpt+guide+editorialNote(sectionNotes[x.prop+'/'+x.sec],sectionLevels[x.prop+'/'+x.sec])+'</section>';
}
const sourcePreviewLabels={comment:'Författningskommentar',council:'Lagrådets yttrande',bill:'Lagförslag'};
function sourcePreview(x,commentUrl){
 const line=src=>{
  const label=src.source||'Öppna originalkällan';
  const pages=src.page?' · s. '+src.page+(src.end>src.page?'–'+src.end:''):'';
  return src.url?'<div class="reason-source">'+orig(src.url,label+pages)+'</div>':(src.source?'<p class="notice">'+e(label+pages)+'</p>':'');
 };
 const quote=(text,extra='')=>text?'<blockquote'+(extra?' class="'+extra+'"':'')+'>'+linkedReasonText(text)+'</blockquote>':'';
 const note=x.note?'<p class="notice">'+e(x.note)+'</p>':'';
 const base=sourcePreviewLabels[x.kind];
 const title=x.title?.toLocaleLowerCase('sv').startsWith(base.toLocaleLowerCase('sv'))?x.title:base+(x.title?' · '+x.title:'');
 const row=x.kind==='comment'&&x.targetLawId?lookup.get(x.targetLawId):null;
 const law=row&&[...row.versions,...row.superseded].filter(v=>v.sfs===x.targetSfs&&v.change!=='repeal');
 const lawBox=law?.length===1?framedLaw(law[0]):'';
 const correction=commentUrl==='https://data.riksdagen.se/dokument/H803173.pdf#page=265'&&
  x.targetLawId==='K2aP2'&&'K2P1c';
 const main='<p class="reason-label">'+e(title)+'</p>'+line(x)+note+
  (correction?reviewNote(correction+'/2021:481'):'');
 if(x.unverified)return '<section class="reason-section">'+main+(x.note?'':'<p class="notice">Hänvisningen kunde inte knytas till en exakt passage.</p>')+
  '<p class="notice">'+orig(commentUrl,'Öppna kommentaren som hänvisar hit')+'</p></section>';
 const answer=x.response?'<div class="reason-related"><p class="reason-label">Regeringens svar'+(x.response.title?' · '+e(x.response.title):'')+'</p>'+line(x.response)+
  (x.response.note?'<p class="notice">'+e(x.response.note)+'</p>':'')+quote(x.response.text)+'</div>':'';
 const enacted=x.enacted?'<details class="reason-related"><summary>Jämför med antagen lydelse</summary>'+
  '<p class="reason-label">'+e(x.enacted.title||'Antagen lydelse')+'</p>'+line(x.enacted)+(x.enacted.note?'<p class="notice">'+e(x.enacted.note)+'</p>':'')+quote(x.enacted.text)+
  (x.text&&x.enacted.text&&x.text!==x.enacted.text?'<details><summary>Markera skillnader i texten</summary><div class="legal preserve diff">'+diffText(x.text,x.enacted.text)+'</div></details>':'')+'</details>':'';
 return '<section class="reason-section">'+main+lawBox+quote(x.text,x.kind==='bill'?'preserve':'')+answer+enacted+'</section>';
}
document.addEventListener('click',ev=>{
 const trigger=ev.target.closest('button[data-reason-panel]'); if(!trigger)return;
 const panel=document.getElementById(trigger.dataset.reasonPanel);if(!panel)return;
 const opening=panel.hidden;
 if(opening&&!panel.firstChild){
  panel.innerHTML=JSON.parse(panel.dataset.reasonKeys).map(k=>data.comment_reason_sections?.[k]?reasonPreview(data.comment_reason_sections[k],panel.dataset.commentUrl):sourcePreview(data.comment_source_entries[k],panel.dataset.commentUrl)).join('');
 }
 panel.hidden=!opening;trigger.setAttribute('aria-expanded',String(opening));
});
const reviewedPropLinks={"extras":{"K6P1/2014:968":[{"prop":"2013/14:228","sec":"9.10","page":207,"end":207,"heading":"Avsnitt 9.10 · Särskilda krav på offentliggörande","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=207","note":"Passagen om artikel 106.2 förklarar hur rätten att begära uppgifter från institut och moderföretag förs över till den nya lagen.","kind":"unlinked"}],"K6P2/2014:968":[{"prop":"2013/14:228","sec":"9.10","page":206,"end":208,"heading":"Avsnitt 9.10 · Särskilda krav på offentliggörande","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=207","note":"På s. 207 förklarar regeringen moderföretagets skyldighet att offentliggöra information om gruppen enligt artikel 106.2.","kind":"unlinked"}],"K6P3/2014:968":[{"prop":"2013/14:228","sec":"10.2","page":211,"end":212,"heading":"Avsnitt 10.2 · Utbyte av information med de europeiska tillsynsmyndigheterna och tystnadsplikt","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=211","note":"Samarbetet med Esma och utbytet med europeiska tillsynsmyndigheter.","kind":"unlinked"},{"prop":"2013/14:228","sec":"10.3","page":212,"end":214,"heading":"Avsnitt 10.3 · Utökat samarbete och informationsutbyte mellan hem- och värdmedlemsstater","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=213","note":"Samarbete och informationsutbyte mellan hemlands- och värdlandsmyndigheter.","kind":"unlinked"},{"prop":"2013/14:228","sec":"10.4","page":214,"end":215,"heading":"Avsnitt 10.4 · Samrådsskyldighet vid tillsyn av filialer till utländska institut","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=214","note":"Samråd inför filialinspektion enligt artikel 52.3.","kind":"unlinked"}],"K6P4/2014:968":[{"prop":"2013/14:228","sec":"9.5","page":200,"end":200,"heading":"Avsnitt 9.5 · Tillsyn över filialer","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=200","note":"Utvidgad möjlighet att hänskjuta frågor till Eba enligt artiklarna 41.2 och 43.5.","kind":"unlinked"},{"prop":"2013/14:228","sec":"10.3","page":213,"end":214,"heading":"Avsnitt 10.3 · Utökat samarbete och informationsutbyte mellan hem- och värdmedlemsstater","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=213","note":"Eba-medling och när möjligheten börjar tillämpas i förhållande till likviditetstäckningskravet.","kind":"unlinked"},{"prop":"2013/14:228","sec":"10.7","page":217,"end":218,"heading":"Avsnitt 10.7 · Oenighet om tillsynskollegiernas uppgifter","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=217","note":"Möjligheten att hänskjuta oenighet om tillsynskollegiernas funktion till Eba.","kind":"unlinked"}],"K6P5/2014:968":[{"prop":"2013/14:228","sec":"10.3","page":213,"end":214,"heading":"Avsnitt 10.3 · Utökat samarbete och informationsutbyte mellan hem- och värdmedlemsstater","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=213","note":"Eba-medling och när möjligheten börjar tillämpas i förhållande till likviditetstäckningskravet.","kind":"unlinked"}],"K8P1/2014:968":[{"prop":"2013/14:228","sec":"11.6","page":242,"end":243,"heading":"Avsnitt 11.6 · Sanktioner mot holdingföretag","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=242","note":"Regeringen behandlar ingripanden mot holdingföretag och deras ledning. Avsnittet kompletterar den uttryckliga hänvisningen till 11.2.","kind":"unlinked"},{"prop":"2013/14:228","sec":"11.3","page":220,"end":223,"heading":"Avsnitt 11.3 · Utökade ingripandebefogenheter för Finansinspektionen","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=220","note":"Avsnittet förklarar att reglerna i 12 kap. 1–3 §§ kapitaltäckningslagen förs över till 8 kap. 1–3 §§ och vilka nya ingripanden direktivet kräver. Underavsnitten 11.3.1 och 11.3.2 gäller 2 kap.","kind":"unlinked"}],"K8P2/2014:968":[{"prop":"2013/14:228","sec":"11.6","page":242,"end":243,"heading":"Avsnitt 11.6 · Sanktioner mot holdingföretag","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=242","note":"Regeringen behandlar ingripanden mot holdingföretag och deras ledning. Avsnittet kompletterar den uttryckliga hänvisningen till 11.2.","kind":"unlinked"},{"prop":"2013/14:228","sec":"11.3","page":220,"end":223,"heading":"Avsnitt 11.3 · Utökade ingripandebefogenheter för Finansinspektionen","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=220","note":"Avsnittet förklarar att reglerna i 12 kap. 1–3 §§ kapitaltäckningslagen förs över till 8 kap. 1–3 §§ och vilka nya ingripanden direktivet kräver. Underavsnitten 11.3.1 och 11.3.2 gäller 2 kap.","kind":"unlinked"}],"K10P1/2014:968":[{"prop":"2013/14:228","sec":"6.4","page":124,"end":127,"heading":"Avsnitt 6.4 · Behovet av kompletterande lagstiftning till tillsynsförordningen","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=124","note":"Skälen för att komplettera tillsynsförordningen med nationella bemyndiganden.","kind":"unlinked"}],"K10P2/2014:968":[{"prop":"2013/14:228","sec":"8.2","page":176,"end":176,"heading":"Avsnitt 8.2 · Nya krav på styrelsen och verkställande direktör","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=176","note":"Punkt 1: lämplighetskrav för ledningen i finansiella holdingföretag.","kind":"unlinked"},{"prop":"2013/14:228","sec":"9.10","page":206,"end":208,"heading":"Avsnitt 9.10 · Särskilda krav på offentliggörande","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=207","note":"Punkterna 2–3: offentliggörandets tidpunkt, frekvens och innehåll.","kind":"unlinked"},{"prop":"2013/14:228","sec":"11.3.1","page":223,"end":229,"heading":"Avsnitt 11.3.1 · Justerade regler för att förelägga institut ett särskilt kapitalbaskrav","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=223","note":"Punkt 4: föreskrifter om vad som ska beaktas när den lämpliga kapitalbasnivån bestäms.","kind":"unlinked"},{"prop":"2013/14:228","sec":"11.3.2","page":229,"end":231,"heading":"Avsnitt 11.3.2 · Möjlighet att införa särskilda likviditetskrav","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=231","note":"Punkt 5: bemyndigandet om omständigheter som påverkar det särskilda likviditetskravet.","kind":"unlinked"}],"K10P3/2014:968":[{"prop":"2013/14:228","sec":"9.13","page":209,"end":210,"heading":"Avsnitt 9.13 · Avgifter till Finansinspektionen","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=210","note":"På s. 210 motiveras bemyndigandet att meddela föreskrifter om avgifter.","kind":"unlinked"}],"K4P5/2018:1800":[{"prop":"2017/18:291","sec":"5","page":39,"end":39,"heading":"Avsnitt 5 · Gränsöverskridande betalningar i svenska kronor","source":"Prop. 2017/18:291","url":"https://data.riksdagen.se/dokument/H503291.pdf#page=39","note":"Sista stycket förklarar följdändringen: dåvarande 2 kap. 3 § fick beteckningen 2 kap. 2 §.","kind":"unlinked"}],"K1P10/2020:1213":[{"prop":"2020/21:36","sec":"7.5","page":86,"end":87,"heading":"Avsnitt 7.5 · Tidsfrister för att fatta beslut","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=86","note":"Beslutsfrister vid godkännande och undantag, inklusive ofullständiga ansökningar.","kind":"unlinked","text":"Vidare ska den samordnande tillsynsmyndigheten om beslut om godkännande är negativt meddela sökanden inom fyra månader från mottagandet av ansökan eller, om ansökan är ofullständig, inom fyra månader från mottagandet av de fullständiga uppgifter, dock senast inom sex månader från det att ansökan tagits emot (artikel 21a.10). Ett beslut att bevilja godkännande eller undantag från godkännande och ett negativt beslut om undantag från godkännande ska fattas inom sex månader från mottagandet av ansökan.\n\nBestämmelserna om lämplighetsprövningen av kreditinstituts ägare finns i svensk rätt i rörelselagstiftningen (14 kap. LBF).\n\nFör att genomföra kapitaltäckningsdirektivets nya regler om förlängd tidsfrist för lämplighetsprövningen av ägarna till ett kreditinstitut bör motsvarande bestämmelser föras in i rörelselagstiftningen. Vidare bör direktivets regler om när sökanden ska meddelas beslut föras in i motsvarande bestämmelser i tillsynslagen."}],"K6P3/2020:1213":[{"prop":"2020/21:36","sec":"10.3","page":98,"end":98,"heading":"Avsnitt 10.3 · Informationsskyldigheten för vissa filialer","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=98","note":"I samma proposition bedömde regeringen att den befintliga samarbetsplikten redan uppfyllde direktivkraven för tredjelandsfilialer. Det är inte motivet till paragrafens ändring. Passagen står under mellanrubriken ”Samarbete i gränsöverskridande fall”.","kind":"existing","text":"Enligt nya regler som har införts i kapitaltäckningsdirektivet ska behöriga myndigheter som utövar tillsyn över filialer till kreditinstitut med huvudkontor i ett tredjeland och de behöriga myndigheterna för institut som ingår i samma grupp från tredjeland ha ett nära samarbete för att säkerställa att all verksamhet som den gruppen från tredjeland bedriver i unionen är föremål för heltäckande tillsyn, för att förhindra att de krav som gäller för grupper från tredjeland enligt direktivet och tillsynsförordningen kringgås och för att förhindra negativa effekter på unionens finansiella stabilitet (artikel 47.2a).\n\nFinansinspektionen ska, i den utsträckning som följer av Sveriges medlemskap i EU, samarbete och utbyta information med andra behöriga myndigheter (13 kap. 6 a § LBF, 23 kap. 5 § LVM och 6 kap. 3 § tillsynslagen). Svensk rätt uppfyller därmed redan kapitaltäckningsdirektivets krav i dessa delar."},{"prop":"2020/21:36","sec":"10.7","page":105,"end":106,"heading":"Avsnitt 10.7 · Tillsyn över vissa holdingföretag","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=105","note":"Regeringen bedömer att 6 kap. 1 och 3 §§ redan uppfyller direktivets krav i fråga om holdingföretag.","kind":"existing"}],"K1P1/2021:481":[{"prop":"2020/21:173","sec":"7.3","page":141,"end":142,"heading":"Avsnitt 7.3 · Värdepappersbolag med tillstånd att ta emot kunders medel på konto för att underlätta värdepappersrörelsen","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=141","note":"Varför vissa värdepappersbolag enligt tillsynslagen behandlas som kreditinstitut.","kind":"unlinked"}],"K1P2/2021:481":[{"prop":"2020/21:173","sec":"7.3","page":141,"end":142,"heading":"Avsnitt 7.3 · Värdepappersbolag med tillstånd att ta emot kunders medel på konto för att underlätta värdepappersrörelsen","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=141","note":"Varför vissa värdepappersbolag enligt tillsynslagen behandlas som kreditinstitut.","kind":"unlinked"},{"prop":"2020/21:173","sec":"6.4","page":132,"end":133,"heading":"Avsnitt 6.4 · Hänvisningsteknik","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=133","note":"Regeringens skäl för statiska och dynamiska hänvisningar, inklusive hänvisningen till kapitaltäckningsdirektivet.","kind":"unlinked"},{"prop":"2020/21:173","sec":"11.5","page":179,"end":179,"heading":"Avsnitt 11.5 · Tillsynsansvarig myndighet för värdepappersföretagskoncerner","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=179","note":"Varför värdepappersföretagskoncern behöver definieras i tillsynslagen.","kind":"unlinked"}],"K2aP2/2021:481":[{"prop":"2020/21:173","sec":"13.4.1","page":209,"end":209,"heading":"Avsnitt 13.4.1 · Särskilt kapitalbaskrav","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=209","note":"Precisering av den uttryckliga hänvisningen till avsnitt 13.4: undantag från beslut om särskilt kapitalbaskrav.","kind":"pinpoint"}],"K3P4/2021:481":[{"prop":"2020/21:173","sec":"9.3","page":154,"end":155,"heading":"Avsnitt 9.3 · Kraven på koncernnivå","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=154","note":"Uppdelningen mellan kreditinstitutens och värdepappersbolagens gruppregler.","kind":"unlinked"}],"K3aP1/2021:481":[{"prop":"2020/21:173","sec":"9.3","page":154,"end":155,"heading":"Avsnitt 9.3 · Kraven på koncernnivå","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=154","note":"Uppdelningen mellan kreditinstitutens och värdepappersbolagens gruppregler.","kind":"unlinked"}],"K3aP2/2021:481":[{"prop":"2020/21:173","sec":"9.3","page":155,"end":155,"heading":"Avsnitt 9.3 · Kraven på koncernnivå","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=155","note":"Passagen om krav på lämplighet för ledningen i värdepappersinriktade holdingföretag.","kind":"unlinked"}],"K4P1/2021:481":[{"prop":"2020/21:173","sec":"11.5","page":175,"end":176,"heading":"Avsnitt 11.5 · Tillsynsansvarig myndighet för värdepappersföretagskoncerner","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=175","note":"Anpassningen av de befintliga reglerna om gruppbaserad tillsyn.","kind":"unlinked"}],"K4aP1/2021:481":[{"prop":"2020/21:173","sec":"11.5","page":176,"end":178,"heading":"Avsnitt 11.5 · Tillsynsansvarig myndighet för värdepappersföretagskoncerner","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=176","note":"Kriterierna för att Finansinspektionen ska vara tillsynsansvarig.","kind":"unlinked"}],"K4aP2/2021:481":[{"prop":"2020/21:173","sec":"11.5","page":178,"end":178,"heading":"Avsnitt 11.5 · Tillsynsansvarig myndighet för värdepappersföretagskoncerner","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=178","note":"Överenskommelser om överlåtelse och övertagande av tillsynsansvar.","kind":"unlinked"}],"K4aP3/2021:481":[{"prop":"2020/21:173","sec":"11.5","page":178,"end":178,"heading":"Avsnitt 11.5 · Tillsynsansvarig myndighet för värdepappersföretagskoncerner","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=178","note":"Överenskommelser om överlåtelse och övertagande av tillsynsansvar.","kind":"unlinked"}],"K4aP4/2021:481":[{"prop":"2020/21:173","sec":"11.5","page":178,"end":178,"heading":"Avsnitt 11.5 · Tillsynsansvarig myndighet för värdepappersföretagskoncerner","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=178","note":"Hörande innan en överenskommelse samt underrättelse till kommissionen och Eba.","kind":"unlinked"}],"K5P1/2021:481":[{"prop":"2020/21:173","sec":"6.3","page":131,"end":131,"heading":"Avsnitt 6.3 · Termer och uttryck","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=131","note":"Den ändrade definitionen av institut gör att tillämpningsområdet anpassas.","kind":"chapter"},{"prop":"2020/21:173","sec":"11.7","page":181,"end":182,"heading":"Avsnitt 11.7 · Tillsynen över tillstånd att använda interna modeller","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=181","note":"Varför kreditinstitut respektive värdepappersbolag får skilda regler; avsnittet förklarar även varför 5 kap. 6 § saknar motsvarighet i 5 a kap.","kind":"chapter"}],"K5P2/2021:481":[{"prop":"2020/21:173","sec":"6.3","page":131,"end":131,"heading":"Avsnitt 6.3 · Termer och uttryck","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=131","note":"Den ändrade definitionen av institut gör att tillämpningsområdet anpassas.","kind":"chapter"},{"prop":"2020/21:173","sec":"11.7","page":181,"end":182,"heading":"Avsnitt 11.7 · Tillsynen över tillstånd att använda interna modeller","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=181","note":"Varför kreditinstitut respektive värdepappersbolag får skilda regler; avsnittet förklarar även varför 5 kap. 6 § saknar motsvarighet i 5 a kap.","kind":"chapter"}],"K5P3/2021:481":[{"prop":"2020/21:173","sec":"6.3","page":131,"end":131,"heading":"Avsnitt 6.3 · Termer och uttryck","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=131","note":"Den ändrade definitionen av institut gör att tillämpningsområdet anpassas.","kind":"chapter"},{"prop":"2020/21:173","sec":"11.7","page":181,"end":182,"heading":"Avsnitt 11.7 · Tillsynen över tillstånd att använda interna modeller","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=181","note":"Varför kreditinstitut respektive värdepappersbolag får skilda regler; avsnittet förklarar även varför 5 kap. 6 § saknar motsvarighet i 5 a kap.","kind":"chapter"}],"K5P4/2021:481":[{"prop":"2020/21:173","sec":"6.3","page":131,"end":131,"heading":"Avsnitt 6.3 · Termer och uttryck","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=131","note":"Den ändrade definitionen av institut gör att tillämpningsområdet anpassas.","kind":"chapter"},{"prop":"2020/21:173","sec":"11.7","page":181,"end":182,"heading":"Avsnitt 11.7 · Tillsynen över tillstånd att använda interna modeller","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=181","note":"Varför kreditinstitut respektive värdepappersbolag får skilda regler; avsnittet förklarar även varför 5 kap. 6 § saknar motsvarighet i 5 a kap.","kind":"chapter"}],"K5P5/2021:481":[{"prop":"2020/21:173","sec":"6.3","page":131,"end":131,"heading":"Avsnitt 6.3 · Termer och uttryck","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=131","note":"Den ändrade definitionen av institut gör att tillämpningsområdet anpassas.","kind":"chapter"},{"prop":"2020/21:173","sec":"11.7","page":181,"end":182,"heading":"Avsnitt 11.7 · Tillsynen över tillstånd att använda interna modeller","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=181","note":"Varför kreditinstitut respektive värdepappersbolag får skilda regler; avsnittet förklarar även varför 5 kap. 6 § saknar motsvarighet i 5 a kap.","kind":"chapter"}],"K5P6/2021:481":[{"prop":"2020/21:173","sec":"6.3","page":131,"end":131,"heading":"Avsnitt 6.3 · Termer och uttryck","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=131","note":"Den ändrade definitionen av institut gör att tillämpningsområdet anpassas.","kind":"chapter"},{"prop":"2020/21:173","sec":"11.7","page":181,"end":182,"heading":"Avsnitt 11.7 · Tillsynen över tillstånd att använda interna modeller","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=181","note":"Varför kreditinstitut respektive värdepappersbolag får skilda regler; avsnittet förklarar även varför 5 kap. 6 § saknar motsvarighet i 5 a kap.","kind":"chapter"}],"K5aP1/2021:481":[{"prop":"2020/21:173","sec":"11.7","page":181,"end":181,"heading":"Avsnitt 11.7 · Tillsynen över tillstånd att använda interna modeller","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=181","note":"Återkommande tillsyn över modellkraven.","kind":"chapter"}],"K5aP2/2021:481":[{"prop":"2020/21:173","sec":"11.7","page":181,"end":181,"heading":"Avsnitt 11.7 · Tillsynen över tillstånd att använda interna modeller","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=181","note":"Väsentliga brister i risktäckningen.","kind":"chapter"}],"K5aP3/2021:481":[{"prop":"2020/21:173","sec":"11.7","page":181,"end":181,"heading":"Avsnitt 11.7 · Tillsynen över tillstånd att använda interna modeller","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=181","note":"Plan och tidsfrist för efterlevnad eller visad oväsentlighet.","kind":"chapter"}],"K5aP4/2021:481":[{"prop":"2020/21:173","sec":"11.7","page":181,"end":182,"heading":"Avsnitt 11.7 · Tillsynen över tillstånd att använda interna modeller","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=181","note":"Återkallelse eller begränsning och skillnaden mellan företagets och FI:s tidsfrist.","kind":"chapter"}],"K5aP5/2021:481":[{"prop":"2020/21:173","sec":"11.7","page":181,"end":182,"heading":"Avsnitt 11.7 · Tillsynen över tillstånd att använda interna modeller","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=181","note":"Upprepade överskridanden i marknadsriskmodeller och åtgärder inom bestämd tidsram.","kind":"chapter"}],"K7aP1/2021:481":[{"prop":"2020/21:173","sec":"12.3","page":196,"end":196,"heading":"Avsnitt 12.3 · Tillsyn av myndighet i tredjeland","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=196","note":"Bedömningen av likvärdig tillsyn.","kind":"unlinked"}],"K7aP2/2021:481":[{"prop":"2020/21:173","sec":"12.3","page":196,"end":197,"heading":"Avsnitt 12.3 · Tillsyn av myndighet i tredjeland","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=197","note":"Åtgärder när likvärdig tillsyn saknas.","kind":"unlinked"}],"K7aP3/2021:481":[{"prop":"2020/21:173","sec":"12.3","page":197,"end":197,"heading":"Avsnitt 12.3 · Tillsyn av myndighet i tredjeland","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=197","note":"Samråd och underrättelser i samband med tillsynsåtgärder.","kind":"unlinked"}],"K1aP1/2026:1072":[{"prop":"2025/26:253","sec":"5.5","page":138,"end":139,"heading":"Avsnitt 5.5 · Tillsyn över vissa holdingföretag","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=138","note":"Kretsen av företag som ska ansöka om godkännande eller undantag.","kind":"unlinked"}],"K1aP2/2026:1072":[{"prop":"2025/26:253","sec":"5.5","page":138,"end":139,"heading":"Avsnitt 5.5 · Tillsyn över vissa holdingföretag","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=138","note":"Bakgrund till godkännandeförfarandet; lämplighetskraven behandlas också i de avsnitt som kommentaren anger.","kind":"unlinked"}],"K1aP3/2026:1072":[{"prop":"2025/26:253","sec":"5.5","page":138,"end":139,"heading":"Avsnitt 5.5 · Tillsyn över vissa holdingföretag","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=138","note":"Utvidgat undantag från godkännande och det nya undantaget från konsolidering.","kind":"unlinked"}],"K1aP4/2026:1072":[{"prop":"2025/26:253","sec":"5.5","page":138,"end":139,"heading":"Avsnitt 5.5 · Tillsyn över vissa holdingföretag","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=138","note":"Beslutsfrister för godkännande och undantag.","kind":"unlinked"}],"K1aP5/2026:1072":[{"prop":"2025/26:253","sec":"5.5","page":138,"end":139,"heading":"Avsnitt 5.5 · Tillsyn över vissa holdingföretag","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=138","note":"Tillämpning av det gränsöverskridande förfarandet på undantag från konsolidering.","kind":"unlinked"}],"K1aP6/2026:1072":[{"prop":"2025/26:253","sec":"5.5","page":138,"end":139,"heading":"Avsnitt 5.5 · Tillsyn över vissa holdingföretag","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=138","note":"Bakgrunden till det gemensamma beslutsförfarandet.","kind":"unlinked"}],"K1aP7/2026:1072":[{"prop":"2025/26:253","sec":"5.5","page":138,"end":139,"heading":"Avsnitt 5.5 · Tillsyn över vissa holdingföretag","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=138","note":"Bakgrunden till förfarandet i gränsöverskridande fall. Avsnittet ger inte ett nytt motiv till hänskjutandet till Eba.","kind":"unlinked"}],"K1aP59/2026:1072":[{"prop":"2025/26:253","sec":"8.10.3","page":229,"end":230,"heading":"Avsnitt 8.10.3 · Ingripanden","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=230","note":"Förhållandet mellan återkallelse av filialtillstånd och möjligheten att besluta om sanktionsavgift.","kind":"unlinked"}],"K8P2c/2026:1072":[{"prop":"2025/26:253","sec":"11.3","page":243,"end":249,"heading":"Avsnitt 11.3 · Överträdelser som ska medföra ingripande","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=249","note":"På s. 249 behandlas transaktionerna enligt artikel 66.1 g–j. Skälen för ändringen av 8 kap. 2 c § anges även på s. 244.","kind":"unlinked"},{"prop":"2025/26:253","sec":"7.2.5","page":182,"end":184,"heading":"Avsnitt 7.2.5 · Särskilda befogenheter för Finansinspektionen","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=183","note":"Ingripanden med anledning av åsidosatta krav vid väsentliga innehav.","kind":"unlinked"},{"prop":"2025/26:253","sec":"7.3","page":187,"end":187,"heading":"Avsnitt 7.3 · Krav på tillstånd för väsentliga överföringar","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=187","note":"Ingripande mot ledningspersoner om företaget underlåter att ansöka om tillstånd för en väsentlig överföring.","kind":"unlinked"},{"prop":"2025/26:253","sec":"7.4.5","page":199,"end":200,"heading":"Avsnitt 7.4.5 · Särskilda befogenheter för Finansinspektionen","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=200","note":"Ingripande mot ledningspersoner vid åsidosatta krav i samband med fusion eller delning.","kind":"unlinked"},{"prop":"2025/26:253","sec":"11.2","page":240,"end":242,"heading":"Avsnitt 11.2 · Personkrets","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=240","note":"Vilka ledningspersoner ingripandereglerna avser.","kind":"unlinked"},{"prop":"2025/26:253","sec":"11.6.2","page":255,"end":257,"heading":"Avsnitt 11.6.2 · Tillfälligt förbud mot utövande av yrkesverksamhet vid åsidosättande av krav på tillstånd","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=256","note":"Avsnittet skiljer mellan överträdelser av tillståndskraven och överträdelser vid väsentliga transaktioner.","kind":"unlinked"},{"prop":"2025/26:253","sec":"11.6.4","page":258,"end":259,"heading":"Avsnitt 11.6.4 · Beräkning av årlig nettoomsättning","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=259","note":"Gäller paragrafens hänvisning till beräkningen av sanktionsavgift, inte vilka överträdelser som kan leda till ingripande.","kind":"unlinked"}],"K10P2/2026:1072":[{"prop":"2025/26:253","sec":"5.4","page":136,"end":137,"heading":"Avsnitt 5.4 · Översyns- och utvärderingsprocess","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=136","note":"Relaterat avsnitt om artiklarna 97–101 i kapitaltäckningsdirektivet. Det är inte en verifierad rättelse av kommentarens hänvisning till avsnitt 4.2.","kind":"related"}],"K2P2/2020:1213":[{"prop":"2020/21:36","sec":"11.2.2","page":109,"end":109,"heading":"Avsnitt 11.2.2 · Justeringar avseende det särskilda kapitalbaskravet","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=109","note":"Regeringen konstaterar att paragrafen redan uppfyller direktivets krav i denna del.","kind":"existing"}],"K6P3/2026:1072":[{"prop":"2025/26:253","sec":"5.5","page":139,"end":139,"heading":"Avsnitt 5.5 · Tillsyn över vissa holdingföretag","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=139","note":"Regeringen bedömer att samarbetsskyldigheten och att det gemensamma beslutet blir bindande får anses följa redan av gällande rätt.","kind":"existing"},{"prop":"2025/26:253","sec":"7.2.4","page":181,"end":181,"heading":"Avsnitt 7.2.4 · Samarbete och utbyte av information","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=181","note":"Regeringen konstaterar att paragrafen redan uppfyller direktivets krav i denna del.","kind":"existing"},{"prop":"2025/26:253","sec":"7.4.4","page":198,"end":198,"heading":"Avsnitt 7.4.4 · Samarbete och utbyte av information","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=198","note":"Regeringen konstaterar att paragrafen redan uppfyller direktivets krav i denna del.","kind":"existing"}],"K8P2b/2020:1213":[{"prop":"2020/21:36","sec":"10.4","page":99,"end":100,"heading":"Avsnitt 10.4 · Lämplighetskrav för ägare och ledning","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=99","note":"Avsnittet innehåller förslaget om att Finansinspektionen ska kunna besluta att en person i ett holdingföretags ledning inte längre får vara styrelseledamot eller verkställande direktör, och direktivresonemanget om artikel 91.1. Författningskommentaren hänvisar till avsnitt 13.2.","kind":"related"}],"K2P3/2017:705":[{"prop":"2013/14:228","sec":"","page":273,"end":273,"heading":"Författningskommentaren till 2 kap. 2 §","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=273","note":"Andra stycket motsvarar tidigare 2 kap. 2 §. Motiven till den bestämmelsen finns i författningskommentaren och i avsnitt 7.2.12, 7.2.13 och 11.3.1.","kind":"related"}],"K2P1e/2020:1213":[{"prop":"2013/14:228","sec":"","page":272,"end":273,"heading":"Författningskommentaren till 2 kap. 1 §","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=272","note":"Paragrafen motsvarar hittillsvarande 2 kap. 1 § andra och tredje styckena. Se även avsnitt 11.3.1 (s. 227).","kind":"related"}],"K1P5/2015:189":[{"prop":"2014/15:57","sec":"3","page":31,"end":31,"heading":"Avsnitt 3 · Ärendet och dess beredning","source":"Prop. 2014/15:57","url":"https://data.riksdagen.se/dokument/H20357.pdf#page=31","note":"Ändringen i 1 kap. 3 § lades till efter lagrådsföredragningen. Lagrådet hördes inte över den.","kind":"related"}],"K1P1/2026:1081":[{"prop":"2025/26:253","sec":"2.28","page":125,"end":127,"heading":"Avsnitt 2.28 · Förslag till lag om ändring i lagen (2026:000) om ändring i lagen (2014:968) om särskild tillsyn över kreditinstitut och värdepappersbolag","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=125","note":"Eget lagförslag till SFS 2026:1081, med jämförelse mot lydelsen enligt prop. 2025/26:124.","kind":"related"}],"K10P2/2026:1081":[{"prop":"2025/26:253","sec":"2.28","page":125,"end":127,"heading":"Avsnitt 2.28 · Förslag till lag om ändring i lagen (2026:000) om ändring i lagen (2014:968) om särskild tillsyn över kreditinstitut och värdepappersbolag","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=125","note":"Eget lagförslag till SFS 2026:1081, med jämförelse mot lydelsen enligt prop. 2025/26:124.","kind":"related"}],"K8P3/2014:968":[{"prop":"2013/14:228","sec":"11.3","page":220,"end":223,"heading":"Avsnitt 11.3 · Utökade ingripandebefogenheter för Finansinspektionen","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=220","note":"Avsnittet förklarar att reglerna i 12 kap. 1–3 §§ kapitaltäckningslagen förs över till 8 kap. 1–3 §§ och vilka nya ingripanden direktivet kräver. Underavsnitten 11.3.1 och 11.3.2 gäller 2 kap.","kind":"unlinked"}],"K2P1/2014:968":[{"prop":"2013/14:228","sec":"9.7","page":202,"end":204,"heading":"Avsnitt 9.7 · Tillsynens utövande","source":"Prop. 2013/14:228","url":"https://www.regeringen.se/contentassets/ebbc374e1a8944ec8154c45511084440/forstarkta-kapitaltackningsregler-del-1-kapitel-1-15-prop.-201314228#page=202","note":"Regeringen bedömer att artikel 103 om likartade beslut för institut med liknande riskprofil inte kräver lagändring. Ett särskilt kapitalbaskrav förutsätter fortfarande grund i det enskilda institutets riskprofil.","kind":"unlinked"}]},"later":{"K6P3/2020:1213":[{"prop":"2020/21:173","sec":"12.2.3","page":194,"end":195,"heading":"Avsnitt 12.2.3 · Tystnadsplikt och utbyte av konfidentiell information","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=194","note":"Regeringen bedömer hur den befintliga samarbets- och informationsplikten förhåller sig till värdepappersbolagsdirektivet.","kind":"later","text":"Enligt tillsynslagen ska Finansinspektionen, i den utsträckning som följer av Sveriges medlemskap i EU, i sin tillsynsverksamhet samarbeta och utbyta information med bl.a. Eba, ESRB och Esma (6 kap. 3 §). Detta innebär att Finansinspektionen kan lämna sekretessbelagda uppgifter till Eba, ESRB och Esma i den utsträckning som anges i värdepapperbolagsdirektivet med stöd av 8 kap. 3 § 1 offentlighets- och sekretesslagen."},{"prop":"2025/26:253","sec":"8.11","page":231,"end":232,"heading":"Avsnitt 8.11 · Samarbete och utbyte av information","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=232","note":"Samarbete och sekretess vid tillsyn över tredjelandsfilialer.","kind":"later","text":"Enligt svensk rätt gäller att Finansinspektionen, i den utsträckning som följer av Sveriges medlemskap i EU, ska samarbeta och utbyta information med andra behöriga myndigheter (13 kap. 6 a § LBF, 23 kap. 5 § LVM och 6 kap. 3 § tillsynslagen). Uppgifter hos Finansinspektionen inklusive uppgifter som inspektionen eventuellt mottar från en utländsk behörig myndighet kan omfattas av sekretess (30 kap. 4 § OSL). Finansinspektionen får lämna en sekretessbelagd uppgift till en sådan utländsk behörig myndighet (8 kap. 3 § 1 OSL). Det finns därför inte skäl att införa nya sekretessbestämmelser."},{"prop":"2025/26:253","sec":"11.7","page":260,"end":261,"heading":"Avsnitt 11.7 · Dubbelprövningsförbudet och samarbete mellan myndigheter","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=261","note":"Befintliga bestämmelser om informationsutbyte och samarbete vid risk för dubbelprövning.","kind":"later","text":"Reglerna om samarbete har genomförts i svensk rätt och Finansinspektionen ska, i den utsträckning som följer av Sveriges medlemskap i Europeiska unionen, i sin tillsynsverksamhet samarbeta och utbyta information med andra behöriga myndigheter, Eba, ECB m.fl. (13 kap. 6 a § LBF och 6 kap. 3 § tillsynslagen som genomför artiklarna 6 och 117 i direktivet). Det nya kravet i artikel 70.2 på samarbete i fråga om ingripanden och sanktioner tillgodoses därmed genom gällande rätt."},{"prop":"2020/21:173","sec":"11.3","page":172,"end":172,"heading":"Avsnitt 11.3 · Befogenhet att kräva information och utföra platsundersökningar","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=172","note":"Regeringen konstaterar att skyldigheten att utbyta information efter inspektion ryms inom gällande rätt (6 kap. 3 §).","kind":"later"},{"prop":"2020/21:173","sec":"12.1.2","page":189,"end":189,"heading":"Avsnitt 12.1.2 · Samarbete inom det europeiska systemet för finansiell tillsyn","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=189","note":"Regeringen bedömer att 6 kap. 3 § delvis genomför samarbetskravet.","kind":"later"},{"prop":"2025/26:253","sec":"5.6","page":140,"end":142,"heading":"Avsnitt 5.6 · Tillsyn över vissa värdepappersbolag","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=140","note":"Regeringen bedömer, till skillnad från Finansinspektionen, att underrättelseskyldigheten mot Eba redan följer av 6 kap. 3 §.","kind":"later"}],"K10P3/2014:968":[{"prop":"2020/21:173","sec":"11.10","page":185,"end":185,"heading":"Avsnitt 11.10 · Avgifter till Finansinspektionen","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=185","note":"Regeringen konstaterar att det befintliga bemyndigandet redan täcker verksamhet enligt värdepappersbolagsförordningen.","kind":"later"}],"K2P3/2021:481":[{"prop":"2025/26:253","sec":"11.3","page":248,"end":249,"heading":"Avsnitt 11.3 · Överträdelser som ska medföra ingripande","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=248","note":"Regeringen använder det redan gällande 2 kap. 3 § när den bedömer hur ändringen i direktivet tillgodoses i svensk rätt. Passagen står under mellanrubriken ”Överträdelser av den behöriga myndighetens beslut”.","kind":"later"}],"K2P1/2021:481":[{"prop":"2025/26:253","sec":"9.2","page":234,"end":235,"heading":"Avsnitt 9.2 · Särskilt kapitalbaskrav och underrättelse om skillnaden mellan de lämpliga kapitalbasnivåerna och kapitalbaskraven","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=235","note":"Regeringens bedömning av hur befintliga regler om särskilt kapitalbaskrav och underrättelse förhåller sig till de nya direktivkraven.","kind":"later"}],"K2P1c/2021:481":[{"prop":"2025/26:253","sec":"9.2","page":234,"end":235,"heading":"Avsnitt 9.2 · Särskilt kapitalbaskrav och underrättelse om skillnaden mellan de lämpliga kapitalbasnivåerna och kapitalbaskraven","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=235","note":"Regeringens bedömning av hur befintliga regler om särskilt kapitalbaskrav och underrättelse förhåller sig till de nya direktivkraven.","kind":"later"}],"K10P2/2025:186":[{"prop":"2025/26:253","sec":"9.2","page":235,"end":235,"heading":"Avsnitt 9.2 · Särskilt kapitalbaskrav och underrättelse om skillnaden mellan de lämpliga kapitalbasnivåerna och kapitalbaskraven","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=235","note":"Avser endast bemyndigandet om när en risk inte täcks, före omnumreringen i bankpaketet.","kind":"later"}],"K6P1/2021:481":[{"prop":"2025/26:253","sec":"11.5","page":251,"end":251,"heading":"Avsnitt 11.5 · Tillsynsbefogenheter i fråga om informations- och kommunikationstjänster","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=251","note":"Bedömningen avser den redan gällande möjligheten att begära information, inte de nya filialbestämmelserna.","kind":"later"}],"K6P1/2026:1072":[{"prop":"2025/26:253","sec":"11.5","page":251,"end":251,"heading":"Avsnitt 11.5 · Tillsynsbefogenheter i fråga om informations- och kommunikationstjänster","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=251","note":"Bedömningen avser den redan gällande möjligheten att begära information, inte de nya filialbestämmelserna.","kind":"later"}],"K6P8/2021:481":[{"prop":"2025/26:253","sec":"11.5","page":251,"end":251,"heading":"Avsnitt 11.5 · Tillsynsbefogenheter i fråga om informations- och kommunikationstjänster","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=251","note":"Här behandlas den befintliga befogenheten att undersöka företag som utför arbete eller funktioner på uppdrag.","kind":"later"}],"K6P3/2026:1072":[{"prop":"2025/26:253","sec":"8.11","page":231,"end":232,"heading":"Avsnitt 8.11 · Samarbete och utbyte av information","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=232","note":"Samarbete och sekretess vid tillsyn över tredjelandsfilialer.","kind":"later","text":"Enligt svensk rätt gäller att Finansinspektionen, i den utsträckning som följer av Sveriges medlemskap i EU, ska samarbeta och utbyta information med andra behöriga myndigheter (13 kap. 6 a § LBF, 23 kap. 5 § LVM och 6 kap. 3 § tillsynslagen). Uppgifter hos Finansinspektionen inklusive uppgifter som inspektionen eventuellt mottar från en utländsk behörig myndighet kan omfattas av sekretess (30 kap. 4 § OSL). Finansinspektionen får lämna en sekretessbelagd uppgift till en sådan utländsk behörig myndighet (8 kap. 3 § 1 OSL). Det finns därför inte skäl att införa nya sekretessbestämmelser."},{"prop":"2025/26:253","sec":"11.7","page":260,"end":261,"heading":"Avsnitt 11.7 · Dubbelprövningsförbudet och samarbete mellan myndigheter","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=261","note":"Befintliga bestämmelser om informationsutbyte och samarbete vid risk för dubbelprövning.","kind":"later","text":"Reglerna om samarbete har genomförts i svensk rätt och Finansinspektionen ska, i den utsträckning som följer av Sveriges medlemskap i Europeiska unionen, i sin tillsynsverksamhet samarbeta och utbyta information med andra behöriga myndigheter, Eba, ECB m.fl. (13 kap. 6 a § LBF och 6 kap. 3 § tillsynslagen som genomför artiklarna 6 och 117 i direktivet). Det nya kravet i artikel 70.2 på samarbete i fråga om ingripanden och sanktioner tillgodoses därmed genom gällande rätt."},{"prop":"2025/26:253","sec":"5.6","page":140,"end":142,"heading":"Avsnitt 5.6 · Tillsyn över vissa värdepappersbolag","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=140","note":"Regeringen bedömer, till skillnad från Finansinspektionen, att underrättelseskyldigheten mot Eba redan följer av 6 kap. 3 §.","kind":"later"}],"K8P1/2021:481":[{"prop":"2025/26:253","sec":"11.6.1","page":252,"end":255,"heading":"Avsnitt 11.6.1 · Vite","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=252","note":"Förhållandet mellan vitesföreläggande och sanktionsavgift samt risken för dubbelprövning.","kind":"later"},{"prop":"2025/26:253","sec":"9.1","page":232,"end":233,"heading":"Avsnitt 9.1 · Föreläggande","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=232","note":"Regeringen bedömer att 8 kap. 1–3 §§ redan uppfyller kraven i artikel 104.","kind":"later"},{"prop":"2025/26:253","sec":"11.3","page":244,"end":244,"heading":"Avsnitt 11.3 · Överträdelser som ska medföra ingripande","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=244","note":"Regeringen konstaterar att paragrafen redan uppfyller direktivets krav i denna del.","kind":"later"},{"prop":"2025/26:253","sec":"11.6.2","page":256,"end":256,"heading":"Avsnitt 11.6.2 · Tillfälligt förbud mot utövande av yrkesverksamhet vid åsidosättande av krav på tillstånd","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=256","note":"Regeringen konstaterar att paragrafen redan uppfyller direktivets krav i denna del.","kind":"later"},{"prop":"2025/26:253","sec":"6.1.4","page":156,"end":160,"heading":"Avsnitt 6.1.4 · Krav på att vidta åtgärder","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=156","note":"Regeringen bedömer att direktivets krav på att Finansinspektionen ska kunna kräva ytterligare åtgärder när en ledningsperson inte är lämplig omfattas av möjligheten att förelägga företaget, bland annat enligt 8 kap. 1 §.","kind":"later"}],"K8P3/2014:968":[{"prop":"2025/26:253","sec":"11.6.1","page":252,"end":255,"heading":"Avsnitt 11.6.1 · Vite","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=252","note":"Förhållandet mellan vitesföreläggande och sanktionsavgift samt risken för dubbelprövning.","kind":"later"},{"prop":"2020/21:36","sec":"11.1","page":106,"end":106,"heading":"Avsnitt 11.1 · Föreläggande","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=106","note":"Regeringen bedömer att bestämmelserna om ingripande i 8 kap. 1–3 §§ redan uppfyller ändringsdirektivets krav i denna del.","kind":"later"},{"prop":"2020/21:36","sec":"8","page":89,"end":90,"heading":"Avsnitt 8 · Krav på intermediära moderföretag inom EES","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=89","note":"Regeringen redogör för hur gällande rätt, bland annat 6 kap. 1 § och 8 kap. 1 och 3 §§, förhåller sig till de nya kraven.","kind":"later"},{"prop":"2020/21:36","sec":"13.2","page":133,"end":134,"heading":"Avsnitt 13.2 · Ingripanden mot vissa holdingföretag","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=133","note":"Regeringen bedömer hur befintliga regler om ingripanden och vite (8 kap. 2 och 3 §§) förhåller sig till direktivets krav.","kind":"later"},{"prop":"2025/26:253","sec":"9.1","page":232,"end":233,"heading":"Avsnitt 9.1 · Föreläggande","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=232","note":"Regeringen bedömer att 8 kap. 1–3 §§ redan uppfyller kraven i artikel 104.","kind":"later"}],"K8P1/2014:968":[{"prop":"2020/21:36","sec":"11.1","page":106,"end":106,"heading":"Avsnitt 11.1 · Föreläggande","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=106","note":"Regeringen bedömer att bestämmelserna om ingripande i 8 kap. 1–3 §§ redan uppfyller ändringsdirektivets krav i denna del.","kind":"later"},{"prop":"2020/21:36","sec":"8","page":89,"end":90,"heading":"Avsnitt 8 · Krav på intermediära moderföretag inom EES","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=89","note":"Regeringen redogör för hur gällande rätt, bland annat 6 kap. 1 § och 8 kap. 1 och 3 §§, förhåller sig till de nya kraven.","kind":"later"}],"K8P2/2014:968":[{"prop":"2020/21:36","sec":"11.1","page":106,"end":106,"heading":"Avsnitt 11.1 · Föreläggande","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=106","note":"Regeringen bedömer att bestämmelserna om ingripande i 8 kap. 1–3 §§ redan uppfyller ändringsdirektivets krav i denna del.","kind":"later"},{"prop":"2020/21:36","sec":"13.2","page":133,"end":134,"heading":"Avsnitt 13.2 · Ingripanden mot vissa holdingföretag","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=133","note":"Regeringen bedömer hur befintliga regler om ingripanden och vite (8 kap. 2 och 3 §§) förhåller sig till direktivets krav.","kind":"later"}],"K6P1/2014:968":[{"prop":"2020/21:36","sec":"10.7","page":105,"end":106,"heading":"Avsnitt 10.7 · Tillsyn över vissa holdingföretag","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=105","note":"Regeringen bedömer att 6 kap. 1 och 3 §§ redan uppfyller direktivets krav i fråga om holdingföretag.","kind":"later"},{"prop":"2020/21:36","sec":"8","page":89,"end":90,"heading":"Avsnitt 8 · Krav på intermediära moderföretag inom EES","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=89","note":"Regeringen redogör för hur gällande rätt, bland annat 6 kap. 1 § och 8 kap. 1 och 3 §§, förhåller sig till de nya kraven.","kind":"later"}],"K3P5/2014:968":[{"prop":"2020/21:36","sec":"10.4","page":99,"end":100,"heading":"Avsnitt 10.4 · Lämplighetskrav för ägare och ledning","source":"Prop. 2020/21:36","url":"https://data.riksdagen.se/dokument/H80336.pdf#page=99","note":"Regeringen bedömer att lämplighetskraven i bland annat 3 kap. 5 § redan uppfyller kraven i artikel 91.","kind":"later"},{"prop":"2020/21:173","sec":"9.3","page":155,"end":155,"heading":"Avsnitt 9.3 · Kraven på koncernnivå","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=155","note":"Regeringen konstaterar att paragrafen redan uppfyller direktivets krav i denna del.","kind":"later"}],"K6P6/2014:968":[{"prop":"2020/21:173","sec":"12.2.2","page":193,"end":193,"heading":"Avsnitt 12.2.2 · Tillsyn av värdepappersföretagskoncerner","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=193","note":"Regeringen konstaterar att paragrafen redan uppfyller direktivets krav i denna del.","kind":"later"}],"K7P4/2020:1213":[{"prop":"2020/21:173","sec":"14.4.1","page":221,"end":222,"heading":"Avsnitt 14.4.1 · Utökad räckvidd av termen institut vid viss tillgångsberäkning för grupp från tredjeland","source":"Prop. 2020/21:173","url":"https://data.riksdagen.se/dokument/H803173.pdf#page=221","note":"Regeringen konstaterar att paragrafen redan uppfyller direktivets krav i denna del.","kind":"later"}],"K8P2/2021:481":[{"prop":"2025/26:253","sec":"9.1","page":232,"end":233,"heading":"Avsnitt 9.1 · Föreläggande","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=232","note":"Regeringen bedömer att 8 kap. 1–3 §§ redan uppfyller kraven i artikel 104.","kind":"later"}],"K1P7/2020:1213":[{"prop":"2025/26:253","sec":"11.6.2","page":256,"end":256,"heading":"Avsnitt 11.6.2 · Tillfälligt förbud mot utövande av yrkesverksamhet vid åsidosättande av krav på tillstånd","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=256","note":"Regeringen konstaterar att paragrafen redan uppfyller direktivets krav i denna del.","kind":"later"}],"K10P1/2021:481":[{"prop":"2025/26:253","sec":"12","page":261,"end":262,"heading":"Avsnitt 12 · Offentliggörande","source":"Prop. 2025/26:253","url":"https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=261","note":"Regeringen bedömer att 10 kap. 1 § 1 redan uppfyller kraven i artikel 106.","kind":"later"}]},"warnings":{"K6P2/2014:968":{"2013/14:228/9.9":"Avsnitt 9.9 gäller intern kontroll. Se även avsnitt 9.10 under Överväganden utan hänvisning i författningskommentaren."},"K4P5/2018:1800":{"2017/18:291/4":"Avsnitt 4 gäller uppgifter till brottsutredande myndigheter. Följdändringen förklaras i sista stycket i avsnitt 5.","2017/18:291/5":"Propositionen hänvisar här till prop. 2016/17:173. Rätt ärende är prop. 2016/17:162 (se SFS 2017:705 not 1 och bet. 2018/19:FiU15 s. 7 not 3)."},"K1P10/2020:1213":{"2020/21:36/7.6":"Avsnitt 7.6 gäller gränsöverskridande samordning. Tidsfristerna för godkännande och undantag behandlas i avsnitt 7.5."},"K1aP1/2026:1072":{"2025/26:253/5.3":"Avsnitt 5.3 gäller rapportering och kvalitetsbedömning av metoder. Holdingföretagen behandlas i avsnitt 5.5."},"K1aP2/2026:1072":{"2025/26:253/5.3":"Avsnitt 5.3 gäller rapportering och kvalitetsbedömning av metoder. Holdingföretagen behandlas i avsnitt 5.5."},"K1aP3/2026:1072":{"2025/26:253/5.3":"Avsnitt 5.3 gäller rapportering och kvalitetsbedömning av metoder. Holdingföretagen behandlas i avsnitt 5.5."},"K1aP4/2026:1072":{"2025/26:253/5.3":"Avsnitt 5.3 gäller rapportering och kvalitetsbedömning av metoder. Holdingföretagen behandlas i avsnitt 5.5."},"K1aP5/2026:1072":{"2025/26:253/5.3":"Avsnitt 5.3 gäller rapportering och kvalitetsbedömning av metoder. Holdingföretagen behandlas i avsnitt 5.5."},"K1aP6/2026:1072":{"2025/26:253/5.3":"Avsnitt 5.3 gäller rapportering och kvalitetsbedömning av metoder. Holdingföretagen behandlas i avsnitt 5.5."},"K1aP7/2026:1072":{"2025/26:253/5.3":"Avsnitt 5.3 gäller rapportering och kvalitetsbedömning av metoder. Holdingföretagen behandlas i avsnitt 5.5."},"K8P2c/2026:1072":{"2025/26:253/10.2":"Avsnitt 10.2 gäller systemriskbufferten. Överträdelser vid väsentliga transaktioner behandlas i avsnitt 11.3 på s. 249.","2025/26:253/10.4.2":"Avsnitt 10.4.2 har inte kunnat beläggas i den publicerade propositionen. Se den kompletterande hänvisningen till avsnitt 11.3."},"K10P2/2018:1800":{"2017/18:291/5":"Propositionen hänvisar här till prop. 2016/17:173. Rätt ärende är prop. 2016/17:162 (se SFS 2017:705 not 1 och bet. 2018/19:FiU15 s. 7 not 3)."},"K8P2a/2020:1213":{"2020/21:36/1 kap. 10–13 §§":"Lagtexten i 8 kap. 2 a § hänvisar till förfarandet för gemensamt beslut i 1 kap. 11–13 §§, liksom utredningens och lagrådsremissens förslag. Kommentarens 10 § gäller tidsfrist för beslut och kopplas därför inte."}}};
function supplementalPropLinks(s){
 const key=commentSourceKeys.get(s)+'/'+s.sfs;
 const items=reviewedPropLinks.extras[key]||[];
 const warn=Object.entries(reviewedPropLinks.warnings[key]||{}).filter(([id])=>id.startsWith(s.prop+'/'));
 const titles={unlinked:'Överväganden utan hänvisning i författningskommentaren',chapter:'Hänvisning i kapitelinledningen',pinpoint:'Preciserad hänvisning',existing:'Bedömning av befintlig rätt i samma proposition',related:'Relaterade överväganden i samma proposition'};
 return warn.map(([id,note])=>'<p class="notice prop-ref-note"><strong>Om originalhänvisningen till '+e(id.split('/').pop())+':</strong> '+e(note)+'</p>').join('')+
  Object.keys(titles).map(kind=>{
   const rows=items.filter(x=>x.kind===kind);
   return rows.length?'<div class="prop-context"><strong>'+titles[kind]+'</strong>'+rows.map(prepEntry).join('')+'</div>':'';
  }).join('');
}
// Notes are rendered outside the reproduced text. Key them by source edition,
// so a later comment or a renumbered provision cannot inherit a note by mistake.
const reviewLabels={clarify:'Förtydligande',question:'Tolkningsfråga',deviation:'Konstaterad avvikelse'};
function editorialNote(content,kind){
 if(kind&&content)return '<div class="editorial-note review-'+kind+'" role="note"><strong>Redaktionell källanmärkning · '+reviewLabels[kind]+'</strong>'+content+'</div>';
 return content?'<div class="editorial-note" role="note"><strong>Redaktionell källanmärkning</strong>'+content+'</div>':'';
}
function noteLink(key,label){
 const reg=regulationRef(key), item=reg?.items[0]||data.directive_previews[key].items[0];
 const url=reg?regulationUrl(reg,item):data.directive_articles[item.id].url;
 return '<a class="eu-cite" data-eu-ref="'+e(key)+'" href="'+e(url)+'" aria-haspopup="dialog">'+e(label)+'</a>';
}
const branchNote='I prop. 2025/26:253 s. 210 och 229 beskrivs återkallelse som ett krav. Läs '+noteLink('r330','artikel 48d.2 f')+' tillsammans med inledningen till punkt 2. Kapitaltäckningsdirektivet anger att myndigheten får återkalla tillståndet på denna grund. När Finansinspektionen ska återkalla tillståndet följer av 1 a kap. 59 § tillsynslagen. Se även 8 kap. 1 a § om andra ingripanden.';
const transferNote='Enligt '+noteLink('89','artikel 27f.1')+' ska varje berört företag lämna en skriftlig förhandsanmälan. I 21 § krävs en ansökan om tillstånd. Enligt prop. 2025/26:253 s. 372 ska tillstånd ha beviljats före överföringen. Pröva vardera parten för sig.';
const transferTime='I '+noteLink('93','artikel 27f.3')+' gäller tio arbetsdagar för skriftlig bekräftelse av underrättelsen. I 24 § omfattar fristen även bekräftelse av kompletteringar. Det är ingen frist för tillståndsbeslutet.';
const planNote='I '+noteLink('337','artikel 37.3')+' skiljs förbättring av en plan från återkallelse eller begränsning av tillståndet. Den lämpliga tidsfristen i 4 § andra meningen bestäms av FI och kan avvika från bolagets förslag. Se '+orig('https://data.riksdagen.se/dokument/H803173.pdf#page=182','prop. 2020/21:173 s. 182')+'.';
// These comparisons are editorial, independent of the proposition's own links.
for(const [key,citation,id,index] of [
 ['branchControls','Artikel 48g.8','C27/48g',8],
 ['branchBooks','Artikel 48h.3','C27/48h',2],
 ['branchAlternative','Artikel 48i.1 andra stycket','C27/48i',4],
 ['branchDecision','Artikel 48j.3 tredje stycket','C27/48j',7],
 ['branchReasons','Artikel 48j.4 andra stycket','C27/48j',11],
 ['delayedExchange','Artikel 49.2 första stycket','I21/49',6],
 ['branchStandards','Artikel 48l.1 fjärde stycket','C26/48l',3],
 ['confidentialExchange','Artikel 58a.3','C26/58a',10],
 ['authorisationNotice','Artikel 8a.3a andra stycket','C26/8a',4],
 ['esapReporting','Artikel 44a.1 första stycket','I26/44a',0],
 ['temporaryGroup','Artikel 21a.6 d','C26/21a',38],
 ['participation','Artikel 108.4','C21/108',4],
 ['protectionScheme','Artikel 91.4 b i','C26/91',47],
 ['groupTiming','Artikel 111.7','C21/111',12],
 ['groupChoice','Artikel 111.3 c','C21/111',7],
 ['jointEffort','Artikel 113.1','C14/113',0],
 ['liquidityOld','Artikel 113.2 b','C14/113',5],
 ['referralOld','Artikel 113.3 första stycket','C14/113',8],
 ['capitalGuidance','Artikel 113.2 första stycket c','C20/113',7],
 ['jointReview','Artikel 113.4 andra stycket','C20/113',15],
 ['groupInsurance','Artikel 120.2','C21/120',1],
 ['groupNotification','Artikel 120.3','C21/120',2],
 ['equivalence','Artikel 127.1 andra stycket','C21/127',1],
 ['alternativeMethods','Artikel 127.3 första stycket','C14/127',4],
 ['intermediateFirm','Artikel 21b.3 andra stycket','C20/21b',5],
 ['intermediateDate','Artikel 21b.8','C20/21b',20],
 ['holdingOwners','Artikel 21a.3 c','C26/21a',20],
 ['holdingDuty','Artikel 66.1 f','C26/66',6],
 ['holdingBan','Artikel 66.2 c iv','C26/66',23],
 ['floor8','Artikel 104a.8','C26/104a',-1],
 ['floorGuidance','Artikel 104b.4a','C26/104b',6],
 ['tradingDesk','Artikel 101.3','C26/101',2]
]){
 data.directive_previews[key]={citation,editorial:true,items:[{id,scope:'Redaktionell jämförelse',extract:[data.directive_articles[id].lines.at(index)]}]};
}
function supervisionOrder(title){
 return orig('https://www.riksdagen.se/sv/dokument-och-lagar/dokument/svensk-forfattningssamling/forordning-2014993-om-sarskild-tillsyn-och_sfs-2014-993/',title);
}
const floorRule=supervisionOrder('9 § andra stycket förordningen (2014:993)');
// The comparison always uses the specified historical edition, even in the timeline.
function compareEdition(id,sfs){
 const v=lookup.get(id).versions.find(x=>x.sfs===sfs);
 return '<details class="review-more"><summary>Jämför med '+e(label(lookup.get(id)))+' · SFS '+e(sfs)+'</summary>'+framedLaw(v)+'</details>';
}
function bankPage(n){
 return orig(data.comment_reason_sections['2025/26:253/5.3'].url.split('#')[0]+'#page='+n,'prop. 2025/26:253 s. '+n);
}
const definitionNote='I 1 kap. 2 § första stycket 4 a står artikel 4.1.26 i värdepappersbolagsdirektivet. Artikel 4 gäller behöriga myndigheter. Definitionen av holdingföretag med blandad verksamhet finns i '+noteLink('9','artikel 3.1.26')+'. Se även '+orig('https://data.riksdagen.se/dokument/H803173.pdf#page=643','prop. 2020/21:173 s. 643')+'.';
const reviewLevels={
 'K5bP1/2026:1072':'clarify',
 'K5bP2/2026:1072':'deviation',
 'K5bP4/2026:1072':'clarify',
 'K5bP6/2026:1072':'clarify',
 'K5bP7/2026:1072':'question',
 'K5bP8/2026:1072':'deviation',
 'K5bP9/2026:1072':'question',
 'K5bP10/2026:1072':'question',
 'K5bP11/2026:1072':'deviation',
 'K5bP12/2026:1072':'deviation',
 'K5bP13/2026:1072':'clarify',
 'K5bP14/2026:1072':'question',
 'K6P1/2026:1072':'deviation',
 'K6P2/2026:637':'question',
 'K6P3/2026:1072':'clarify',
 'K6P4/2014:968':'deviation',
 'K6P4/2021:481':'question',
 'K6P10a/2025:186':'clarify',
 'K6P12/2024:876':'clarify',
 'K9P1/2021:481':'clarify',
 'K10P2/2026:1072':'deviation',
 'K10P2/2026:1081':'deviation',
 'K10P3/2026:1072':'deviation',
 'K11P1/2018:856':'clarify',
 'K3P6/2026:1072':'clarify',
 'K3P1/2020:1213':'deviation','K3P1/2021:481':'deviation','K3P1/2026:1072':'clarify',
 'K3P3/2021:481':'question','K3P4/2020:1213':'question','K3P4/2021:481':'question',
 'K3P8/2026:1072':'question','K3P10/2026:1072':'clarify','K3P11/2026:1072':'deviation',
 'K4P1/2021:481':'clarify','K4P3/2021:481':'clarify','K4P5/2014:968':'deviation',
 'K4P5/2018:1800':'deviation','K4P5/2020:1213':'deviation','K4P5/2021:481':'clarify',
 'K4P7/2014:968':'question','K4P9/2014:968':'question','K4P10/2014:968':'question','K4P11/2026:1072':'clarify',
 'K7P1/2014:968':'deviation','K7P1/2020:1213':'deviation','K7P2/2021:481':'question',
 'K7P3/2014:968':'deviation','K7P4/2020:1213':'clarify','K7P4/2021:481':'clarify',
 'K7P5/2020:1213':'clarify','K7P6/2020:1213':'question',
 'K1P1/2026:1081':'clarify','K1P2/2021:481':'deviation','K1P2/2022:193':'deviation','K1P2/2026:1072':'deviation',
 'K1P3a/2021:481':'deviation','K1P10/2020:1213':'deviation',
 'K1aP1/2026:1072':'deviation','K1aP2/2026:1072':'deviation','K1aP3/2026:1072':'question',
 'K1aP4/2026:1072':'clarify','K1aP5/2026:1072':'deviation','K1aP10/2026:1072':'question',
 'K1aP11/2026:1072':'deviation','K1aP14/2026:1072':'question','K1aP15/2026:1072':'question',
 'K1aP16/2026:1072':'question','K1aP19/2026:1072':'deviation','K1aP21/2026:1072':'clarify',
 'K1aP22/2026:1072':'clarify','K1aP24/2026:1072':'clarify','K1aP26/2026:1072':'deviation',
 'K1aP27/2026:1072':'deviation','K1aP33/2026:1072':'deviation','K1aP38/2026:1072':'deviation',
 'K1aP41/2026:1072':'clarify','K1aP42/2026:1072':'question','K1aP44/2026:1072':'deviation',
 'K1aP56/2026:1072':'clarify','K1aP57/2026:1072':'clarify','K1aP58/2026:1072':'question','K1aP59/2026:1072':'question',
 'K2P1/2020:1213':'clarify','K2P2/2021:481':'clarify','K2P3/2021:481':'clarify','K2P1b/2020:1213':'clarify',
 'K2P1c/2021:481':'deviation','K2P1e/2021:481':'deviation',
 'K5P1/2014:968':'clarify','K5P2/2014:968':'clarify','K5P3/2014:968':'deviation',
 'K5P4/2014:968':'question','K5P5/2014:968':'question','K5P6/2014:968':'question',
 'K8P1/2021:481':'clarify','K8P1a/2026:1072':'clarify','K8P2a/2026:1072':'question','K8P2b/2026:1072':'clarify',
 'K8P2c/2020:1213':'deviation','K8P2c/2026:1072':'deviation',
 'K8P2d/2026:1072':'clarify','K8P4/2021:481':'clarify'
};
function parallelLaw(id){
 const v=lookup.get(id).versions.find(x=>x.sfs==='2021:481');
 const src=data.legacy_comments[id].find(x=>x.sfs===v.sfs);
 return '<details class="review-more"><summary>Jämför med '+e(label(lookup.get(id)))+'</summary>'+framedLaw(v)+orig(src.url,'Prop. '+src.prop+', '+page(src))+'</details>';
}
const temporaryResponsibility='Hänvisningen i punkt 4 till 8 kap. 2 a § första stycket 2 c avsåg överföring av ägarintressen. Det tillfälliga ansvaret stod i led d redan 2020. Enligt '+orig('https://data.riksdagen.se/dokument/H80336.pdf#page=178','prop. 2020/21:36 s. 178')+' utser FI företaget. Enligt led d förelägger FI holdingföretaget att utse det. Hänvisningen rättades först den 1 juli 2026. Se '+bankPage(396)+'.';
const controlsAbroad='För undantag krävs ansökan från ett ansvarigt företag och att företaget visar att införandet strider mot lagen i etableringslandet. Då ska FI besluta om undantag från andra stycket. '+noteLink('251','Artikel 109.3')+' anger moderinstitutet inom EU och ett tredjeland. Pröva särskilt om en annan sökande eller en etablering inom EES omfattas.';
const thirdCountrySupervisor='Hänvisningen till 4 kap. 2–4 §§ missar huvudregeln i 1 § och tar med rapporten i 4 §. Den ändrades till 1–3 §§ den 26 juni 2021. Se '+orig('https://data.riksdagen.se/dokument/H803173.pdf#page=197','prop. 2020/21:173 s. 197–198')+'. Den senare lydelsen visas för jämförelse.';
const thresholdGroup='Minst två företag i den angivna kretsen inom EES krävs, varav minst ett i Sverige. Filialerna räknas med i tillgångsbeloppet, inte som ytterligare företag. Exakt 40 miljarder euro räcker. Fristen den 30 december 2023 gällde bara grupper som uppfyllde villkoren den 27 juni 2019. Se '+orig(data.transition_rules['2020:1213-3'].url,'övergångspunkt 3')+' och '+noteLink('intermediateDate','artikel 21b.8')+'.';
function branchRules(page,label){
 return orig('https://www.fi.se/contentassets/83f6ac75c1174fd3a2708adaf1fd8405/fs2610.pdf#page='+page,label);
}
const branchReports='<details class="review-more"><summary>Första rapporteringen 2027 · ordinarie kalenderår</summary>'+
 '<p>Skilj FI:s begäran enligt 6 kap. 1 § från återkommande rapportering. För en rapporteringsskyldig filial i klass 1 eller 2 är den första ordinarie referensdagen den 31 mars 2027.</p>'+
 '<ul><li>15 april. Filialens månadsrapport, mall 9.1 för klass 1 eller 9.2 för klass 2.</li>'+
 '<li>12 maj. Filialens kvartalsrapporter enligt bilaga I.</li>'+
 '<li>11 juni. Uppgifter om huvudföretaget enligt bilaga II, mallarna 1 och 2. Pröva eventuellt undantag separat.</li></ul>'+
 '<p>Kontrollera avvikande räkenskapsår, helgdagar och eventuella särskilda rapporteringskrav. Se '+orig('https://eur-lex.europa.eu/legal-content/SV/TXT/HTML/?uri=CELEX:32026R1757','artiklarna 1–4 och 7 i EU 2026/1757')+' och '+orig('https://www.fi.se/sv/publicerat/nyheter/2026/eba-publicerar-nytt-paket-for-rapportering/','FI om första referensdag')+'.</p></details>';
const commentNotes={
 'K5bP1/2026:1072':'Tillsynen enligt 5 b kap. börjar den 11 januari 2027. Den tidigare tillämpningen på ansökningar gäller 1 a kap. 56–59 §§. Se '+orig(data.transition_rules['2026:1072-2'].url,'övergångspunkterna 1–4')+'. I '+bankPage(746)+' avser hänvisningen vid '+noteLink('342','artikel 47.1')+' hela 5 b kap. För översyn och utvärdering, se '+supervisionOrder('9 § förordningen (2014:993)')+'.'+branchReports,
 'K5bP6/2026:1072':'Även kvalificerade filialer omfattas. Sverige har avstått från möjligheten i '+noteLink('r535','artikel 48f.4')+' att medge undantag, se '+bankPage(216)+'. I EU 2015/61 gäller artikel 4 likviditetstäckningskvoten och artikel 7 de likvida tillgångarna. Skilj '+orig('https://eur-lex.europa.eu/legal-content/SV/TXT/HTML/?uri=CELEX:02015R0061-20220708#id-b9954b52-09e3-4fe4-b89e-2fbc6695ef9d','utflöden i artikel 22')+' från '+orig('https://eur-lex.europa.eu/legal-content/SV/TXT/HTML/?uri=CELEX:02015R0061-20220708#id-15c6e1a0-fa4c-4a18-b8cd-82371778f09c','nettoutflöden i artikel 20')+'.',
 'K5bP7/2026:1072':noteLink('365','Artikel 48e.3')+' och '+noteLink('363','48f.3')+' anger att kontot ska finnas i auktorisationslandet. Platsen anges inte uttryckligen i 7 §. Likvida tillgångar täcker utflöden först. '+branchRules(3,'6 kap. 2 § FFFS 2026:10')+' gäller återbetalning av kapitalmedel. Vilka åtgärder enligt '+orig('https://svenskforfattningssamling.se/sites/default/files/sfs/2026-06/SFS2026-1073.pdf#page=5','8 kap. 12 § lagen om resolution')+' medför att verksamheten upphör?',
 'K5bP8/2026:1072':'I '+orig('https://data.riksdagen.se/dokument/sfs-1999-1078.html#K1P2','1 kap. 2 § bokföringslagen')+' definieras filial. Bokföringsskyldigheten följer av '+orig('https://data.riksdagen.se/dokument/sfs-1999-1078.html#K2P7','2 kap. 7 §')+'. Filialens register omfattar även tillgångar och skulder som har sitt ursprung hos filialen men bokförs någon annanstans.',
 'K5bP9/2026:1072':noteLink('372','Artikel 48g.1')+' kräver förhandsgodkännande av dem som faktiskt leder verksamheten. Vid tillstånd prövas 9 § genom 1 a kap. 58 § 2. Hur sker förhandsgodkännandet vid ett senare byte? Skilj från den löpande lämplighetstillsynen enligt 1 §.',
 'K5bP11/2026:1072':'Kommentaren talar om en filial som överskrider tröskeln. Enligt 10 § räcker det att gruppens filialer inom EES tillsammans når exakt 40 miljarder euro enligt någon av beräkningsmetoderna. '+noteLink('377','Artikel 48j.3')+' kräver samråd och en motiverad bedömning. Tremånadersfristen räknas från invändningen.',
 'K5bP13/2026:1072':'Om FI har invändningar ska FI invända inom tio arbetsdagar från mottagandet. Det gäller en annan myndighets bedömning. Skilj fristen från de tre månaderna för att nå enighet enligt '+noteLink('branchDecision','artikel 48j.3 tredje stycket')+'.',
 'K5bP14/2026:1072':'Beloppsgränserna i punkterna 2 och 3 är alternativa grunder. Ett krav på dotterföretag följer inte automatiskt. FI ska också bedöma andra åtgärders tillräcklighet och ge berörda myndigheter och EBA tillfälle att yttra sig. Vilka andra skäl krävs enligt '+noteLink('branchAlternative','artikel 48i.1 andra stycket')+' om åtgärderna inte har prövats?',
 'K6P1/2026:1072':'Punkt 3 gäller från den 11 januari 2027 när FI begär upplysningar. För återkommande rapportering hänvisar '+orig('https://www.fi.se/contentassets/5ee61b8c01c84660a03edf1dc61cd08f/fs2620.pdf#page=2','3 § FFFS 2020:27 i lydelsen enligt FFFS 2026:20')+' till en delegerad förordning. '+noteLink('branchStandards','Artikel 48l.1 i kapitaltäckningsdirektivet')+' avser tekniska standarder för genomförande. '+orig('https://eur-lex.europa.eu/legal-content/SV/TXT/HTML/?uri=CELEX:32026R1757','Genomförandeförordning (EU) 2026/1757')+' tillämpas från den 28 mars 2027. Se artiklarna 1–5 och 7.',
 'K6P2/2026:637':'”Även” i tredje stycket anger ingen tidpunkt. Kommentaren och '+noteLink('esapReporting','artikel 44a.1 i värdepappersbolagsdirektivet')+' anger samtidigt med offentliggörandet. Direktivet gäller information enligt artikel 44. Hur långt sträcker sig inlämningskravet för moderföretag som bara omfattas av första stycket?',
 'K6P3/2026:1072':'Första stycket är en skyldighet i den utsträckning EU-rätten anger. Vid en begäran om undantag enligt '+noteLink('authorisationNotice','artikel 8a.3a')+' ska FI underrätta EBA vid mottagandet. Månaden gäller EBA:s yttrande. Andra stycket ger en möjlighet under särskilda villkor. Enligt '+noteLink('confidentialExchange','artikel 58a.3')+' får andra uppgifter än aggregerade eller anonymiserade bara utbytas i myndighetens lokaler.',
 'K6P4/2021:481':'Artikel 48.7 gäller oenighet om ett tillsynskollegiums funktion. Vid dröjsmål eller en avslagen begäran om samarbete finns en särskild möjlighet att hänskjuta ärendet enligt '+noteLink('delayedExchange','artikel 49.2 i värdepappersbolagsdirektivet')+'. Varken 4 eller 5 § nämner den artikeln. Pröva även 3 § och '+orig('https://eur-lex.europa.eu/legal-content/SV/TXT/PDF/?uri=CELEX%3A02010R1093-20251110','artikel 19.1 i EBA-förordningen')+'.',
 'K6P4/2014:968':'I kommentaren till 4 § nämns också artiklarna 43.5, 50 och 51. I lagtexten finns hänvisningarna till 43.5, 50.4 och 51.2 i 5 §, som trädde i kraft först den 1 oktober 2015.',
 'K6P10a/2025:186':'Ett års fängelse ska ingå i straffskalan. Det krävs inte ett minimistraff på ett år. Enligt '+orig('https://data.riksdagen.se/dokument/HC0365.pdf#page=211','prop. 2024/25:65 s. 211–212')+' bedömer myndigheten behovet i det enskilda fallet och företaget prövar formellt om begäran uppfyller kraven. Tystnadsplikten omfattar redan begäran. Vid utlämnande enligt 11 § kräver ett meddelandeförbud enligt 12 § ett särskilt beslut.',
 'K6P12/2024:876':'Kommentaren nämner både undersökningsledare och åklagare. Vid självständigt förverkande är det åklagaren som begär uppgifterna enligt 11 § 2 och kan besluta om förbud. Pröva behov, varaktighet och upphörande särskilt. För straffansvaret, se 8 kap. 9 §.',
 'K9P1/2021:481':'Skilj mellan '+orig('https://data.riksdagen.se/dokument/sfs-2007-1135.html','årliga avgifter')+', '+orig('https://data.riksdagen.se/dokument/sfs-2001-911.html','avgift för ett visst prövningsärende')+' och kostnaden för särskild fackkunskap. Bemyndigandet i 10 kap. 3 § avser bara de två första styckena. Först den 11 januari 2027 tillkommer ärendena enligt 1 a kap. 38 och 56 §§ i '+orig('https://svenskforfattningssamling.se/sites/default/files/sfs/2026-11/SFS2026-1936.pdf#page=3','avgiftstabellen')+'.',
 'K10P2/2026:1072':'På '+bankPage(412)+' står att tidigare punkt 2 blir punkt 5. Offentliggörandet finns i punkt 4. Punkt 5 gäller upplysningar till FI. Kontrollera även '+supervisionOrder('17 och 17 a §§ förordningen (2014:993)')+'. I 17 § 13 anges enbart kreditinstitut, i lagens punkt 13 även värdepappersbolag. Föreskrifter enligt punkt 14 om hur uppgifter lämnas får meddelas av Polismyndigheten.',
 'K10P2/2026:1081':'I lagförslaget på '+bankPage(126)+' och i SFS 2026:1081 står ”en filial” i punkt 9. Vid kommentaren på '+bankPage(426)+' och i '+orig('https://svenskforfattningssamling.se/sites/default/files/sfs/2026-06/SFS2026-1093.pdf','17 § 9 i SFS 2026:1093')+' står ”en tredjelandsfilial”. Hänvisningen till 5 b kap. 8 och 9 §§ talar mot en utvidgning. Punkt 11 omfattar nu också information till FI.',
 'K10P3/2026:1072':'Kommentaren nämner underrättelse om avyttring. Den regleras i 1 a kap. 20 § och saknas i uppräkningen av handläggningsärenden. I '+supervisionOrder('9 f § förordningen (2014:993)')+' hänvisas till 1 a kap. 25 § vid fusion. Ansökningsskyldigheten finns i 27 §. Se även 36 § om helägt dotterbolag.',
 'K11P1/2018:856':'Det strukna undantaget öppnar inte för överklagande av FI:s normbeslut. Se '+orig('https://data.riksdagen.se/dokument/sfs-2007-515.html','30 § myndighetsförordningen')+'. För enskilda beslut, pröva även '+orig('https://data.riksdagen.se/dokument/sfs-2017-900.html','41–44 §§ förvaltningslagen')+'. FI får bestämma att beslutet gäller omedelbart. Domstolen kan tillfälligt stoppa verkan enligt '+orig('https://data.riksdagen.se/dokument/sfs-1971-291.html','28 § förvaltningsprocesslagen')+'.',
 'K3P6/2026:1072':'Skilj tillsynen över lämplighet från FI:s möjligheter att ingripa. I 8 kap. 2 b § anges styrelseledamot och verkställande direktör. För nyckelpersoner måste även personkretsen i 3 kap. 11 § kontrolleras innan 8 kap. 2 d § tillämpas.',
 'K3P1/2020:1213':temporaryResponsibility,
 'K3P1/2021:481':temporaryResponsibility,
 'K3P1/2026:1072':'I punkt 3 är det holdingföretaget som har fått undantag från godkännande. Dotterföretaget måste också ha ansvaret enligt 1 a kap. 3 § första stycket 3. Undantag från konsolidering kräver en separat prövning. Punkt 4 gäller tillfälligt ansvar och kan även avse ett kreditinstitut. Jämför '+noteLink('temporaryGroup','artikel 21a.6 d')+'.',
 'K3P3/2021:481':'I punkt 1 står ”ägarintresse i ett dotterföretag”. I '+noteLink('participation','artikel 108.4')+' anges som alternativ ett ägarintresse i ett sådant företag. Pröva särskilt ett innehav i tredjeland som inte ger ett dotterföretagsförhållande. Skillnaden fanns redan före ändringen i punkt 2.',
 'K3P4/2020:1213':controlsAbroad,
 'K3P4/2021:481':controlsAbroad,
 'K3P8/2026:1072':'I '+noteLink('protectionScheme','artikel 91.4 b i')+' finns även en regel om uppdrag inom samma institutionella skyddssystem. Den nämns inte uttryckligen i 8 §. Kontrollera om uppdragen omfattas av gruppregeln eller regeln om kvalificerat innehav innan de räknas som ett.',
 'K3P10/2026:1072':'Här ska det godkända holdingföretaget självt agera. För åtgärder enligt andra stycket, jämför kravet på åtgärder i god tid i '+noteLink('269','artikel 91.1b')+' och '+noteLink('270','artikel 91a.3')+'. FI:s befogenheter enligt 8 kap. 2 d § gäller den snävare personkretsen i 11 §.',
 'K4P1/2021:481':'Vid flera företag under samma holdingföretag, läs punkt 4 tillsammans med punkt 5. Enligt '+noteLink('groupChoice','artikel 111.3 c')+' blir det största värdepappersföretaget avgörande först när gruppen saknar kreditinstitut. Kontrollera dessutom sammanräkningen i andra och tredje styckena mot '+noteLink('r476','artikel 111.5')+'.',
 'K4P3/2021:481':'Utgå från vilken myndighet som annars skulle ansvara. När FI lämnar över sitt ansvar gäller 2 §. Här kan FI i stället ta över. Hörandet ska föregå överenskommelsen. '+noteLink('groupTiming','Artikel 111.7')+' kräver underrättelse utan dröjsmål.',
 'K4P5/2014:968':'I den gemensamma kommentaren står ”nå en överenskommelse”. FI ska försöka nå en överenskommelse. Vid oenighet gäller 6–7 §§. Från den 1 augusti 2017 till den 31 augusti 2019 stod hänvisningen till 2 kap. 3 § kvar trots att likviditetsregeln flyttats till 2 §. Se '+noteLink('jointEffort','artikel 113.1')+' och '+noteLink('liquidityOld','113.2 b')+' i 2014 års lydelse.',
 'K4P5/2018:1800':'Kommentaren hänvisar till avsnitt 4 om uppgifter till brottsutredande myndigheter. Följdändringen förklaras sist i '+orig('https://data.riksdagen.se/dokument/H503291.pdf#page=39','avsnitt 5 på s. 39')+'. Där står prop. 2016/17:173. '+orig('https://data.riksdagen.se/dokument/H601FiU15.html','Finansutskottet, bet. 2018/19:FiU15 s. 7')+' anger 2016/17:162.',
 'K4P5/2020:1213':'Punkt 1 motsvarar i sak första meningen i tidigare första stycket. Andra meningen har flyttats till andra stycket. Kommentaren hänför båda till andra meningen. Bara likviditetsfristen förlängdes från en till fyra månader. Kapitalfristen var redan fyra månader.',
 'K4P5/2021:481':'Inom fyra månader från rapporten ska FI försöka komma överens. Skilj särskilt kapitalbaskrav från underrättelsen enligt 2 kap. 1 c §. För den senare, jämför '+noteLink('r560','artikel 113.1 c')+' och '+noteLink('capitalGuidance','113.2 första stycket c')+'. Vid oenighet, se 6–7 §§.',
 'K4P7/2014:968':'Före den 29 december 2020 angav 5 § en månad för likviditet. I 7 § står fyra månader för hänskjutande. Dåvarande '+noteLink('referralOld','artikel 113.3')+' nämner också enmånadsfristen. Skilj hänskjutande från samråd enligt 6 §. Uppskovet i tredje stycket avser uttryckligen beslut enligt första stycket.',
 'K4P9/2014:968':'Årlig omprövning är obligatorisk. Vid en särskild skriftlig begäran står det ”får” i 9 §. Jämför ”ska uppdateras” och de angivna beslutstyperna i '+noteLink('jointReview','artikel 113.4 andra stycket i lydelsen den 29 december 2020')+'. Vilket utrymme finns att avslå en fullständigt motiverad begäran?',
 'K4P10/2014:968':'Andra stycket anger samråd. '+noteLink('groupInsurance','Artikel 120.2')+' anger samförstånd med försäkringssektorns grupptillsynsmyndighet. Tredje stycket nämner bara beslut enligt första stycket. '+noteLink('groupNotification','Artikel 120.3')+' omfattar båda besluten. Kontrollera särskilt underrättelsen till Eiopa. Jämför '+orig('https://www.riksdagen.se/sv/dokument-och-lagar/dokument/svensk-forfattningssamling/forordning-2014993-om-sarskild-tillsyn-och_sfs-2014-993/','7 § förordningen (2014:993)')+'. EU-jämförelsen avser den 29 december 2020.',
 'K4P11/2026:1072':'Som samordnande tillsynsmyndighet ska FI även övervaka ansökningsplikten i 1 a kap. 1 §. Vilket ingripande som är möjligt kräver en egen prövning. I 8 kap. 2 a § anges 2 eller 3 §. I 2 c § första stycket 1 anges även 1 §.',
 'K7P1/2014:968':thirdCountrySupervisor,
 'K7P1/2020:1213':thirdCountrySupervisor,
 'K7P2/2021:481':'Enligt kommentaren avses även utländska företag. I andra stycket anges vissa sökande inom EES. '+noteLink('equivalence','Artikel 127.1 andra stycket')+' nämner reglerade enheter och eget initiativ. Läs även första styckets kontrollskyldighet innan en begäran bedöms vara nödvändig.',
 'K7P3/2014:968':'Den gemensamma kommentaren nämner bara artikel 127.1 och 127.2. Följderna av bristande likvärdighet och alternativa tillsynsmetoder behandlas i '+noteLink('alternativeMethods','artikel 127.3')+'.',
 'K7P4/2020:1213':thresholdGroup,
 'K7P4/2021:481':thresholdGroup,
 'K7P5/2020:1213':'Kommentaren om företräde för kreditinstitut avser valet i punkt 2. Ett godkänt holdingföretag enligt punkt 1 är ett separat alternativ även i en blandad grupp. Jämför '+noteLink('466','artikel 21b.3')+'. Ett undantag från godkännande är inte ett godkännande.',
 'K7P6/2020:1213':'Skilj möjligheten att tillåta två företag enligt '+noteLink('468','artikel 21b.2')+' från valet av företagsform. När kreditinstitut ingår knyter '+noteLink('intermediateFirm','artikel 21b.3 andra stycket')+' valet av ett värdepappersföretag till investeringsverksamhet och ett obligatoriskt krav på åtskillnad. Räcker enbart resolutionsskälet i punkt 2 b för den företagsformen?',
 'K1P1/2026:1081':'Den 10 januari 2030 ska 1 § få lydelsen enligt SFS 2026:1081. Den ersätter den planerade lydelsen i SFS 2026:637. I både denna paragraf och den som gäller från den 1 juli 2026 står direktiv (EU) 2024/1619 i andra stycket. Jämför '+orig('https://data.riksdagen.se/fil/9E9B7F91-6497-497A-9A51-305BD74E78C0#page=4','bet. 2025/26:FiU41 punkt 28')+'.',
 'K1P2/2021:481':definitionNote+' I samma kommentar hänförs både gruppnivå och undergruppsnivå till punkt 10. Undergruppsnivå står i punkt 11 i denna lydelse.',
 'K1P2/2022:193':definitionNote,
 'K1P2/2026:1072':definitionNote,
 'K1P3a/2021:481':'Kommentaren på s. 262 nämner portföljförvaltning. I '+orig('https://data.riksdagen.se/dokument/sfs-2007-528.html#K2P1','2 kap. 1 § lagen om värdepappersmarknaden')+' avser punkt 3 handel för egen räkning och punkt 6 garantigivning och placering med fast åtagande. Portföljförvaltning står i punkt 4. Se även '+noteLink('19','artikel 5.1–5.3 i värdepappersbolagsdirektivet')+'. På s. 263 anges punkt 6 för systemrisk. Definitionen stod i 1 kap. 2 § första stycket 12 år 2021 och finns i punkt 13 från den 1 juli 2026.',
 'K1P10/2020:1213':'Kommentaren hänvisar till avsnitt 7.6 om gränsöverskridande fall. Tidsfristerna behandlas i '+orig('https://data.riksdagen.se/dokument/H80336.pdf#page=86','prop. 2020/21:36 avsnitt 7.5 s. 86–87')+'. För undantag gällde sex månader även vid avslag. Jämför 1 a kap. 4 § från den 1 juli 2026.',
 'K1aP3/2026:1072':'FI ska medge undantag från godkännande om villkoren i första stycket är uppfyllda. Undantag från konsolidering kräver en egen prövning och får medges om alla ytterligare villkor är uppfyllda. Punkterna 3 och 4 i andra stycket gäller finansiella respektive övriga skulder. Jämför kommentarens ”andra exponeringar” med '+noteLink('61','artikel 21a.4a c')+'. En exponering utan samband med ägandet behöver inte vara en skuld till ett annat företag.',
 'K1aP4/2026:1072':'Redan tidigare gällde en sexmånadersfrist för undantag. Det nya är att även avslag på en sådan ansökan omfattas av fyramånadersfristen. Vid ofullständig ansökan räknas den från fullständig ansökan, med en yttersta gräns på sex månader från den ursprungliga ansökan. Se '+noteLink('62','artikel 21a.10')+'.',
 'K1aP5/2026:1072':'I 5 § anges vem som fattar det gemensamma beslutet. Tvåmånadersfristen står i 6 § och räknas från mottagandet av bedömningen. Den gäller även gemensamma beslut om undantag från konsolidering. I 4 § nämns endast godkännande och undantag från godkännande. Jämför '+noteLink('63','artikel 21a.8')+' och '+noteLink('62','21a.10')+'.',
 'K1aP11/2026:1072':'Enligt tredje stycket ska myndigheterna få 30 arbetsdagar för synpunkter. Även '+bankPage(177)+' anger arbetsdagar när direktivet beskrivs. I '+noteLink('74','artikel 27b.3 andra stycket')+' står 30 dagar från den ursprungliga begäran för ett negativt yttrande. Yttrandet ska beaktas och får utgöra en rimlig grund för invändning. Tidsfristerna avser alltså delvis olika saker. Vid fusion och delning anges 30 arbetsdagar i '+noteLink('r297','artikel 27j.3')+'.',
 'K1aP15/2026:1072':'Vid samtidig ägarprövning gäller den senare slutdagen. Vid samtidig holdingprövning säger andra stycket att perioden ska löpa till dess beslut meddelats. I '+noteLink('80','artikel 27a.12')+' anges att perioden ska suspenderas. Jämför '+noteLink('81','artikel 21a.2')+'. Hur kvarvarande arbetsdagar ska räknas kan avgöra när ett tillstånd ska anses beviljat enligt 14 §.',
 'K1aP16/2026:1072':'Enbart utebliven ansökan uppfyller inte ordalydelsens krav på ett förvärv i strid med ett beslut. I '+noteLink('83','artikel 27e')+' skiljs de båda fallen åt. Vid förvärv trots invändning kräver direktivet att rösträtt inte får utövas eller att röster ogiltigförklaras. Hur stort utrymme ”får” lämnar FI behöver bedömas i det ljuset.',
 'K1aP19/2026:1072':'Kommentaren hänvisar först till 17 §. Tvåmånadersfristen står i 18 §. Enligt 19 § tredje stycket får ärendet inte hänskjutas efter fristens utgång eller efter ett gemensamt beslut. Jämför '+noteLink('87','artikel 27c.3 andra stycket')+' om uteblivet beslut inom två månader och EBA:s egen frist.',
 'K1aP22/2026:1072':'Kommentaren talar om en underrättelse. I 21 § krävs en skriftlig ansökan om tillstånd. Kontrollera också att det är ett moderholdingföretag som avses i 22 § innan den konsoliderade situationen används.',
 'K1aP26/2026:1072':'I kommentaren på s. 375 hänförs kombination till 29 § andra stycket. Det stycket gäller underrättelse till Bolagsverket. Tilläggsansökan vid kombination regleras i 27 § andra stycket. Följ uppräkningen i 26 § tredje stycket vid fusion med helägt dotterbolag.',
 'K1aP27/2026:1072':'Kommentaren nämner ett tredje stycke och anger det övertagande företaget som sökande. Paragrafen har två stycken. Vid kombination är det företagen som ska ansöka för det övertagande företaget om detta ska ha hemvist i Sverige.',
 'K1aP33/2026:1072':'På s. 380 står ”får” och i beskrivningen av punkt 5 hänvisas till 32 §. Lagtexten anger ”ska” och hänvisar till 30 § första stycket 1, 3 eller 4. Punkt 4 i 30 § är formulerad som en fråga om misstanke. Se också hur regeringen bedömer risken för penningtvätt i '+bankPage(197)+'.',
 'K1aP38/2026:1072':'På s. 382 står ”fusion” i meningen om 24 kap. aktiebolagslagen. Här behandlas inhemsk delning. Skilj underrättelsen till FI från ansökan hos Bolagsverket och från tillstånd hos FI enligt 47 § vid gränsöverskridande delning.',
 'K1aP44/2026:1072':'I kommentaren står ”får” och ”40 § första stycket”. Lagtexten anger ”ska” och hänvisar i 1 c till 40 § andra stycket 1, 4 eller 5. Läs även punkt 2, som binds till punkt 1 med ”och”, samt andra och tredje styckena.',
 'K1aP56/2026:1072':'Ikraftträdandet är den 11 januari 2027. Redan från den 1 juli 2026 ska 56–59 §§ tillämpas på ansökningar som ges in från den dagen och avser tid från den 11 januari 2027. Tillståndsplikten omfattar avtal ingångna efter den 10 juli 2026 som avser nya förpliktelser. Se '+orig('https://svenskforfattningssamling.se/sites/default/files/sfs/2026-06/SFS2026-1072.pdf#page=25','övergångsbestämmelserna 1–3')+'.',
 'K8P2b/2026:1072':'I första stycket prövas den enskildes lämplighet och i andra stycket styrelsen som helhet. Enligt kommentaren riktas beslutet enligt första stycket till företaget. Håll isär följden för uppdraget där och det tidsbegränsade förbudet i 2 c § tredje stycket.',
 'K2P2/2021:481':'Äldre förarbeten hänvisar till dåvarande 3 §. Sedan SFS 2017:705 finns likviditetskravet i 2 §. När ett särskilt krav behövs för att täcka befintliga eller möjliga likviditetsrisker ska FI besluta om det. Följderna av att ett beslutat krav inte uppfylls behandlas i 3 §.',
 'K2P3/2021:481':'Första stycket gäller överträdelse av ett beslutat särskilt kapitalbas- eller likviditetskrav. En avvikelse från en underrättelse enligt 1 c § räcker inte för detta. När kapitalbaskraven är uppfyllda men en buffert brister, pröva i stället förutsättningarna i andra stycket.',
 'K2P1b/2020:1213':'Vid ett krav på 100 för andra risker ska minst 75 vara primärkapital. Av dessa 75 ska minst 56,25 vara kärnprimärkapital. För risken för alltför låg bruttosoliditet gäller i stället 1 a §. Jämför '+noteLink('203','artikel 104a.4')+'.',
 'K2P1c/2021:481':'På s. 265 hänvisar propositionen till 2 a kap. 2 §. Möjligheten att bestämma en kapitalbasnivå för värdepappersbolag finns i <b>2 a kap. 3 §</b> och gäller inte små och icke-sammanlänkade värdepappersbolag. För kreditinstitut ska FI vid översyn och utvärdering bestämma lämpliga nivåer och underrätta institutet om skillnaden mot kraven.',
 'K2P1e/2021:481':'Propositionen hänvisar på s. 265 till 2 a kap. 1 § tredje och fjärde styckena. Motsvarande regler för värdepappersbolag finns i <b>2 a kap. 2 §</b>. För kreditinstitut får FI avstå enligt 1 e § första stycket. Om överträdelsen är så allvarlig att tillståndet i stället ska återkallas gäller inte 1 § enligt andra stycket.',
 'K5P1/2014:968':'FI ska granska metoderna löpande. Tre år är den längsta tiden mellan granskningarna. FI ska särskilt beakta förändringar i verksamheten och hur metoderna används för nya produkter. Se '+noteLink('326','artikel 101.1')+'.',
 'K8P1/2021:481':'När förutsättningarna i första stycket är uppfyllda ska FI förelägga företaget att vidta en åtgärd inom viss tid. FI har utrymme att välja åtgärd. För kreditinstitut och värdepappersbolag gäller dessutom rörelselagarnas ingripanderegler enligt andra stycket.',
 'K8P2a/2026:1072':'Vilken skyldighet har företaget åsidosatt? Före den 1 juli 2026 hänvisade 2 a § till 1 kap. 7 och 8 §§ (ansökan och godkännande). Nu anges 1 a kap. 2 och 3 §§ (godkännande och undantag). Pröva särskilt stödet för ett ingripande vid enbart utebliven ansökan. I 8 kap. 2 c § första stycket 1 nämns även 1 a kap. 1 §.',
 'K8P2c/2020:1213':'På s. 186 beskrivs ett förbud att utföra uppdrag i företaget. Tredje stycket andra meningen avser vissa uppdrag i <b>ett kreditinstitut</b>. Vid en överträdelse enligt dåvarande första stycket 2 kan förbudet avse uppdrag som styrelseledamot, vd eller ersättare för någon av dem under tre till tio år.',
 'K8P2c/2026:1072':'På s. 410 talas om godkännande enligt 1 a kap. 1 §. Den paragrafen gäller ansökan. Villkoren för godkännande finns i 2 § och för undantag i 3 §. Utgå från företagskretsen i 8 kap. 2 c § första stycket. Enligt tredje stycket kan punkt 1 leda till rösträttsförbud för medverkande ägare och punkterna 2 eller 3 till förbud mot vissa ledningsuppdrag i kreditinstitut under tre till tio år.',
 'K8P2d/2026:1072':'Punkt 1 gäller förbud för en styrelseledamot eller vd att påbörja uppdraget eller anställningen. Punkt 2 gäller att en nyckelperson inte längre får ha funktionen. Skilj FI:s beslut från företagets egen lämplighetsbedömning. Se 3 kap. 10–11 §§ och '+noteLink('492','artikel 91a.6')+' om nyckelpersoner.',
 'K10P2/2021:481':'De två sista meningarna, från ”Ikraftträdandebestämmelsen”, står under en egen rubrik på '+orig('https://data.riksdagen.se/dokument/H803173.pdf#page=288','s. 288')+'. De avser ikraftträdandet den 26 juni 2021. Kommentaren till bemyndigandena i 10 kap. 2 § slutar vid hänvisningen till 1 kap. 2 §.',
 'K5bP12/2026:1072':'På s. 406 hänförs underrättelsen till andra stycket. Den står i tredje stycket. Andra stycket gäller FI:s eget beslut när myndigheterna inte enas i tid. Jämför '+noteLink('378','artikel 48j.4')+', där det andra stycket anger när en motiverad underrättelse ska lämnas.',
 'K1aP2/2026:1072':'I parallelluppställningen på '+orig('https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=756','s. 756–757')+' anges 3 a för artiklarna '+noteLink('53','91a.1')+', '+noteLink('54','91a.2')+' och '+noteLink('55','91a.4')+'. De avser nyckelpersoner, som behandlas i 3 b. Se även 10 kap. 2 § 2 och 5 om bemyndiganden.',
 'K3P11/2026:1072':'Kommentaren talar om avsikt även för nyckelpersoner. Fristen på 30 arbetsdagar gäller enligt andra stycket endast första stycket 1 (styrelseledamot eller verkställande direktör). För nyckelpersoner i punkt 2 använder lagen ”utser”. Jämför '+noteLink('272','artikel 91.1d')+' och '+noteLink('273','artikel 91a.5')+'.',
 'K5bP2/2026:1072':'Kommentaren till punkt 3 kan läsas som att en kvalificerad filial alltid tillhör klass 2. Även en sådan filial omfattas av klass 1 om punkt 1 eller 2 är uppfylld. Vid byte av klass gäller 3 §. Jämför '+noteLink('345','artikel 48a.1')+'. I led a står ”eller” mellan bokföring och ursprung, medan kommentaren använder ”och”. I led b står ”privatpersoner”, medan lagen anger ”allmänheten”.',
 'K5bP10/2026:1072':'Vid beräkningen av gränsen på 40 miljarder euro undantar '+noteLink('373','artikel 48j.1 andra stycket')+' tillgångar som filialerna innehar i samband med centralbankers marknadstransaktioner med ECBS-centralbanker. Undantaget framgår av '+orig('https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=224','prop. 2025/26:253 s. 224')+' och kommentaren på s. 405. Det anges inte uttryckligen i 10 §. Paragrafens hänvisningar till artiklarna 48i.2 och 131.3 gäller bedömningen av systemviktighet.',
 'K5bP4/2026:1072':'På s. 402 hänvisar propositionen till kapitalbasinstrument i tillsynsförordningen. För vilka medel som får räknas in, se även '+noteLink('r351','artikel 48e.2')+' och '+orig('https://www.fi.se/contentassets/83f6ac75c1174fd3a2708adaf1fd8405/fs2610.pdf#page=3','6 kap. 1 § FFFS 2026:10')+'. Där anges bland annat kontanter och vissa statsobligationer.',
 'K1aP1/2026:1072':'För godkännande av holdingföretag, se '+noteLink('45','artikel 21a.1')+' och '+orig('https://www.regeringen.se/contentassets/cd9136b04f8d49bb99ada4c99cb1e655/eus-bankpaket-prop.-202526253.pdf#page=139','prop. 2025/26:253 avsnitt 5.5, s. 139')+'. Den hänvisning till avsnitt 5.3 som står i kommentaren avser ett annat ämne.',
 'K1aP10/2026:1072':noteLink('70','Artikel 27a.7')+' skiljer mellan företag i samma grupp enligt artikel 113.6 och företag i samma institutionella skyddssystem enligt artikel 113.7 i tillsynsförordningen. I 10 § används ett gemensamt uttryck för båda hänvisningarna. Bestämmelsen rör FI:s prövning av en ansökan.',
 'K1aP42/2026:1072':noteLink('131','Artikel 27i.8')+' räknar två arbetsdagar från avslutad bedömning. I 42 § räknas fristen för underrättelse från bedömningsperiodens utgång. Se kommentaren nedan om en bedömning som avslutas tidigare.',
 'K1aP58/2026:1072':'Enligt 58 § 5 ska hemlandsmyndigheten ha informerats om etableringen. I '+noteLink('167','artikel 48c.4 c')+' nämns uttryckligen även ansökan och de medföljande handlingarna. Punkt 3 talar om filialer i samma grupp. I '+noteLink('165','artikel 48c.4 d')+' anges samma huvudföretag och dessutom ett undantag för kundinitierade kontakter. Skilj den gränsöverskridande verksamheten från undantagen från tillståndsplikt i 57 §.',
 'K1aP14/2026:1072':'Lagtexten knyter starten till bekräftelsen av ansökan. I '+noteLink('79','artikel 27a.6')+' anges även mottagandet av samtliga handlingar. Kontrollera 9 a–9 e §§ i förordningen nedan. Vid förlängning till högst 30 arbetsdagar avser '+noteLink('compare27a11','artikel 27a.11 a')+' den förvärvade enheten. I '+orig('https://www.riksdagen.se/sv/dokument-och-lagar/dokument/svensk-forfattningssamling/forordning-2014993-om-sarskild-tillsyn-och_sfs-2014-993/','9 d § andra stycket 1 förordningen (2014:993)')+' anges förvärvarens hemvist. Pröva även den separata grunden om informationsutbyte.',
 'K1aP21/2026:1072':transferNote+' Trösklarna finns i '+noteLink('r269','artikel 27f.2 första stycket')+'. Se 22–23 §§ och '+orig('https://fi.se/contentassets/aaf7f1edb2a64aa5a8e1c3168fe95a66/fs2616.pdf#page=5','12 kap. 2 § FFFS 2014:12')+' om beräkningen.',
 'K1aP24/2026:1072':transferTime,
 'K1aP41/2026:1072':'Vid en inhemsk delning inom samma grupp gäller '+noteLink('129','artikel 27i.9')+' verkan av utebliven skriftlig invändning på yttrandet. Skilj FI:s yttrande enligt 40–42 §§ från det tillstånd som avses i 52 § vid gränsöverskridande delning.',
 'K1aP57/2026:1072':'Vid kundinitiativ, läs '+noteLink('rev21c2a','artikel 21c.2 första stycket a')+' tillsammans med '+noteLink('r305','andra stycket')+' och '+noteLink('152','punkt 3')+' om uppsökande verksamhet, marknadsföring och nära anknutna tjänster. För befintliga avtal, se '+noteLink('compare21c5','punkt 5')+' och punkt 3 i övergångsbestämmelserna till SFS 2026:1072.',
 'K1aP59/2026:1072':noteLink('181','Artikel 48d.1 b')+' nämner också huvudföretagets grupp och rimliga skäl för misstanke. Jämför andra styckets sannolikhetskrav och '+noteLink('182','direktivets krav på underrättelse utan dröjsmål')+'. För led f i uppräkningen av möjliga återkallelsegrunder, se '+noteLink('r330','artikel 48d.2 f')+' och 8 kap. 1 a §.',
 'K5aP1/2021:481':noteLink('334','Artikel 37.1')+' anger också att myndigheten ska granska om metoder och förfaranden är väl utvecklade och uppdaterade. Modellkretsen avgränsas genom artikel 22 i värdepappersbolagsförordningen.',
 'K5aP2/2021:481':noteLink('335','Artikel 37.1 tredje meningen')+' talar om risktäckning och nämner högre multiplikationsfaktorer och kapitaltillägg som exempel. I 2 § används uttrycket ”identifiera risker”. För särskilt kapitalbaskrav vid modellbrister, se även 2 a kap. 1 § första stycket 4 och '+noteLink('219','artikel 40.1 d')+'.',
 'K5aP4/2021:481':planNote,
 'K5aP5/2021:481':noteLink('340','Artikel 37.2')+' kräver både upprepade överskridanden och en indikation på otillräcklig precision. Alternativet till återkallelse förutsätter åtgärder för snabb förbättring inom en bestämd tidsram.',
 'K2P1/2020:1213':'I '+noteLink('192','artikel 104a.1 c och d')+' gäller led c värderingsjusteringar. Led d förutsätter att utvärderingen enligt artikel 101.4 visar att bristande efterlevnad av metodkraven sannolikt leder till otillräckliga kapitalbaskrav.',
 'K5P2/2014:968':'Kommentaren talar om risktäckning. Pröva om det finns väsentliga brister i att identifiera risker enligt lagtexten. Exemplen på åtgärder finns i '+noteLink('327','artikel 101.1 tredje meningen')+' i kapitaltäckningsdirektivet. För särskilt kapitalbaskrav vid brister i en tillåten metod, se även 2 kap. 1 § andra stycket 2 och tredje stycket i lydelsen enligt SFS 2020:1213 samt '+noteLink('192','artikel 104a.1, särskilt led d')+' i direktivets senare lydelse. I '+orig('https://www.fi.se/contentassets/c4504ab518594fd59be526ed37daf423/beslut-forelaggande-26-994.pdf#page=13','beslutet i ärende 26-994, s. 13')+' bedömde FI att väsentliga brister i riskidentifieringen var tillräckliga enligt 2 §. FI skiljde detta från kravet i 6 § på en klart fastställd underskattning. Beslutet visar hur FI tillämpade bestämmelsen i ett enskilt fall.',
 'K5P3/2014:968':'Prop. 2013/14:228 s. 277 hänvisar till artikel 164 i tillsynsförordningen, som gäller förlust vid fallissemang. För intern riskklassificering (IRK) finns reglerna om åtgärdsplan och oväsentlig effekt i '+noteLink('compare146','artikel 146, leden a och b')+'. Se även '+noteLink('328','artikel 101.4 första meningen')+' i kapitaltäckningsdirektivet.',
 'K5P4/2014:968':'Kommentaren sammanfattar övergången till begränsning eller återkallelse med ”Om detta inte är tillräckligt”. Pröva först om planen behöver förbättras. För ett ingrepp i tillståndet behöver FI bedöma förutsättningarna i andra meningen särskilt. I 5 kap. 4 § andra meningen används ”eller”. I '+noteLink('329','artikel 101.4 tredje meningen')+' används ”och, i tillämpliga fall”. För internmetoden för kreditrisk, jämför alternativen i 5 kap. 3 § och '+noteLink('compare146','artikel 146 a och b i tillsynsförordningen')+'. Artikel 146 reglerar institutets skyldigheter. Andra meningen i 4 § gäller när tillståndet ska återkallas eller begränsas. Skillnaden får betydelse om bara ett av de två negativa villkoren är uppfyllt.',
 'K5P5/2014:968':'Bestämmelsen avser interna marknadsriskmodeller. Både lagtexten och '+noteLink('330','artikel 101.3')+' anger att myndigheten kan vidta lämpliga åtgärder för att säkerställa en snabb förbättring som alternativ till återkallelse. Kommentaren beskriver en ordningsföljd som inte uttryckligen står i 5 §. Hänvisningen ovan visar direktivtexten den 20 mars 2014. Jämför '+noteLink('tradingDesk','artikel 101.3 i 2026 års lydelse')+' om handlarbord och översyn av tillståndsvillkor. Kontrollera tillämpliga övergångsregler för marknadsrisk.',
 'K5P6/2014:968':'I '+noteLink('331','artikel 78.4')+' används ”ska” i samband med tillsynsmyndighetens jämförelse av interna metoder. I 5 kap. 6 § används ”får”. Skilj utredningen av avvikelser från förutsättningarna för korrigerande åtgärder. Det ska stå klart att metoden leder till en underskattning av kapitalbaskraven som inte beror på skillnader i underliggande risker. Se även '+noteLink('332','artikel 78.5')+' om att bevara metodens syfte och undvika felaktiga incitament.',
 'K8P1a/2026:1072':'Från den 11 januari 2027 ska FI förelägga filialen enligt första stycket om förutsättningarna är uppfyllda. Andra stycket ger FI möjlighet att ingripa därutöver. Sanktionsavgift för filialen eller en vd förutsätter någon av grunderna i punkt 2. '+branchNote,
 'K8P4/2021:481':noteLink('493','Artikel 53.1')+' gäller holdingföretag med blandad verksamhet. För åtgärder mot värdepappersinriktade holdingföretag, se särskilt '+noteLink('494','artikel 54')+' i värdepappersbolagsdirektivet. Förseningsavgiften är högst 100 000 kr. Betalningstiden enligt 5 § och femårsfristen enligt 8 § räknas från laga kraft. För betalning kan beslutet ange en längre tid än 30 dagar.'
};
const holdingBan='På '+bankPage(256)+' anser regeringen att FI kan besluta om tillfälligt ledningsförbud vid utebliven ansökan. I 8 kap. 2 c § tredje stycket knyts förbudet till punkt 2 i den äldre lydelsen och till punkt 2 eller 3 från den 1 juli 2026. Utebliven ansökan hör till punkt 1. Stödet för just ledningsförbud behöver därför utredas. Jämför '+noteLink('holdingDuty','artikel 66.1 f')+' och '+noteLink('holdingBan','66.2 c iv')+'.';
const needSection='2020/21:36/11.2.2';
const decisionSection='2025/26:253/7.2.2';
const sectionLevels={
 '2025/26:253/8.6':'deviation','2025/26:253/8.7':'deviation',
 '2020/21:173/12.3':'clarify',
 '2020/21:36/10.2':'deviation','2020/21:36/8':'clarify','2013/14:228/10.5':'clarify',
 [needSection]:'clarify','2025/26:253/5.3':'deviation',[decisionSection]:'clarify','2025/26:253/7.4.3':'deviation',
 '2025/26:253/7.3':'deviation','2025/26:253/7.4.1':'clarify','2025/26:253/8.3':'clarify',
 '2025/26:253/8.4':'clarify','2025/26:253/8.5':'deviation','2025/26:253/8.10.3':'deviation'
};
const sectionNotes={
 '2025/26:253/8.6':'På '+bankPage(213)+' beskrivs bristande kvalificering som nödvändig för klass 1. Det är en av tre alternativa grunder i 5 b kap. 2 §. Skilj den första klassificeringen i väntan på kommissionens beslut enligt '+noteLink('349','artikel 48b.5')+' från ett senare byte av klass enligt 3 §.',
 '2020/21:173/12.3':'Utdraget inleds med värdepappersföretag. För 7 kap. 1 §, se slutet av avsnittet på '+orig('https://data.riksdagen.se/dokument/H803173.pdf#page=197','s. 197–198')+'. Regeringen förklarar där varför hänvisningen till 4 kap. 2–4 §§ ändras till 1–3 §§.',
 '2020/21:36/10.2':'Kontinuitet som skäl för en överenskommelse anges på '+orig('https://data.riksdagen.se/dokument/H80336.pdf#page=95','s. 95')+' med hänvisning till '+noteLink('r473','äldre artikel 111.5')+'. Där saknas det skälet. Det finns i '+noteLink('r477','nya artikel 111.6')+' som anges på s. 96. På s. 97 behandlas kapitalvägledning. För tidsfristen, se '+noteLink('capitalGuidance','artikel 113.2 första stycket c')+'. '+noteLink('r561','Andra stycket')+' gäller riskbedömningar av dotterföretag.',
 '2013/14:228/10.5':'Enmånadsfristen gäller den äldre likviditetsregeln. Skyldigheten att försöka nå ett gemensamt beslut utesluter inte oenighet. Sedan den 29 december 2020 anger 4 kap. 5 § fyra månader för både likviditet och kapital.',
 '2020/21:36/8':'Jämför uttrycket ”om ett andra intermediärt moderföretag måste etableras” med villkoren för ett värdepappersföretag i '+noteLink('intermediateFirm','artikel 21b.3 andra stycket')+'. Möjligheten att ha två moderföretag regleras i '+noteLink('468','punkt 2')+'.',
 '2025/26:253/5.3':'Avsnittet gäller rapportering och kvalitetsbedömning. Hänvisningen hit i kommentarerna till 1 a kap. 1–7 §§ leder därmed fel. Se avsnitt 5.5 om holdingföretag i '+bankPage(138)+'.',
 [decisionSection]:'Lagrådets fråga besvaras på '+bankPage(176)+'. Regeringen utgår från att ett positivt fiktivt beslut dokumenteras och överlämnar frågan om vem som får överklaga till rättstillämpningen. För kravet på att ta med andra myndigheters synpunkter i beslutet, se '+noteLink('r248','artikel 27c.4')+' i stället för punkt 2 som anges på s. 175.',
 '2025/26:253/7.4.3':'På '+bankPage(197)+' hänförs den gemensamma bedömningsmetoden till '+noteLink('rev27k197','artikel 27k.3')+'. Den punkten gäller förfaranden, formulär och mallar. Uppdraget om bedömningsmetoden finns i '+noteLink('r240','artikel 27b.7 b')+'.',
 '2020/21:36/11.2.2':'Ett extra krav på behov föreslogs av två remissinstanser. Regeringen avvisar det i nästa mening på '+orig('https://data.riksdagen.se/dokument/H80336.pdf#page=110','s. 110')+'. Bedöm varje grund i 2 kap. 1 § för sig och beakta även 1 e §.',
 '2025/26:253/8.7':'På s. 214 anges 10 respektive 5 miljarder euro även i beskrivningen av direktivet. De fasta minimibeloppen i '+noteLink('r349','artikel 48e.1 a')+' och '+noteLink('r350','48e.1 b')+' är 10 respektive 5 miljoner euro. I 5 b kap. 4 och 5 §§ står det miljarder.',
 '2025/26:253/7.4.1':'Hänvisningen till artiklarna 119.2 och 160 b avser '+orig('https://eur-lex.europa.eu/legal-content/SV/TXT/?uri=CELEX:02017L1132-20200101','det kodifierade bolagsrättsliga direktivet (EU) 2017/1132')+'.',
 '2025/26:253/8.4':'Hänvisningen till artikel 15 avser '+orig('https://eur-lex.europa.eu/legal-content/SV/TXT/?uri=CELEX:32014L0049','direktiv 2014/49/EU om insättningsgarantisystem')+'.',
 '2025/26:253/7.3':'I avsnittet hänförs tioprocentsgränsen till punkt 1. Den står i '+noteLink('r269','artikel 27f.2 första stycket')+' och avser tillgångar eller skulder var för sig. '+transferTime,
 '2025/26:253/8.3':'Undantagen för kundens eget initiativ, kreditinstitut och företag i samma grupp finns i artikel 21c.2 första stycket '+noteLink('rev21c2a','a')+', '+noteLink('r302','b')+' och '+noteLink('rev21c2c','c')+'.',
 '2013/14:228/9.8':'På s. 205 hänvisar propositionen till '+noteLink('r145','artikel 85.5 i direktiv 2006/48/EG')+'. Punkt 5 gäller återgång från egna skattningar av förlust vid fallissemang och konverteringsfaktorer. Återgång från internmetoden till schablonmetoden behandlas i punkt 4.',
 '2020/21:36/13.2':'I '+noteLink('r447','artikel 21a.7')+' anges att holdingföretaget ska ansöka om godkännande om villkoren för undantag inte längre är uppfyllda. Återkallelse av undantaget är regeringens beskrivning av hur situationen bör hanteras. För samordnarens samtycke, se '+noteLink('r450','artikel 21a.9')+' tillsammans med punkt 8.',
 '2025/26:253/8.5':branchNote,
 '2025/26:253/8.10.3':branchNote
};
// The 2021 changes concern the institutions covered. Keep the substantive
// note visible above collapsed older material, with its own source attribution.
function reviewNote(key,source=''){
 let text=commentNotes[key];
 if(!text)return '';
 if(key==='K4P11/2026:1072')text+=compareEdition('K8P2c','2026:1072');
 if(key==='K3P1/2026:1072')text+=compareEdition('K8P2a','2026:1072');
 if(key==='K2P1c/2021:481')text+=parallelLaw('K2aP3');
 if(key==='K2P1e/2021:481')text+=parallelLaw('K2aP2');
 if(key==='K5bP1/2026:1072')text+=compareEdition('K1aP56','2026:1072');
 if(key==='K5bP8/2026:1072')text+='<details class="review-more"><summary>Två olika granskningshandlingar</summary>'+
  '<p>Rapporten om styrning och uppdragsavtal lämnas till FI på begäran enligt '+branchRules(2,'4 kap. 1 § FFFS 2026:10')+'. I '+noteLink('branchControls','artikel 48g.8')+' finns inget uttryckligt villkor om begäran. Kontrollera även granskningens omfattning.</p>'+
  '<p>Det skriftliga yttrandet om registret och policyn ska skickas till FI med tillhörande underlag enligt '+branchRules(3,'5 kap. 3 § i samma föreskrifter')+'. Jämför '+noteLink('branchBooks','artikel 48h.3')+'.</p></details>';
 if(key==='K5bP12/2026:1072')text+='<details class="review-more"><summary>När ska andra myndigheter underrättas?</summary>'+
  '<p>I tredje stycket hänvisas till 10 § första stycket och till att åtgärder enligt 12 § första stycket uteblir. I '+noteLink('branchReasons','artikel 48j.4 andra stycket')+' anges en systemviktig filial och befogenheterna i led a eller artikel 48i. Kontrollera särskilt fallet där FI bara begär upplysningar.</p></details>';
 const compare={
  'K5bP2/2026:1072':['K5bP3','2026:1072'],
  'K5bP9/2026:1072':['K1aP58','2026:1072'],
  'K5bP11/2026:1072':['K5bP10','2026:1072'],
  'K5bP13/2026:1072':['K5bP11','2026:1072'],
  'K5bP14/2026:1072':['K5bP12','2026:1072'],
  'K6P1/2026:1072':['K1aP56','2026:1072'],
  'K6P2/2026:637':['K10P2','2026:1081'],
  'K6P4/2014:968':['K6P5','2014:968'],
  'K6P10a/2025:186':['K6P12','2024:876'],
  'K6P12/2024:876':['K6P11','2024:876'],
  'K9P1/2021:481':['K10P3','2014:968'],
  'K10P2/2026:1072':['K10P2','2025:186'],
  'K10P2/2026:1081':['K10P2','2026:1072'],
  'K10P3/2026:1072':['K1aP20','2026:1072'],
  'K11P1/2018:856':['K11P1','2014:968'],
  'K1P3a/2021:481':['K1P2','2021:481'],
  'K3P1/2020:1213':['K8P2a','2020:1213'],
  'K3P1/2021:481':['K8P2a','2020:1213'],
  'K3P1/2026:1072':['K1aP3','2026:1072'],
  'K3P6/2026:1072':['K8P2b','2026:1072'],
  'K3P10/2026:1072':['K8P2d','2026:1072'],
  'K4P3/2021:481':['K4P2','2021:481'],
  'K4P5/2014:968':['K2P2','2017:705'],
  'K4P5/2020:1213':['K4P5','2018:1800'],
  'K4P5/2021:481':['K4P7','2014:968'],
  'K4P7/2014:968':['K4P5','2018:1800'],
  'K4P11/2026:1072':['K8P2a','2026:1072'],
  'K7P1/2014:968':['K7P1','2021:481'],
  'K7P1/2020:1213':['K7P1','2021:481'],
  'K7P6/2020:1213':['K7P5','2020:1213'],
  'K1aP4/2026:1072':['K1P10','2020:1213'],
  'K1aP5/2026:1072':['K1aP6','2026:1072'],
  'K1aP19/2026:1072':['K1aP18','2026:1072'],
  'K1aP26/2026:1072':['K1aP27','2026:1072'],
  'K1aP33/2026:1072':['K1aP30','2026:1072'],
  'K1aP44/2026:1072':['K1aP40','2026:1072']
 }[key];
 let extra='';
 if(key==='K3P3/2021:481'){
  const language=(code,label)=>orig('https://eur-lex.europa.eu/legal-content/'+code+'/TXT/HTML/?uri=CELEX:02013L0036-20260111#art_108',label);
  extra=editorialNote('För företagskretsen i punkt 2, jämför artikel 108.4 den 11 januari 2026. I '+language('SV','den svenska direktivtexten')+' saknas ”institut” som eget led före ”finansiellt institut”. Båda leden finns på '+language('EN','engelska')+', '+language('DE','tyska')+' och '+language('FR','franska')+'. Svensk lag tar uttryckligen upp motsvarigheter till kreditinstitut i led a.','deviation');
 }
 if(key==='K1aP1/2026:1072'){
  extra=editorialNote('Vid utebliven ansökan hänvisar 8 kap. 2 c § första stycket 1 uttryckligen till 1 §. Sanktionsavgift kan komma i fråga. Skyldigheten att ingripa enligt 8 kap. 2 a § hänvisar däremot bara till 2 och 3 §§. Räcker enbart utebliven ansökan för de åtgärderna? '+holdingBan+compareEdition('K8P2a','2026:1072')+compareEdition('K8P2c','2026:1072'),'question');
 }
 if(key==='K1aP2/2026:1072'){
  extra=editorialNote('I den äldre punkt 4 stod ”när holdingföretaget har”. I punkt 5 står nu ”holdingföretaget har”. Är innehav av ett sådant dotterföretag ett självständigt krav eller gäller prövningen i a–c bara när företaget har ett sådant dotterföretag? Jämför '+noteLink('holdingOwners','artikel 21a.3 c')+'.'+compareEdition('K1P8','2022:193'),'question');
 }
 if(key==='K1aP44/2026:1072'){
  extra=editorialNote('Punkt 1 inleds med ”det inte … framgår” och led c innehåller ännu ett ”inte”. Det är oklart hur detta ska läsas tillsammans med frågan om penningtvätt och finansiering av terrorism i 40 § andra stycket 5. Domstolen får vid behov begära att FI kompletterar yttrandet.','question');
 }
 return editorialNote(text+source+(compare?compareEdition(...compare):''),reviewLevels[key])+extra;
}
function capitalComparison(id,sfs){
 if(sfs!=='2021:481')return '';
 if(id==='K2P1c')return editorialNote('Från den 1 juli 2026 gäller även '+floorRule+'. När institutet blir bundet av kapitalgolvet <b>får</b> FI enligt '+noteLink('floorGuidance','artikel 104b.4a')+' se över den redan meddelade vägledningen. Det är en annan fråga än den ordinarie bedömningen enligt 1 c §.','clarify');
 if(id!=='K2P1')return '';
 return '<details class="review-more"><summary>Vägledning, tillsynsmässiga betänkligheter och kapitalgolvet</summary>'+
  editorialNote('Punkt 4 kräver upprepade avvikelser från underrättelsen enligt 1 c §. Enligt '+noteLink('196','artikel 104a.1 e')+' och '+noteLink('187','artikel 104a.5')+' ska FI då särskilt förklara varför vägledning inte längre är tillräcklig. Om övriga krav är uppfyllda utlöser en avvikelse inte i sig de automatiska begränsningarna enligt '+noteLink('r509','artikel 104b.6')+'.','clarify')+
  editorialNote('I punkt 5 anges betänkligheter från tillsynssynpunkt. I '+noteLink('197','artikel 104a.1 f')+' anges att situationen ska vara institutspecifik och betänkligheterna väsentliga. Hur allvarliga omständigheterna behöver vara måste bedömas i det enskilda fallet. Se '+orig('https://data.riksdagen.se/dokument/H80336.pdf#page=110','prop. 2020/21:36 s. 110')+'.','question')+
  editorialNote('När kapitalgolvet blir bindande får det inte i sig höja det nominella kravet för andra risker än alltför låg bruttosoliditet före översynen. FI ska göra översynen utan dröjsmål, senast vid slutet av nästa översyns- och utvärderingsprocess. FI ska ta bort dubbelräkning av risker som golvet täcker fullt ut och undvika sådan dubbelräkning vid nya krav så länge golvet binder. Se '+floorRule+' från den 1 juli 2026 samt '+noteLink('r419','artikel 104a.6')+' och '+noteLink('floor8','artikel 104a.8')+'.','clarify')+'</details>';
}
function commentNote(s,v,withCopy){
 const id=commentSourceKeys.get(s);
 if(withCopy&&v.commentSfs==='2021:481'&&(id==='K2P1'||/^K5P[1-6]$/.test(id))){
  if(s.sfs!==v.commentSfs)return '';
  const sourceSfs=id==='K2P1'?'2020:1213':'2014:968';
  const src=data.legacy_comments[id].find(x=>x.sfs===sourceSfs);
  if(!src)return '';
  return reviewNote(id+'/'+src.sfs,' '+orig(src.url,'Prop. '+src.prop+', '+page(src)))+capitalComparison(id,s.sfs);
 }
 return reviewNote(id+'/'+s.sfs)+capitalComparison(id,s.sfs);
}
function commentBody(s,i,k,v,withCopy=true){
 return '<div class="source-meta">'+orig(s.url,'Prop. '+s.prop+', '+page(s))+
  ' · '+(s.sfs===v.sfs?'SFS '+e(s.sfs):'Tidigare lydelse (SFS '+e(s.sfs)+')')+
  (s.label?' · '+e(s.label):'')+
  (withCopy?' <button data-act="cite" data-id="'+k+'" data-index="'+i+'">Kopiera hänvisning</button>':'')+
  (withCopy&&v.change!=='superseded'?' <button data-act="quote" data-id="'+k+'" data-selection="kommentar-'+i+'">Citera kommentaren</button>':'')+
  '</div><div class="legal preserve">'+linkedComment(s)+'</div>'+
  commentNote(s,v,withCopy)+supplementalPropLinks(s);
}
function commentsHtml(r,v,withCopy=true){
 const items=getComments(r,v);
 let html=items.length?commentBody(items[0],0,r.id,v,withCopy):'<p class="notice">Ingen exakt författningskommentar har kopplats till den här lydelsen.</p>';
 if(items[1])html+='<details class="fragment"><summary>Ursprunglig författningskommentar till paragrafen</summary>'+commentBody(items[1],1,r.id,v,withCopy)+'</details>';
 return html;
}
const prepKind={later:'Uttalande i senare proposition',reason:'Regeringens överväganden',council:'Lagrådets yttrande',investigation:'Utredningsbetänkande',memo:'Departementspromemoria',committee:'Utskottsbetänkande'};
const prepInternal=x=>x.kind==='reason'||x.kind==='council';
const prepNotInline=(items,comment)=>{
 const shown=new Set((comment?.reasonRefs||[]).flatMap(ref=>ref[2]).map(key=>data.comment_reason_sections[key]).filter(x=>x&&!x.unverified).map(x=>x.sec));
 return items.filter(x=>x.kind!=='reason'||x.source!=='Prop. '+comment?.prop||!shown.has(x.heading?.match(/^Avsnitt (\d+(?:\.\d+)*) · /)?.[1]));
};
function prepEntries(r,v,sfs){
 const ids=data.prep_index?.[(v.commentKey||r.id)+'/'+sfs]||[];
 return ids.map(id=>data.prep_material[id]);
}
function otherMaterials(r,v){
 if(v.change==='repeal')return [];
 const groups=[...new Set([v.sfs,...getComments(r,v).map(x=>x.sfs)])];
 return groups.map(sfs=>({sfs,items:[...prepEntries(r,v,sfs).filter(x=>!prepInternal(x)),
  ...(sfs===v.sfs&&v.change!=='superseded'?(reviewedPropLinks.later[r.id+'/'+v.sfs]||[]):[])]})).filter(g=>g.items.length);
}
function prepSource(x){
 const pageInfo=x.page?'s. '+x.page+(x.end>x.page?'–'+x.end:''):'';
 return orig(x.url,x.source+(pageInfo?' · '+pageInfo:''));
}
const notesByPassage=new Map(Object.entries(sectionNotes).map(([id,note])=>[data.prep_material[id],[note,sectionLevels[id]]]));
function prepEntry(x){
 const text=sourceBody(x);
 const title=x.kind==='later'?'<span class="prop-type">Uttalande i senare proposition</span> '+e(x.heading):
  e(prepKind[x.kind]?prepKind[x.kind]+' · ':'')+regulationText(x.heading||x.source);
 const body='<div class="prep-entry-body"><p class="source-meta">'+prepSource(x)+'</p>'+
  (x.note?'<p class="notice">'+e(x.note)+'</p>':'')+
  (x.text?(x.summary?'<p class="prep-summary"><span>Sammanfattning: </span>'+e(x.text)+'</p>':
    '<blockquote class="legal">'+linkedReasonText(text,x.eu)+'</blockquote>'):'')+
  editorialNote(...(notesByPassage.get(x)||[]))+
  (x.prop==='2025/26:253'&&x.sec==='11.6.2'&&x.page===256?editorialNote(holdingBan+compareEdition('K8P2c','2020:1213'),'question'):'')+'</div>';
 return '<details class="prep-entry"><summary>'+title+'</summary>'+body+'</details>';
}
function propositionHtml(r,v){
 const comments=getComments(r,v);
 const sections=typeof data.prep_index==='object'?prepEntries(r,v,comments[0]?.sfs||v.sfs).filter(prepInternal):[];
 const main=comments[0]?commentBody(comments[0],0,r.id,v):'<p class="notice">Ingen exakt författningskommentar har kopplats till den här lydelsen.</p>';
 const extras=prepNotInline(sections,comments[0]).map(prepEntry).join('');
 const original=comments[1];
 return '<div class="prep-comment">'+main+'</div>'+extras+
  (original?'<details class="prep-entry prep-earlier"><summary>Ursprunglig proposition · Prop. '+e(original.prop)+'</summary><div class="prep-entry-body">'+
    framedLaw(exactCommentLaw(original,v))+commentBody(original,1,r.id,v)+prepNotInline(prepEntries(r,v,original.sfs).filter(prepInternal),original).map(prepEntry).join('')+'</div></details>':'');
}
function otherPrepDialog(r){
 const v=activeVersion(r);
 const groups=otherMaterials(r,v);
 popup(label(r)+' · övriga förarbeten','<div class="prep-related"><p class="notice">Källorna är ordnade efter den lydelse de berör. Ett uttalande i en senare proposition är inte ett motiv till att den äldre lydelsen antogs.</p>'+
 groups.map(group=>'<section><h3>'+e((group.sfs===v.sfs?'Vald lydelse':'Tidigare lydelse')+' · SFS '+group.sfs)+'</h3>'+
 group.items.map(prepEntry).join('')+'</section>').join('')+'</div>');
}
function fill(k){
 const r=lookup.get(k),v=activeVersion(r);
 if(v)$('#'+k+'-materials').innerHTML=propositionHtml(r,v);
}
function diffText(old,next){
 if(old===next)return '<p class="notice">Ingen skillnad i paragraftexten.</p>';
 const tokenize=t=>t.match(/\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu)||[];
 const aa=tokenize(old),bb=tokenize(next),n=aa.length,m=bb.length;
 if(n*m>2400000)return '<del>'+e(old)+'</del> <ins>'+e(next)+'</ins>';
 const cols=m+1, d=new Uint16Array((n+1)*cols);
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)
  d[i*cols+j]=aa[i]===bb[j]?1+d[(i+1)*cols+j+1]:Math.max(d[(i+1)*cols+j],d[i*cols+j+1]);
 let i=0,j=0;const out=[];
 const push=(op,t)=>{const a=out.at(-1);if(a&&a[0]===op)a[1]+=t;else out.push([op,t]);};
 while(i<n||j<m){
  if(i<n&&j<m&&aa[i]===bb[j])push('',aa[i++]);
  else if(i<n&&(j===m||d[(i+1)*cols+j]>=d[i*cols+j+1]))push('del',aa[i++]);
  else push('ins',bb[j++]);
 }
 return out.map(([op,t])=>op?'<'+op+'>'+e(t)+'</'+op+'>':e(t)).join('');
}
// CRD VI moved the holding-company provisions from 1 kap. 7–13 §§ to
// 1 a kap. 1–7 §§, with some substantive changes. Keep the old number visible.
function relatedOld(k){const n=k.match(/^K1aP([1-7])$/);return n?'K1P'+(+n[1]+6):null;}
function relatedSuccessor(k){const n=k.match(/^K1P([7-9]|1[0-3])$/);return n?'K1aP'+(+n[1]-6):null;}
function commentTimeline(r,active){
 const start=active.change==='superseded'?showVersion(r,active.from):active;
 const adjacent=(v,dir)=>{
  const row=lookup.get(v.id),idx=row.versions.indexOf(v),next=row.versions[idx+dir];
  if(dir<0){
   if(v.movedFrom)return showVersion(lookup.get(v.movedFrom),dateBefore(v.from));
   const previousId=!idx&&v.sfs==='2026:1072'&&relatedOld(v.id);
   if(previousId)return showVersion(lookup.get(previousId),v.from);
   return next?.movedTo?.from===v.from?null:next;
  }
  if(v.movedTo&&v.movedTo.from===v.until)return showVersion(lookup.get(v.movedTo.id),v.until);
  if(v.change==='repeal'&&v.sfs==='2026:1072'&&relatedSuccessor(v.id))return showVersion(lookup.get(relatedSuccessor(v.id)),v.from);
  return next?.movedFrom?null:next;
 };
 const seen=new Set([start]),rows=[start];
 for(let dir of [-1,1]){
  for(let v=adjacent(start,dir);v&&!seen.has(v);v=adjacent(v,dir)){
   seen.add(v);if(dir<0)rows.unshift(v);else rows.push(v);
  }
 }
 return rows.flatMap(v=>[v,...lookup.get(v.id).superseded.filter(x=>x.from>=v.from&&x.from<(v.until||'9999'))])
  .sort((a,b)=>a.from.localeCompare(b.from)||Number(a.change==='superseded')-Number(b.change==='superseded'));
}
function commentTimelineRows(r,active){
 const shown=new Map();
 return commentTimeline(r,active).map((v,i)=>{
  const available=getComments(lookup.get(v.id),v),fresh=[],earlier=[];
  for(const s of available){
   const key=JSON.stringify([s.prop,s.section,s.page,s.text]);
   if(shown.has(key))earlier.push(shown.get(key));
   else{shown.set(key,i);fresh.push(s);}
  }
  return {v,fresh,earlier:[...new Set(earlier)]};
 });
}
function commentReading(r){
 const rows=commentTimelineRows(r,activeVersion(r));
 const year=v=>v.from.slice(0,4);
 const rowDate=v=>formatDate(v.from)+(v.change==='repeal'?' · upphävd':v.change==='superseded'?' · trädde aldrig i kraft':v.change==='renumber'?' · omnumrerad':'');
 const displayDate=v=>v.change==='superseded'?'Avsett datum: '+rowDate(v):rowDate(v);
 const number=v=>label(lookup.get(v.id));
 const total=rows.reduce((n,x)=>n+x.fresh.length,0);
 const jump=(i,txt,title='')=>'<button type="button" class="reading-jump" data-reading-target="'+i+'"'+(title?' title="'+e(title)+'" aria-label="'+e(title)+'"':'')+'>'+e(txt)+'</button>';
 const rail='<nav class="reading-rail" aria-label="Hoppa till ändringsdatum">'+rows.map(({v,fresh},i)=>{
  const repeated=rows.some((x,j)=>i!==j&&year(x.v)===year(v));
  const short=repeated?shortDate(v.from):year(v);
  const marker=v.change==='repeal'?' · upphävd':v.change==='superseded'?' · ej i kraft':'';
  return jump(i,short+marker,displayDate(v)+' · '+number(v)+' · SFS '+v.sfs+(fresh.length?'':' · ingen ny kommentar'));
 }).join('')+'</nav>';
 popup(label(r)+' · alla författningskommentarer','<div class="reading-history">'+
  '<p class="reading-intro">'+total+(total===1?' kommentar':' kommentarer')+' · äldst först</p>'+rail+
  '<div class="reading-scroll" tabindex="0" role="region" aria-label="Kronologisk läsvy">'+rows.map(({v,fresh,earlier},i)=>{
   const designation=v.id!==r.id?' · då '+number(v):'';
   const description='<h3 tabindex="-1">'+e(displayDate(v)+designation)+'</h3>'+
    '<p class="reading-source">'+orig(v.url,'SFS '+v.sfs)+'</p>';
   const old=earlier.length?'<p class="reading-reused">Redan visad vid '+earlier.map(j=>jump(j,shortDate(rows[j].v.from))).join(' ')+'</p>':'';
   const body=fresh.map((s,j)=>'<div class="reading-quote">'+framedLaw(exactCommentLaw(s,v))+commentBody(s,j,r.id,v,false)+'</div>').join('');
   const law=v.change==='repeal'||fresh.length?'':'<details class="reading-law"><summary>Visa laglydelsen</summary>'+framedLaw(v)+'</details>';
   return '<section class="reading-entry'+(fresh.length?'':' reading-brief')+'" data-reading-entry="'+i+'">'+description+body+old+
    ((!fresh.length&&!earlier.length&&v.change!=='repeal')?'<p class="notice">Ingen separat författningskommentar i läsaren.</p>':'')+law+'</section>';
  }).join('')+'</div></div>');
 const pane=$('.reading-history'),scroller=pane.querySelector('.reading-scroll');
 pane.addEventListener('click',ev=>{
  const button=ev.target.closest('[data-reading-target]');
  if(!button)return;
  const entry=pane.querySelector('[data-reading-entry="'+button.dataset.readingTarget+'"]');
  const top=scroller.scrollTop+entry.getBoundingClientRect().top-scroller.getBoundingClientRect().top;
  scroller.scrollTo({top});
  entry.querySelector('h3').focus({preventScroll:true});
 });
}
function historyDialog(r){
 const timeline=[...r.versions].reverse().concat(r.superseded);
 for(const row of r.versions){
  const prev=row.movedFrom&&showVersion(lookup.get(row.movedFrom),dateBefore(row.from));
  if(prev&&!timeline.includes(prev))timeline.push(prev);
 }
 const current=activeVersion(r);
 const idx=Math.max(0,timeline.indexOf(current));
 const option=(v,i)=>'<option value="'+i+'">SFS '+e(v.sfs)+(v.id!==r.id?' · då '+e(label(lookup.get(v.id))):'')+' · '+e(v.change==='superseded'?'Trädde aldrig i kraft':(v.change==='repeal'?'Upphävd ':'från ')+formatDate(v.from))+'</option>';
 const opts=timeline.map(option).join('');
 popup(label(r)+' · lydelser','<div class="version-fields"><label>Visa lydelse<select id="pick-version">'+opts+'</select></label>'+
  '<label>Jämför med<select id="compare-version"><option value="">Ingen jämförelse</option>'+opts+'</select></label></div>'+
  '<div id="version-text" aria-live="polite"></div>');
 const pick=$('#pick-version'),comp=$('#compare-version');
 pick.value=String(idx);
 function draw(){
  const v=timeline[+pick.value], offset=comp.value, w=offset===''?null:timeline[+offset];
  const prev=v.movedFrom&&lookup.get(v.movedFrom), next=v.movedTo&&lookup.get(v.movedTo.id);
  const links=(prev?' · '+ '<a href="'+e(dateLink(prev.id,'',dateBefore(v.from)))+'" data-date-go>Föregående beteckning: '+e(label(prev))+'</a>':'')+
   (next?' · '+'<a href="'+e(dateLink(next.id,'',v.movedTo.from))+'" data-date-go>Ny beteckning: '+e(label(next))+'</a>':'');
  $('#version-text').innerHTML='<p class="metadata">'+e(period(v))+' · '+orig(v.url,'SFS '+v.sfs)+
   (v.change!=='superseded'?' · <a href="'+e(dateLink(v.id,'',v.from))+'" data-date-go>Visa i lagtexten</a>':'')+links+'</p>'+
   (w?'<p class="diff-legend"><del>Borttaget</del> <ins>Tillagt</ins> · SFS '+e(w.sfs)+' → SFS '+e(v.sfs)+'</p><div class="legal preserve diff">'+diffText(w.text,v.text)+'</div>':
    '<div class="legal preserve">'+e(v.change==='repeal'?'Paragrafen är upphävd.':v.text)+'</div>')+
   (v.change!=='repeal'?'<details class="history-comment"><summary>Författningskommentar till vald lydelse</summary>'+commentsHtml(r,v,false)+'</details>':'');
 }
 pick.onchange=draw; comp.onchange=draw; draw();
}
function popup(t,s){$('#dialog-body').innerHTML='<h2>'+e(t)+'</h2>'+s;if(!$('#dialog').open)$('#dialog').showModal()}
function lookupJump(q){
 const m=provisionQuery(q);
 if(m)return paragraph(m[1],m[2]);
 return lookup.get(q.trim());
}
function provisionQuery(q,d=dates.value){
 const raw=q.trim().toLowerCase()
  .replace(/^(?:tillsynslagen|(?:sfs )?2014:968)\s+/,'')
  .replace(/\s+(?:i\s+)?(?:tillsynslagen|(?:sfs )?2014:968)$/,'');
 const m=raw.match(/^(\d+\s*[a-z]?)\s*(?:kap\.?|:|\.)\s*(\d+(?:\s*[a-z](?![a-zåäö]))?)\s*§?(?:\s+(.+))?$/);
 if(!m||!m[3])return m;
 const byLine=m[3].match(/^rad\s+([1-9]\d*)$/);
 if(byLine)m[3]=byLine[1];
 else m[3]=findUnit(showVersion(paragraph(m[1],m[2]),d),m[3]);
 return m;
}
function missing(reason,r){
 const first=r?.versions[0];
 $('#results').innerHTML='<section class="panel" role="alert">'+e(reason)+' '+
  (first?'<a href="'+e(dateLink(r.id,'',first.from))+'">Första lydelsen · '+e(first.from)+'</a> · ':'')+
  orig(first?.url||data.reg,'Kontrollera originalet')+'</section>';
 $('#results').scrollIntoView();
}
function openHash({scroll=false}={}){
 let raw=location.hash.slice(1);try{raw=decodeURIComponent(raw)}catch{}let [k,t]=raw.split('~');
 if(parallelView(k))return;
 const params=new URL(location.href).searchParams;
 if(params.has('lydelse')&&!validDate(params.get('lydelse'))){
  law.hidden=true;
  return missing('Ogiltigt datum eller datum före första lydelsen. Välj ett nytt datum.');
 }
 law.hidden=false;
 if($('#results [role="alert"]'))$('#results').replaceChildren();
 document.querySelectorAll('#law .aim').forEach(p=>p.classList.remove('aim'));
 document.querySelectorAll('#law .selected-source').forEach(p=>p.remove());
 const r=lookup.get(k);
 if(!r){
  if(/^K\d+[a-z]?P/i.test(k))return missing('Okänt lagrum i tillsynslagen.');
  if(scroll&&k)document.getElementById(k)?.scrollIntoView();return
 }
 if(!showVersion(r)){
   const v=r.versions[0];
   if(params.has('lydelse')||!v)return missing(label(r)+' saknas '+dates.value+'.',r);
   if(chooseDate(v.from)){
    history.replaceState(null,'',dateLink(k,t?'~'+t:'',v.from,params.get('rad')));render();
    toastText('Bestämmelsen saknas i grundvyn. Visar första lydelsen '+v.from+'.');
   }
 }
 if(t?.startsWith('edition=')){
  if(!setEdition(r,t.slice(8)))return missing('Den begärda lydelsen finns inte i läsaren.',r);
 }else if(localVersions.has(k))setEdition(r,versionKey(showVersion(r)));
 if(t==='versions'){historyDialog(r);}
 if(t==='comments'){commentReading(r);}
 if(t==='other'&&otherMaterials(r,activeVersion(r)).length)otherPrepDialog(r);
 if(t==='tables'){const box=document.getElementById(k+'-prep')?.closest('article')?.querySelector('.impl-tables');if(box)box.open=true;}
 if(t==='transition'){const box=document.getElementById(k+'-transitions');if(box)box.open=true;}
 if(t==='global'||t==='comment'){if(localVersions.has(r.id))setEdition(r,versionKey(showVersion(r)));}
 if(t==='comment'||t==='reason'||t==='council')setCommentOpen(k,true);
 const article=document.getElementById(k);
 let target=article;
 if(params.has('rad')){
  const n=params.get('rad');
  target=/^[1-9]\d*$/.test(n)&&article.querySelector(':scope > .legal > p[data-line="'+n+'"]');
  if(!target||activeVersion(r).change==='repeal')return missing('Textraden saknas i vald lydelse.',r);
 }
 if(params.has('utdrag')){
  const v=activeVersion(r);
  if(!params.has('lydelse')||v.change==='superseded'||v.change==='repeal'||
   !(target=openSelection(r,v,params,article)))return missing('Utdraget saknas i den valda lydelsen.',r);
 }
 target.classList.add('aim');
 rememberRead(r,activeVersion(r),target.dataset.line,params.get('utdrag'));
 if(scroll)target.scrollIntoView();
}
function search(scroll=true){runSearch(scroll)}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button[data-act],a[data-act],a[data-xref]');
 if(!b)return;
 if(b.dataset.xref){
  if(ev.altKey||ev.metaKey||ev.ctrlKey)return;
  ev.preventDefault();const r=lookup.get(b.dataset.xref),origin=lookup.get(b.closest('article')?.id),hist=origin&&localVersions.get(origin.id);
  const d=hist&&hist.change!=='superseded'?hist.from:dates.value,v=showVersion(r,d);
  popup(label(r),v?'<p class="legal preserve">'+e(displayLaw(v))+'</p><a href="'+e(dateLink(r.id,'',d))+'" data-date-go>Gå till paragrafen</a>':'<p>Paragrafen visas inte i vald lydelse.</p>');
  return;
 }
 const r=lookup.get(b.dataset.id),v=r&&activeVersion(r),d=v?versionDate(r,v):dates.value,k=b.dataset.id+'@'+d;
 switch(b.dataset.act){
 case 'edition':
  if(b.tagName==='A'){if(ev.altKey||ev.metaKey||ev.ctrlKey||ev.shiftKey)return;ev.preventDefault();}
  if(setEdition(r,b.dataset.version,true)){
   const chosen=activeVersion(r);
   const suffix=chosen===showVersion(r)?'':'~edition='+versionKey(chosen);
   history.pushState(null,'',dateLink(r.id,suffix,dates.value));
   document.querySelectorAll('#law .aim').forEach(p=>p.classList.remove('aim'));
   document.getElementById(r.id).classList.add('aim');
   rememberRead(r,chosen);
  }
  break;
 case 'clear': searchValue=''; $('#query').value='';search();break;
 case 'copylaw': copy(citationText(r,v));break;
 case 'link': copy(publicReadingLink(quoteLink(r,v)));break;
 case 'parallel': pinProvision(r.id,d);break;
 case 'quote': chooseQuote(r,v,b.dataset.selection);break;
 case 'history': historyDialog(r);break;
 case 'toggle-comment': setCommentOpen(r.id,b.getAttribute('aria-expanded')!=='true');break;
 case 'other-prep': otherPrepDialog(r);break;
 case 'tables': tablesDialog();break;
 case 'all-comments': commentReading(r);break;
 case 'cite': {const s=getComments(r,v)[+b.dataset.index];if(s)copy(refText(s));break}
 case 'note':
  popup('Spara '+label(r),'<p class="notice">Anteckningen och utdraget sparas bara i den här webbläsaren.</p><label for="note">Anteckning</label><textarea id="note">'+e(saved[k]?.note)+'</textarea><button id="saven">Spara utdrag</button> '+(saved[k]?'<button id="deln">Ta bort</button>':''));
  $('#saven').onclick=()=>{if(storeQuote(r,v,0,$('#note').value)){b.textContent='Sparad';$('#dialog').close();toastText('Sparat')}};
  if($('#deln'))$('#deln').onclick=()=>{const entries={...saved};delete entries[k];if(save(entries)){b.textContent='Spara';$('#dialog').close();toastText('Borttaget')}};
 }
});
$('#dialog').addEventListener('click',ev=>{
 const a=ev.target.closest('a[data-date-go]');
 if(a&&!ev.metaKey&&!ev.ctrlKey&&!ev.altKey){
  ev.preventDefault();const url=new URL(a.href);$('#dialog').close();
  const d=url.searchParams.get('lydelse')||TODAY;if(d!==dates.value)localVersions.clear();chooseDate(d);history.pushState(null,'',url.href);render();openHash({scroll:true});return;
 }
 if(ev.target.closest('[data-go]'))$('#dialog').close();
});
function jumpToProvision(r,line){
 if(line===null)return missing('Stycket, punkten eller ledet kan inte avgränsas i vald lydelse.',r);
 const url=dateLink(r.id,'',dates.value,line);
 if(location.href!==url)history.pushState(null,'',url);
 openHash({scroll:true});
}
function handleSearch(ev,input,freeText=false){
 ev.preventDefault();
 const q=$(input).value.trim(),r=lookupJump(q);
 if(r){
  if(searchValue){searchValue='';search(false);}
  jumpToProvision(r,provisionQuery(q)?.[3]);
 }else if(provisionQuery(q)||/^K\d+[a-z]?P\d+/i.test(q)){
  searchValue='';missing('Okänt lagrum i tillsynslagen.');
 }else if(freeText){
  searchValue=q.replace(/^["”](.+)["”]$/,'$1');search();
 }else toastText('Ingen paragraf hittades. Prova 2:3 eller 2 kap. 3 §.');
}
$('#jump').addEventListener('submit',ev=>handleSearch(ev,'#jumpbox'));
$('#search').addEventListener('submit',ev=>handleSearch(ev,'#query',true));
function wireProvisionSuggestion(inputId,formId){
 const input=$('#'+inputId),form=$('#'+formId),hit=$('#'+inputId+'-hit'),title=hit.firstElementChild;
 const hide=()=>{hit.hidden=true;};
 const refresh=()=>{
  const r=lookupJump(input.value);
  if(!r){hide();return;}
  const line=provisionQuery(input.value)?.[3];
  if(line===null){hide();return}
  title.textContent=label(r)+(line?' · rad '+line:'');
  hit.hidden=false;
 };
 input.addEventListener('input',refresh);
 input.addEventListener('focus',refresh);
 form.addEventListener('focusout',ev=>{if(!form.contains(ev.relatedTarget))hide();});
 form.addEventListener('submit',hide);
 form.addEventListener('keydown',ev=>{
  if(ev.key!=='Escape'||hit.hidden)return;
  ev.preventDefault();
  if(ev.target===hit)input.focus();
  hide();
 });
}
wireProvisionSuggestion('jumpbox','jump');
wireProvisionSuggestion('query','search');
// Keep submitted results in place while the query is edited. Only submit or Rensa changes them.
const euPanel=$('#eu-peek');
let euTrigger=null,euPinned=false,euTimer,euRestoring=false,euTouch=false;
document.addEventListener('pointerdown',ev=>{euTouch=ev.pointerType==='touch'},true);
document.addEventListener('keydown',()=>{euTouch=false},true);
function closeEU(restore=false){
 clearTimeout(euTimer);
 const prev=euTrigger;euTrigger=null;euPinned=false;
 if(euPanel.matches(':popover-open'))euPanel.hidePopover();
 if(restore&&prev?.isConnected){euRestoring=true;prev.focus({preventScroll:true});euRestoring=false;}
}
function placeEU(){
 if(!euTrigger?.isConnected){closeEU();return;}
 const r=euTrigger.getBoundingClientRect(),width=euPanel.offsetWidth,height=euPanel.offsetHeight;
 if(r.bottom<0||r.top>innerHeight){closeEU();return;}
 const maxLeft=document.documentElement.clientWidth-width-8;
 let x=Math.max(8,Math.min(maxLeft,r.left));
 const y=r.bottom+8+height<=innerHeight-8?r.bottom+8:Math.max(8,r.top-height-8);
 // Lämna artikelnumret klickbart när rutan inte ryms över eller under det.
 if(y<r.bottom&&y+height>r.top){
  if(r.right+8<=maxLeft)x=r.right+8;
  else if(r.left>=width+16)x=r.left-width-8;
 }
 euPanel.style.left=x+'px';euPanel.style.top=y+'px';
}
// Match the existing extract against this exact historical article. Prefer the
// complete run so repeated list labels in other points aren't marked.
function markedEUArticle(lines,extract){
 const body=lines.join(' ');
 const unique=t=>{
  const start=t?body.indexOf(t):-1;
  return start>=0&&start===body.lastIndexOf(t)?[start,start+t.length]:null;
 };
 const run=unique(extract.join(' '));
 const spans=run?[run]:extract.map(unique);
 let offset=0;
 const verified=spans.every(Boolean)&&spans.every((r,i)=>!i||r[0]>=spans[i-1][1]);
 const html=lines.map(line=>{
  let at=0, content='';
  for(const [start,end] of verified?spans:[]){
   const lo=Math.max(0,start-offset),hi=Math.min(line.length,end-offset);
   if(hi<=lo)continue;
   content+=e(line.slice(at,lo))+'<mark class="eu-highlight">'+e(line.slice(lo,hi))+'</mark>';
   at=hi;
  }
  offset+=line.length+1;
  return '<p>'+content+e(line.slice(at))+'</p>';
 }).join('');
 const note=verified?'':'<p class="eu-note">Utdraget kunde inte markeras entydigt i hela artikeln.</p>';
 return note+'<div class="eu-law">'+html+'</div>';
}
function euArticle(ref,i){
 const item=ref.items[i],a=data.directive_articles[item.id];
 const num=item.id.split('/')[1],caption=num==='annex1'?'Bilaga I':num==='recital20'?'Skäl 20':'Artikel '+num;
 const paragraphs=ls=>ls.map(t=>'<p>'+e(t)+'</p>').join('');
 const early=item.earlier&&data.directive_articles[item.earlier];
 const primary=item.extract?markedEUArticle(a.lines,item.extract):'<div class="eu-law">'+paragraphs(a.lines)+'</div>';
 return '<p class="eu-meta">'+e(a.name+' '+a.number+' · '+a.when)+'</p>'+
   '<h4>'+e(caption+(a.title&&a.title!==caption?' · '+a.title:''))+'</h4>'+
   (a.note?'<p class="eu-note">'+e(a.note)+'</p>':'')+
   '<p class="eu-scope">'+e(item.scope)+'</p><div class="eu-primary">'+primary+'</div>'+
   (early?'<details><summary>Visa lydelsen vid propositionens datum ('+e(early.when)+')</summary>'+
     '<div class="eu-law">'+paragraphs(early.lines)+'</div><p>'+orig(early.url,'EUR-Lex · äldre lydelse')+'</p></details>':'')+
   '<p>'+orig(a.url,'Öppna lydelsen i EUR-Lex')+'</p>';
}
function showEU(anchor,pin=false){
 clearTimeout(euTimer);
 if(euTrigger===anchor&&euPanel.matches(':popover-open')){
  if(pin)(euPinned?closeEU():euPinned=true);
  return;
 }
 const ref=data.directive_previews[anchor.dataset.euRef];
 const row=tablePreviews.get(anchor.dataset.euRef);
 const regulation=regulationRef(anchor.dataset.euRef);
 let preview=regulation?regulationPreview(regulation):row?tablePreview(row):null;
 if(anchor.dataset.lawCite){
  const [kind,...bits]=JSON.parse(anchor.dataset.lawCite);
  preview=kind==='eu'?lawEUPreview(bits):kind==='akt'?actPreview(bits):kind==='definition'?termPreview(bits):swLawPreview(bits);
 }
 if(!ref&&!preview)return;
 const host=anchor.closest('dialog[open]')||document.body;
 if(euPanel.parentElement!==host){if(euPanel.matches(':popover-open'))euPanel.hidePopover();host.append(euPanel);}
 euTrigger=anchor;euPinned=pin;
 if(preview){
  euPanel.innerHTML='<header class="eu-head"><div><h3 id="eu-peek-title">'+e(preview.citation)+'</h3>'+
   '<div class="eu-meta">'+e(preview.meta)+'</div></div><button type="button" class="eu-close" aria-label="Stäng förhandsvisning">×</button></header>'+
   '<div class="eu-scroll">'+preview.notes+(preview.options.length>1?'<label>Välj bestämmelse<select class="eu-pick">'+preview.options.map((x,i)=>'<option value="'+i+'">'+e(x.label)+'</option>').join('')+'</select></label>':'')+
   '<div class="eu-entry">'+preview.options[0].html+'</div></div>';
 }else euPanel.innerHTML='<header class="eu-head"><div><h3 id="eu-peek-title">'+e(ref.citation)+'</h3>'+
 '<div class="eu-meta">'+(ref.editorial?'Redaktionell jämförelse':'Prop. '+e(ref.prop))+(ref.date?' · '+e(formatDate(ref.date)):'')+'</div></div>'+
 '<button type="button" class="eu-close" aria-label="Stäng direktivtext">×</button></header>'+
 '<div class="eu-scroll">'+(ref.unverified?'<p>'+e(ref.warning||'Hänvisningen kunde inte verifieras i den historiska lydelsen. Ingen annan lydelse visas i stället.')+'</p><p>'+orig(ref.url,'Kontrollera originalet hos EUR-Lex')+'</p>':
 (ref.items.length>1?'<label>Välj artikel<select class="eu-pick">'+ref.items.map((x,i)=>'<option value="'+i+'">Artikel '+e(x.id.split('/')[1])+'</option>').join('')+'</select></label>':'')+
 (ref.correction?'<p class="eu-note">'+e(ref.correction.text)+' '+orig(ref.correction.url,ref.correction.label||'Prop. 2025/26:253, bilaga 7 s. 748')+'</p>':'')+
 '<div class="eu-entry">'+euArticle(ref,0)+'</div>')+'</div>';
 if(!euPanel.matches(':popover-open'))euPanel.showPopover();
 euPanel.querySelector('.eu-close').onclick=()=>closeEU(document.activeElement===euPanel.querySelector('.eu-close'));
 const pick=euPanel.querySelector('.eu-pick');
 if(pick)pick.onchange=()=>{
  euPanel.querySelector('.eu-entry').innerHTML=(preview?preview.options[Number(pick.value)].html:euArticle(ref,Number(pick.value)));
  if(regulation)euPanel.querySelector('.eu-head .eu-meta').textContent=regulationMeta(regulation,regulation.items[Number(pick.value)]);
  revealEUPassage();
 };
 revealEUPassage();
}
// Position the selected wording within the preview, never in the outer page.
function revealEUPassage(){
 pinPreview();
 const scroll=euPanel.querySelector('.eu-scroll');
 scroll.scrollTop=0;
 placeEU();
 if(!euPanel.matches(':popover-open'))return;
 if(prepReg?.refs[euTrigger?.dataset.euRef]?.note)return;
 const mark=scroll.querySelector('.eu-primary .eu-highlight');
 const pos=mark?.getClientRects()[0];
 if(!pos)return;
 const bounds=scroll.getBoundingClientRect();
 if(pos.top<bounds.top+8||pos.top>bounds.bottom-64)
  scroll.scrollTop=pos.top-bounds.top-18;
}
function delayEU(){clearTimeout(euTimer);if(!euPinned)euTimer=setTimeout(()=>{if(!euPanel.matches(':hover')&&!euPanel.contains(document.activeElement))closeEU();},240);}
document.addEventListener('pointerover',ev=>{const a=ev.target.closest('[data-eu-ref],[data-law-cite]');if(a&&ev.pointerType!=='touch'&&!euPinned)showEU(a);});
document.addEventListener('pointerout',ev=>{const a=ev.target.closest('[data-eu-ref],[data-law-cite]');if(a===euTrigger&&!a?.contains(ev.relatedTarget))delayEU();});
euPanel.addEventListener('pointerenter',()=>clearTimeout(euTimer));
euPanel.addEventListener('pointerleave',delayEU);
document.addEventListener('focusin',ev=>{const a=ev.target.closest('[data-eu-ref],[data-law-cite]');if(a&&a!==euTrigger&&!euRestoring&&!euTouch)showEU(a);else if(!a&&!euPanel.contains(ev.target))delayEU();});
document.addEventListener('click',ev=>{
 const go=ev.target.closest('[data-law-go]');
 if(go&&!ev.metaKey&&!ev.ctrlKey&&!ev.shiftKey&&!ev.altKey){
  ev.preventDefault();const url=new URL(go.href);
  const article=euTrigger?.closest('#law article');
  if(article){
   const index=[...article.querySelectorAll('[data-law-cite]')].indexOf(euTrigger);
   const backLink={id:article.id,index,top:euTrigger.getBoundingClientRect().top};
   history.replaceState({...history.state,backLink},'',location.href);
   history.scrollRestoration='manual';
  }
  closeEU();if($('#dialog').open)$('#dialog').close();
  const d=url.searchParams.get('lydelse')||TODAY;
  if(d!==dates.value)localVersions.clear();
  chooseDate(d);history.pushState(null,'',url.href);
  if(article)history.scrollRestoration='auto';
  render();openHash({scroll:true});return;
 }
 const a=ev.target.closest('[data-eu-ref],[data-law-cite]');
 if(a&&!ev.metaKey&&!ev.ctrlKey&&!ev.shiftKey&&!ev.altKey){ev.preventDefault();showEU(a,true);if(ev.detail===0&&euTrigger===a)euPanel.querySelector('.eu-close').focus({preventScroll:true});}
 else if(!euPanel.contains(ev.target)&&euTrigger)closeEU();
});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&euTrigger){ev.preventDefault();ev.stopPropagation();closeEU(euPanel.contains(document.activeElement));}},true);
window.addEventListener('resize',()=>{if(euTrigger)placeEU();});
window.addEventListener('scroll',()=>{if(euTrigger)placeEU();},{capture:true,passive:true});
$('#dialog').addEventListener('close',()=>{if(euTrigger&&!euTrigger.getClientRects().length)closeEU();});
if($('#tables'))$('#tables').onclick=tablesDialog;
$('#pins').onclick=savedDialog;
$('#settings').onclick=()=>{
 popup('Inställningar',(THEME_LOCK?'':'<div class="theme-setting"><label for="reader-theme">Tema</label><select id="reader-theme"><option value="light">Original (ljust)</option><option value="dark">Mörkt</option><option value="christmas">Jul</option></select></div>')+'<p><button id="toggleSide">Växla läge sida vid sida</button></p><p><a href="offline.html" download="tillsynslagen-offline.html">Hämta hela läsaren som offlinefil</a></p>');
 const picker=$('#reader-theme');
 if(picker){
  picker.value=theme;
  picker.onchange=()=>{theme=picker.value;document.documentElement.dataset.theme=theme;save()};
 }
 $('#toggleSide').onclick=()=>{side=!side;document.documentElement.dataset.side=String(side);save();toastText(side?'Sida vid sida på breda skärmar':'Kommentarer under lagtexten')};
};
const knownDates=Object.keys(data.dated_changes);
dates.innerHTML='<option value="'+TODAY+'">'+e(formatDate(TODAY))+' (grundvy)</option>'+
 knownDates.filter(d=>d!==TODAY).reverse().map(d=>'<option value="'+d+'">'+e(formatDate(d)+' · '+data.dated_changes[d].join(', ')+(d>TODAY?' (kommande)':''))+'</option>').join('');
const any=$('#any-date');any.min=knownDates[0];
function selectDate(d){
 if(!chooseDate(d))return missing('Datumet saknas i underlaget.');
 localVersions.clear();
 const [k,suffix]=location.hash.slice(1).split('~');const r=lookup.get(k);
 const u=new URL(dateLink(k,suffix&&r&&!suffix.startsWith('edition=')?'~'+suffix:'',d));
 history.pushState(null,'',u);render();openHash({scroll:true});
}
dates.onchange=()=>selectDate(dates.value);
any.onchange=()=>selectDate(any.value);
// Vid bakåtgång kan både popstate och hashchange avfyras. Ge båda
// samma mål så att stycket inte ersätts av paragrafens början.
function restoreReading(){
 const d=new URL(location.href).searchParams.get('lydelse')||TODAY;
 if(d!==dates.value){localVersions.clear();chooseDate(d);render();}
 const back=history.state?.backLink;
 openHash({scroll:!back});
 if(!back)return;
 const link=document.getElementById(back.id)?.querySelectorAll('[data-law-cite]')[back.index];
 if(!link){openHash({scroll:true});return;}
 const top=back.top>=0&&back.top<innerHeight-30?back.top:innerHeight/2;
 window.scrollBy(0,link.getBoundingClientRect().top-top);
}
window.addEventListener('hashchange',restoreReading);
window.addEventListener('popstate',restoreReading);
chooseDate(new URL(location.href).searchParams.get('lydelse')||TODAY)||chooseDate(TODAY);
$('#transition').textContent=data.transition;
$('#registry').innerHTML='<p>'+orig(data.law,'Lagtext hos Riksdagen')+' · '+orig(data.reg,'Officiellt ändringsregister')+'</p><ul>'+Object.entries(data.register).map(([s,x])=>'<li><b>SFS '+e(s)+'</b>'+(x.date?' · '+e(x.date):'')+(x.prop&&data.props[x.prop]?' · '+orig(data.props[x.prop].url,'prop. '+x.prop):'')+(x.url?' · '+orig(x.url,'SFS-original'):'')+(x.scope?'<br><span class="notice">'+e(x.scope)+'</span>':'')+'</li>').join('')+'</ul>';
if(matchMedia('(max-width:780px)').matches)$('#toc').open=false;
render();countPins();
for(const nav of ['#pins','#settings','#tables'])$(nav).disabled=false;

$('#law-overview').innerHTML=data.lawOverview.map(x=>
 '<h3>'+e(x.title)+'</h3><div class="catalog-meta">'+e(x.source+' · '+x.date)+'</div>'+
 '<p><strong>Sammanfattning.</strong> '+e(x.text)+'</p><p>'+e(x.conclusion)+'</p>'+
 orig(x.url,'Läs yttrandet · '+x.section+', s. '+x.page+'–'+x.end)).join('');
// Catalogue links also work from a copied address and never change the selected wording.
function revealCatalogHash(){
 const key=location.hash.slice(1);
 if(!/^sfs-\d{4}-\d+$/.test(key)&&key!=='forarbetsforteckning'&&key!=='allmanna-synpunkter'&&!/^forarbete-[ABC]\d{2}$/.test(key))return;
 const target=document.getElementById(key);
 if(!target)return;
 $('#catalog-disclosure').open=true;
 for(let p=target;p&&p.id!=='forarbetsforteckning';p=p.parentElement){
  if(p.tagName==='DETAILS')p.open=true;
 }
 target.scrollIntoView({block:'start'});
}
initReading();
openHash({scroll:true});
window.addEventListener('hashchange',revealCatalogHash);
revealCatalogHash();

// Offlinefilen har inbäddade kopior. På webben används filer i sfs/.
const embeddedPrints=null;
const printUrls=new Map();
function printUrl(file){
 if(!embeddedPrints)return 'sfs/'+file;
 if(!printUrls.has(file)){
  const type=file.endsWith('.html')?'text/html;charset=utf-8':'application/pdf';
  const bytes=Uint8Array.from(atob(embeddedPrints[file]),c=>c.charCodeAt(0));
  printUrls.set(file,URL.createObjectURL(new Blob([bytes],{type})));
 }
 return printUrls.get(file);
}
function addPrintCopies(node){
 if(node.nodeType!==1)return;
 for(const a of node.matches('a')?[node]:node.querySelectorAll('a[href*="rkrattsdb.gov.se/SFSdoc/"]')){
  const m=a.href.match(/^https:\/\/rkrattsdb\.gov\.se\/SFSdoc\/\d{2}\/(140968|140969|150189|150557|170705|171018|171151)\.PDF(#page=\d+)?$/i);
  if(!m||a.nextElementSibling?.classList.contains('print-copy'))continue;
  const text=m[1]==='140969',b=document.createElement('a');
  b.href=printUrl(m[1]+(text?'.html':'.pdf'))+(text&&m[2]?'#p10':m[2]||'');
  b.target='_blank';b.rel='noopener';b.className='print-copy';
  b.textContent=text?'Textkopia':'PDF-kopia';b.style.marginInlineStart='.5em';
  a.after(b);
 }
}
addPrintCopies(document.body);
new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(addPrintCopies))).observe(document.body,{subtree:true,childList:true});
