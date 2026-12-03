/* Tomcat EOC private score sync; student check-in uses a first name and a browser-generated ID. */
(function(){
'use strict';
const url='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-eoc-api';
const queueKey='tomcat-eoc-private-outbox-v1';
const firstNamePattern=/^\p{L}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*$/u;
let activeCode='',activeFirstName='',flushing=null;
const readQueue=()=>{try{const q=JSON.parse(localStorage.getItem(queueKey)||'[]');return Array.isArray(q)?q:[]}catch{return []}};
const saveQueue=q=>localStorage.setItem(queueKey,JSON.stringify(q));
const show=msg=>{const el=document.querySelector('#sync-status');if(el)el.textContent=msg};
function start({day,block}){
 if(![1,2,3,4,5,6,7].includes(Number(day))||![1,3,4,5].includes(Number(block)))return false;
 const identityKey='tomcat-first-name-'+day+'-'+block;
 let identity;
 const account=window.tomcatStudent?.account();
 if(account){
   identity={code:account.id.replaceAll('-','').slice(0,24).toUpperCase(),firstName:account.firstName};
   activeCode=identity.code;activeFirstName=identity.firstName;
   flush().catch(()=>{});
   return true;
 }
 try{identity=JSON.parse(sessionStorage.getItem(identityKey)||'null')}catch{}
 if(!identity || !/^[A-Z0-9-]{4,24}$/.test(identity.code) || !firstNamePattern.test(identity.firstName)){
   const raw=prompt('Enter your first name only.');
   if(raw===null)return false;
   const firstName=raw.trim().normalize('NFC');
   if(firstName.length>40||!firstNamePattern.test(firstName)){
     alert('Enter one first name. Hyphens and apostrophes are allowed.');
     return false;
   }
   const prefix='tomcat-'+day+'-'+block+'-';
   const oldKeys=Object.keys(sessionStorage).filter(k=>k.startsWith(prefix)&&/^[A-Z0-9-]{4,24}$/.test(k.slice(prefix.length)));
   const savedKey=identityKey+'-'+firstName.toLowerCase();
   try{
     const previous=localStorage.getItem(savedKey);
     const code=/^[A-Z0-9-]{4,24}$/.test(previous||'')?previous
       :oldKeys.length===1?oldKeys[0].slice(prefix.length)
       :'ST-'+crypto.randomUUID().replaceAll('-','').slice(0,20).toUpperCase();
     identity={code,firstName};
     localStorage.setItem(savedKey,code);
     sessionStorage.setItem(identityKey,JSON.stringify(identity));
   }catch{alert('Enable browser storage to keep your answers and check-in.');return false}
 }
 activeFirstName=identity.firstName;
 const {code}=identity;
 activeCode=code;flush().catch(()=>{});return true;
}
async function sessionRequest(action,{day,block,leaves,draft}){
 if(!activeCode)throw Error('Check in first');
 const payload={action,studentCode:activeCode,day:Number(day),block:Number(block)};
 if(action==='pause'){payload.leaves=Number(leaves)||0;payload.draft=draft;}
 if(action==='session_start')payload.firstName=activeFirstName;
 const r=await fetch(url,{method:'POST',mode:'cors',cache:'no-store',credentials:'omit',keepalive:action==='pause',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 if(!r.ok)throw Error('Session connection unavailable ('+r.status+')');
 const response=await r.json();
 if(!response.ok||typeof response.paused!=='boolean'||!Number.isSafeInteger(response.unlockCount)||response.unlockCount<0)throw Error('Session connection not confirmed');
 return response;
}
function sessionStart(v){return sessionRequest('session_start',v)}
function sessionPause(v){return sessionRequest('pause',v)}
function sessionStatus(v){return sessionRequest('session_status',v)}
async function activity({day,block,answered,question,draft}){
 if(!activeCode)return;
 const r=await fetch(url,{method:'POST',mode:'cors',cache:'no-store',credentials:'omit',
   signal:AbortSignal.timeout(6000),headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'activity',studentCode:activeCode,day,block,answered,question,draft})});
 if(!r.ok)throw Error('Progress could not be sent');
}
function code(){return activeCode}
function firstName(){return activeFirstName}
async function send(item){
 const r=await fetch(url,{method:'POST',mode:'cors',cache:'no-store',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({...item,action:Number(item.day)>=6?'submit_packet':'submit'})});
 if(!r.ok){if(r.status===409)throw Error('This code already has a submission for this day and class.');throw Error('Submission server unavailable ('+r.status+').')}
 const z=await r.json();if(!z.ok||z.submissionId!==item.submissionId)throw Error('Submission not confirmed');
 document.dispatchEvent(new CustomEvent('tomcat-worksheet-saved',{detail:{item,grades:z.reviewGrades}}));
}
async function flush(){
 if(flushing)return flushing;
 flushing=(async()=>{for(const item of readQueue()){
  try{await send(item);saveQueue(readQueue().filter(x=>x.submissionId!==item.submissionId))}
  catch(err){show('Saved on this device but not yet in the teacher dashboard. '+(err.message||'Retry when connected.'));break}
 }})();
 try{await flushing}finally{flushing=null}
}
async function submit({day,block,answers,leaves}){
 if(!activeCode)throw Error('Check in with your first name first');
 if(!Array.isArray(answers)||(Number(day)<6&&answers.some(x=>!Number.isInteger(x))))throw Error('Complete all answers first');
 const item={submissionId:crypto.randomUUID(),studentCode:activeCode,day:Number(day),block:Number(block),answers,leaves:Number(leaves)||0};
 const q=readQueue();q.push(item);saveQueue(q);await flush();
 const confirmed=!readQueue().some(x=>x.submissionId===item.submissionId);
 show(confirmed?'Saved to your teacher dashboard ✓':'Saved on this device — waiting to sync. Keep this tab open and reconnect.');
 return confirmed;
}
addEventListener('online',()=>flush().catch(()=>{}));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)flush().catch(()=>{})});
window.TomcatSync={start,code,firstName,submit,flush,sessionStart,sessionPause,sessionStatus,activity};
})();
