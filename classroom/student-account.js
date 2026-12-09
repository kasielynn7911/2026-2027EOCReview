'use strict';
(() => {
  const api = 'https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-student-account';
  const script=document.currentScript;
  const required=script.hasAttribute('data-account-required');
  const url = new URLSearchParams(location.search);
  const block = Number(url.get('block')) || Number(script.dataset.accountDefaultBlock);
  if (![1,3,4,5].includes(block)) {
    if(required&&!script.hasAttribute('data-account-class-index')&&
       !(script.hasAttribute('data-account-separate-class')&&url.has('class'))){
      document.documentElement.dataset.studentAccess='required';
      document.addEventListener('DOMContentLoaded',()=>{
        const panel=document.createElement('section');
        panel.className='student-sign-in-gate';
        const heading=document.createElement('h1');heading.textContent='Choose your class';
        const list=document.createElement('ul');
        for(const [id,label] of [[1,'Block 1'],[3,'Block 3'],[4,'Block 4'],[5,'TCT']]){
          const target=new URL(location.href);target.searchParams.set('block',id);
          const link=document.createElement('a');link.href=target.href;link.textContent=label;
          const item=document.createElement('li');item.append(link);list.append(item);
        }
        panel.append(heading,list);document.querySelector('main').before(panel);
      },{once:true});
    }
    return;
  }
  const sessionKey = 'tomcat-student-account:' + block;
  const stored = key => { try { return JSON.parse(sessionStorage.getItem(key)||'null'); } catch { return null; } };
  const remember = (key,value) => {
    try { if (value===null) sessionStorage.removeItem(key); else sessionStorage.setItem(key,JSON.stringify(value)); }
    catch {}
  };
  // Persist only an opaque server-issued sign-in token, never a password or student work.
  const deviceKey=sessionKey+':remembered-v1';
  const deviceToken=()=>{
    try{
      const token=localStorage.getItem(deviceKey);
      return /^[a-f0-9]{64}$/.test(token||'')?token:null;
    }catch{return null;}
  };
  function rememberDevice(token){
    try{
      if(token)localStorage.setItem(deviceKey,token);
      else localStorage.removeItem(deviceKey);
    }catch{}
  }
  const tabSession=stored(sessionKey);
  const returningToken=!tabSession?deviceToken():null;
  let session=tabSession||(returningToken?{token:returningToken}:null);
  let items = new Map();
  let pending = session?.account?.id ? stored(sessionKey+':pending:'+session.account.id)||{} : {};
  let saving, timer, alertText = '';
  const el = (tag,text) => Object.assign(document.createElement(tag),{textContent:text||''});
  const hub = document.currentScript.hasAttribute('data-account-hub');
  const access = document.documentElement.dataset;
  if(required)access.studentAccess='required';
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
    if(!value&&session?.token&&deviceToken()===session.token)rememberDevice(null);
    session=value;
    remember(sessionKey,value);
    items.clear();
    pending=value?.account?.id ? stored(sessionKey+':pending:'+value.account.id)||{} : {};
    document.dispatchEvent(new Event('classroom-student-session'));
  }
  async function load() {
    if(!session?.token)return;
    try{
      const data=await call('load');
      session.account=data.account;
      if(returningToken===session.token&&!Object.keys(pending).length){
        pending=stored(sessionKey+':pending:'+data.account.id)||{};
      }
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
  const signInRequired=()=>required&&access.studentAccess==='required';
  const ready=load().then(()=>{
    if(required&&account())delete access.studentAccess;
    if(Object.keys(pending).length)void flush();
  });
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
  const guestBackup=key=>'tomcat-guest-backup:'+block+':'+key;
  function preserveGuestWork(){
    try{
      const simple=['algebra-checkmate:'+block,'tomcat-coaster-v1:'+block];
      for(const key of Object.keys(sessionStorage)){
        if(simple.includes(key)||key.startsWith('algebra-mission-v1:'+block+':')||
          key.startsWith('teacher-game:'+block+':')||new RegExp('^tomcat-[1-7]-'+block+'-[A-Z0-9-]+$').test(key)){
          const value=sessionStorage.getItem(key);
          if(value)localStorage.setItem(guestBackup(key),value);
        }
      }
    }catch{}
  }
  async function carryGuestWork(firstName){
    const name=firstName.toLowerCase();
    const recover=(slot,value)=>{
      if(value&&value.length<=48000&&!Object.hasOwn(pending,slot)&&!items.get(slot)?.value)set(slot,localStorage,'',value);
    };
    try{
      recover('skyline',localStorage.getItem('skyline-obby:'+block+':'+name));
      const test=localStorage.getItem('assessment-attempt:'+block);
      if(JSON.parse(test||'null')?.focusName?.toLowerCase()===name)recover('test',test);
    }catch{}
    try{
      for(let day=1;day<=7;day++){
        const code=localStorage.getItem('tomcat-first-name-'+day+'-'+block+'-'+name);
        if(!/^[A-Z0-9-]{4,24}$/.test(code||''))continue;
        const key='tomcat-'+day+'-'+block+'-'+code;
        recover('worksheet:'+day,sessionStorage.getItem(key)||localStorage.getItem(guestBackup(key)));
      }
      const namedGame=new RegExp('^teacher-game:'+block+':([0-9a-f-]{36}):(.+)$');
      const prefix=guestBackup('');
      for(const saved of Object.keys(localStorage)){
        if(!saved.startsWith(prefix))continue;
        const key=saved.slice(prefix.length), parts=key.match(namedGame);
        if(parts?.[2]===name)recover('custom:'+parts[1],sessionStorage.getItem(key)||localStorage.getItem(saved));
      }
    }catch{}
    if(Object.keys(pending).length)await flush();
  }
  if(required)preserveGuestWork();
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
    // Keep active sessions in place. The legacy public entry uses the same roster;
    // a new sign-in belongs on the PIN-enabled classroom domain.
    if(required&&!session?.token&&location.hostname==='kasielynn7911.github.io'&&
       location.pathname.startsWith('/2026-2027EOCReview/classroom/')){
      const signIn=new URL('https://www.theteachersdashboard.com/classroom-edition/classroom/');
      signIn.searchParams.set('block',String(block));
      location.replace(signIn.href);
      return;
    }
    const host=document.getElementById('student-account')||document.querySelector('main');
    if(!host)return;
    const needsSignIn=signInRequired();
    if(!hub&&!inline&&!needsSignIn){
      if(!session)return;
      status=el('p',alertText);
      status.setAttribute('role','status');
      host.prepend(status);
      if(session.account?.needsPassword)location.replace(hubURL.href);
      return;
    }
    const panel=el(needsSignIn?'section':'details');
    panel.className='panel';
    panel.open=Boolean(session?.account?.needsPassword);
    if(inline)panel.id='skyline-account-panel';
    status=el('p',alertText);
    status.setAttribute('role','status');
    if(needsSignIn){
      panel.classList.add('student-sign-in-gate');
      document.querySelector('main').before(panel);
    }else host.append(panel);
    const render=()=>{
      const active=session?.account;
      const summary=el(needsSignIn?'h1':'summary',needsSignIn?
        (active?.needsPassword?'Choose a new password':'Create your student account'):
        active&&!active.needsPassword?'Student account · '+active.firstName:'Student account · Save your progress');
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
            try{await call('logout');}catch(error){if(error.status!==401)throw error;}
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
      let creating=needsSignIn&&!change;
      const instructions=el('p','');
      if(!change)form.append(instructions);
      const name=change?null:field(form,'First name','firstName',{maxLength:40,autocomplete:'given-name'});
      if(!change)field(form,'Username','username',{maxLength:24,minLength:3,pattern:'[A-Za-z0-9_.\\-]{3,24}',title:'Use 3–24 letters, numbers, periods, underscores, or hyphens.',autocomplete:'username',spellcheck:false,autocapitalize:'none'});
      else{
        const identity=field(form,'Username','username',{value:active.username,readOnly:true,autocomplete:'username'});
        identity.hidden=true;
      }
      const password=field(form,change?'Choose a new password':'Password','password',
        {type:'password',minLength:10,maxLength:128,placeholder:'At least 10 characters',autocomplete:change?'new-password':'current-password'});
      const submit=button(change?'Save new password':'Sign in','submit');
      const rememberLabel=el('label',' Keep me signed in on this device');
      rememberLabel.style.cssText='display:flex;align-items:center;gap:.45rem';
      const rememberInput=Object.assign(document.createElement('input'),{type:'checkbox',checked:true,defaultChecked:true});
      rememberInput.setAttribute('aria-describedby','student-remember-device-help');
      rememberLabel.prepend(rememberInput);
      const rememberHelp=el('p','Uncheck this if you share this browser with someone else.');
      rememberHelp.id='student-remember-device-help';
      form.append(rememberLabel,rememberHelp,submit);
      let modes=[];
      if(!change){
        const choices=el('div');
        choices.className='student-account-choices';
        choices.setAttribute('role','group');
        choices.setAttribute('aria-label','Account options');
        const createChoice=button('Create account'), signInChoice=button('Sign in');
        modes=[createChoice,signInChoice];
        choices.append(...modes);
        summary.after(choices);
        function renderChoice(){
          if(needsSignIn)summary.textContent=creating?'Create your student account':'Student sign-in';
          instructions.textContent=creating?
            'Enter your first name as you did when you played. Choose a username and a password with at least 10 characters.':
            'Use your existing username and password for this class.';
          createChoice.setAttribute('aria-pressed',String(creating));
          signInChoice.setAttribute('aria-pressed',String(!creating));
          submit.textContent=creating?'Create my account':'Sign in to class';
          name.hidden=!creating;
          name.firstElementChild.required=creating;
          password.firstElementChild.autocomplete=creating?'new-password':'current-password';
        }
        createChoice.addEventListener('click',()=>{creating=true;renderChoice();});
        signInChoice.addEventListener('click',()=>{creating=false;renderChoice();});
        renderChoice();
      }
      form.addEventListener('submit',async event=>{
        event.preventDefault();
        submit.disabled=true;
        const rememberHere=rememberInput.checked;
        rememberInput.disabled=true;
        for(const control of modes)control.disabled=true;
        try{
          const data=await call(change?'change_password':creating?'register':'login',Object.fromEntries(new FormData(form)));
          rememberDevice(rememberHere&&!data.account.needsPassword?data.token:null);
          resetSession(data);
          await load();
          form.reset();
          if(!session?.account?.needsPassword){
            notice('Signed in. Your saved progress is ready.');
            if(required)await carryGuestWork(data.account.firstName);
            else if(creating||inline){
              const guest=localStorage.getItem('skyline-obby:'+block+':'+data.account.firstName.toLowerCase());
              const hasSkyline=Object.hasOwn(pending,'skyline')||Boolean(items.get('skyline')?.value);
              if(guest&&(inline?!hasSkyline:window.confirm('Bring over Skyline Obby progress saved under your first name on this device?'))){
                set('skyline',localStorage,'',guest);
                await saveNow('skyline');
              }
            }
            if(needsSignIn){
              notice('Signed in. Opening class activities…');
              location.reload();
              return;
            }
            if(inline)document.dispatchEvent(new CustomEvent('skyline-account-ready'));
          }
          render();
        }catch(error){notice(error.message);}
        finally{submit.disabled=false;rememberInput.disabled=false;for(const control of modes)control.disabled=false;}
      });
    };
    render();
  }
  window.tomcatStudent={ready,account,get,set,saveNow,signInRequired,sessionHeaders:()=>account()&&session?.token ?
    {Authorization:'Bearer '+session.token} : {}};
  void import(new URL('active-time.mjs?v=1',script.src).href).then(({trackClassroomTime})=>{
    trackClassroomTime({eligible:()=>Boolean(account()),send:()=>call('activity_tick')});
  }).catch(()=>{});
  addEventListener('storage',event=>{
    if(event.key!==deviceKey||!session?.token||event.oldValue!==session.token||event.newValue===session.token)return;
    resetSession(null);
    if(required)access.studentAccess='required';
    location.reload();
  });
  addEventListener('online',()=>{if(session?.token&&!session.account)location.reload();else void flush();});
  addEventListener('pagehide',()=>{if(Object.keys(pending).length)void flush();});
  setInterval(()=>{if(Object.keys(pending).length)void flush();},5000);
  addEventListener('DOMContentLoaded',()=>void ready.then(install),{once:true});
})();
