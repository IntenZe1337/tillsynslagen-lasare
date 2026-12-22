'use strict';
// Alla utdrag härleds ur samma datumstyrda poster som lagtexten.
const termIndex=new WeakMap();
function termsFor(d){
 const v=showVersion(lookup.get('K1P2'),d);
 if(!v)return null;
 if(termIndex.has(v))return termIndex.get(v);
 const entries=[],forms=new Map();
 const lines=v.text.split('\n');
 for(const [index,line] of lines.entries()){
  const m=line.match(/^(\d+(?: [a-z])?)\. ([^:]+):/);
  if(!m)continue;
  const term=m[2],variants=[term];
  if(/(?:institut|bolag|företag)$/.test(term))variants.push(term+'et',term+'en');
  if(term==='nyckelperson')variants.push('nyckelpersonen','nyckelpersoner','nyckelpersonerna');
  if(term==='systemrisk')variants.push('systemrisken','systemrisker','systemriskerna');
  if(term==='konsoliderad situation')variants.push('konsoliderade situationen');
  if(term==='värdepappersföretagskoncern')variants.push(term+'en',term+'er',term+'erna');
  if(term.startsWith('blandat '))variants.push(term.replace('blandat finansiellt','blandade finansiella'));
  if(term.startsWith('värdepappersinriktat '))variants.push(term.replace('inriktat','inriktade'));
  let end=index+1;
  while(end<lines.length&&/^[a-z]\) /.test(lines[end]))end++;
  const row={n:index+1,term,text:lines.slice(index,end)};
  entries.push(row);
  for(const name of variants)forms.set(name.toLowerCase(),row);
 }
 const regex=new RegExp('(?<![\\p{L}\\d-])(?:'+[...forms.keys()].sort((a,b)=>b.length-a.length)
  .map(s=>s.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&')).join('|')+')(?:s)?(?![\\p{L}\\d-])','giu');
 const index={forms,entries,regex,v};termIndex.set(v,index);return index;
}
function termLinks(html,d){
 const dict=termsFor(d);
 if(!dict?.entries.length)return html;
 // Skydda länkar och attribut innan ord i vanlig lagtext märks upp.
 return html.split(/(<a\b[^>]*>.*?<\/a>|<[^>]+>)/g).map((part,i)=>i%2?part:part.replace(dict.regex,word=>{
  const lower=word.toLowerCase(),row=dict.forms.get(lower)||dict.forms.get(lower.replace(/s$/,''));
  return row?refAnchor(word,['definition',d,row.n],dateLink('K1P2','',d,row.n),'term-link'):word;
 })).join('');
}
function termPreview([d,n]){
 const dict=termsFor(d),row=dict.entries.find(x=>x.n===n);
 const href=dateLink('K1P2','',d,n);
 return {citation:row.term+' · 1 kap. 2 §',meta:'Tillsynslagen · '+formatDate(d)+' · SFS '+dict.v.sfs,
  notes:row.text.length>1?'<p class="eu-note">Kontrollera vilket led som gäller för den aktuella situationen.</p>':'',
  options:[{html:'<div class="eu-law">'+row.text.map(l=>'<p>'+e(l)+'</p>').join('')+
   '</div><p><a data-law-go href="'+e(href)+'">Till definitionen</a> · '+orig(dict.v.url,'SFS-original')+'</p>'}]};
}
const ordinals=['första','andra','tredje','fjärde','femte','sjätte','sjunde','åttonde','nionde','tionde'];
function lineUnits(v){
 let section=0,point='',letter='';
 return (v?.text||'').split('\n').map((line,i)=>{
  const num=line.match(/^(\d+(?: [a-z])?)\. /),item=line.match(/^([a-z])\) /);
  if(!i||/^[A-ZÅÄÖ]/.test(line)){section++;point='';letter=''}
  if(num){point=num[1];letter=''}
  if(item)letter=item[1];
  const title=section+' st.'+(point?' p. '+point:'')+(letter?' led '+letter:'');
  return {section,point,letter,title,line:i+1};
 });
}
function findUnit(v,raw){
 const token=raw.replace(/,\s*/g,' ').replace(/^(första|andra|tredje|fjärde|femte|sjätte|sjunde|åttonde|nionde|tionde) stycket/,
  (_,word)=>(ordinals.indexOf(word)+1)+' st.');
 const m=token.match(/^(?:(\d+) (?:st\.?|stycket)\s*)?(?:(?:punkt(?:en)? |p\.? )?(\d+)\s*)?(?:(?:led(?:et)? )?([a-z]))?$/);
 if(!m||!v?.text)return null;
 const candidates=lineUnits(v).filter(x=>(!m[1]||x.section===+m[1])&&
  (!m[2]||x.point===m[2]||x.point===m[2]+' '+m[3])&&
  (!m[3]||x.letter===m[3]||x.point===m[2]+' '+m[3]));
 const first=candidates[0];
 if(!first||candidates.some(x=>x.section!==first.section||
  (m[3]&&x.point!==first.point)))return null;
 return String(first.line);
}
function lawLines(v,d){
 const units=lineUnits(v);
 return displayLaw(v).split('\n').map((line,i)=>{
  const raw=v.change==='superseded'?e(line):readText(line,d,v.id);
  const html=v.change==='superseded'||v.id==='K1P2'?raw:termLinks(raw,d);
  return '<p data-line="'+(i+1)+'" data-unit="'+e(units[i]?.title)+'">'+html+'</p>';
 }).join('');
}
function quoteLink(r,v,line=0){
 if(v.change==='superseded')return dateLink(r.id,'~edition='+versionKey(v),dates.value,line);
 return dateLink(r.id,'',versionDate(r,v),line);
}
function publicReadingLink(url){
 const u=new URL(url);
 if(u.protocol!=='file:')return u.href;
 return 'https://intenze1337.github.io/tillsynslagen-lasare/'+u.search+u.hash;
}
function quoteEntry(r,v,line,note=''){
 const d=versionDate(r,v),key=r.id+'@'+d+(line?':'+line:'');
 return [key,{label:label(r)+(line?' · textrad '+line:''),citation:cite(r,v)+
  (line?', textrad '+line+' i läsaren':'')+'.',id:r.id,date:d,sfs:v.sfs,
  text:line?v.text.split('\n')[line-1]:v.text,note,line}];
}
function citationText(r,v,line=0){
 const [,entry]=quoteEntry(r,v,line);
 return entry.text+'\n\n'+entry.citation+'\nSFS '+v.sfs+' · '+v.url+plainNotes(printNotes(v,line))+'\n'+publicReadingLink(quoteLink(r,v,line));
}
function resolveEntry(x){
 const r=lookup.get(x.id),v=showVersion(r,x.date);
 if(!v||v.change==='repeal'||(x.sfs&&x.sfs!==v.sfs))return null;
 if(x.selection){
  const item=selectedQuote(r,v,x.selection,x.date,x.note);
  if(!item||['text','label','citation','sfs'].some(k=>item.entry[k]!==x[k]))return null;
  return item;
 }
 const line=x.line||0;
 if(x.text!==(line?v.text.split('\n')[line-1]:v.text))return null;
 return {href:dateLink(r.id,'',x.date,line),original:v.url,sfs:v.sfs};
}
function storeQuote(r,v,line,note){
 const [key,entry]=quoteEntry(r,v,line,note);
 if(saved[key]&&!resolveEntry(saved[key])){
  toastText('Äldre utdrag har annan ordalydelse. Det ligger kvar oförändrat.');return false;
 }
 return save({...saved,[key]:entry});
}
function downloadFile(name,type,content){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
function wordExport(){
 const paragraphs=s=>e(s).replace(/\n/g,'<br>');
 const rows=Object.values(saved).map(x=>{
  const target=resolveEntry(x);
  return '<h2>'+e(x.label)+'</h2><blockquote>'+paragraphs(x.text)+'</blockquote>'+
   '<p>'+e(x.citation)+' · '+e(x.date)+'</p><p>'+
   (target?orig(publicReadingLink(target.href),'Till läsvyn')+' · '+orig(target.original,target.sourceTitle||'SFS '+target.sfs):
    'Sparad lydelse kan inte längre kopplas till läsaren.')+'</p>'+
   (target?notesForQuote(x).map(n=>'<p><strong>'+e(n.title)+'</strong> · '+e(n.subject)+'<br>'+e(n.text)+'</p>').join(''):'')+
   (x.note?'<h3>Egen anteckning</h3><p>'+paragraphs(x.note)+'</p>':'');
 });
 downloadFile('tillsynslagen-utdrag.doc','application/msword',
  '\ufeff<!doctype html><html lang="sv"><meta charset="utf-8"><title>Tillsynslagen</title>'+
  '<body><h1>Sparade utdrag ur tillsynslagen</h1>'+rows.join('')+'</body></html>');
}
function restoreEntries(payload){
 if(payload?.format!=='tillsyn-968-v1'||!Array.isArray(payload.poster))throw Error();
 const entries={...saved};
 for(const item of payload.poster){
  if(!item||!['label','citation','id','text','note','date'].every(k=>typeof item[k]==='string')||
   !/^K\d+[a-z]?P\d+[a-z]?$/.test(item.id)||!validDate(item.date)||
   (item.sfs!==undefined&&!/^\d{4}:\d+$/.test(item.sfs))||
   (item.line!==undefined&&(!Number.isSafeInteger(item.line)||item.line<0)))throw Error();
  if(item.selection!==undefined&&(!item.selection||typeof item.selection!=='string'||
   item.line!==undefined||!resolveEntry(item)))throw Error();
  const key=entryKey(item);
  if(Object.hasOwn(entries,key)){
   if(JSON.stringify(entries[key])!==JSON.stringify(item))throw Error();
   continue;
  }
  entries[key]=item;
 }
 if(!save(entries))throw Error();
}
const recentReads=[];
function rememberRead(r,v,line,selection){
 const selected=selection&&selectedQuote(r,v,selection,dates.value);
 const href=selected?.href||quoteLink(r,v,Number(line)||0);
 if(recentReads.at(-1)?.href!==href){
  recentReads.push({href,title:selected?.entry.label||label(r)+' · SFS '+v.sfs+(line?' · rad '+line:'')});
  if(recentReads.length>30)recentReads.shift();
 }
}
function savedDialog(){
 const list=Object.values(saved).map(x=>{
  const target=resolveEntry(x);
  return '<li>'+(target?'<a href="'+e(target.href)+'" data-date-go>'+e(x.label)+'</a>':
   e(x.label)+' · äldre sparat utdrag, aktuell koppling saknas')+' · '+e(x.date)+
   '<details><summary>Visa utdrag</summary><blockquote class="preserve">'+e(x.text)+'</blockquote>'+
    '<p>'+e(x.citation)+(target?' · '+orig(target.original,target.sourceTitle||'SFS '+target.sfs):'')+'</p>'+(target?notesHtml(notesForQuote(x)):'')+'</details>'+
   (x.note?'<p><strong>Egen anteckning</strong> '+e(x.note)+'</p>':'')+'</li>';
 });
 popup('Sparade utdrag',(list.length?'<button id="export-docx">Exportera till Word (.docx)</button> <button id="export">Word-kompatibel HTML (.doc)</button> <button id="backup">Säkerhetskopia</button>'+
  '<ul>'+list.join('')+'</ul>':'<p>Inga sparade utdrag än.</p>')+
  '<label>Återläs utdrag och anteckningar från JSON<input id="restore" type="file" accept=".json"></label>'+
  '<details id="manual-import"><summary>Klistra in en JSON-kopia i stället</summary>'+
  '<label>Innehåll från din säkerhetskopia<textarea id="restore-text" rows="4" autocomplete="off" spellcheck="false"></textarea></label>'+
  '<button id="restore-pasted" type="button">Återläs inklistrad kopia</button></details>'+
  '<p id="restore-result" role="status">Identiska poster hoppas över. Vid konflikt avbryts hela importen.</p>'+
  '<h3>Senaste uppslag i den här fliken</h3><ul>'+[...recentReads].reverse().map(x=>
   '<li><a href="'+e(x.href)+'" data-date-go>'+e(x.title)+'</a></li>').join('')+'</ul>');
 if(list.length){
  $('#export-docx').onclick=window.tillsynWord;
  $('#export').onclick=wordExport;
  $('#backup').onclick=()=>downloadFile('tillsynslagen.json','application/json',
   JSON.stringify({format:'tillsyn-968-v1',poster:Object.values(saved)},null,2));
 }
 const readBackup=text=>{
  try{
   restoreEntries(JSON.parse(text));
   savedDialog();$('#restore-result').textContent='Återläst utan överskrivning.';
  }catch{$('#restore-result').textContent='Ingen import. Kontrollera fil, lagring och konflikter.'}
 };
 $('#restore-pasted').onclick=()=>readBackup($('#restore-text').value);
 $('#restore').onchange=async ev=>{
  const file=ev.target.files[0];
  if(!file)return;
  try{
   const text=await file.text();
   if(ev.target.isConnected&&ev.target.files[0]===file)readBackup(text);
  }catch{
   if(!ev.target.isConnected)return;
   $('#manual-import').open=true;
   $('#restore-result').textContent='Ingen import. Webbläsaren kunde inte läsa filen. Du kan klistra in innehållet från din JSON-kopia.';
  }
 };
}
// Fäst en separat läsruta utan att ändra huvudrutans datum eller läsposition.
let pinned='',pinnedAnchor=null;
function holdPosition(node,change){
 const before=node?.getBoundingClientRect().top;
 change();
 if(node?.isConnected)scrollBy(0,node.getBoundingClientRect().top-before);
}
function pinProvision(key,date,anchor=null,line=0){
 const r=lookup.get(key),v=showVersion(r,date);
 if(!v||!validDate(date)||v.change==='repeal'||(line&&!v.text.split('\n')[line-1])){
  toastText('Denna lydelse eller textrad saknas i den andra rutan.');return;
 }
 const pane=$('#parallel');
 if(!anchor)anchor=document.activeElement?.closest('article')||$('#law .aim')||$('#law article');
 if(pane.hidden)pinnedAnchor=document.activeElement;
 holdPosition(anchor,()=>{
  pinned=key+'@'+date+(line?':'+line:'');
  pane.hidden=false;
  document.documentElement.classList.add('paired');
  pane.innerHTML='<div class="pin-tools"><div class="art-head"><h2>'+e(label(r))+'</h2>'+
   '<button id="close-pin">Stäng ruta</button></div>'+
   '<form id="pin-search"><label>Uppslag eller fritext<input type="search" id="pin-term" placeholder="5:2 eller sök i texten"></label>'+
   '<button>Sök</button></form><label>Datum<input type="date" id="pin-date" value="'+date+'" min="'+knownDates[0]+'"></label>'+
   '<p id="pin-info" role="status"></p></div><div class="pin-scroll" tabindex="0">'+
   '<p>'+orig(v.url,'SFS '+v.sfs)+' · <a data-law-go href="'+e(dateLink(key,'',date,line))+'">Öppna i huvudrutan</a></p>'+
   '<div class="legal">'+lawLines(v,date)+'</div>'+notesHtml(printNotes(v))+'<details><summary>Författningskommentar</summary>'+
   commentsHtml(r,v,false)+'</details></div>';
 });
 if(line){
  const n=pane.querySelector('[data-line="'+line+'"]');n.classList.add('aim');
  const box=pane.querySelector('.pin-scroll');box.scrollTop=n.getBoundingClientRect().top-box.getBoundingClientRect().top;
 }
 $('#pin-date').onchange=ev=>{
  const d=ev.target.value;
  if(!validDate(d)||!showVersion(r,d)?.text){
   ev.target.value=date;$('#pin-info').textContent='Vald lydelse saknas. Visar fortfarande '+date+'.';return;
  }
  pinProvision(key,d);$('#pin-date').focus({preventScroll:true});
 };
 $('#pin-search').onsubmit=ev=>{
  ev.preventDefault();
  const q=$('#pin-term').value.trim(),target=lookupJump(q);
  if(target){
   const line=provisionQuery(q,date)?.[3];
   if(line===null){$('#pin-info').textContent='Undernivån saknas.';return}
   pinProvision(target.id,date,null,+(line||0));
   $('#pin-term').focus({preventScroll:true});return;
  }
  if(provisionQuery(q)){$('#pin-info').textContent='Okänt lagrum.';return}
  const box=pane.querySelector('.pin-scroll');
  const hits=highlight(box,q.replace(/^["”](.+)["”]$/,'$1'));
  let i=0;
  const draw=()=>{
   $('#pin-info').innerHTML=hits.length?(i+1)+' av '+hits.length+
    ' <button id="pin-back">Föregående</button> <button id="pin-next">Nästa</button>':'Ingen träff.';
   if(!hits.length)return;
   for(const hit of hits)hit.classList.remove('current');
   const n=hits[i];n.classList.add('current');
   for(let p=n.parentElement;p&&p!==box;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
   box.scrollTop+=n.getBoundingClientRect().top-box.getBoundingClientRect().top-10;
   $('#pin-back').onclick=()=>{i=(i+hits.length-1)%hits.length;draw()};
   $('#pin-next').onclick=()=>{i=(i+1)%hits.length;draw()};
  };
  draw();
 };
 $('#close-pin').onclick=closePin;
}
function closePin(){
 holdPosition($('#law .aim')||$('#law article'),()=>{
  pinned='';$('#parallel').replaceChildren();$('#parallel').hidden=true;
  document.documentElement.classList.remove('paired');
 });
 if(pinnedAnchor?.isConnected)pinnedAnchor.focus({preventScroll:true});
}
function pinLbf(key,anchor){
 if(!Object.hasOwn(lawCitations.sw['2004:297'],key))return;
 const pane=$('#parallel');
 const href='https://intenze1337.github.io/bankrattsportalen/lagar.html#lbf/'+key+'@2026-12-18';
 if(pane.hidden)pinnedAnchor=document.activeElement;
 holdPosition(anchor,()=>{
  pinned='lbf:'+key;pane.hidden=false;document.documentElement.classList.add('paired');
  pane.innerHTML='<div class="art-head"><h2>LBF · 2026-12-18</h2><button id="close-pin">Stäng ruta</button></div>'+
   '<p>'+orig(href,'Öppna i egen flik')+' · Kräver anslutning till Bankrätt.</p>'+
   (location.protocol==='file:'?'<p>Den separata läsaren ingår inte i offlinekopian.</p>':
    '<iframe title="LBF i Bankrätt" referrerpolicy="no-referrer" src="'+e(href)+'"></iframe>');
 });
 $('#close-pin').onclick=closePin;
}
function pinPreview(){
 const trigger=euTrigger;
 const lbf=euPanel.querySelector('[data-lbf]');
 if(lbf)lbf.onclick=()=>{
  closeEU(true);
  if($('#dialog').open)$('#dialog').close();
  pinLbf(lbf.dataset.lbf,trigger?.closest('article'));
 };
 const go=euPanel.querySelector('[data-law-go]');
 if(!go)return;
 const url=new URL(go.href);
 const button=document.createElement('button');button.textContent='Visa intill';button.type='button';
 button.onclick=()=>{
  const anchor=trigger?.closest('article');
  closeEU(true);
  if($('#dialog').open)$('#dialog').close();
  pinProvision(url.hash.slice(1).split('~')[0],url.searchParams.get('lydelse')||dates.value,anchor,
   +(url.searchParams.get('rad')||0));
 };
 go.parentElement.append(' ',button);
}
function shareReading(){
 const aim=$('#law .aim');
 const r=lookup.get(aim?.closest('article')?.id)||lookup.get(document.querySelector('article.visible')?.id);
 if(!r)return toastText('Öppna först en bestämmelse.');
 const u=new URL(quoteLink(r,activeVersion(r),+(aim?.dataset.line||0)));
 const selection=new URL(location.href).searchParams.get('utdrag');
 if(selection&&location.hash.split('~')[0]==='#'+r.id&&quoteChoices(r,activeVersion(r)).has(selection)){
  const item=selectedQuote(r,activeVersion(r),selection,versionDate(r,activeVersion(r)));
  u.href=item.href;
 }
 if(pinned)u.searchParams.set('intill',pinned);
 copy(publicReadingLink(u.href));
}
function highlight(node,q){
 node.querySelectorAll('mark.search-hit').forEach(mark=>mark.replaceWith(mark.textContent));
 node.normalize();
 if(!q)return [];
 const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),texts=[];
 while(walker.nextNode()){
  if(!walker.currentNode.parentElement.closest('button:not(.reason-cite),[hidden],.editorial-note,.reason-preview'))
   texts.push(walker.currentNode);
 }
 const result=[],lower=q.toLocaleLowerCase('sv');
 // Träffar kan korsa t.ex. en definitionslänk. Dela enbart textnoderna.
 const runs=[];
 for(const t of texts){
  const block=t.parentElement.closest('p,.comment-paragraph,.legal,summary,h3,h4');
  if(!runs.length||runs.at(-1).block!==block)runs.push({block,text:'',spans:[]});
  const run=runs.at(-1);
  run.spans.push({t,start:run.text.length,end:run.text.length+t.length});
  run.text+=t.nodeValue;
 }
 for(const run of runs){
  const folded=run.text.toLocaleLowerCase('sv'),offsets=[];
  let pos=0,match;
  while((match=folded.indexOf(lower,pos))>=0){offsets.push(match);pos=match+lower.length}
  const found=[];
  for(const a of offsets.reverse()){
   let first=null;
   for(const {t,start,end} of run.spans){
    if(end<=a||start>=a+lower.length)continue;
    const lo=Math.max(0,a-start),hi=Math.min(end,a+lower.length)-start;
    t.splitText(hi);const hit=t.splitText(lo);
    const mark=document.createElement('mark');mark.className='search-hit';
    hit.replaceWith(mark);mark.append(hit);
    first??=mark;
   }
   if(first)found.push(first);
  }
  result.push(...found.reverse());
 }
 return result;
}
let searchRows=[],searchCursor=-1;
function runSearch(scroll){
 const out=$('#results');
 searchRows=[];searchCursor=-1;
 $('#law').querySelectorAll('mark.search-hit').forEach(m=>m.replaceWith(m.textContent));
 if(!searchValue){out.replaceChildren();return}
 const q=searchValue.toLocaleLowerCase('sv'),filter=$('#scope').value;
 const find=(r,text,kind,i=0)=>{
  const raw=text.toLocaleLowerCase('sv');
  let offset=0,pos;
  while((pos=raw.indexOf(q,offset))>=0){
   searchRows.push({r,text,kind,i,pos});
   offset=pos+q.length;
  }
 };
 for(const r of data.lawrecords){
  const v=showVersion(r);if(!v)continue;
  if(filter!=='comment')find(r,v.text,'Lagtext');
  if(filter!=='law')getComments(r,v).forEach((s,i)=>find(r,s.text,'Prop. '+s.prop+' · '+page(s),i));
 }
 out.innerHTML='<section class="panel"><div class="art-head"><strong id="hit-count"></strong>'+
  (searchRows.length?'<button id="prev-hit">Föregående</button><button id="next-hit">Nästa</button>':'')+
  '<button data-act="clear">Rensa</button></div><ol id="hit-list"></ol></section>';
 $('#hit-count').textContent=searchRows.length+' träffar för ”'+searchValue+'”';
 if(searchRows.length){
  $('#prev-hit').onclick=()=>stepSearch(-1);$('#next-hit').onclick=()=>stepSearch(1);
  const items=$('#hit-list');
  const draw=start=>{
  items.start=start+1;
  items.innerHTML=searchRows.slice(start,start+80).map(({r,text,kind,pos},i)=>
   '<li><a href="'+e(dateLink(r.id,kind==='Lagtext'?'~global':'~comment'))+'" data-hit="'+(start+i)+'">'+
   e(label(r))+'</a> · '+e(kind)+'<br>'+e(text.slice(Math.max(0,pos-34),pos))+'<mark>'+
   e(text.slice(pos,pos+q.length))+'</mark>'+e(text.slice(pos+q.length,pos+56+q.length))+'</li>').join('');
  items.scrollTop=0;
  $('#hit-pages').innerHTML=(start?'<button data-start="'+(start-80)+'">Föregående sida</button> ':'')+
   (start+80<searchRows.length?'<button data-start="'+(start+80)+'">Nästa sida</button>':'');
  };
  items.insertAdjacentHTML('afterend','<div id="hit-pages"></div>');
  $('#hit-pages').onclick=ev=>{if(ev.target.hasAttribute('data-start'))draw(+ev.target.dataset.start)};
  draw(0);
  items.onclick=ev=>{
   const a=ev.target.closest('[data-hit]');if(!a||ev.ctrlKey||ev.metaKey)return;
   ev.preventDefault();visitHit(+a.dataset.hit);
  };
 }
 if(scroll)out.scrollIntoView();
}
function stepSearch(delta){
 if(searchRows.length)visitHit(searchCursor===-1?(delta===1?0:searchRows.length-1):
  (searchCursor+delta+searchRows.length)%searchRows.length);
}
function visitHit(n){
 const {r,kind,i,pos,text}=searchRows[n];searchCursor=n;
 const comment=kind!=='Lagtext';
 const u=dateLink(r.id,comment?'~comment':'~global');
 if(location.href!==u)history.pushState(null,'',u);
 openHash();
 $('#law').querySelectorAll('mark.search-hit').forEach(m=>m.replaceWith(m.textContent));
 const article=document.getElementById(r.id);
 const box=comment?article.querySelector(i?'.prep-earlier .source-meta + .legal':'.prep-comment .source-meta + .legal'):
  article.querySelector(':scope > .legal');
 if(i)article.querySelector('.prep-earlier').open=true;
 const index=text.slice(0,pos).toLowerCase().split(searchValue.toLowerCase()).length-1;
 const mark=box&&highlight(box,searchValue)[index];
 const target=mark||box||article;
 mark?.classList.add('current');target.scrollIntoView({block:'center'});
 $('#hit-count').textContent=(n+1)+' av '+searchRows.length+' träffar · '+searchValue;
 toastText((n+1)+' av '+searchRows.length+' · F3 / Skift+F3');
}
function initCatalog(){
 const body=$('.catalog-body');
 const items=[...body.querySelectorAll('.catalog-enacted,.catalog-sources>li')];
 let links=0;
 for(const node of body.querySelectorAll('.catalog-enacted')){
  const sfs=node.querySelector('summary').textContent.match(/SFS (\d+:\d+)/)?.[1];
  if(!sfs||!Object.hasOwn(data.register,sfs))continue;
  node.id='sfs-'+sfs.replace(':','-');
  const group=[];
  for(const r of data.lawrecords){
   const v=r.versions.find(x=>x.sfs===sfs);
   if(!v)continue;
   const exact=getComments(r,v).some(s=>s.sfs===sfs);
   if(exact)links++;
   group.push('<li><a href="'+e(dateLink(r.id,'~comment',v.from))+'">'+e(label(r))+'</a> · '+
    e(v.from)+' · '+(exact?'kommentar i läsaren':v.change==='repeal'?'upphävd':'ingen egen kommentar knuten till ändringen')+'</li>');
  }
  node.insertAdjacentHTML('beforeend','<p><a href="#'+node.id+'">Direktlänk till registerposten</a></p>'+
   (group.length?'<details><summary>Bestämmelser vid ikraftträdandet ('+group.length+')</summary><ul>'+group.join('')+
    '</ul></details>':'<p>Ingen egen ikraftträdd paragraflydelse i denna post. Kontrollera SFS-originalet.</p>'));
 }
 body.querySelector('p').insertAdjacentHTML('afterend',
  '<p>'+Object.keys(data.register).length+' författningar · '+Object.keys(data.props).length+' propositioner i ändringskedjan · '+
  links+' lydelser med kommentar till samma SFS. Uppgifterna beskriver läsarens kopplingar. Kontrollera i originalet om kommentaren avser hela bestämmelsen.</p>'+
  '<label>Filtrera förteckningen<input type="search" id="catalog-search" placeholder="SFS, proposition, dokumentnummer eller fras"></label>'+
  '<p id="catalog-status" role="status"></p>');
 $('#catalog-search').oninput=ev=>{
  const q=ev.target.value.toLowerCase().trim();
  let n=0;
  for(const item of items){
   const hit=item.textContent.toLowerCase().includes(q);
   const target=item.closest('li')||item;target.hidden=!hit;
   if(hit){n++;if(q)item.closest('.catalog-group').open=true}
  }
  $('#catalog-status').textContent=q?n+' av '+items.length+' poster i urvalet.':'';
 };
 $('#catalog-search').onkeydown=ev=>{
  if(ev.key!=='Enter')return;
  const hits=items.filter(x=>!(x.closest('li')||x).hidden);
  if(hits.length!==1)return;
  const key=hits[0].id;
  if(key){location.hash=key;revealCatalogHash()}
 };
}
function initReading(){
 $('#search').insertAdjacentHTML('beforeend','<select id="scope" aria-label="Sök i"><option value="all">Alla texter</option>'+
  '<option value="law">Lagtext</option><option value="comment">Kommentarer</option></select>');
 $('#scope').onchange=()=>search();
 $('#reader').insertAdjacentHTML('afterend','<div class="read-tools"><button id="reader-mode" aria-pressed="false">Läsläge</button>'+
  '<button id="share-reading">Kopiera läsvy</button> <a href="#forarbetsforteckning">Förarbeten</a></div>');
 document.body.insertAdjacentHTML('beforeend','<section id="parallel" hidden aria-label="Fäst läsruta"></section>');
 $('#reader-mode').onclick=()=>{
  const active=document.documentElement.classList.toggle('reading-only');
  $('#reader-mode').setAttribute('aria-pressed',String(active));
 };
 $('#share-reading').onclick=shareReading;
 document.addEventListener('keydown',ev=>{
  if($('#dialog').open||$('#studies').open)return;
  if(ev.key==='F3'&&searchRows.length){ev.preventDefault();stepSearch(ev.shiftKey?-1:1)}
  if(ev.altKey&&ev.key.toLowerCase()==='l'){ev.preventDefault();$('#reader-mode').click()}
 });
 initCatalog();
 const state=new URL(location.href).searchParams.get('intill');
 if(state?.startsWith('lbf:'))pinLbf(state.slice(4),$('#law .aim'));
 else if(state){
  const pair=state.match(/^(K\d+[a-z]?P\d+[a-z]?)@(\d{4}-\d\d-\d\d)(?::(\d+))?$/);
  if(pair)pinProvision(pair[1],pair[2],$('#law .aim'),+(pair[3]||0));
  else toastText('Den delade läsrutan har ett okänt format.');
 }
 let selected,raf;
 function activeChapter(){
  raf=null;
  const line=matchMedia('(max-width:780px)').matches?20:$('#reader').offsetHeight+20;
  const current=[...law.querySelectorAll('.chapter')].find(x=>x.getBoundingClientRect().bottom>=line);
  const a=current&&$('#chapters a[href="#'+current.id+'"]');
  if(a!==selected){
   selected?.removeAttribute('aria-current');selected=a;
   a?.setAttribute('aria-current','location');
  }
  const visible=current&&[...current.querySelectorAll('article')].find(x=>x.getBoundingClientRect().bottom>=line);
  if(visible&&!visible.classList.contains('visible')){
   $('#law article.visible')?.classList.remove('visible');visible.classList.add('visible');
  }
 }
 addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(activeChapter)},{passive:true});
 activeChapter();
}
