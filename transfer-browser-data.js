const message = document.getElementById('message');
const target = new URLSearchParams(location.search).get('to');
const requestId = new URLSearchParams(location.search).get('request');
const trusted = ['https://www.theteachersdashboard.com', 'https://project-dashboard-pilot.onrender.com'];
const bucket = /^\/2026-2027EOCReview\/teacher\.html:[1345]$/;
const appearanceKey = 'tomcat-ms-young-appearance-v1';

async function records() {
  const db = await new Promise((resolve,reject)=>{
    const request=indexedDB.open('teacher-makeup-log',1);
    request.onupgradeneeded=()=>{
      request.result.createObjectStore('records',{keyPath:'id'}).createIndex('bucket','bucket');
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  try {
    return await new Promise((resolve,reject)=>{
      const query=db.transaction('records').objectStore('records').getAll();
      query.onsuccess=()=>resolve(query.result.filter(row=>bucket.test(row.bucket)));
      query.onerror=()=>reject(query.error);
    });
  } finally {db.close();}
}

async function send() {
  if (!window.opener || !trusted.includes(target) || !/^[a-f0-9-]{36}$/i.test(requestId||'')) {
    message.textContent='Start the transfer from your new owner dashboard.';
    return;
  }
  const reply = payload=>window.opener.postMessage({ requestId, ...payload },target);
  try {
    const token=localStorage.getItem('tomcat-teacher-browser-v1');
    if (!/^[a-f0-9]{64}$/.test(token||'')) throw Error('Sign in to your original classroom on this browser, then retry the import.');
    const response=await fetch('https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-eoc-api',{
      method:'POST',headers:{'Content-Type':'application/json','x-teacher-browser':token},
      body:JSON.stringify({action:'results'}),cache:'no-store',signal:AbortSignal.timeout(10000)
    });
    if(!response.ok)throw Error('Sign in to your original classroom on this browser, then retry the import.');
    void response.body?.cancel();
    const data=await records();
    reply({appearance:localStorage.getItem(appearanceKey),records:data});
    message.textContent='Your saved settings and notes were sent to your new dashboard.';
  }catch(error){
    message.textContent=error.message||'Your saved settings and notes could not be read.';
    reply({error:message.textContent});
  }
}
void send();
