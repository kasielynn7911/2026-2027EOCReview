'use strict';

(() => {
  const classroom=location.pathname.split('/')[2];
  const key='level-up-review:'+classroom;
  const inactivity=12*60*1000;
  const form=document.querySelector('.practice');
  const nickname=form?.elements.nickname;
  const hidden=form?.elements.reviewToken;
  const control=document.createElement('div');
  control.className='review-session-student';
  const finish=document.createElement('button'), status=document.createElement('span');
  finish.type='button';
  finish.textContent='Finish review session';
  status.setAttribute('role','status');
  control.append(finish,status);
  document.querySelector('main').prepend(control);
  let saved,lastInput=Date.now(),lastPing=0;
  try{saved=JSON.parse(localStorage.getItem(key)||'null');}catch{}
  const expired=()=>!saved||Date.now()-saved.touch>=inactivity;
  function save(){
    try{if(saved)localStorage.setItem(key,JSON.stringify(saved));else localStorage.removeItem(key);}catch{}
    finish.hidden=!saved;
    if(hidden)hidden.value=saved?.token||'';
  }
  async function send(action, extra={}) {
    if(!saved)return null;
    const response=await fetch('/api/review',{method:'POST',cache:'no-store',keepalive:true,signal:AbortSignal.timeout(7000),
      body:new URLSearchParams({action,classToken:classroom,token:saved.token,name:saved.name,...extra})});
    if(!response.ok)throw Error();
    return response.json();
  }
  function begin(){
    const name=nickname?.value.trim();
    if(!name)return false;
    if(expired()||saved.name.toLowerCase()!==name.toLowerCase())saved={name,token:crypto.randomUUID(),touch:Date.now()};
    saved.touch=Date.now();save();
    return true;
  }
  if(nickname&&saved&&!expired()&&!nickname.value)nickname.value=saved.name;
  if(nickname)nickname.addEventListener('change',()=>{if(begin())send('review_ping').catch(()=>{});});
  if(form)form.addEventListener('submit',()=>begin(),true);
  window.levelUpReview={record(index){
    const selected=form.querySelector('[name="answer-'+index+'"]:checked');
    if(!selected||!begin())return;
    send('review_event',{assignment:location.pathname.split('/')[3],receipt:form.elements.receipt.value,index,choice:selected.value})
      .catch(()=>{status.textContent='Live results are waiting for a connection. Submit to save your answers.';});
  }};
  finish.addEventListener('click',async()=>{
    finish.disabled=true;
    try{await send('review_finish');saved=null;save();status.textContent='Review session finished.';}
    catch{status.textContent='Could not finish yet. Try again when connected.';}
    finally{finish.disabled=false;}
  });
  for(const action of ['pointerdown','keydown','input'])document.addEventListener(action,()=>{lastInput=Date.now();},{passive:true});
  setInterval(()=>{
    if(document.hidden||expired()||Date.now()-lastInput>120000||Date.now()-lastPing<45000)return;
    lastPing=Date.now();
    const token=saved.token;
    send('review_ping').then(result=>{
      if(saved?.token===token&&!result?.closed){saved.touch=Date.now();save();}
    }).catch(()=>{});
  },3000);
  save();
})();
