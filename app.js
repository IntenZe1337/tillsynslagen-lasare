'use strict';
const data=window.TILLSYN, law=document.querySelector('#law'), dates=document.querySelector('#date'), lookup=new Map(data.lawrecords.map(x=>[x.id,x]));
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), e=esc;
const commentLabel='Författningskommentar';
const localVersions=new Map();
const STORE='tillsyn-968-v1', TODAY='2026-12-04';
let saved={}, theme='light', side=false, toast, searchValue='';
try{const q=JSON.parse(localStorage.getItem(STORE)||'{}'); saved=q.saved||{};theme=['light','dark','christmas'].includes(q.theme)?q.theme:'light';side=!!q.side;}catch{}
document.documentElement.dataset.theme=theme;document.documentElement.dataset.side=String(side);
const save=()=>{try{localStorage.setItem(STORE,JSON.stringify({saved,theme,side}));}catch{} $('#pin-count').textContent=Object.keys(saved).length||''};
const page=s=>s.page?'s. '+s.page+(s.end>s.page?'–'+s.end:''):'';
const label=x=>x.c.replace(/([a-z])/,' $1')+' kap. '+x.n.replace(/(\d)([a-z])/,'$1 $2')+' §';
const id=(c,p)=>'K'+c.replace(/\s/g,'')+'P'+p.replace(/\s/g,'');
const paragraph=(c,p)=>lookup.get(id(c,p));
const formatDate=d=>new Intl.DateTimeFormat('sv-SE',{dateStyle:'long',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
const dateBefore=d=>new Date(Date.parse(d)-86400000).toISOString().slice(0,10);
function showVersion(r,date=dates.value){
 return r?.versions.find(v=>v.from<=date&&(!v.until||date<v.until));
}
const period=v=>v.change==='superseded'?'Trädde aldrig i kraft':v.change==='repeal'?'Upphävd från '+formatDate(v.from):formatDate(v.from)+(v.until?'–'+formatDate(dateBefore(v.until)):' och framåt');
const chapterTitle=(c,date)=>[...(data.chapters_by_date[c]||[])].reverse().find(x=>x.from<=date)?.title||data.chapters[c];
function dateLink(k,suffix='',date=dates.value){let u=new URL(location.href);u.searchParams.delete('lydelse');if(date!==TODAY)u.searchParams.set('lydelse',date);u.hash=k+suffix;return u.href}
const displayLaw=v=>v.change==='repeal'?'Har upphävts genom SFS '+v.sfs+'.':v.text;
const statusText=v=>v.change==='superseded'?'Trädde aldrig i kraft':v.change==='repeal'?'Upphävd från '+formatDate(v.from):'Gäller från '+formatDate(v.from);
function chooseDate(d){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||d<Object.keys(data.dated_changes)[0])return false;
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
function framedLaw(v){
 if(!v)return '<p class="notice">Ingen exakt laglydelse kunde knytas till den här kommentaren.</p>';
 const provision=label(lookup.get(v.id));
 const date=v.change==='superseded'?'Antagen lydelse som aldrig trädde i kraft':period(v);
 return '<section class="law-frame" aria-label="Laglydelse · '+e(provision)+'">'+
  '<div class="law-frame-meta"><strong>Laglydelse</strong><span>'+e(provision)+' · '+orig(v.url,'SFS '+v.sfs)+'</span><span>'+e(date)+'</span></div>'+
  '<div class="legal preserve">'+e(v.text)+'</div></section>';
}
function readText(t,historicalDate=''){
 return e(t).replace(/(\d+\s*[ab]?)\s+kap\.\s*(\d+\s*[a-z]?)\s+§(?!§)/g,(m,c,p,offset,body)=>{
  const tail=body.slice(offset+m.length);
  if(/^\s*(?:(?:första|andra|tredje|fjärde|femte) stycket\s*)?(?:[0-9]+[ a-z–-]*(?:och\s+)?\s*)?(?:lagen|förordningen|kapitaltäckningslagen|aktiebolagslagen|offentlighets- och sekretesslagen|rättegångsbalken)\b/i.test(tail))return m;
  const a=paragraph(c,p);return a?'<a class="xref" href="'+e(historicalDate?dateLink(a.id,'',historicalDate):'#'+a.id)+'" data-xref="'+a.id+'">'+m+'</a>':m;
 });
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
   '<blockquote>'+e(tr.text)+'</blockquote>'+
   '<p class="transition-links">'+orig(tr.url,tr.source)+(tr.prop?' · '+orig(tr.prop.url,tr.prop.label):'')+
   (href?' · <a href="'+e(href)+'"'+attrs+'>'+e(labelLink)+'</a>':'')+'</p></section>';
 }).join('')+'</div></details>';
}
function articleHtml(r,open=false,transitionOpen=false){
 const v=activeVersion(r),repealed=v.change==='repeal',comments=getComments(r,v),d=versionDate(r,v);
 const historical=v!==showVersion(r),hasHistory=versionsFor(r).length>1||r.versions.some(x=>x.movedFrom||x.movedTo);
 const btn=(act,txt)=>'<button data-act="'+act+'" data-id="'+r.id+'">'+txt+'</button>';
 const allComments=(hasHistory||relatedOld(r.id))?'<button class="all-comments" data-act="all-comments" data-id="'+r.id+'" title="Läs alla författningskommentarer">Alla författningskommentarer</button>':'';
 const additional=otherMaterials(r,v), committee=additional.some(group=>group.sfs===v.sfs&&group.items.some(x=>x.kind==='committee'));
 const otherButton=additional.length?'<button type="button" class="other-prep" data-act="other-prep" data-id="'+r.id+'" aria-haspopup="dialog">Övriga förarbeten</button>':'';
 return '<article id="'+r.id+'"'+(repealed?' class="repealed"':'')+'><div class="art-head"><div><h3>'+e(label(r))+(repealed?'<span class="chip">Upphävd</span>':'')+'</h3>'+
 (v.h?'<div class="sub">'+e(v.h)+'</div>':'')+'</div><div class="art-actions">'+(hasHistory?btn('history','Jämför'):'')+btn('copylaw','Kopiera')+
 (v.change==='superseded'?'':btn('note',saved[r.id+'@'+d]?'Sparad':'Spara'))+'</div></div>'+
 versionRail(r,v)+
 '<p class="metadata edition-source" aria-live="polite">'+orig(v.url,'SFS '+v.sfs)+' · '+e(historical?period(v):statusText(v))+' · '+btn('link','Kopiera länk')+'</p>'+transitionHtml(r,transitionOpen)+
 '<div class="legal">'+displayLaw(v).split('\n').map(l=>'<p>'+readText(l,historical&&v.change!=='superseded'?d:'')+'</p>').join('')+'</div>'+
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
function linkedComment(s){
 const eu=(s.eu||[]).flatMap(([lo,hi,k])=>{
  const ref=data.directive_previews[k],first=ref.items?.[0],source=first?data.directive_articles[first.id].url:ref.url;
  return source?[[lo,hi,'<a class="eu-cite" data-eu-ref="'+k+'" href="'+e(source)+'" aria-haspopup="dialog">'+e(s.text.slice(lo,hi))+'</a>']]:[];
 });
 const reasons=[...(s.reasonRefs||[]),...(s.sourceRefs||[])].map(([lo,hi,keys])=>{
  const panel='comment-reason-'+ ++reasonPanelSerial;
  const tag='<button type="button" class="reason-cite" aria-expanded="false" aria-controls="'+panel+'" data-reason-panel="'+panel+'">'+e(s.text.slice(lo,hi))+'</button>';
  return [lo,hi,tag,panel,keys];
 });
 const refs=[...eu,...reasons].sort((a,b)=>a[0]-b[0]);
 const render=(lo,hi,rs)=>{
  let markup='',pos=lo;
  for(const [a,b,tag] of rs){if(a<pos||b>hi)continue;markup+=e(s.text.slice(pos,a))+tag;pos=b;}
  return markup+e(s.text.slice(pos,hi));
 };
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
 if(x.unverified)return '<section class="reason-section"><p class="reason-label">'+e(citation)+'</p><p class="notice">Avsnittsnumret står i författningskommentaren men kunde inte beläggas i den publicerade propositionen.</p>'+orig(commentUrl,'Öppna författningskommentaren i original')+'</section>';
 const title='Avsnitt '+x.sec+' · '+x.title;
 const pages='s. '+x.page+(x.end>x.page?'–'+x.end:'');
 const chunks=(x.excerpt||'').split(/\n{2,}/).filter(Boolean).map(p=>'<p>'+e(p)+'</p>').join('');
 const excerpt=chunks?'<p class="notice">'+e(x.excerptKind+(x.excerptPage&&x.excerptPage!==x.page?' · från s. '+x.excerptPage:''))+'</p><blockquote>'+chunks+(x.excerptTruncated?'<p class="notice">[Utdraget fortsätter i propositionen.]</p>':'')+'</blockquote>':'';
 const guide=x.children?.length&&!excerpt?'<p class="notice">Det här är ett huvudavsnitt med flera underavsnitt. Öppna propositionen för att läsa dem i sitt sammanhang.</p>':'';
 return '<section class="reason-section"><p class="reason-label">'+e(title)+'</p><div class="reason-source">'+orig(x.url,'Öppna Prop. '+x.prop+', '+pages)+'</div>'+excerpt+guide+'</section>';
}
const sourcePreviewLabels={comment:'Författningskommentar',council:'Lagrådets yttrande',bill:'Lagförslag'};
function sourcePreview(x,commentUrl){
 const line=src=>{
  const label=src.source||'Öppna originalkällan';
  const pages=src.page?' · s. '+src.page+(src.end>src.page?'–'+src.end:''):'';
  return src.url?'<div class="reason-source">'+orig(src.url,label+pages)+'</div>':(src.source?'<p class="notice">'+e(label+pages)+'</p>':'');
 };
 const quote=(text,extra='')=>text?'<blockquote'+(extra?' class="'+extra+'"':'')+'>'+text.split(/\n{2,}/).filter(Boolean).map(p=>'<p>'+e(p)+'</p>').join('')+'</blockquote>':'';
 const note=x.note?'<p class="notice">'+e(x.note)+'</p>':'';
 const base=sourcePreviewLabels[x.kind];
 const title=x.title?.toLocaleLowerCase('sv').startsWith(base.toLocaleLowerCase('sv'))?x.title:base+(x.title?' · '+x.title:'');
 const row=x.kind==='comment'&&x.targetLawId?lookup.get(x.targetLawId):null;
 const law=row&&[...row.versions,...row.superseded].filter(v=>v.sfs===x.targetSfs&&v.change!=='repeal');
 const lawBox=law?.length===1?framedLaw(law[0]):'';
 const main='<p class="reason-label">'+e(title)+'</p>'+line(x)+note;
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
function commentBody(s,i,k,v,withCopy=true){
 return '<div class="source-meta">'+orig(s.url,'Prop. '+s.prop+', '+page(s))+
  ' · '+(s.sfs===v.sfs?'SFS '+e(s.sfs):'Tidigare lydelse (SFS '+e(s.sfs)+')')+
  (s.label?' · '+e(s.label):'')+
  (withCopy?' <button data-act="cite" data-id="'+k+'" data-index="'+i+'">Kopiera hänvisning</button>':'')+
  '</div><div class="legal preserve">'+linkedComment(s)+'</div>';
}
function commentsHtml(r,v,withCopy=true){
 const items=getComments(r,v);
 let html=items.length?commentBody(items[0],0,r.id,v,withCopy):'<p class="notice">Ingen exakt författningskommentar har kopplats till den här lydelsen.</p>';
 if(items[1])html+='<details class="fragment"><summary>Ursprunglig författningskommentar till paragrafen</summary>'+commentBody(items[1],1,r.id,v,withCopy)+'</details>';
 return html;
}
const prepKind={reason:'Regeringens överväganden',council:'Lagrådets yttrande',investigation:'Utredningsbetänkande',memo:'Departementspromemoria',committee:'Utskottsbetänkande'};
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
 return groups.map(sfs=>({sfs,items:prepEntries(r,v,sfs).filter(x=>!prepInternal(x))})).filter(g=>g.items.length);
}
function prepSource(x){
 const pageInfo=x.page?'s. '+x.page+(x.end>x.page?'–'+x.end:''):'';
 return orig(x.url,x.source+(pageInfo?' · '+pageInfo:''));
}
function prepEntry(x){
 const title=e(prepKind[x.kind]+(x.heading?' · '+x.heading:''));
 const body='<div class="prep-entry-body"><p class="source-meta">'+prepSource(x)+'</p>'+
  (x.note?'<p class="notice">'+e(x.note)+'</p>':'')+
  (x.text?(x.summary?'<p class="prep-summary"><span>Sammanfattning: </span>'+e(x.text)+'</p>':
    '<blockquote class="legal">'+x.text.split(/\n\n/).map(line=>'<p>'+e(line)+'</p>').join('')+'</blockquote>'):'')+'</div>';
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
 popup(label(r)+' · övriga förarbeten','<div class="prep-related"><p class="notice">Materialet avser de lydelser och ändringar som anges nedan. Tidigare förslag är inte den antagna lagtexten.</p>'+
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
 let m=q.trim().toLowerCase().match(/^(\d+\s*[ab]?)\s*(?:kap\.?|:|\.)\s*(\d+\s*[a-z]?)\s*§?$/);if(m)return paragraph(m[1],m[2]);
 return lookup.get(q.trim());
}
function openHash({scroll=false}={}){
 let raw=location.hash.slice(1);try{raw=decodeURIComponent(raw)}catch{}let [k,t]=raw.split('~');
 const r=lookup.get(k);
 if(!r){if(scroll&&k)document.getElementById(k)?.scrollIntoView();return}
 if(!showVersion(r)){
   const v=r.versions[0];
   if(v&&chooseDate(v.from)){history.replaceState(null,'',dateLink(k,t?'~'+t:''));render();}
 }
 if(t?.startsWith('edition='))setEdition(r,t.slice(8));
 if(t==='versions'){historyDialog(r);}
 if(t==='comments'){commentReading(r);}
 if(t==='other'&&otherMaterials(r,activeVersion(r)).length)otherPrepDialog(r);
 if(t==='transition'){const box=document.getElementById(k+'-transitions');if(box)box.open=true;}
 if(t==='global'||t==='comment'){if(localVersions.has(r.id))setEdition(r,versionKey(showVersion(r)));}
 if(t==='comment'||t==='reason'||t==='council')setCommentOpen(k,true);
 if(scroll)requestAnimationFrame(()=>document.getElementById(k)?.scrollIntoView());
}
function search(scroll=true){
 const out=$('#results'); if(!searchValue){out.innerHTML='';return}
 const q=searchValue.toLocaleLowerCase('sv'),hits=[];
 const snippet=(str,p)=>{let br=str.slice(Math.max(0,p-56),p+q.length+85).replace(/\s+/g,' ');return (p>56?'…':'')+br+'…'};
 for(const r of data.lawrecords){const v=showVersion(r);if(!v)continue;const a=v.text.toLocaleLowerCase('sv').indexOf(q);
  if(a>=0)hits.push([r,'','Lagtext',snippet(v.text,a)]);
  for(const s of getComments(r,v)){
   const i=s.text.toLocaleLowerCase('sv').indexOf(q);
   if(i>=0)hits.push([r,'comment',commentLabel+' · prop. '+s.prop+' · '+page(s),snippet(s.text,i)]);
  }
 }
 out.innerHTML='<section class="panel"><div class="art-head"><b>'+hits.length+' träffar för ”'+e(searchValue)+'”</b><button data-act="clear">Rensa</button></div>'+(hits.length?'<ul>'+hits.slice(0,100).map(([r,k,t,s])=>'<li><a href="#'+r.id+(k?'~'+k:'~global')+'">'+e(label(r))+'</a> · '+e(t)+'<br><span class="notice">'+e(s)+'</span></li>').join('')+'</ul>':'<p>Ingen träff i vald lydelse eller i författningskommentarerna.</p>')+'</section>';
 if(scroll)out.scrollIntoView();
}
function htmlDoc(){
 const items=Object.entries(saved).map(([k,x])=>'<h2>'+e(x.label)+'</h2><p>'+e(x.citation)+'</p><p>'+e(x.text).replace(/\n/g,'<br>')+'</p><p>'+e(x.note).replace(/\n/g,'<br>')+'</p>');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff<!doctype html><meta charset="utf-8"><h1>Sparade utdrag ur tillsynslagen</h1>'+items.join('')],{type:'application/msword'}));a.download='tillsynslagen-utdrag.doc';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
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
  setEdition(r,b.dataset.version,true);break;
 case 'clear': searchValue=''; $('#query').value='';search();break;
 case 'copylaw': copy(displayLaw(v)+'\n\n'+cite(r,v)+'.');break;
 case 'link': copy(dateLink(r.id,localVersions.has(r.id)?'~edition='+versionKey(v):''));break;
 case 'history': historyDialog(r);break;
 case 'toggle-comment': setCommentOpen(r.id,b.getAttribute('aria-expanded')!=='true');break;
 case 'other-prep': otherPrepDialog(r);break;
 case 'all-comments': commentReading(r);break;
 case 'cite': {const s=getComments(r,v)[+b.dataset.index];if(s)copy(refText(s));break}
 case 'note':
  popup('Spara '+label(r),'<p class="notice">Anteckningen och utdraget sparas bara i den här webbläsaren.</p><label for="note">Anteckning</label><textarea id="note">'+e(saved[k]?.note)+'</textarea><button id="saven">Spara utdrag</button> '+(saved[k]?'<button id="deln">Ta bort</button>':''));
  $('#saven').onclick=()=>{saved[k]={label:label(r),citation:cite(r,v),text:displayLaw(v),note:$('#note').value,id:r.id,date:d};save();b.textContent='Sparad';$('#dialog').close();toastText('Sparat')};
  if($('#deln'))$('#deln').onclick=()=>{delete saved[k];save();b.textContent='Spara';$('#dialog').close();toastText('Borttaget')};
 }
});
law.addEventListener('pointerover',ev=>{
 const a=ev.target.closest('a[data-xref]');if(!a||a.title)return;
 const hist=localVersions.get(a.closest('article')?.id),d=hist&&hist.change!=='superseded'?hist.from:dates.value;
 a.title=showVersion(lookup.get(a.dataset.xref),d)?.text.slice(0,430)||'Paragrafen visas inte i vald lydelse';
});
$('#dialog').addEventListener('click',ev=>{
 const a=ev.target.closest('a[data-date-go]');
 if(a&&!ev.metaKey&&!ev.ctrlKey&&!ev.altKey){
  ev.preventDefault();const url=new URL(a.href);$('#dialog').close();
  const d=url.searchParams.get('lydelse')||TODAY;if(d!==dates.value)localVersions.clear();chooseDate(d);history.pushState(null,'',url.href);render();openHash({scroll:true});return;
 }
 if(ev.target.closest('[data-go]'))$('#dialog').close();
});
function jumpToProvision(r){
 const target='#'+r.id;
 if(location.hash===target)openHash({scroll:true});
 else location.hash=target; // The hashchange handler opens and scrolls to the provision.
}
function handleSearch(ev,input,freeText=false){
 ev.preventDefault();
 const q=$(input).value.trim(),r=lookupJump(q);
 if(r){
  if(searchValue){searchValue='';search(false);}
  jumpToProvision(r);
 }else if(freeText){
  searchValue=q;search();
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
  title.textContent=label(r);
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
let euTrigger=null,euPinned=false,euTimer,euRestoring=false;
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
 const x=Math.max(8,Math.min(innerWidth-width-8,r.left));
 const y=r.bottom+8+height<=innerHeight-8?r.bottom+8:Math.max(8,r.top-height-8);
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
 const ref=data.directive_previews[anchor.dataset.euRef];if(!ref)return;
 const host=anchor.closest('dialog[open]')||document.body;
 if(euPanel.parentElement!==host){if(euPanel.matches(':popover-open'))euPanel.hidePopover();host.append(euPanel);}
 euTrigger=anchor;euPinned=pin;
 euPanel.innerHTML='<header class="eu-head"><div><h3 id="eu-peek-title">'+e(ref.citation)+'</h3>'+
 '<div class="eu-meta">Prop. '+e(ref.prop)+(ref.date?' · '+e(formatDate(ref.date)):'')+'</div></div>'+
 '<button type="button" class="eu-close" aria-label="Stäng direktivtext">×</button></header>'+
 '<div class="eu-scroll">'+(ref.unverified?'<p>'+e(ref.warning||'Hänvisningen kunde inte verifieras i den historiska lydelsen. Ingen annan lydelse visas i stället.')+'</p><p>'+orig(ref.url,'Kontrollera originalet hos EUR-Lex')+'</p>':
 (ref.items.length>1?'<label>Välj artikel i intervallet<select class="eu-pick">'+ref.items.map((x,i)=>'<option value="'+i+'">Artikel '+e(x.id.split('/')[1])+'</option>').join('')+'</select></label>':'')+
 (ref.correction?'<p class="eu-note">'+e(ref.correction.text)+' '+orig(ref.correction.url,'Prop. 2025/26:253, bilaga 7 s. 748')+'</p>':'')+
 '<div class="eu-entry">'+euArticle(ref,0)+'</div>')+'</div>';
 if(!euPanel.matches(':popover-open'))euPanel.showPopover();
 euPanel.querySelector('.eu-close').onclick=()=>closeEU(document.activeElement===euPanel.querySelector('.eu-close'));
 const pick=euPanel.querySelector('.eu-pick');
 if(pick)pick.onchange=()=>{
  euPanel.querySelector('.eu-entry').innerHTML=euArticle(ref,Number(pick.value));
  revealEUPassage();
 };
 revealEUPassage();
}
// Position the selected wording within the preview, never in the outer page.
function revealEUPassage(){
 const scroll=euPanel.querySelector('.eu-scroll');
 scroll.scrollTop=0;
 placeEU();
 if(!euPanel.matches(':popover-open'))return;
 const mark=scroll.querySelector('.eu-primary .eu-highlight');
 const pos=mark?.getClientRects()[0];
 if(!pos)return;
 const bounds=scroll.getBoundingClientRect();
 if(pos.top<bounds.top+8||pos.top>bounds.bottom-64)
  scroll.scrollTop=pos.top-bounds.top-18;
}
function delayEU(){clearTimeout(euTimer);if(!euPinned)euTimer=setTimeout(()=>{if(!euPanel.matches(':hover')&&!euPanel.contains(document.activeElement))closeEU();},240);}
document.addEventListener('pointerover',ev=>{const a=ev.target.closest('[data-eu-ref]');if(a&&ev.pointerType!=='touch'&&!euPinned)showEU(a);});
document.addEventListener('pointerout',ev=>{const a=ev.target.closest('[data-eu-ref]');if(a===euTrigger&&!a?.contains(ev.relatedTarget))delayEU();});
euPanel.addEventListener('pointerenter',()=>clearTimeout(euTimer));
euPanel.addEventListener('pointerleave',delayEU);
document.addEventListener('focusin',ev=>{const a=ev.target.closest('[data-eu-ref]');if(a&&a!==euTrigger&&!euRestoring)showEU(a);else if(!a&&!euPanel.contains(ev.target))delayEU();});
document.addEventListener('click',ev=>{
 const a=ev.target.closest('[data-eu-ref]');
 if(a&&!ev.metaKey&&!ev.ctrlKey&&!ev.shiftKey&&!ev.altKey){ev.preventDefault();showEU(a,true);if(ev.detail===0&&euTrigger===a)euPanel.querySelector('.eu-close').focus({preventScroll:true});}
 else if(!euPanel.contains(ev.target)&&euTrigger)closeEU();
});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&euTrigger){ev.preventDefault();ev.stopPropagation();closeEU(euPanel.contains(document.activeElement));}},true);
window.addEventListener('resize',()=>{if(euTrigger)placeEU();});
window.addEventListener('scroll',()=>{if(euTrigger)placeEU();},{capture:true,passive:true});
$('#dialog').addEventListener('close',()=>{if(euTrigger&&!euTrigger.getClientRects().length)closeEU();});
$('#pins').onclick=()=>{const entries=Object.values(saved);popup('Sparade utdrag',(entries.length?'<p><button id="export">Exportera till Word</button></p><ul>'+entries.map(x=>'<li><a href="'+e(dateLink(x.id,'',x.date))+'" data-date-go>'+e(x.label)+'</a> · '+e(x.date)+(x.note?'<br>'+e(x.note):'')+'</li>').join('')+'</ul>':'<p>Inga sparade utdrag än. Använd Spara intill en paragraf.</p>'));if($('#export'))$('#export').onclick=htmlDoc};
$('#settings').onclick=()=>{
 popup('Inställningar','<div class="theme-setting"><label for="reader-theme">Tema</label><select id="reader-theme"><option value="light">Original (ljust)</option><option value="dark">Mörkt</option><option value="christmas">Jul</option></select></div><p><button id="toggleSide">Växla läge sida vid sida</button></p><p><a href="offline.html" download="tillsynslagen-offline.html">Hämta hela läsaren som offlinefil</a></p>');
 const picker=$('#reader-theme');
 picker.value=theme;
 picker.onchange=()=>{theme=picker.value;document.documentElement.dataset.theme=theme;save()};
 $('#toggleSide').onclick=()=>{side=!side;document.documentElement.dataset.side=String(side);save();toastText(side?'Sida vid sida på breda skärmar':'Kommentarer under lagtexten')};
};
const knownDates=Object.keys(data.dated_changes);
dates.innerHTML='<option value="'+TODAY+'">4 december 2026 (grundvy)</option>'+
 knownDates.filter(d=>d!==TODAY).reverse().map(d=>'<option value="'+d+'">'+e(formatDate(d)+' · '+data.dated_changes[d].join(', ')+(d>TODAY?' (kommande)':''))+'</option>').join('');
const any=$('#any-date');any.min=knownDates[0];
function selectDate(d){
 if(!chooseDate(d))return;
 localVersions.clear();
 const [k,suffix]=location.hash.slice(1).split('~');const r=lookup.get(k);
 const u=new URL(dateLink(r&&!showVersion(r)?'reader':k,suffix&&r&&showVersion(r)&&!suffix.startsWith('edition=')?'~'+suffix:'',d));
 history.replaceState(null,'',u);render();openHash();
}
dates.onchange=()=>selectDate(dates.value);
any.onchange=()=>selectDate(any.value);
window.addEventListener('hashchange',()=>openHash({scroll:true}));
window.addEventListener('popstate',()=>{const d=new URL(location.href).searchParams.get('lydelse')||TODAY;if(d!==dates.value){localVersions.clear();chooseDate(d);render();}openHash({scroll:true})});
chooseDate(new URL(location.href).searchParams.get('lydelse')||TODAY)||chooseDate(TODAY);
$('#transition').textContent=data.transition;
$('#registry').innerHTML='<p>'+orig(data.law,'Lagtext hos Riksdagen')+' · '+orig(data.reg,'Officiellt ändringsregister')+'</p><ul>'+Object.entries(data.register).map(([s,x])=>'<li><b>SFS '+e(s)+'</b>'+(x.date?' · '+e(x.date):'')+(x.prop&&data.props[x.prop]?' · '+orig(data.props[x.prop].url,'prop. '+x.prop):'')+(x.url?' · '+orig(x.url,'SFS-original'):'')+(x.scope?'<br><span class="notice">'+e(x.scope)+'</span>':'')+'</li>').join('')+'</ul>';
if(matchMedia('(max-width:780px)').matches)$('#toc').open=false;
render();save();openHash({scroll:true});

// Catalogue links also work from a copied address and never change the selected wording.
function revealCatalogHash(){
 const key=location.hash.slice(1);
 if(key!=='forarbetsforteckning'&&!/^forarbete-[ABC]\d{2}$/.test(key))return;
 const target=document.getElementById(key);
 if(!target)return;
 $('#catalog-disclosure').open=true;
 for(let p=target.parentElement;p&&p.id!=='forarbetsforteckning';p=p.parentElement){
  if(p.tagName==='DETAILS')p.open=true;
 }
 requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));
}
window.addEventListener('hashchange',revealCatalogHash);
revealCatalogHash();
