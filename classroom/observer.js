'use strict';
(() => {
  const page=new URL('../administrator.html',document.currentScript.src);
  const endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/class-lock-in';
  const blocks={1:'Block 1',3:'Block 3',4:'Block 4',5:'TCT'};
  const kinds={bellwork:'Bellwork','exit-ticket':'Exit ticket',video:'Video lesson'};
  const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
  const dateLabel=value=>new Date(value.length===10?value+'T12:00:00-06:00':value)
    .toLocaleDateString(undefined,{dateStyle:'medium',timeZone:'America/Chicago'});
  const button=(label,click)=>Object.assign(el('button',label),{type:'button',onclick:click});
  async function request(action,body={},headers={}){
    const response=await fetch(endpoint,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(12000),
      headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({action:'observer_'+action,...body})});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'Administrator sharing is temporarily unavailable.');
    return data;
  }

  window.makeAdministratorSharing=({headers,signedIn})=>{
    const panel=el('details');panel.className='panel';
    const status=el('p');status.setAttribute('role','status');
    const form=el('form'),linkLabel=el('label','Link label'),lifetimeLabel=el('label','Expires after');
    const name=Object.assign(el('input'),{required:true,maxLength:80,placeholder:'For example, Instructional walkthrough'});
    const life=el('select');
    life.append(new Option('1 day','1'),new Option('7 days','7'),new Option('30 days','30'));
    life.value='7';linkLabel.append(name);lifetimeLabel.append(life);
    const choices=el('fieldset');choices.append(el('legend','Classes to share'));
    const inputs=Object.entries(blocks).map(([value,label])=>{
      const checkbox=Object.assign(el('input'),{type:'checkbox',value,checked:true});
      const row=el('label',label);row.prepend(checkbox);choices.append(row);
      return checkbox;
    });
    const make=Object.assign(el('button','Create administrator link'),{type:'submit'});
    form.append(linkLabel,choices,lifetimeLabel,make);
    const result=el('div'),output=Object.assign(el('input'),{readOnly:true,type:'url'});
    const outputLabel=el('label','Administrator link');outputLabel.append(output);
    const preview=el('a','Open read-only view');preview.target='_blank';preview.rel='noopener noreferrer';
    const copy=button('Copy link',async()=>{
      try{await navigator.clipboard.writeText(output.value);status.textContent='Administrator link copied.';}
      catch{output.select();status.textContent='Copy the selected address.';}
    });
    result.hidden=true;result.append(outputLabel,copy,preview);
    const list=el('ul');
    panel.append(el('summary','Share with an administrator'),
      el('p','Share the past seven days of class activity and totals. The view omits student names, individual grades, and answer keys. Anyone with the link can open it until it expires or you revoke it.'),
      form,result,el('h3','Active administrator links'),list,status);
    const api=(action,body)=>request(action,body,headers());
    let selected='';
    function render(shares){
      list.replaceChildren();
      if(!shares.length){list.append(el('li','No active links.'));return;}
      for(const share of shares){
        const row=el('li',share.label+' · '+share.blocks.map(b=>blocks[b]).join(', ')+' · expires '+dateLabel(share.expires_at)+' ');
        const revoke=button('Revoke link',async()=>{
          revoke.disabled=true;
          try{
            await api('revoke',{id:share.id});
            if(selected===share.id){result.hidden=true;output.value='';preview.removeAttribute('href');selected='';}
            await load();status.textContent='Administrator access revoked.';
          }catch(error){status.textContent=error.message;revoke.disabled=false;}
        });
        row.append(revoke);list.append(row);
      }
    }
    async function load(){
      form.hidden=!signedIn();
      if(form.hidden){
        result.hidden=true;list.replaceChildren();output.value='';preview.removeAttribute('href');selected='';
        status.textContent='Sign in as the classroom owner to share your dashboard.';
        return;
      }
      const {shares}=await api('list');
      if(signedIn())render(shares);
    }
    panel.addEventListener('toggle',()=>{
      if(panel.open)void load().catch(error=>{status.textContent=error.message;});
    });
    const app=document.getElementById('app');
    if(app)new MutationObserver(()=>{
      if(panel.open)void load().catch(error=>{status.textContent=error.message;});
    }).observe(app,{attributes:true,attributeFilter:['hidden']});
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      const classes=inputs.filter(field=>field.checked).map(field=>Number(field.value));
      if(!classes.length){status.textContent='Choose at least one class.';return;}
      make.disabled=true;status.textContent='';
      try{
        const {key,share}=await api('create',{label:name.value,blocks:classes,days:Number(life.value)});
        if(!signedIn())return;
        const url=new URL(page);
        url.hash='view='+key;
        selected=share.id;output.value=preview.href=url.href;
        result.hidden=false;name.value='';
        await load();status.textContent='Administrator link created. Copy it to share.';
      }catch(error){status.textContent=error.message;}
      finally{make.disabled=false;}
    });
    return panel;
  };

  const overview=document.getElementById('observer-classes');
  if(!overview)return;
  const status=document.getElementById('observer-status');
  const context=document.getElementById('observer-period');
  const reload=document.getElementById('observer-refresh');
  const sessionKey='classroom-administrator-view-v1';
  const fragment=new URLSearchParams(location.hash.slice(1)).get('view');
  let key=fragment||'';
  try{
    if(fragment){sessionStorage.setItem(sessionKey,fragment);history.replaceState(null,'',location.pathname);}
    else key=sessionStorage.getItem(sessionKey)||'';
  }catch{}
  function blockCard(group){
    const section=el('section');section.className='observer-card';
    const totals=el('dl');
    for(const [label,count] of [['Scored game answers',group.game_answers],['Worksheet submissions',group.worksheets],['Test submissions',group.tests]]){
      const metric=el('div');metric.append(el('dt',label),el('dd',String(count)));totals.append(metric);
    }
    section.append(el('h2',blocks[group.block]),totals,el('h3','Bellwork, exit tickets and video lessons'));
    if(!group.daily_activities.length)section.append(el('p','No activities posted in this period.'));
    else{
      const list=el('ul');
      for(const activity of group.daily_activities){
        const row=el('li');
        row.append(el('strong',activity.title),el('span',dateLabel(activity.day)+' · '+kinds[activity.kind]+' · '+activity.standard),
          el('span',activity.submissions+' submitted'));
        list.append(row);
      }
      section.append(list);
    }
    return section;
  }
  async function show(){
    if(reload.disabled)return;
    if(!key){status.textContent='Open the administrator link your teacher shared.';return;}
    reload.disabled=true;
    try{
      const data=await request('view',{key});
      overview.replaceChildren(...data.classes.map(blockCard));
      context.textContent=dateLabel(data.fromDay)+' – '+dateLabel(data.throughDay);
      status.textContent='Updated '+new Date(data.asOf).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',timeZone:'America/Chicago'})+' Central · Link expires '+dateLabel(data.expiresAt);
    }catch(error){overview.replaceChildren();context.textContent='';status.textContent=error.message;}
    finally{reload.disabled=false;}
  }
  reload.onclick=show;
  void show();
  setInterval(()=>{if(!document.hidden)void show();},30000);
})();
