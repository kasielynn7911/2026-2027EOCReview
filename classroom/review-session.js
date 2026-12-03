'use strict';

(() => {
  const api='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-review-api';
  const script=document.currentScript;
  const inputBlock=Number(new URLSearchParams(location.search).get('block'));
  let block=[1,3,4,5].includes(inputBlock)?inputBlock:script.dataset.review==='race'?5:1;
  const inactivity=12*60*1000;
  const namePattern=/^\p{L}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*$/u;
  const memory=new Map();
  const load=key=>{try{return JSON.parse(localStorage.getItem(key)||'null')??memory.get(key)}catch{return memory.get(key)}};
  function store(key,value){memory.set(key,value);try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
  function remove(key){memory.delete(key);try{localStorage.removeItem(key)}catch{}}
  const prefix='tomcat-review-';
  const namesKey=()=>prefix+'seats:'+block;
  const seats=()=>load(namesKey())||[];
  const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
  const panel=document.createElement('div');
  panel.className='review-session-student';
  const open=el('button','Start review session');
  open.type='button';
  const finish=el('button','Finish review session');
  finish.type='button';
  const status=el('span','');
  status.setAttribute('role','status');
  panel.append(open,finish,status);
  installReadingControls(panel);
  (document.querySelector('main')||document.body).prepend(panel);
  const dialog=document.createElement('dialog');
  dialog.className='review-session-dialog';
  const form=document.createElement('form');
  const heading=el('h2','Start your review session');
  const explanation=el('p','Use your first name. Your teacher can see your answers across class activities in this browser.');
  const inputs=document.createElement('div');
  const go=el('button','Start session');
  const cancel=el('button','Cancel');
  cancel.type='button';
  cancel.addEventListener('click',()=>dialog.close());
  const formStatus=el('p','');
  formStatus.setAttribute('role','status');
  form.append(heading,explanation,inputs,go,cancel,formStatus);
  dialog.append(form);
  document.body.append(dialog);
  let pendingStart, requiredCount=1, lastInteraction=Date.now(), posting=false, finishing=false;
  let lastPing=0;

  function installReadingControls(target) {
    const key='tomcat-student-reading-preferences';
    const fonts=new Map([
      ['System', 'system-ui, sans-serif'],
      ['Arial', 'Arial, sans-serif'],
      ['Verdana', 'Verdana, sans-serif'],
      ['Georgia', 'Georgia, serif'],
      ['Trebuchet', '"Trebuchet MS", sans-serif']
    ]);
    const colors=new Map([
      ['Original',''],
      ['Cream','#fff4da'],
      ['Soft yellow','#fff9cb'],
      ['Pale blue','#e9f4ff'],
      ['Lavender','#f2eafb']
    ]);
    const saved=load(key)||{};
    const minimum=80, maximum=150, step=10;
    let zoom=Number.isInteger(saved.zoom)&&saved.zoom>=minimum&&saved.zoom<=maximum?saved.zoom:100;
    const controls=el('div');
    controls.className='review-reading-controls';
    const label=el('label','Font ');
    const choose=el('select');
    choose.setAttribute('aria-label','Font');
    choose.append(...[...fonts.keys()].map(name=>new Option(name,name)));
    choose.value=fonts.has(saved.font)?saved.font:'System';
    label.append(choose);
    const colorLabel=el('label','Reading color ');
    const color=el('select');
    color.setAttribute('aria-label','Reading color');
    color.append(...[...colors.keys()].map(name=>new Option(name,name)));
    color.value=colors.has(saved.color)?saved.color:'Original';
    colorLabel.append(color);
    const decrease=el('button','−'), increase=el('button','+');
    decrease.type=increase.type='button';
    decrease.setAttribute('aria-label','Zoom out');
    increase.setAttribute('aria-label','Zoom in');
    const amount=el('output');
    amount.setAttribute('aria-label','Zoom level');
    const zoomGroup=el('div');
    zoomGroup.setAttribute('role','group');
    zoomGroup.setAttribute('aria-label','Zoom');
    zoomGroup.append(el('span','Zoom'),decrease,amount,increase);
    controls.append(label,colorLabel,zoomGroup);
    target.append(controls);

    function apply() {
      document.body.style.fontFamily=choose.value==='System'?'':fonts.get(choose.value);
      document.body.style.zoom=zoom/100;
      const readingColor=colors.get(color.value);
      document.body.toggleAttribute('data-reading-color',Boolean(readingColor));
      if(readingColor)document.body.style.setProperty('--student-reading-background',readingColor);
      else document.body.style.removeProperty('--student-reading-background');
      amount.textContent=zoom+'%';
      decrease.disabled=zoom<=minimum;
      increase.disabled=zoom>=maximum;
    }
    function update() {
      apply();
      store(key,{font:choose.value,zoom,color:color.value});
    }
    choose.addEventListener('change',update);
    color.addEventListener('change',update);
    decrease.addEventListener('click',()=>{zoom=Math.max(minimum,zoom-step);update();});
    increase.addEventListener('click',()=>{zoom=Math.min(maximum,zoom+step);update();});
    apply();
  }

  function showStatus() {
    const current=seats().filter(Boolean);
    open.hidden=current.length>0;
    finish.hidden=current.length===0;
    status.textContent=current.length?'Review session · '+current.map(person=>person.name).join(' and '):'';
  }
  function validName(value){return typeof value==='string'&&value.length<=40&&namePattern.test(value);}
  function useName(name,index=0) {
    const clean=String(name||'').trim().normalize('NFC');
    if(!validName(clean))return;
    const list=seats();
    const previous=list[index];
    if(previous?.name.toLowerCase()===clean.toLowerCase()&&Date.now()-previous.touch<inactivity)return previous;
    const student={name:clean,token:crypto.randomUUID(),touch:Date.now()};
    list[index]=student;
    store(namesKey(),list);
    lastInteraction=Date.now();
    showStatus();
    send('review_ping',student).catch(()=>{});
    return student;
  }

  function requirePlayers(count,next) {
    const list=seats();
    if(Array.from({length:count},(_,i)=>list[i]&&Date.now()-list[i].touch<inactivity).every(Boolean)){
      next();
      return;
    }
    pendingStart=next;
    requiredCount=count;
    inputs.replaceChildren(...Array.from({length:count},(_,index)=>{
      const label=el('label',count>1?'Player '+(index+1)+' first name':'First name');
      const input=document.createElement('input');
      input.name='name'+index;
      input.required=true;
      input.maxLength=40;
      input.autocomplete='off';
      input.value=list[index]?.name||'';
      label.append(input);
      return label;
    }));
    formStatus.textContent='';
    if(!dialog.open)dialog.showModal();
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const values=Array.from({length:requiredCount},(_,index)=>form.elements['name'+index].value.trim().normalize('NFC'));
    if(values.some(value=>!validName(value))){formStatus.textContent='Enter a first name for each player.';return;}
    values.forEach(useName);
    dialog.close();
    pendingStart?.();
  });
  open.addEventListener('click',()=>requirePlayers(1,()=>{}));
  async function send(action,person,items=[],target=block) {
    const response=await fetch(api,{method:'POST',cache:'no-store',keepalive:true,signal:AbortSignal.timeout(7000),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({action,block:target,token:person.token,name:person.name,events:items})});
    if(!response.ok)throw Error('Not synced');
    return response.json();
  }
  function outstanding() {
    const keys=new Set(memory.keys());
    try {for(const key of Object.keys(localStorage))keys.add(key)}catch{}
    return [...keys].filter(key=>key.startsWith(prefix+'event:'+block+':')).sort();
  }
  async function flush() {
    if(posting)return false;
    posting=true;
    try{
      const target=block;
      const group=new Map();
      for(const key of outstanding()){
        const row=load(key);
        if(!row)continue;
        if(!group.has(row.person.token))group.set(row.person.token,[]);
        group.get(row.person.token).push([key,row]);
      }
      for(const rows of group.values()){
        for(let i=0;i<rows.length;i+=25){
          const entries=rows.slice(i,i+25);
          const result=await send('review_event',entries[0][1].person,entries.map(([,row])=>row.event),target);
          for(const [key] of entries)remove(key);
          if(result.closed) status.textContent='Your review session ended. Start again for new answers.';
        }
      }
      return true;
    }catch{return false}
    finally{posting=false}
  }
  function note(event,index=0) {
    if(finishing)return;
    let person=seats()[index];
    if(!person||!event?.prompt||!event.activity)return;
    if(Date.now()-person.touch>=inactivity)person=useName(person.name,index);
    const list=seats();
    list[index]={...person,touch:Date.now()};
    store(namesKey(),list);
    const attempt={...event,id:event.id||crypto.randomUUID()};
    store(prefix+'event:'+block+':'+attempt.id,{person,event:attempt});
    flush();
  }
  function standard(code) {
    const raw=String(code||'').trim();
    if(raw==='APR')return 'A1.A.APR.A.1';
    if(raw==='SSE')return 'A1.A.SSE.A.1.b';
    if(raw.startsWith('A1.'))return raw.replace(/(\.\d)([ab])$/,'$1.$2');
    if(raw.startsWith('REI.'))return ('A1.A.'+raw).replace(/(\.\d)([ab])$/,'$1.$2');
    return /^[AFNS]\./.test(raw)?'A1.'+raw:'';
  }
  finish.addEventListener('click',async()=>{
    if(finishing)return;
    finishing=true;
    finish.disabled=true;
    const stopAt=Date.now()+8500;
    try{
      while(posting&&Date.now()<stopAt)await new Promise(resolve=>setTimeout(resolve,150));
      if(!await flush())throw Error();
      await Promise.all(seats().filter(Boolean).map(person=>send('review_finish',person)));
      remove(namesKey());
      showStatus();
      status.textContent='Review session finished. Your teacher can see the summary.';
    }catch{status.textContent='Results are waiting to sync. Try finishing again when you’re online.'}
    finally{finishing=false;finish.disabled=false}
  });
  for(const event of ['pointerdown','keydown','input'])document.addEventListener(event,()=>{lastInteraction=Date.now();},{passive:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){showStatus();flush();}});
  window.addEventListener('online',flush);
  setInterval(()=>{
    if(document.hidden||finishing)return;
    flush();
    if(Date.now()-lastInteraction>120000||Date.now()-lastPing<45000)return;
    lastPing=Date.now();
    const target=block;
    const list=seats();
    for(const [index,person] of list.entries()){
      if(!person||Date.now()-person.touch>=inactivity)continue;
      send('review_ping',person,[],target).then(result=>{
        if(!result.closed&&block===target){
          const current=seats();
          if(current[index]?.token===person.token){current[index].touch=Date.now();store(namesKey(),current);}
        }
      }).catch(()=>{});
    }
  },3000);
  window.tomcatReview={requirePlayers,useName,note,standard,setBlock(value){
    const next=Number(value)===0?5:Number(value);
    if([1,3,4,5].includes(next)){block=next;showStatus();flush();}
  }};
  showStatus();
  flush();
})();
