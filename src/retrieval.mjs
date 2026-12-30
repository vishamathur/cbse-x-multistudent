const courses={'041':'Mathematics Standard','101':'English Communicative','085':'Hindi Course B','086':'Science','087':'Social Science'};

// Each index is built lazily once per year for a caller-supplied shared corpus.
export function createRetriever(documents){
 if (!Array.isArray(documents)||new Set(documents.map(d=>d.id)).size!==documents.length||documents.some(d=>!d.id||!courses[d.subject]||!Array.isArray(d.pages)||!d.pages.every(p=>typeof p==='string')||!/^https:\/\//.test(d.url))) throw Error('Invalid or duplicate corpus record');
 documents=structuredClone(documents);
const commonWords=new Set('the of a an and or to for are that this from on as at with by in is it how what which explain give find question marks section class cbse में को का की के एक है और से पर हैं'.split(' '));
// Search-only normalisation. Never rewrite excerpts or use search as a score.
function lexical(s){
 return String(s).normalize('NFKC').toLowerCase().replace(/[−–]/g,'-').replace(/(\d|[a-z])\s*\^\s*(\d)/g,'$1$2')
 .replaceAll('ववषयवस्तु','विषयवस्तु').replaceAll('िाषा','भाषा').replaceAll('शुद्िता','शुद्धता').replaceAll('भशक्षा','शिक्षा').replaceAll('दैमनक','दैनिक').replaceAll('महमोंदी','हिंदी').replaceAll('ववज्ञापन','विज्ञापन').replaceAll('लघु कर्था','लघु कथा');
}
function words(s){
 return (lexical(s).match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu)||[]).filter(w=>!commonWords.has(w)&&w.length<72);
}
const pageKinds=['sample-question-paper','sample-marking-scheme','curriculum'];
pageKinds.push('practice-question-paper','practice-marking-scheme');
const allPages=Object.fromEntries(documents.map(d=>[d.id,{code:d.subject,pages:d.pages}]));
const KB_BY_ID=new Map(documents.map(d=>[d.id,d]));
const pageLookups=new Map();
function loadPages(year='2026-27'){
 if(pageLookups.has(year))return pageLookups.get(year);
 const pages=[],postings=new Map();
 let total=0;
 for(const [id,doc] of Object.entries(allPages)){
  const src=KB_BY_ID.get(id);
  if(!src||src.year!==year||!pageKinds.includes(src.kind)||src.status!=='linked'||src.subject!==doc.code)continue;
  doc.pages.forEach((text,i)=>{
   const tokens=words(text),pos=pages.length;
   if(tokens.length<5)return;
   pages.push({id,year:src.year,code:doc.code,page:i+1,length:tokens.length,kind:src.kind});
   total+=tokens.length;
   for(const token of tokens){
    if(!postings.has(token))postings.set(token,new Map());
    const counts=postings.get(token);
    counts.set(pos,(counts.get(pos)||0)+1);
   }
  });
 }
 const index={pages,postings,mean:total/Math.max(1,pages.length)};
 pageLookups.set(year,index);return index;
}
function pageSearch(a={}){
 
 const code=String(a.subject||''),kind=a.kind||'all',year=String(a.year||'2026-27').replace(/[–—]/g,'-');
 const query=String(a.query||'').slice(0,450).trim();
 const terms=[...new Set(words(query))].slice(0,24);
 const none={matches:[],notice:'No matching indexed page. Do not infer marks.'};
 if(!terms.length||!courses[code]||!year||(kind!=='all'&&!pageKinds.includes(kind)))return none;
 const {pages,postings,mean}=loadPages(year),scores=new Map();
 for(const term of terms){
  const hits=postings.get(term);if(!hits)continue;
  const idf=Math.log(1+(pages.length-hits.size+0.5)/(hits.size+0.5));
  for(const [pos,f] of hits){
   const doc=pages[pos];
   if(doc.year!==year||(code&&doc.code!==code)||(kind!=='all'&&doc.kind!==kind))continue;
   const s=scores.get(pos)||{rank:0,found:0};
   s.rank+=idf*f*2.2/(f+1.2*(0.25+0.75*doc.length/mean));s.found++;
   scores.set(pos,s);
  }
 }
 const candidates=[];
 for(const [pos,s] of scores){
  if(s.found<Math.ceil(terms.length*0.5))continue;
  const doc=pages[pos],str=allPages[doc.id].pages[doc.page-1].toLowerCase();
  const normalized=lexical(str),needle=lexical(query);
  if(normalized.includes(needle))s.rank*=1.45;
  if(/[=²³√^]/.test(query)&&normalized.replace(/\s/g,'').includes(needle.replace(/\s/g,'')))s.rank*=2;
  if(terms.length>1&&terms.some(t=>{const i=normalized.indexOf(t);return i>=0&&terms.every(x=>normalized.slice(i,i+120).includes(x))}))s.rank*=1.12;
  // Rerank within the course and document filter. Prefer ordered phrases over scattered terms.
  const adjacent=terms.slice(1).filter((term,i)=>normalized.includes(terms[i]+' '+term)).length;
  const phraseBoost=1+0.12*adjacent/Math.max(1,terms.length-1);
  candidates.push({pos,rank:s.rank*s.found/terms.length*phraseBoost});
 }
 const matches=candidates.sort((a,b)=>b.rank-a.rank||a.pos-b.pos).slice(0,Math.min(5,Math.max(1,Number(a.limit)||3))).map(({pos})=>{
  const d=pages[pos],src=KB_BY_ID.get(d.id),text=allPages[d.id].pages[d.page-1],low=text.toLowerCase();
  let index=low.indexOf(query.toLowerCase());
  if(index<0){
   const locs=terms.map(t=>low.indexOf(t)).filter(i=>i>=0);
   index=locs.sort((x,y)=>locs.filter(i=>Math.abs(i-y)<110).length-locs.filter(i=>Math.abs(i-x)<110).length)[0]||0;
  }
  const start=Math.max(0,index-40);
  return {pairId:src.pairId,edition:src.edition,supplementary:!!src.pairId,context:{year:src.year,course:courses[d.code],document:src.kind,page:d.page},matchedTerms:terms.filter(t=>lexical(text).includes(t)),sourceId:d.id,subject:d.code,kind:d.kind,page:d.page,url:src.url+'#page='+d.page,excerpt:d.code==='085'?'Inspect the original Hindi PDF. Extracted text may be distorted.':(start?'…':'')+text.slice(start,start+136)+(text.length>start+136?'…':'')};
 });
 return matches.length?{matches,notice:'Search leads only. Verify source provenance, question, edition and page before marking.'}:none;
}

 return {search:pageSearch};
}
