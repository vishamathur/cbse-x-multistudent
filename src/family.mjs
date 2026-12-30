import {fail,clean,json} from './util.mjs';
import {guardTextFlags} from './guardrails.mjs';
// Public information page, verified account enrollment requests, owner-approved private memberships.
// Registry is a CAS-protected object; approval does not establish a legal guardian relationship.
const pilotRegistryKey='families-reference/v1/memberships.json';
const pilotEmail=v=>typeof v==='string'?v.trim().toLowerCase():'';
const pilotValidEmail=v=>/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v)&&v.length<=254;
const identities=new WeakMap();
// The adapter must verify the session before binding identity; no raw HTTP identity headers are accepted.
export function bindVerifiedIdentity(req,identity){identities.set(req,Object.freeze({id:identity?.id,email:pilotEmail(identity?.email)}));return req;}
const pilotIdentity=req=>identities.get(req)||{};
function pilotAdmin(req,env){const i=pilotIdentity(req);return !!i.id&&!!env.PILOT_ADMIN_EMAIL&&i.email===pilotEmail(env.PILOT_ADMIN_EMAIL);}
async function pilotRegistry(b){const o=await b.get(pilotRegistryKey);return {etag:o?.etag??null,data:o?await o.json():{families:[],members:[]}};}
async function pilotWrite(b,old){if(!await b.put(pilotRegistryKey,JSON.stringify(old.data),{onlyIf:old.etag?{etagMatches:old.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}}))fail('Membership changed. Refresh and retry.',409);}
function pilotSeats(reg,i){return reg.members.filter(m=>m.email===i.email&&m.accountId===i.id&&m.active===true);}
function pilotChild(reg,id){for(const f of reg.families){const child=f.children.find(c=>c.id===id);if(child)return {family:f,child};}return null;}
function pilotPrefix(f,c){return 'families-reference/v1/families/'+f.id+'/students/'+c.id+'/';}
function pilotMemberships(reg,i){return pilotSeats(reg,i).flatMap(m=>{const f=reg.families.find(x=>x.id===m.familyId);return f?f.children.filter(c=>m.role==='guardian'||c.id===m.childId).map(c=>({id:c.id,name:c.name,role:m.role,familyId:f.id,notifications:m.notifications===true})):[];});}
async function pilotScope(req,env,selected,examiner=false){
 const i=pilotIdentity(req);if(!i.id||!pilotValidEmail(i.email))fail('Sign in with your invited account.',401);
 const {data}=await pilotRegistry(env.BUCKET);
 if(examiner){if(!pilotAdmin(req,env))fail('Examiner access only.',403);const seat=pilotChild(data,selected);if(!seat)fail('Student scope required.',404);return {...seat,prefix:pilotPrefix(seat.family,seat.child),role:'examiner'};}
 const seats=pilotMemberships(data,i);const s=selected?seats.find(x=>x.id===selected):seats[0];if(!s)fail('Accept your family invitation first.',403);
 const seat=pilotChild(data,s.id);return {...seat,prefix:pilotPrefix(seat.family,seat.child),role:s.role};
}
async function pilotOnboarding(req,env){
 const i=pilotIdentity(req);if(!i.id||!pilotValidEmail(i.email))fail('Sign in with your invited account.',401);
 const old=await pilotRegistry(env.BUCKET),reg=old.data,admin=pilotAdmin(req,env);
 const requests=reg.requests||[];
 if(req.method==='GET')return json({admin,verifiedEmail:i.email,request:requests.filter(r=>r.guardianAccountId===i.id&&r.guardianEmail===i.email).at(-1)?(({id,status,createdAt,children})=>({id,status,createdAt,children}))(requests.filter(r=>r.guardianAccountId===i.id&&r.guardianEmail===i.email).at(-1)):null,children:pilotMemberships(reg,i),invitations:reg.members.filter(m=>m.email===i.email&&!m.accountId&&m.active).map(m=>({id:m.id,role:m.role,guardianReady:m.role==='guardian'||reg.members.some(g=>g.familyId===m.familyId&&g.role==='guardian'&&g.active&&g.accountId),children:reg.families.find(f=>f.id===m.familyId)?.children.filter(c=>m.role==='guardian'||m.childId===c.id).map(c=>({name:c.name}))||[]})),...(admin?{requests:requests.filter(r=>r.status==='pending').map(({guardianAccountId,mailDelivery,...r})=>({...r,mailDelivery:{state:mailDelivery?.state||'pending'}})),families:reg.families.map(f=>({id:f.id,children:f.children,members:reg.members.filter(m=>m.familyId===f.id).map(({accountId,...m})=>({...m,accepted:!!accountId}))}))}:{})});
 if(req.method!=='POST'||req.headers.get('origin')!==new URL(req.url).origin)fail('Use the private site.',403);
 const a=await req.json();
 if(!a||typeof a!=='object')fail('Invalid onboarding request.');
 if(a.action==='requestFamily'){
  // The guardian email and account ID can only come from verified trusted identity, not supplied input.
  if(a.guardianConfirmed!==true||a.consent!==true)fail('Confirm that you are the parent or legal guardian and consent to participation.');
  if(reg.members.some(m=>m.active&&(m.email===i.email||m.accountId===i.id)))fail('Use your existing family invitation or workspace.',409);
  if(requests.some(r=>r.status==='pending'&&(r.guardianEmail===i.email||r.guardianAccountId===i.id)))fail('Your family request is already pending.',409);
  if(requests.filter(r=>r.guardianAccountId===i.id&&Date.now()-Date.parse(r.createdAt)<86400000).length>=2)fail('Daily enrollment request limit reached.',429);
  const children=Array.isArray(a.children)?a.children:[];
  if(children.length<1||children.length>5)fail('Enter 1–5 children.');
  const identified=children.map(c=>({name:clean(c?.name,80),email:pilotEmail(c?.email)}));
  if(identified.some(c=>!c.name||!pilotValidEmail(c.email)||guardTextFlags(c.name).length))fail('Enter each student name and a valid distinct email.');
  const all=[i.email,...identified.map(c=>c.email)];
  const occupied=reg.members.filter(m=>m.active).map(m=>m.email);
  if(new Set(all).size!==all.length||all.some(email=>occupied.includes(email)))fail('Use distinct available addresses, or contact the owner for assistance.',409);
  const pending=requests.filter(r=>r.status==='pending');
  if(pending.length>=250)fail('New family requests are temporarily full. Please try again later.',503);
  const record={id:crypto.randomUUID(),guardianEmail:i.email,guardianAccountId:i.id,children:identified,guardianConfirmed:true,consentVersion:'family-privacy-example-v2',consentAt:new Date().toISOString(),createdAt:new Date().toISOString(),notifications:a.notifications===true,status:'pending'};
  reg.requests??=[];reg.requests.push(record);await pilotWrite(env.BUCKET,old);return json({requested:true,status:'pending',id:record.id},201);
 }
 if(a.action==='reviewFamilyRequest'){
  if(!admin)fail('Project owner only.',403);
  const r=requests.find(x=>x.id===a.requestId);
  if(!r||r.status!=='pending'||!['approve','reject'].includes(a.decision))fail('Pending request not found or already reviewed.',409);
  if(a.decision==='reject'){r.status='rejected';r.reviewedAt=new Date().toISOString();await pilotWrite(env.BUCKET,old);return json({status:r.status})}
  const all=[r.guardianEmail,...r.children.map(c=>c.email)];
  if(reg.members.some(m=>m.active&&(all.includes(m.email)||m.accountId===r.guardianAccountId)))fail('A requested address is already linked to a family. Resolve the conflict before approval.',409);
  const family={id:crypto.randomUUID(),children:r.children.map(c=>({id:crypto.randomUUID(),name:c.name}))};
  reg.families.push(family);
  reg.members.push({id:crypto.randomUUID(),familyId:family.id,childId:null,email:r.guardianEmail,role:'guardian',active:true,accountId:r.guardianAccountId,acceptedAt:r.consentAt,consentVersion:r.consentVersion,notifications:r.notifications===true},...r.children.map((c,n)=>({id:crypto.randomUUID(),familyId:family.id,childId:family.children[n].id,email:c.email,role:'student',active:true,accountId:null,notifications:false})));
  r.status='approved';r.reviewedAt=new Date().toISOString();r.familyId=family.id;await pilotWrite(env.BUCKET,old);
  return json({status:'approved',familyId:family.id,delivery:'Not sent; share the public Site link with the nominated student.'});
 }
 if(a.action==='createFamily'){
  if(!admin)fail('Examiner administrator only.',403);
  const guardian=pilotEmail(a.guardianEmail),children=Array.isArray(a.children)?a.children:[];
  if(!pilotValidEmail(guardian)||children.length<1||children.length>5)fail('Enter a guardian email and 1–5 children.');
  const identified=children.map(c=>({name:clean(c.name,80),email:pilotEmail(c.email)}));
  if(identified.some(c=>!c.name||!pilotValidEmail(c.email)))fail('Enter each student name and email.');
  const all=[guardian,...identified.map(c=>c.email)];if(new Set(all).size!==all.length||reg.members.some(m=>m.active&&all.includes(m.email)))fail('Use distinct unregistered addresses.',409);
  const family={id:crypto.randomUUID(),children:identified.map(c=>({id:crypto.randomUUID(),name:c.name}))};
  reg.families.push(family);
  const invite=(email,role,childId=null)=>({id:crypto.randomUUID(),familyId:family.id,childId,email,role,active:true,accountId:null,notifications:false});
  reg.members.push(invite(guardian,'guardian'),...identified.map((c,n)=>invite(c.email,'student',family.children[n].id)));
  await pilotWrite(env.BUCKET,old);return json({familyId:family.id,invitationEmails:all,delivery:'Not sent; share the public site link with each recipient. Each must sign in using the invited email.'},201);
 }
 if(a.action==='addGuardian'){
  if(!admin)fail('Examiner administrator only.',403);
  const family=reg.families.find(f=>f.id===a.familyId),email=pilotEmail(a.email);
  if(!family||!pilotValidEmail(email)||reg.members.some(m=>m.active&&m.email===email))fail('Invalid or duplicate guardian.',409);
  reg.members.push({id:crypto.randomUUID(),familyId:family.id,childId:null,email,role:'guardian',active:true,accountId:null,notifications:false});await pilotWrite(env.BUCKET,old);return json({invitationEmail:email,delivery:'Not sent'});
 }
 if(a.action==='accept'){
  const m=reg.members.find(m=>m.id===a.invitationId&&m.email===i.email&&m.active);
  if(!m||m.accountId&&m.accountId!==i.id)fail('Invitation not available.',403);
  if(a.consent!==true)fail('Confirm participation and privacy terms.');
  if(m.role==='student'&&!m.accountId&&!reg.members.some(g=>g.familyId===m.familyId&&g.role==='guardian'&&g.active&&g.accountId))fail('Your parent or guardian must accept their invitation before you can join.',409);
  m.accountId=i.id;m.acceptedAt??=new Date().toISOString();m.consentVersion='family-privacy-example-v1';m.notifications=a.notifications===true;await pilotWrite(env.BUCKET,old);return json({accepted:true});
 }
 if(a.action==='preferences'){
  const m=pilotSeats(reg,i).find(x=>x.id===a.invitationId)||pilotSeats(reg,i)[0];if(!m)fail('Accept invitation first.',403);
  if(typeof a.notifications!=='boolean')fail('Choose email preference.');
  m.notifications=a.notifications;await pilotWrite(env.BUCKET,old);return json({notifications:m.notifications});
 }
 if(a.action==='revoke'){
  if(!admin)fail('Examiner administrator only.',403);
  const m=reg.members.find(m=>m.id===a.invitationId);if(!m)fail('Membership not found.',404);m.active=false;m.notifications=false;await pilotWrite(env.BUCKET,old);return json({revoked:true});
 }
 fail('Unknown onboarding action.',404);
}
async function pilotRecipients(env,p,group){
 const {data:r}=await pilotRegistry(env.BUCKET),f=r.families.find(f=>f.children.some(c=>pilotPrefix(f,c)===p)),c=f?.children.find(c=>pilotPrefix(f,c)===p);
 if(!c)return [];
 return [...new Set(r.members.filter(m=>m.familyId===f.id&&m.active&&m.accountId&&m.notifications&&(group==='student'?m.role==='student'&&m.childId===c.id:m.role==='guardian')).map(m=>m.email))].sort();
}

export {pilotOnboarding as onboard,pilotScope as requireScope,pilotRecipients as recipients};
