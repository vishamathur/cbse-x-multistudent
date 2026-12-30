import {fail} from './util.mjs';
const P2_TTL=10*60*1000;
const P2_HEARTBEAT=2*60*1000;
const p2LockKey=(p,e)=>p+'phase2/jobs/'+e.id;
async function p2Read(b,k){const o=await b.get(k);return {etag:o?.etag??null,value:o?await o.json():null};}
async function p2CAS(b,k,old,v){return !!await b.put(k,JSON.stringify(v),{onlyIf:old.etag?{etagMatches:old.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}});}
function p2LeaseStatus(v,now){return v?.state==='active'&&Number.isFinite(v.expiresAt)&&v.expiresAt>now?'active':v?.state==='active'?'expired':v?.state||'none';}
async function p2ProcessingStatus(bucket,p,e,now=Date.now()){const {value:v}=await p2Read(bucket,p2LockKey(p,e));return {status:p2LeaseStatus(v,now),protocol:v?.protocol??(v?'legacy':null),heartbeatAt:v?.heartbeatAt??null,expiresAt:v?.expiresAt??null,heartbeatEveryMs:P2_HEARTBEAT,leaseTtlMs:P2_TTL,claimRequired:e.state==='ready'&&!e.report,pageActivityBlocksRecovery:false,instruction:'Verified-event lead claims before work; renew every two minutes; pass current generation to scoring roles; never share lease token.'};}
async function p2ClaimJob(b,bucket,p,e,args,now=Date.now()){
 if(e.state!=='ready'||e.report||e.calibration||!e.files?.question?.pages||!e.files?.answer?.pages)return {claimed:false,status:'not_ready_or_already_saved'};
 if(args.eventKey!=='pilot:'+e.id||!await bucket.head(p+'queue/'+e.id))fail('Use the verified pilot queue event ID.',400);
 const k=p2LockKey(p,e),old=await p2Read(bucket,k),state=p2LeaseStatus(old.value,now);
 if(state==='active')return {claimed:false,status:'active',expiresAt:old.value.expiresAt};
 // Page reads are evidence/progress only; the CAS lease is the sole recovery authority.
 const v={state:'active',protocol:'heartbeat-v1',eventKey:args.eventKey,token:crypto.randomUUID(),generation:crypto.randomUUID(),at:now,heartbeatAt:now,expiresAt:now+P2_TTL};
 if(!await p2CAS(bucket,k,old,v))return {claimed:false,status:'concurrent_claim'};
 const [A,B]=await Promise.all([b.get(p+'exams/'+e.id+'/pass-A.json'),b.get(p+'exams/'+e.id+'/pass-B.json')]);
 return {claimed:true,status:'active',leaseToken:v.token,processingGeneration:v.generation,heartbeatAt:v.heartbeatAt,heartbeatEveryMs:P2_HEARTBEAT,expiresAt:v.expiresAt,savedPasses:{A:!!A,B:!!B},instruction:'Only the lead retains the lease token. Give the processingGeneration to blind reviewers and head for writes. Renew every two minutes while working; stop roles on failed renewal or expiry. Resume missing roles only; never repeat saved passes.'};
}
async function p2UpdateJob(bucket,p,e,args,now=Date.now()){
 if(!['renew','release'].includes(args.action))fail('Unknown lease action.');const k=p2LockKey(p,e),old=await p2Read(bucket,k),v=old.value;if(!v||v.token!==args.leaseToken||p2LeaseStatus(v,now)!=='active')return {updated:false,status:'invalid_or_expired_lease'};
 if(args.action==='release'&&!e.report)return {updated:false,status:'unresolved_job_wait_for_expiry',instruction:'An incomplete job is not released early; recovery after the active lease expires; page activity is not a lock.'};
 const next=args.action==='renew'&&!e.report?{...v,heartbeatAt:now,expiresAt:now+P2_TTL}:{...v,state:'complete',expiresAt:now};return {updated:await p2CAS(bucket,k,old,next),status:next.state,heartbeatAt:next.heartbeatAt??null,heartbeatEveryMs:P2_HEARTBEAT,expiresAt:next.expiresAt};
}
// Admission fence: a current generation must authorize each new report/pass write.
 // Existing legacy coordinators are grandfathered only while their original lease is active.
 // Immutable pass/report CAS remains the last line of defence against duplicate writes.
async function p2FenceWrite(bucket,p,e,args,now=Date.now()){
 const k=p2LockKey(p,e);
 for(let attempt=0;attempt<4;attempt++){
  const old=await p2Read(bucket,k),v=old.value;
  if(!v||p2LeaseStatus(v,now)!=='active')fail('Active processing lease required. Claim or recover the verified event before writing.',409);
  if(v.protocol!=='heartbeat-v1')fail('Unsupported lease protocol.',409);
  if(!args.processingGeneration||args.processingGeneration!==v.generation)fail('Stale or missing processing generation; stop and recover via lead.',409);
  // Refresh the lease at accepted write admission, allowing the bounded storage CAS to finish.
  if(await p2CAS(bucket,k,old,{...v,heartbeatAt:now,expiresAt:Math.max(v.expiresAt,now+P2_TTL)}))return;
 }
 fail('Concurrent heartbeat or claim; recheck active lease before writing.',409);
}

export {p2ClaimJob as claimJob,p2UpdateJob as updateJob,p2FenceWrite as fenceWrite,p2ProcessingStatus as processingStatus};
