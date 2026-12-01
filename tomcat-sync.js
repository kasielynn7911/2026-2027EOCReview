/* Tomcat EOC private score sync; no student names, emails, or Clever identity are collected. */
(function(){
'use strict';
const url='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-eoc-api';
const queueKey='tomcat-eoc-private-outbox-v1';
let activeCode='',flushing=null;
const readQueue=()=>{try{const q=JSON.parse(localStorage.getItem(queueKey)||'[]');return Array.isArray(q)?q:[]}catch{return []}};
const saveQueue=q=>localStorage.setItem(queueKey,JSON.stringify(q));
const show=msg=>{const el=document.querySelector('#sync-status');if(el)el.textContent=msg};
function start({day,block}){
 if(![1,2,3,4,5].includes(Number(day))||![1,3,4,5].includes(Number(block)))return false;
 const raw=prompt('Enter your teacher-issued Tomcat code. Do not enter your name, school ID, or email.');
 if(raw===null)return false;
 const code=String(raw).trim().toUpperCase();
 if(!/^[A-Z0-9-]{4,24}$/.test(code)){alert('Use your 4–24 character teacher-issued code (letters, numbers, hyphens).');return false}
 activeCode=code;flush().catch(()=>{});return true;
}
async function sessionRequest(action,{day,block,leaves}){
 if(!activeCode)throw Error('No check-in code');
 const payload={action,studentCode:activeCode,day:Number(day),block:Number(block)};
 if(action==='pause')payload.leaves=Number(leaves)||0;
 const r=await fetch(url,{method:'POST',mode:'cors',cache:'no-store',credentials:'omit',keepalive:action==='pause',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 if(!r.ok)throw Error('Session connection unavailable ('+r.status+')');
 const response=await r.json();
 if(!response.ok||typeof response.paused!=='boolean'||!Number.isSafeInteger(response.unlockCount)||response.unlockCount<0)throw Error('Session connection not confirmed');
 return response;
}
function sessionStart(v){return sessionRequest('session_start',v)}
function sessionPause(v){return sessionRequest('pause',v)}
function sessionStatus(v){return sessionRequest('session_status',v)}
async function activity({day,block,answered,question}){
 if(!activeCode)return;
 const r=await fetch(url,{method:'POST',mode:'cors',cache:'no-store',credentials:'omit',
   signal:AbortSignal.timeout(6000),headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'activity',studentCode:activeCode,day,block,answered,question})});
 if(!r.ok)throw Error('Progress could not be sent');
}
function code(){return activeCode}
function clear(){activeCode=''}
async function send(item){
 const r=await fetch(url,{method:'POST',mode:'cors',cache:'no-store',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'submit',...item})});
 if(!r.ok){if(r.status===409)throw Error('This code already submitted this day and block.');throw Error('Submission server unavailable ('+r.status+').')}
 const z=await r.json();if(!z.ok||z.submissionId!==item.submissionId)throw Error('Submission not confirmed');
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
 if(!activeCode)throw Error('Enter your student code first');
 if(!Array.isArray(answers)||answers.some(x=>!Number.isInteger(x)))throw Error('Complete all answers first');
 const item={submissionId:crypto.randomUUID(),studentCode:activeCode,day:Number(day),block:Number(block),answers,leaves:Number(leaves)||0};
 const q=readQueue();q.push(item);saveQueue(q);await flush();
 const confirmed=!readQueue().some(x=>x.submissionId===item.submissionId);
 show(confirmed?'Saved to your teacher dashboard ✓':'Saved on this device — waiting to sync. Keep this tab open and reconnect.');
 return confirmed;
}
addEventListener('online',()=>flush().catch(()=>{}));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)flush().catch(()=>{})});
window.TomcatSync={start,code,clear,submit,flush,sessionStart,sessionPause,sessionStatus,activity};
})();