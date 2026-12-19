'use strict';
(() => {
// ZIP, XML-escaping och nedladdning från IRK:s app/reader.js (87ab1e8).
function dl(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(u){let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=CRC[(c^u[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
function zip(files){
  const enc=new TextEncoder(),parts=[],cd=[];let off=0;
  const u16=n=>[n&255,(n>>>8)&255],u32=n=>[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];
  files.forEach(([name,str])=>{const nm=enc.encode(name),data=str instanceof Uint8Array?str:enc.encode(str),c=crc32(data);
    const lh=new Uint8Array([...u32(0x04034b50),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(c),...u32(data.length),...u32(data.length),...u16(nm.length),...u16(0)]);
    parts.push(lh,nm,data);
    cd.push(new Uint8Array([...u32(0x02014b50),...u16(20),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(c),...u32(data.length),...u32(data.length),...u16(nm.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(off)]),nm);
    off+=lh.length+nm.length+data.length});
  const cdl=cd.reduce((s,x)=>s+x.length,0);
  const end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(cdl),...u32(off),...u16(0)]);
  return new Blob([...parts,...cd,end],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
function xe(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'')}

window.tillsynWord=()=>{
 const ns='http://schemas.openxmlformats.org/';
 const office=ns+'officeDocument/2006/relationships';
 const packageRels=ns+'package/2006/relationships';
 const files=[],rels=[],footnotes=[];
 const superscript='<w:rPr><w:vertAlign w:val="superscript"/></w:rPr>';
 function sourceNote(n){
  const id=footnotes.length+1;
  const text=n.title+' ('+n.subject+') · '+n.text;
  footnotes.push('<w:footnote w:id="'+id+'"><w:p><w:r>'+superscript+
   '<w:footnoteRef/></w:r><w:r><w:t xml:space="preserve"> '+xe(text)+
   '</w:t></w:r></w:p></w:footnote>');
  return '<w:r>'+superscript+'<w:footnoteReference w:id="'+id+'"/></w:r>';
 }
 const para=(text,style='')=>'<w:p><w:r><w:rPr>'+style+'</w:rPr><w:t xml:space="preserve">'+xe(text)+'</w:t></w:r></w:p>';
 const link=(label,url)=>{
  const id='rId'+(rels.length+1);
  rels.push('<Relationship Id="'+id+'" Type="'+office+'/hyperlink" Target="'+xe(url)+'" TargetMode="External"/>');
  return '<w:p><w:hyperlink r:id="'+id+'"><w:r><w:rPr><w:color w:val="145E52"/><w:u w:val="single"/></w:rPr>'+
   '<w:t>'+xe(label+' · '+url)+'</w:t></w:r></w:hyperlink></w:p>';
 };
 const body=Object.values(saved).map(x=>{
  const target=resolveEntry(x);
  const title=target?.entry?.label||x.label;
  const source=target?.entry?.citation||x.citation;
  const notes=target?notesForQuote(x).map(sourceNote).join('<w:r><w:tab/></w:r>'):'';
  return [
   para(title,'<w:b/><w:color w:val="145E52"/><w:sz w:val="26"/>'),
   ...x.text.split('\n').map(line=>para(line)),
   para(source,'<w:i/>').replace('</w:p>',notes+'</w:p>'),
   para('Läsvy för '+(lookup.has(x.id)?label(lookup.get(x.id)):x.id)+' · '+x.date+
    (x.sfs?' · SFS '+x.sfs:''),'<w:i/>'),
   target?link(target.sourceTitle||'SFS '+target.sfs,target.original)+
    link('Till läsvyn',publicReadingLink(target.href)):
    para('Sparat utdrag utan verifierad koppling till den här läsaren.'),
   ...(x.note?[para('Egen anteckning','<w:b/>'),...x.note.split('\n').map(line=>para(line))]:[]),para('')
  ].join('');
 }).join('');
 if(footnotes.length){
  rels.push('<Relationship Id="rFootnotes" Type="'+office+'/footnotes" Target="footnotes.xml"/>');
  files.push(['word/footnotes.xml','<w:footnotes xmlns:w="'+ns+'wordprocessingml/2006/main">'+
    '<w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote>'+
    '<w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>'+
    footnotes.join('')+'</w:footnotes>']);
 }
 files.push(
  ['[Content_Types].xml','<Types xmlns="'+ns+'package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    (footnotes.length?'<Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/>':'')+
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
  ['_rels/.rels','<Relationships xmlns="'+packageRels+'">'+
    '<Relationship Id="rId1" Type="'+office+'/officeDocument" Target="word/document.xml"/></Relationships>'],
  ['word/document.xml','<w:document xmlns:w="'+ns+'wordprocessingml/2006/main" xmlns:r="'+office+'">'+
    '<w:body>'+body+'<w:sectPr/></w:body></w:document>'],
  ['word/_rels/document.xml.rels','<Relationships xmlns="'+packageRels+'">'+rels.join('')+'</Relationships>']
 );
 dl(zip(files),'tillsynslagen-utdrag.docx');
};
})();
