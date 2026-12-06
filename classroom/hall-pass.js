'use strict';
(() => {
  const api='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/classroom-hall-pass';
  const root=new URL('../',document.currentScript.src);
  const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
  function button(label,action){
    const control=el('button',label);
    control.type='button';
    control.addEventListener('click',action);
    return control;
  }
  function field(label,input){
    const element=el('label',label);
    element.append(input);
    return element;
  }
  function live(){
    const status=el('p');
    status.setAttribute('role','status');
    return status;
  }
  function dropdown(){
    const panel=el('details');
    panel.className='hall-pass';
    panel.append(el('summary','Hall Pass'));
    return panel;
  }
  async function request(headers,scope,action,fields={}){
    const response=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json',...headers()},cache:'no-store',
      body:JSON.stringify({scope,action,...fields}),signal:AbortSignal.timeout(10000)});
    const data=await response.json();
    if(!response.ok)throw Object.assign(Error(data.error||'Hall Pass is temporarily unavailable.'),{status:response.status});
    return data;
  }
  function watch(active,refresh){
    document.addEventListener('visibilitychange',()=>{if(active())void refresh();});
    setInterval(()=>{if(active())void refresh();},5000);
  }
  const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit'});
  const date=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric'});
  const elapsed=value=>Math.max(0,Math.floor((Date.now()-Date.parse(value))/60000));
  const destinations=['Bathroom','Office','Water'];

  window.mountTeacherHallPass=({headers,classes,scopeFor,signedIn,mount})=>{
    const groups=window.ClassTargets;
    const panel=dropdown();
    panel.id='teacher-hall-pass';
    const counts=el('span');
    counts.className='hall-pass-counts';
    panel.firstElementChild.append(counts);
    mount.append(panel);
    const content=el('div');
    content.className='hall-pass-content';
    const choose=el('select');
    const status=live(),alert=live();
    const settings=el('details');
    settings.append(el('summary','Hall Pass settings'));
    const form=el('form');
    const controls={};
    function setting(name,label,type,value,min,max){
      const input=Object.assign(el('input'),{name,type});
      if(type==='checkbox')input.checked=Boolean(value);
      else{input.value=value??'';input.required=true;}
      if(type==='number'){input.min=min;input.max=max;}
      controls[name]=input;
      form.append(field(label,input));
    }
    setting('enabled','Enable for this class','checkbox',false);
    if(!scopeFor(classes.value).startsWith('b:'))setting('delegate','Share controls and visit history with authorized co-teachers','checkbox',false);
    setting('starts','Class starts (Central time)','time');
    setting('ends','Class ends (Central time)','time');
    setting('first_minutes','No passes after the bell (minutes)','number',15,0,60);
    setting('last_minutes','No passes before dismissal (minutes)','number',15,0,60);
    setting('daily_limit','Maximum per student per day','number',1,1,20);
    setting('weekly_limit','Maximum per student per week','number',3,1,50);
    setting('overdue_minutes','Alert after (minutes)','number',10,1,60);
    setting('capacity','Maximum out at once','number',1,1,10);
    setting('remind','Remind students who went yesterday','checkbox',true);
    const initial=Object.fromEntries(Object.entries(controls).map(([key,input])=>[key,input.type==='checkbox'?input.checked:input.value]));
    const choices=el('fieldset');
    choices.append(el('legend','Destinations'));
    const destinationInputs=destinations.map(name=>{
      const input=Object.assign(el('input'),{type:'checkbox',value:name,checked:true});
      choices.append(field(name,input));return input;
    });
    const save=el('button','Save Hall Pass settings');
    save.type='submit';
    const saveFeedback=live();
    saveFeedback.className='hall-pass-save-feedback';
    form.append(choices,save,saveFeedback);
    settings.append(form);
    const queue=el('ul'),out=el('ul'),history=el('ul');
    const historyPanel=el('details');
    historyPanel.append(el('summary','Visit history'),history);
    const enablePush=button('Enable waitlist push alerts',()=>void startPush());
    const disablePush=button('Turn off push alerts for this class',()=>void stopPush());
    content.append(field('Hall Pass class',choose),status,alert,el('h3','Waitlist'),queue,el('h3','Active passes'),out,historyPanel,settings,enablePush,disablePush);
    panel.append(content);
    let busy=false,writing=false,revision=0,draftScope='',state=null;
    let previousWaiting=new Set(),overdueIds=new Set(),groupEnabled=false;
    function copyClasses(){
      const value=choose.value;
      groups.populate(choose,classes.options,value||classes.value);
    }
    copyClasses();
    classes.addEventListener('change',()=>{
      const old=choose.value;
      copyClasses();
      if([...choose.options].some(option=>option.value===classes.value))choose.value=classes.value;
      if(old!==choose.value)changeClass();
    });
    new MutationObserver(copyClasses).observe(classes,{childList:true});
    function changeClass(){
      revision++;state=null;draftScope='';previousWaiting=new Set();overdueIds=new Set();
      const allClasses=choose.value==='all';
      for(const key of ['starts','ends'])controls[key].required=!allClasses;
      if(allClasses){
        for(const [key,input] of Object.entries(controls)){
          if(input.type==='checkbox')input.checked=initial[key];else input.value=initial[key];
        }
        destinationInputs.forEach(input=>input.checked=true);
      }
      counts.textContent='';alert.textContent='';saveFeedback.textContent='';queue.replaceChildren();out.replaceChildren();history.replaceChildren();
      void refresh();
    }
    choose.addEventListener('change',changeClass);
    const scope=()=>scopeFor(choose.value);
    function draw(data,reset=false){
      const current=data.scope||scope(),config=data.config;
      state=data;
      if(choose.value!=='all'&&(reset||current!==draftScope)){
        for(const [key,input] of Object.entries(controls)){
          const value=config?.[key]??initial[key];
          if(input.type==='checkbox')input.checked=Boolean(value);
          else input.value=input.type==='time'?String(value).slice(0,5):value;
        }
        destinationInputs.forEach(input=>input.checked=!config||config.destinations.includes(input.value));
        draftScope=current;
      }
      settings.hidden=!data.owner;
      enablePush.disabled=disablePush.disabled=!config?.enabled;
      const waiting=data.active.filter(pass=>pass.status==='waiting');
      const active=data.active.filter(pass=>pass.status==='out');
      counts.textContent=config?.enabled?waiting.length+' waiting · '+active.length+' out':'Off';
      status.textContent=config?.enabled?(data.bell?'Bell restriction is active. Students can join the waitlist.':'Hall Pass is accepting requests.'):
        'Set the class bell times and enable Hall Pass for this class.';
      const added=waiting.find(pass=>!previousWaiting.has(pass.id));
      if(added)alert.textContent=added.name+' joined the waitlist.';
      previousWaiting=new Set(waiting.map(pass=>pass.id));
      const late=active.filter(pass=>elapsed(pass.left_at)>=(config?.overdue_minutes??10));
      for(const pass of late){
        if(overdueIds.has(pass.id))continue;
        overdueIds.add(pass.id);
        alert.textContent=pass.name+' has been out '+elapsed(pass.left_at)+' minutes.';
        if('Notification' in window&&Notification.permission==='granted'){
          try{new Notification('Hall Pass',{body:'A student’s pass is overdue. Open your dashboard to check.',tag:'hall-pass-overdue-'+pass.id});}catch{}
        }
      }
      queue.replaceChildren(...waiting.map(pass=>{
        const row=el('li',pass.name+' · '+pass.destination+' ');
        const approve=button('Approve',()=>void mutate('approve',{visit:pass.id}));
        approve.disabled=data.bell||!config?.enabled||active.length>=(config?.capacity??1);
        row.append(approve,button('Remove',()=>void mutate('remove',{visit:pass.id})));
        return row;
      }));
      if(!waiting.length)queue.append(el('li','Nobody is waiting.'));
      out.replaceChildren(...active.map(pass=>{
        const row=el('li',pass.name+' · '+pass.destination+' · '+elapsed(pass.left_at)+' min');
        if(late.some(item=>item.id===pass.id))row.append(el('strong',' · Overdue'));
        return row;
      }));
      if(!active.length)out.append(el('li','Nobody is out.'));
      history.replaceChildren(...data.history.map(pass=>el('li',pass.name+' · '+pass.destination+' · '+
        date.format(new Date(pass.left_at))+' · '+clock.format(new Date(pass.left_at))+'–'+clock.format(new Date(pass.returned_at)))));
      if(!data.history.length)history.append(el('li','No returned passes yet.'));
    }
    async function refresh(){
      if(!signedIn()||!choose.value||busy||writing)return;
      busy=true;
      const target=revision;
      try{
        if(choose.value==='all'){
          const views=await Promise.all(groups.targets(choose).map(async option=>{
            const state=await request(headers,scopeFor(option.value),'teacher');
            return {state,label:option.text,value:option.value};
          }));
          if(target!==revision||writing)return;
          settings.hidden=!views.every(view=>view.state.owner);
          groupEnabled=views.some(view=>view.state.config?.enabled);
          enablePush.disabled=!groupEnabled;disablePush.disabled=false;
          status.textContent='Set shared rules here. Leave bell times blank to keep each class’s own schedule.';
          const lists=[[queue,'active','waiting'],[out,'active','out'],[history,'history','returned']];
          for(const [list,source,filter] of lists){
            list.replaceChildren(...views.flatMap(view=>view.state[source].filter(pass=>source==='history'||pass.status===filter).map(pass=>{
              const item=el('li',view.label+' · '+pass.name+' · '+pass.destination);
              if(filter==='waiting'){
                const approve=button('Approve',()=>void mutate('approve',{visit:pass.id},view.value));
                approve.disabled=view.state.bell||!view.state.config?.enabled||
                  view.state.active.filter(active=>active.status==='out').length>=(view.state.config?.capacity??1);
                item.append(approve,button('Remove',()=>void mutate('remove',{visit:pass.id},view.value)));
              }
              if(filter==='out')item.append(' · '+elapsed(pass.left_at)+' min');
              if(filter==='returned')item.append(' · '+date.format(new Date(pass.left_at)));
              return item;
            })));
          }
          counts.textContent=queue.children.length+' waiting · '+out.children.length+' out';
          return;
        }
        const data=await request(headers,scope(),'teacher');
        if(target===revision&&!writing)draw(data);
      }catch(error){
        if(target===revision&&!writing){
          status.textContent=error.message;
          settings.hidden=true;
          enablePush.disabled=disablePush.disabled=true;
          counts.textContent='';
        }
      }finally{busy=false;if(target!==revision)void refresh();}
    }
    async function mutate(action,fields,classValue){
      if(!signedIn()||writing)return;
      const target=revision;
      writing=true;
      const saving=action==='save';
      if(saving){save.disabled=true;choose.disabled=true;saveFeedback.textContent='Saving…';}
      try{
        if(choose.value==='all'){
          if(classValue){
            await request(headers,scopeFor(classValue),action,fields);
          }else if(saving){
            const outcome=await groups.apply(choose,async value=>{
              const target=scopeFor(value);
              const settings={...fields.settings};
              if(!settings.starts||!settings.ends){
                const {config}=await request(headers,target,'teacher');
                settings.starts||=config?.starts?.slice(0,5);
                settings.ends||=config?.ends?.slice(0,5);
              }
              if(!settings.starts||!settings.ends)throw Error('Set bell times for this class first.');
              await request(headers,target,'save',{settings});
            });
            saveFeedback.textContent=groups.summary(outcome,'Saved to');
          }
          return;
        }
        const data=await request(headers,scope(),action,fields);
        if(target===revision){
          const view=data.viewPending&&state?{...state,config:data.config}:data;
          draw(view,saving);
          if(saving){
            const {starts,ends,first_minutes,last_minutes}=data.config;
            const minuteOf=time=>Number(time.slice(0,2))*60+Number(time.slice(3,5));
            const noWindow=minuteOf(ends)-minuteOf(starts)<=first_minutes+last_minutes;
            saveFeedback.textContent='Hall Pass settings saved for '+choose.selectedOptions[0].text+'.'+
              (noWindow?' The bell restrictions cover the full class period.':'');
          }
        }
      }catch(error){
        if(target===revision)(saving?saveFeedback:alert).textContent=error.message;
      }finally{
        writing=false;
        if(saving){save.disabled=false;choose.disabled=false;}
        if(target!==revision||choose.value==='all')void refresh();
      }
    }
    form.addEventListener('invalid',event=>{
      if(event.target===form.querySelector('input:invalid')){
        const label=event.target.closest('label')?.firstChild?.textContent;
        saveFeedback.textContent=label?label+'. '+event.target.validationMessage:event.target.validationMessage;
      }
    },true);
    form.addEventListener('submit',event=>{
      event.preventDefault();
      const values=Object.fromEntries(Object.entries(controls).map(([key,input])=>[key,input.type==='checkbox'?input.checked:
        input.type==='number'?Number(input.value):input.value]));
      values.destinations=destinationInputs.filter(input=>input.checked).map(input=>input.value);
      void mutate('save',{settings:values});
    });
    async function startPush(){
      if(!(choose.value==='all'?groupEnabled:state?.config?.enabled)||!('Notification'in window)||!('serviceWorker'in navigator)||!('PushManager'in window)){
        alert.textContent='Push alerts are unavailable on this browser. Visit alerts still appear here.';return;
      }
      const target=choose.value==='all'?scopeFor(groups.targets(choose)[0]?.value):scope();
      try{
        if(await Notification.requestPermission()!=='granted')throw Error('Allow notifications in this browser to receive push alerts.');
        await navigator.serviceWorker.register(new URL('hall-pass-worker.js',root),{scope:root.href});
        const worker=await navigator.serviceWorker.ready;
        const {publicKey}=await request(headers,target,'push_key');
        const key=Uint8Array.from(atob(publicKey.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-publicKey.length%4)%4)),letter=>letter.charCodeAt(0));
        const subscription=await worker.pushManager.getSubscription()??await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
        if(choose.value==='all'){
          const outcome=await groups.apply(choose,value=>request(headers,scopeFor(value),'subscribe',{subscription:subscription.toJSON()}));
          alert.textContent=groups.summary(outcome,'Enabled alerts for');return;
        }
        await request(headers,target,'subscribe',{subscription:subscription.toJSON()});
        alert.textContent=state?.owner&&target.startsWith('a:')?
          'Waitlist push alerts are on for this class on this device for 30 days.':
          'Waitlist push alerts are on for this class on this device.';
      }catch(error){alert.textContent=error.message;}
    }
    async function stopPush(){
      if(!('serviceWorker'in navigator))return;
      try{
        const worker=await navigator.serviceWorker.getRegistration(root.href);
        const subscription=await worker?.pushManager?.getSubscription();
        if(subscription&&choose.value==='all'){
          const outcome=await groups.apply(choose,value=>request(headers,scopeFor(value),'unsubscribe',{endpoint:subscription.endpoint}));
          alert.textContent=groups.summary(outcome,'Disabled alerts for');return;
        }
        if(subscription)await request(headers,scope(),'unsubscribe',{endpoint:subscription.endpoint});
        alert.textContent='Push alerts are off for this class on this device.';
      }catch(error){alert.textContent=error.message;}
    }
    settings.hidden=true;enablePush.disabled=disablePush.disabled=true;
    panel.addEventListener('toggle',()=>{if(panel.open)void refresh();});
    watch(()=>signedIn()&&!document.hidden,refresh);
    return {panel,openSettings(){
      panel.open=true;settings.open=true;
      panel.scrollIntoView({block:'nearest'});panel.firstElementChild.focus();
    }};
  };

  window.mountStudentHallPass=({scope,headers,eligible,mount})=>{
    const panel=dropdown();
    panel.id='student-hall-pass';
    panel.hidden=true;
    const content=el('div');
    content.className='hall-pass-content';
    const picker=el('select');
    const destination=field('Destination',picker);
    const reminder=el('p'),status=live(),actionStatus=live();
    const join=button('Join waitlist',()=>void change('request',{destination:picker.value}));
    const cancel=button('Cancel request',()=>void change('cancel',{visit:visit.id}));
    const back=button('I’m back',()=>void change('return',{visit:visit.id}));
    content.append(reminder,destination,join,cancel,back,status,actionStatus);
    panel.append(content);
    mount.append(panel);
    let visit=null,busy=false,writing=false;
    function draw(data){
      visit=data.visit;
      panel.hidden=!data.enabled&&!visit;
      const selected=picker.value;
      picker.replaceChildren(...data.options.map(option=>new Option(option,option)));
      if(data.options.includes(selected))picker.value=selected;
      destination.hidden=join.hidden=Boolean(visit)||!data.enabled;
      cancel.hidden=visit?.status!=='waiting';
      back.hidden=visit?.status!=='out';
      reminder.hidden=!data.reminder;
      reminder.textContent=data.reminder?'You used a pass yesterday. If this can wait, consider letting someone else go first.':'';
      status.textContent=visit?.status==='waiting'?'You’re #'+data.position+' on the waitlist. Wait for your teacher before leaving.':
        visit?.status==='out'?'Approved for '+visit.destination+' · '+elapsed(visit.left_at)+' min elapsed. Check in when you return.':'';
    }
    async function refresh(){
      if(!eligible()){
        panel.hidden=true;
        return;
      }
      if(busy||writing)return;
      busy=true;
      try{const data=await request(headers,scope,'student');if(eligible()&&!writing)draw(data);}
      catch(error){if(!panel.hidden)actionStatus.textContent=error.message;}
      finally{busy=false;}
    }
    async function change(action,data){
      if(writing||!eligible())return;
      writing=true;
      for(const control of [join,cancel,back])control.disabled=true;
      try{
        draw(await request(headers,scope,action,data));
        actionStatus.textContent=action==='return'?'Return checked in.':action==='cancel'?'Request canceled.':'';
      }catch(error){actionStatus.textContent=error.message;}
      finally{writing=false;for(const control of [join,cancel,back])control.disabled=false;}
    }
    panel.addEventListener('toggle',()=>{if(panel.open)void refresh();});
    watch(()=>!document.hidden,refresh);
    void refresh();
  };
  if(document.getElementById('hall-pass-student-slot')){
    const block=Number(new URLSearchParams(location.search).get('block'));
    if([1,3,4,5].includes(block)){
      void window.tomcatStudent.ready.then(()=>window.mountStudentHallPass({scope:'a:'+block,
        headers:()=>window.tomcatStudent.sessionHeaders()||{},eligible:()=>Boolean(window.tomcatStudent.account()),
        mount:document.getElementById('hall-pass-student-slot')}));
    }
  }
})();
