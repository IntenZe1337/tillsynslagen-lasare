/* Söker hänvisningsord i text som saknar länk. Sökningen är fristående från koden
   som skapar länkarna och används bara av testerna. */
window.olankade=(root,lang)=>{const P={sv:{
 art:/\b[Aa]rtik(?:eln?|larna)\s+\d+[a-z]*/g,punkt:/\b[Pp]unkt(?:en|erna)?\s+\d+/g,led:/(?<!\b[Ee]tt )\b[Ll]ed(?:en|et)?\s+(?:\d+|[a-z](?![\wåäö]))/g,
 bil:/\b[Bb]ilag(?:an?|orna)\s+(?:[IVX]+\b|\d+)/g,str:/\b(?:[Dd]el(?:arna)?|[Aa]vdelning(?:arna)?|[Kk]apitel|[Aa]vsnitt|[Uu]nderavsnitt)\s+(?:[IVX]+\b|\d+|(?:ett|två|tre|fyra|fem|sex|sju|åtta|nio|tio)\b)/g,
 sty:/\b(?:första|andra|tredje|fjärde|femte|sjätte|sjunde|åttonde)(?:\s+(?:och|eller|till)\s+(?:andra|tredje|fjärde|femte|sjätte))?\s+styck(?:et|ena)\b/g,
 akt:/\b(?:\w*förordning(?:en|arna|ar)?|\w*direktiv(?:et|en)?|\w*beslut(?:et)?|\w*rekommendation(?:en)?|riktlinjer(?:na)?)\s+(?:\([^)]{2,14}\)\s*)?(?:nr\s*)?(?:\([^)]{2,14}\)\s*)?\d+\/\d+/g,num:/\b(?:19|20)\d\d\/\d+\/(?:EU|EG|EEG|EC|EEC|EUF|RIF)\b|\b\d+\/(?:19|20)\d\d\b/g,
 skal:/\bskäl(?:en)?\s+\d+/g,eba:/\bEBA\/[A-Z]+(?:\/[A-Z]+)*\/\d{4}\/\d+/g,par:/\b\d+(?: [a-z])? §/g,kap:/\b\d+(?: [a-z])? kap\./g,
 sfs:/\b(?:lagen|förordningen|SFS|FFFS|SOU|Ds|[Pp]rop\.|[Bb]et\.|rskr\.)\s+\(?\d{4}(?:\/\d\d)?:\w*\d+/g},
en:{art:/\bArticles?\s+\d+[a-z]*/g,punkt:/\b[Pp]aragraphs?\s+\(?\d+/g,led:/\b[Pp]oints?\s+(?:\(\w+\)|\d+)/g,bil:/\bAnnex(?:es)?\s+(?:[IVX]+\b|\d+)/g,
 str:/\b(?:Parts?|Titles?|Chapters?|[Ss]ub-?[Ss]ections?|[Ss]ections?)\s+(?:[IVX]+\b|\d+|(?:One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten)\b)/g,sty:/\b(?:first|second|third|fourth|fifth|sixth|seventh)(?:\s+(?:and|or|to)\s+(?:second|third|fourth|fifth|sixth))?\s+sub-?paragraphs?\b/g,
 akt:/\b(?:Regulations?|Directives?|Decisions?|Recommendations?|Guidelines?)\s+(?:\([^)]{2,14}\)\s*)?(?:No\.?\s*)?(?:\([^)]{2,14}\)\s*)?\d+\/\d+/g,num:/\b(?:19|20)\d\d\/\d+\/(?:EU|EG|EEG|EC|EEC)\b|\b\d+\/(?:19|20)\d\d\b/g,
 skal:/\b[Rr]ecitals?\s+\(?\d+/g,eba:/\bEBA\/[A-Z]+(?:\/[A-Z]+)*\/\d{4}\/\d+/g,cp:/\b(?:EBF|BCBS|IFRS|ECB\/\d{4}\/\d+)\s?\d*/g}}[lang];
 const out=[],w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),B='p,td,th,li,h1,h2,h3,h4,figcaption,caption,summary,.pc,.pb,.ast,.dochead,div,dd,dt,blockquote';
 const g=new Map();while(w.nextNode()){const n=w.currentNode,e=n.parentElement;if(e.closest('button,script,style,.chips,.mod,.refNotice,.ecb-notice'))continue;const b=e.closest(B)||root;if(!g.has(b))g.set(b,[]);g.get(b).push(n)}
 for(const [b,ns] of g){let t='',m=[];for(const n of ns){const a=!!n.parentElement.closest('a,.ref,[data-ref],[data-href],[data-law],[data-foot]');m.push([t.length,t.length+n.data.length,a]);t+=n.data}
  for(const [k,re] of Object.entries(P))for(const x of t.matchAll(re)){const s=x.index,e=s+x[0].length;if(m.some(([p,q,a])=>a&&p<e&&s<q))continue;
   out.push({k,q:x[0],c:(t.slice(Math.max(0,s-90),s)+'⟦'+x[0]+'⟧'+t.slice(e,e+70)).replace(/\s+/g,' '),tag:b.tagName+'.'+b.className})}}
 return out};
