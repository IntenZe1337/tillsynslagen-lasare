'use strict';
// Nottexter hör till trycket. Läs dem alltid från den faktiska källan,
// aldrig från anteckningar, URL-parametrar eller en säkerhetskopia.
function printNotes(v,start=0,end=start){
 const notes=window.TILLSYN_NOTER?.[v.id+'/'+v.sfs]||[];
 return notes.filter(([,,n])=>!n||!start||n>=start&&n<=end)
  .map(([number,page,line,text])=>({
   title:'SFS '+v.sfs+', s. '+page+', not '+number,text,
   subject:line?'i lagtexten':'vid paragrafnumret',
   caution:v.sfs==='2014:968'&&[5,6].includes(number)
  }));
}
function notesForQuote(x){
 const row=lookup.get(x.id),v=showVersion(row,x.date);
 if(!v||x.sfs&&x.sfs!==v.sfs)return [];
 if(!x.selection)return printNotes(v,x.line);
 const choice=quoteChoices(row,v).get(x.selection);
 return choice?.start?printNotes(v,choice.start,choice.end):[];
}
function notesHtml(notes){
 if(!notes.length)return '';
 const caution=notes.some(n=>n.caution)?
  '<p class="notice">Läsarens anmärkning · CELEX-numren i tryckets noter 5 och 6 stämmer inte med de nämnda förordningarna. Noterna återges som de är tryckta.</p>':'';
 return '<details class="sfs-notes"><summary>Fotnoter i SFS-trycket ('+notes.length+')</summary>'+
  notes.map(n=>'<p><strong>'+e(n.title)+'</strong> · '+e(n.subject)+'<br>'+e(n.text)+'</p>').join('')+
  caution+'</details>';
}
function plainNotes(notes){
 return notes.map(n=>'\n'+n.title+' ('+n.subject+') · '+n.text).join('');
}
// Nyckeln i en delad vy pekar enbart på offentlig text. Anteckningar
// tas aldrig från adressen, och källänkar tas aldrig från en import.
function sourceBody(x){
 // Avstavningen på s. 4–5 är redan upplöst i prop. 2013/14:228 s. 629.
 return x===data.prep_material['lag2014:968-1']?
  x.text.replace('finansmarknadsområ-\n\ndet','finansmarknadsområdet'):x.text;
}
function lawRanges(v){
 const units=lineUnits(v),ranges=[];
 for(const level of ['stycke','punkt','led']){
  let prev='';
  for(const u of units){
   const parts=[u.section];
   if(level!=='stycke'){
    if(!u.point)continue;
    parts.push(u.point.replace(' ',''));
   }
   if(level==='led'){
    if(!u.letter)continue;
    parts.push(u.letter);
   }
   const key=level+'-'+parts.join('-');
   if(prev===key&&ranges.at(-1).end===u.line-1){
    ranges.at(-1).end=u.line;
    continue;
   }
   const name=u.section+' st.'+(parts.length>1?' p. '+u.point:'')+
    (parts.length>2?' led '+u.letter:'');
   ranges.push({level,key,name,start:u.line,end:u.line});
   prev=key;
  }
 }
 // Ofullständiga grupper får ingen egen länk.
 const seen=new Set(),duplicates=new Set();
 for(const x of ranges){
  if(seen.has(x.key))duplicates.add(x.key);
  seen.add(x.key);
 }
 return ranges.filter(x=>!duplicates.has(x.key));
}
function quoteChoices(r,v){
 const rows=new Map(),lines=v.text.split('\n');
 const add=(key,type,name,citation,text,url,start=0,end=0)=>{
  if(rows.has(key)||!text||!url?.startsWith('https://'))return;
  rows.set(key,{type,name,citation,text,url,start,end});
 };
 for(const x of lawRanges(v)){
  const name=label(r)+' '+x.name;
  add(x.key,'Lagtext',name,cite(r,v)+', '+x.name,
   lines.slice(x.start-1,x.end).join('\n'),v.url,x.start,x.end);
 }
 const comments=getComments(r,v);
 for(const [index,s] of comments.entries()){
  if(!s.text||!s.page||!s.heading)continue;
  const kind=index?'Tidigare författningskommentar':'Författningskommentar';
  const notice=s.prop==='2020/21:173'&&s.heading==='10 kap. 2 §'?
   ' · Kommentaren fortsätter efter en mellanliggande ikraftträdandebestämmelse på s. 288.':'';
  add('kommentar-'+index,kind,s.heading+' · SFS '+s.sfs,
   'Prop. '+s.prop+', '+page(s)+', avsnitt '+s.section+' · '+s.heading+' · SFS '+s.sfs+notice,s.text,s.url);
  // Identifierade, avgränsade originaltexter i just den visade kommentaren.
  for(const key of (s.sourceRefs||[]).flatMap(ref=>ref[2])){
   const x=data.comment_source_entries[key];
   if(!x||!x.text||x.unverified||!x.page||!x.title||!x.source)continue;
   const type={bill:'Lagförslag',comment:'Annan författningskommentar',council:'Lagrådets yttrande'}[x.kind];
   if(type)add('kalla-'+key,type,x.title,x.source+', '+page(x)+' · '+x.title+
    (x.targetSfs?' · SFS '+x.targetSfs:''),x.text,x.url);
  }
  for(const key of (s.reasonRefs||[]).flatMap(ref=>ref[2])){
   const x=data.comment_reason_sections[key];
   if(!x?.excerpt||x.unverified||x.excerptTruncated||!x.page||!x.title)continue;
   const first=x.excerptPage||x.page;
   const url=x.url.replace(/#page=\d+$/,'#page='+first);
   add('motiv-'+key,'Regeringens överväganden',x.title,
    'Prop. '+x.prop+', '+page({...x,page:first})+' · avsnitt '+x.sec+' · '+x.title,x.excerpt,url);
  }
  const ids=data.prep_index?.[(v.commentKey||r.id)+'/'+s.sfs]||[];
  for(const key of ids){
   const x=data.prep_material[key];
   if(x?.kind!=='council'||!x.page||!x.text||x.summary)continue;
   add('lagrad-'+key,'Lagrådets yttrande',x.heading,x.source+', '+page(x)+' · '+x.heading,sourceBody(x),x.url);
  }
 }
 return rows;
}
function entryKey(x){
 return x.id+'@'+x.date+(x.selection?':utdrag:'+x.selection:x.line?':'+x.line:'');
}
function selectedQuote(r,v,selection,date,note=''){
 const source=quoteChoices(r,v).get(selection);
 if(!source)return null;
 const {name,type,citation,text}=source;
 const entry={id:r.id,sfs:v.sfs,date,selection,label:type+' · '+name,citation,text,note};
 const url=new URL(dateLink(r.id,source.start?'':'~comment',date,source.start));
 url.searchParams.set('utdrag',selection);
 return {entry,key:entryKey(entry),source,href:url.href,original:source.url,
  sourceTitle:source.start?'SFS '+v.sfs:'Original i propositionen',sfs:v.sfs};
}
function openSelection(r,v,params,article){
 const selected=selectedQuote(r,v,params.get('utdrag'),dates.value);
 if(!selected)return null;
 const x=selected.source;
 if((params.get('rad')||'')!==String(x.start||''))return null;
 if(x.start){
  const lines=article.querySelectorAll(':scope > .legal > p');
  for(let n=x.start-1;n<x.end;n++)lines[n].classList.add('aim');
  return lines[x.start-1];
 }
 setCommentOpen(r.id,true);
 const box=document.createElement('section');
 box.className='selected-source panel';
 box.innerHTML='<h4>'+e(selected.entry.label)+'</h4><p>'+e(x.citation)+
  ' · '+orig(x.url,selected.sourceTitle)+'</p><blockquote class="preserve">'+e(x.text)+'</blockquote>'+
  '<button data-act="quote" data-id="'+e(r.id)+'">Citera detta utdrag</button>';
 article.querySelector('.materials').prepend(box);
 return box;
}
function selectedLinkText(item){
 const {entry:x}=item;
 return x.text+'\n\n'+x.label+'\n'+x.citation+'\n'+item.original+plainNotes(notesForQuote(x))+
  '\nLäsvy för '+label(lookup.get(x.id))+' · '+x.date+'\n'+publicReadingLink(item.href);
}
function chooseQuote(r,v,initial){
 const lines=v.text.split('\n'),units=lineUnits(v),rows=quoteChoices(r,v);
 const groups=new Map();
 for(const [key,row] of rows){
  if(!groups.has(row.type))groups.set(row.type,[]);
  groups.get(row.type).push('<option value="'+e(key)+'">'+e(row.name)+'</option>');
 }
 const options=[...groups].map(([type,list])=>'<optgroup label="'+e(type)+'">'+list.join('')+'</optgroup>').join('');
 popup(label(r)+' · citat','<label>Välj textrad, lagrum eller förarbete<select id="line-choice">'+
  '<optgroup label="Textrad i läsaren">'+lines.map((l,i)=>'<option value="'+(i+1)+'">'+(i+1)+'. '+
   e(units[i].title)+' · '+e(l.slice(0,75))+'</option>').join('')+'</optgroup>'+options+
  '</select></label><p class="notice">Kontrollera avgränsningen mot originalet. En textrad är läsarens indelning. Förarbeten citeras för sig.</p>'+
  '<p id="quote-source"></p><blockquote class="preserve" id="line-text"></blockquote><div id="print-notes"></div>'+
  '<label>Egen anteckning<textarea id="line-note"></textarea></label>'+
  '<button id="line-copy">Kopiera citat</button> <button id="line-save">Spara utdrag</button> <button id="line-delete">Ta bort</button>');
 const pick=$('#line-choice'),note=$('#line-note'),date=versionDate(r,v);
 const card=document.getElementById(r.id);
 const chosen=initial||((card.classList.contains('aim')||card.querySelector('.aim'))&&
  new URL(location.href).searchParams.get('utdrag'));
 if(rows.has(chosen))pick.value=chosen;
 else if(card.querySelector('p.aim'))pick.value=card.querySelector('p.aim').dataset.line;
 const current=()=>{
  if(rows.has(pick.value))return selectedQuote(r,v,pick.value,date,note.value);
  const [key,entry]=quoteEntry(r,v,+pick.value,note.value);
  return {key,entry,original:v.url,sourceTitle:'SFS '+v.sfs};
 };
 const drafts=new Map();
 let previous='';
 const draw=()=>{
  if(previous)drafts.set(previous,note.value);
  const {key,entry,original,sourceTitle}=current();
  previous=key;
  $('#quote-source').innerHTML='<strong>'+e(entry.label)+'</strong><br>'+e(entry.citation)+
   ' · '+orig(original,sourceTitle)+'<br>Läsvy '+e(date)+' · SFS '+e(v.sfs);
  $('#line-text').textContent=entry.text;
  $('#print-notes').innerHTML=notesHtml(notesForQuote(entry));
  note.value=drafts.get(key)??saved[key]?.note??'';
  $('#line-delete').hidden=!saved[key];
 };
 pick.onchange=draw;draw();
 $('#line-copy').onclick=()=>copy(rows.has(pick.value)?selectedLinkText(current()):citationText(r,v,+pick.value));
 $('#line-save').onclick=()=>{
  const {key,entry}=current();
  if(saved[key]&&!resolveEntry(saved[key])){
   $('#quote-source').textContent='Äldre utdrag har annan ordalydelse. Det ligger kvar oförändrat.';return;
  }
  if(save({...saved,[key]:entry}))$('#dialog').close();
 };
 $('#line-delete').onclick=()=>{
  const entries={...saved};delete entries[current().key];
  if(save(entries))$('#dialog').close();
 };
}
