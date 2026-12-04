'use strict';
window.Biology=(()=>{
  const endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/biology-classroom';
  const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
  const button=(text,action)=>{
    const control=el('button',text);
    control.type='button';
    control.addEventListener('click',action);
    return control;
  };
  function slot(key){
    let value='';
    try{value=localStorage.getItem(key)||'';}catch{}
    return {
      get:()=>value,
      set(next){
        value=next;
        try{if(value)localStorage.setItem(key,value);else localStorage.removeItem(key);}catch{}
      }
    };
  }
  async function call(action,data={},token=''){
    const headers={'Content-Type':'application/json'};
    if(token)headers.Authorization='Bearer '+token;
    const response=await fetch(endpoint,{method:'POST',headers,cache:'no-store',
      body:JSON.stringify({action,...data}),signal:AbortSignal.timeout(12000)});
    const result=await response.json();
    if(!response.ok)throw Object.assign(new Error(result.error||'Biology Classroom is unavailable.'),{status:response.status});
    return result;
  }
  return {el,button,slot,call};
})();
