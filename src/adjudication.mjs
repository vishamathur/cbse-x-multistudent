import {fail,clean} from './util.mjs';
function creditDiff(a,b){
 const signature=r=>JSON.stringify([r.evidence.normalize("NFC").replace(/\s+/g," "),r.units?.map(u=>[u.name,u.max,u.awarded])]);
 return signature(a)!==signature(b);
}
function alignedRows(report){
 const seen=new Set();
 const rows=report.rows.map(row=>{
  const raw=row.question.trim();
  const label=raw.replace(/^q(?:uestion)?[. ]*(?=\d)/i,'').replace(/\s+/g,'')
   .replace(/^(\d+)(?:OR|\(OR\))(?=$|\([a-zivx]+\)$)/i,'$1(OR)');
  const match=/^(\d+)(?:\(([a-z]|[ivx]+)\)|([a-z]|[ivx]+))$/i.exec(label);
  const question=match?match[1]+'('+(match[2]||match[3]).toLowerCase()+')':label;
  if(seen.has(question))fail('Duplicate question part: '+question,409);
  seen.add(question);
  return question===raw?row:{...row,question,printedLabel:raw};
 });
 return {...report,rows};
}

function validateFinal(comparison,r,headModel){if(!comparison.ready)fail('Two independent examiner passes are required before final report');if(!clean(headModel,100)||comparison.models.some(m=>m.toLowerCase()===headModel.trim().toLowerCase()))fail('A distinct actual head examiner model is required');const [a,b]=comparison.passes;if(!r.policyId||a.policyId!==r.policyId||b.policyId!==r.policyId)fail("Inconsistent examiner policies");const am=new Map(a.rows.map(v=>[v.question,v])),bm=new Map(b.rows.map(v=>[v.question,v]));for(const v of r.rows){const x=am.get(v.question),y=bm.get(v.question);const differs=!x||!y||comparison.disagreements.includes(v.question)||creditDiff(v,x)||v.rule!==x.rule||v.status!==x.status||v.awarded!==x.awarded||v.max!==x.max||v.sourceUrl!==x.sourceUrl||v.sourcePage!==x.sourcePage||v.sourceQuestion!==x.sourceQuestion||x.sourceSha256!==v.sourceSha256||v.questionPage!==x.questionPage||JSON.stringify(v.answerPages)!==JSON.stringify(x.answerPages);if(differs&&!v.adjudication)fail('Head examiner must explain resolution for differing row '+v.question+'; unsupported rows must be held.');}const ids=new Set(r.rows.map(x=>x.question));
 const omitted=[...new Set([...am.keys(),...bm.keys()])].filter(q=>!ids.has(q));
 for(const q of omitted){
  const note=r.paperVerification||'';
  if(!note.includes('['+q+']')||!r.rows.some(row=>row.adjudication?.includes('['+q+']')&&/choice|alternative|extra question|renumber|merged|split/i.test(row.adjudication)))fail('Account for omitted ['+q+'] in paperVerification and cite it in the replacement row adjudication with the choice or renumbering reason.');
 }
}

export function comparePasses(A,B){
 if(!A||!B||!clean(A.model,100)||!clean(B.model,100)||A.model.toLowerCase()===B.model.toLowerCase())fail('Distinct reviewer identities required');
 const a=alignedRows(A.report),b=alignedRows(B.report);
 if(!a.policyId||a.policyId!==b.policyId)fail('Consistent pinned policy required');
 const am=new Map(a.rows.map(v=>[v.question,v])),bm=new Map(b.rows.map(v=>[v.question,v]));
 const keys=[...new Set([...am.keys(),...bm.keys()])];
 const diff=(x,y)=>!x||!y||creditDiff(x,y)||['rule','status','awarded','max','sourceUrl','sourcePage','sourceQuestion','sourceSha256','questionPage'].some(k=>x[k]!==y[k])||JSON.stringify(x.answerPages)!==JSON.stringify(y.answerPages);
 return {ready:true,models:[A.model,B.model],passes:[a,b],disagreements:keys.filter(q=>diff(am.get(q),bm.get(q)))};
}
export function finalize(comparison,report,model){
 const r=alignedRows(report);validateFinal(comparison,r,model);
 if(!r.rows.length||r.rows.some(x=>!Number.isFinite(x.max)||!Number.isFinite(x.awarded)||x.max<=0||x.awarded<0||x.awarded>x.max||x.status!=='scored'))fail('Incomplete or invalid marks; hold for review');
 return {...r,total:r.rows.reduce((a,x)=>a+x.awarded,0),maximum:r.rows.reduce((a,x)=>a+x.max,0)};
}
