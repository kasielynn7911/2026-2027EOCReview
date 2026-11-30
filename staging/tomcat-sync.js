/* Tomcat score-sync client — staging only, NOT deployed on student pages.
   Requires an authorized private collector endpoint (set window.TOMCAT_COLLECTOR_URL).
   No names, emails, or school IDs are sent. Code is a teacher-issued pseudonym.
   Integrate by calling TomcatSync.start({day,block}) after assignment loads and
   TomcatSync.submit({day,block,answers,score,total,leaves,standards}) after submit.
*/
(function(){
  'use strict';
  const storeKey='tomcat-private-sync-v1';
  const allowedBlocks=new Set([1,3,4]);
  const saved=()=>{try{return JSON.parse(localStorage.getItem(storeKey)||'{}')}catch{return {}}};
  const persist=v=>localStorage.setItem(storeKey,JSON.stringify(v));
  const cleanCode=v=>String(v||'').trim().toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,24);
  const endpoint=()=>String(window.TOMCAT_COLLECTOR_URL||'').trim();
  let running=false;
  async function post(item){
    const url=endpoint();if(!/^https:\/\//.test(url))return false;
    const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(item),mode:'cors',credentials:'omit',cache:'no-store'});
    if(!response.ok)throw new Error('Collector unavailable ('+response.status+')');
    return true;
  }
  async function flush(){
    if(running||!endpoint())return;
    running=true;
    try{
      const db=saved();const items=Array.isArray(db.pending)?db.pending:[];
      for(const item of items.slice()){
        try{await post(item)}catch{break}
        const newer=saved();newer.pending=(newer.pending||[]).filter(x=>x.submissionId!==item.submissionId);persist(newer);
      }
    }finally{running=false}
  }
  function start({day,block}){
    day=Number(day);block=Number(block);
    if(!Number.isInteger(day)||day<1||day>5||!allowedBlocks.has(block))throw Error('Invalid assignment');
    const db=saved();
    const key='block-'+block;
    if(!db[key]){
      const code=cleanCode(prompt('Enter your teacher-issued Tomcat code (not your name or school ID):'));
      if(!/^[A-Z0-9-]{4,24}$/.test(code))return false;
      db[key]=code;persist(db);
    }
    flush().catch(()=>{});
    return true;
  }
  function submit({day,block,answers,score,total,leaves,standards}){
    day=Number(day);block=Number(block);
    const db=saved(),code=db['block-'+block];
    if(!code)throw Error('Student check-in required');
    if(!Array.isArray(answers)||!Number.isInteger(total)||answers.length!==total)throw Error('Invalid answers');
    if(!Number.isInteger(score)||score<0||score>total)throw Error('Invalid score');
    const marker='submitted-'+day+'-'+block;
    if(db[marker])return db[marker];
    const submissionId=(crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2));
    const item={schema:1,submissionId,studentCode:code,day,block,answers,score,total,leaves:Number(leaves)||0,standards:Array.isArray(standards)?standards:[],submittedAt:new Date().toISOString()};
    db.pending=Array.isArray(db.pending)?db.pending:[];
    db.pending.push(item);db[marker]=submissionId;persist(db);
    flush().catch(()=>{});
    return submissionId;
  }
  addEventListener('online',()=>flush().catch(()=>{}));
  window.TomcatSync={start,submit,flush,pendingCount:()=>((saved().pending)||[]).length};
})();
