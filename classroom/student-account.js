'use strict';
(() => {
  const api = 'https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-student-account';
  const url = new URLSearchParams(location.search);
  const block = Number(url.get('block')) || Number(document.currentScript.dataset.accountDefaultBlock);
  if (![1,3,4,5].includes(block)) return;
  const sessionKey = 'tomcat-student-account:' + block;
  const stored = key => { try { return JSON.parse(sessionStorage.getItem(key)||'null'); } catch { return null; } };
  const remember = (key,value) => {
    try { if (value===null) sessionStorage.removeItem(key); else sessionStorage.setItem(key,JSON.stringify(value)); }
    catch {}
  };
  let session = stored(sessionKey);
  let items = new Map();
  let pending = session?.account?.id ? stored(sessionKey+':pending:'+session.account.id)||{} : {};
  let saving, timer, alertText = '';
  const el = (tag,text) => Object.assign(document.createElement(tag),{textContent:text||''});
  const hub = document.currentScript.hasAttribute('data-account-hub');
  const inline = document.currentScript.hasAttribute('data-account-inline');
  const hubURL = new URL('./?block='+block,document.currentScript.src);
  let status;

  function notice(message) {
    alertText=message;
    if (status) status.textContent=message;
  }
  function retainPending() {
    if(session?.account?.id)remember(sessionKey+':pending:'+session.account.id,pending);
  }
  async function call(action, fields = {}, keepalive = false) {
    const response=await fetch(api,{method:'POST',cache:'no-store',keepalive,signal:AbortSignal.timeout(10000),
      headers:{'Content-Type':'application/json',...(session?.token?{Authorization:'Bearer '+session.token}:{})},
      body:JSON.stringify({block,action,...fields})});
    const data=await response.json();
    if(!response.ok)throw Object.assign(Error(data.error||'Student accounts are unavailable.'),{status:response.status});
    return data;
  }
  function resetSession(value) {
    session=value;
    remember(sessionKey,value);
    items.clear();
    pending=value?.account?.id ? stored(sessionKey+':pending:'+value.account.id)||{} : {};
  }
  async function load() {
    if(!session?.token)return;
    try{
      const data=await call('load');
      session.account=data.account;
      remember(sessionKey,session);
      items=new Map(data.items.map(item=>[item.slot,item]));
    }catch(error){
      if(error.status===401){resetSession(null);notice('Sign in again to open your saved work.');}
      else{
        items=new Map((session.items||[]).map(item=>[item.slot,item]));
        notice('Saved work could not be checked. Reconnecting…');
      }
      return;
    }
    session.items=[...items.values()];
    remember(sessionKey,session);
  }
  const ready=load().then(()=>{if(Object.keys(pending).length)void flush();});
  function account() { return session?.account?.needsPassword ? null : session?.account; }
  function get(slot,storage,key) {
    if(!account())return storage.getItem(key);
    if(Object.hasOwn(pending,slot))return pending[slot].value;
    return items.get(slot)?.value??null;
  }
  function set(slot,storage,key,value) {
    if(!account()){
      if(value===null)storage.removeItem(key); else storage.setItem(key,value);
      return;
    }
    const previous=Object.hasOwn(pending,slot)?pending[slot].value:items.get(slot)?.value??null;
    if(previous===value)return;
    pending[slot]={value,revision:pending[slot]?.revision??items.get(slot)?.revision??0};
    retainPending();
    notice('Saving progress…');
    clearTimeout(timer);
    timer=setTimeout(()=>void flush(),180);
  }
  async function flush() {
    if(!account()||saving)return saving;
    saving=(async()=>{
      for(const [slot,entry] of Object.entries(pending)){
        try{
          const data=await call('save',{slot,...entry},(entry.value?.length||0)<32000);
          items.set(slot,{slot,value:entry.value,revision:data.revision});
          if(pending[slot]===entry)delete pending[slot];
          else if(pending[slot])pending[slot].revision=data.revision;
          retainPending();
          session.items=[...items.values()];
          remember(sessionKey,session);
        }catch(error){
          notice(error.message);
          if(error.status===409){
            delete pending[slot];
            retainPending();
            await load();
            notice(error.message);
          }
          return false;
        }
      }
      if(!Object.keys(pending).length)notice('Progress saved to your account.');
      return true;
    })();
    try{return await saving;}
    finally{saving=null;}
  }
  async function saveNow(slot) {
    if(!account())return false;
    while(Object.hasOwn(pending,slot)){
      if(!await flush())return false;
    }
    return true;
  }
  function field(form,label,name,options) {
    const wrapper=el('label',label+' ');
    const input=document.createElement('input');
    Object.assign(input,{name,required:true,...options});
    wrapper.append(input);
    form.append(wrapper);
    return wrapper;
  }
  function button(label,type='button') {
    return Object.assign(el('button',label),{type});
  }
  function install() {
    const host=document.getElementById('student-account')||document.querySelector('main');
    if(!host)return;
    if(!hub&&!inline){
      if(!session)return;
      status=el('p',alertText);
      status.setAttribute('role','status');
      host.prepend(status);
      if(session.account?.needsPassword)location.replace(hubURL.href);
      return;
    }
    const panel=el('details');
    panel.className='panel';
    panel.open=Boolean(session?.account?.needsPassword);
    if(inline)panel.id='skyline-account-panel';
    status=el('p',alertText);
    status.setAttribute('role','status');
    host.append(panel);
    const render=()=>{
      const active=session?.account;
      const summary=el('summary',active&&!active.needsPassword?'Student account · '+active.firstName:'Student account · Save your progress');
      const form=el('form');
      form.className='student-account-form';
      panel.replaceChildren(summary,status,form);
      if(active&&!active.needsPassword){
        form.append(el('p','Signed in as '+active.username+'.'));
        const out=button('Sign out');
        out.addEventListener('click',async()=>{
          out.disabled=true;
          try{
            if(Object.keys(pending).length&&!await flush())return;
            await call('logout');
            resetSession(null);
            notice('Signed out.');
            location.reload();
          }catch(error){notice(error.message);}
          finally{out.disabled=false;}
        });
        form.append(out);
        return;
      }
      const change=Boolean(active?.needsPassword);
      let creating=false;
      if(!change)form.append(el('p','Sign in to continue your saved activities on another device.'));
      const name=change?null:field(form,'First name','firstName',{maxLength:40,autocomplete:'given-name'});
      if(name){name.hidden=true;name.firstElementChild.required=false;}
      if(!change)field(form,'Username','username',{maxLength:24,minLength:3,pattern:'[A-Za-z0-9_.\\-]{3,24}',title:'Use 3–24 letters, numbers, periods, underscores, or hyphens.',autocomplete:'username',spellcheck:false,autocapitalize:'none'});
      else{
        const identity=field(form,'Username','username',{value:active.username,readOnly:true,autocomplete:'username'});
        identity.hidden=true;
      }
      const password=field(form,change?'Choose a new password':'Password','password',
        {type:'password',minLength:10,maxLength:128,placeholder:'At least 10 characters',autocomplete:change?'new-password':'current-password'});
      const submit=button(change?'Save new password':'Sign in','submit');
      form.append(submit);
      if(!change){
        const toggle=button('Create an account');
        toggle.addEventListener('click',()=>{
          creating=!creating;
          toggle.textContent=creating?'Back to sign in':'Create an account';
          submit.textContent=creating?'Create account':'Sign in';
          name.hidden=!creating;
          name.firstElementChild.required=creating;
          password.firstElementChild.autocomplete=creating?'new-password':'current-password';
        });
        form.append(toggle);
      }
      form.addEventListener('submit',async event=>{
        event.preventDefault();
        submit.disabled=true;
        try{
          const data=await call(change?'change_password':creating?'register':'login',Object.fromEntries(new FormData(form)));
          resetSession(data);
          await load();
          form.reset();
          if(!session?.account?.needsPassword){
            notice('Signed in. Your saved progress is ready.');
            if(creating||inline){
              const guest=localStorage.getItem('skyline-obby:'+block+':'+data.account.firstName.toLowerCase());
              const hasSkyline=Object.hasOwn(pending,'skyline')||Boolean(items.get('skyline')?.value);
              if(guest&&(inline?!hasSkyline:window.confirm('Bring over Skyline Obby progress saved under your first name on this device?'))){
                set('skyline',localStorage,'',guest);
                await saveNow('skyline');
              }
            }
            if(inline)document.dispatchEvent(new CustomEvent('skyline-account-ready'));
          }
          render();
        }catch(error){notice(error.message);}
        finally{submit.disabled=false;}
      });
    };
    render();
  }
  window.tomcatStudent={ready,account,get,set,saveNow};
  addEventListener('online',()=>void flush());
  addEventListener('pagehide',()=>{if(Object.keys(pending).length)void flush();});
  setInterval(()=>{if(Object.keys(pending).length)void flush();},5000);
  addEventListener('DOMContentLoaded',()=>void ready.then(install),{once:true});
})();
