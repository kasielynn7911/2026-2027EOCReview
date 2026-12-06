'use strict';
(() => {
  const root=new URL('../',document.currentScript.src);
  const endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/classroom-hall-pass';
  const options={
    hall_wait:'A student joins the Hall Pass waitlist',
    hall_overdue:'A Hall Pass is overdue',
    student_message:'A student sends a private message',
    bellwork:'A bellwork response is submitted',
    exit_ticket:'An exit ticket is submitted',
    video:'A video lesson is completed',
    test:'A test is submitted',
    worksheet:'A worksheet is submitted',
    administrator:'An administrator link is opened for the first time',
  };
  const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
  const labeled=(text,input)=>{
    const label=el('label');
    label.append(input,document.createTextNode(' '+text));
    return label;
  };
  window.makeNotificationSettings=({headers,signedIn})=>{
    const panel=el('details');panel.className='panel';
    const form=el('form'),enabled=Object.assign(el('input'),{type:'checkbox'});
    const topics=el('fieldset');topics.append(el('legend','Send an alert when'));
    const choices=Object.entries(options).map(([value,text])=>{
      const input=Object.assign(el('input'),{type:'checkbox',value,checked:['hall_wait','hall_overdue'].includes(value)});
      topics.append(labeled(text,input));
      return input;
    });
    const save=Object.assign(el('button','Save notifications'),{type:'submit'});
    const test=Object.assign(el('button','Send a test notification'),{type:'button',disabled:true});
    const status=el('p');status.setAttribute('role','status');
    form.append(labeled('Enable push notifications on this device',enabled),topics,save,test);
    panel.append(el('summary','Phone notifications'),el('p','Set up alerts on the phone that should receive them.'),
      form,status);
    const supported=()=>('serviceWorker'in navigator)&&('PushManager'in window)&&('Notification'in window);
    const call=async(action,body={})=>{
      const response=await fetch(endpoint,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(12000),
        headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify({action:'notify_'+action,...body})});
      const result=await response.json();
      if(!response.ok)throw Error(result.error||'Notifications are temporarily unavailable.');
      return result;
    };
    let setting=false;
    async function existingSubscription(){
      const worker=await navigator.serviceWorker.getRegistration(root.href);
      return await worker?.pushManager?.getSubscription();
    }
    async function load(){
      form.hidden=!signedIn()||!supported();
      if(form.hidden){
        status.textContent=signedIn()?'Push is unavailable here. On iPhone, open the dashboard from its Home Screen icon.':'Sign in as the classroom owner.';
        return;
      }
      const subscription=await existingSubscription();
      const {settings}=await call('get',{endpoint:subscription?.endpoint});
      if(!settings)return;
      enabled.checked=settings.enabled;
      choices.forEach(input=>{input.checked=settings.topics.includes(input.value);});
      test.disabled=!settings.enabled;
    }
    panel.addEventListener('toggle',()=>{if(panel.open)void load().catch(error=>{status.textContent=error.message;});});
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(setting||!signedIn()||!supported())return;
      const topics=choices.filter(input=>input.checked).map(input=>input.value);
      if(enabled.checked&&!topics.length){status.textContent='Choose at least one alert or turn notifications off.';return;}
      setting=true;save.disabled=true;status.textContent='';
      try{
        if(enabled.checked&&await Notification.requestPermission()!=='granted')
          throw Error('Allow notifications for this website in your phone settings.');
        let subscription=await existingSubscription();
        if(enabled.checked){
          await navigator.serviceWorker.register(new URL('hall-pass-worker.js',root),{scope:root.href});
          if(!subscription){
            const worker=await navigator.serviceWorker.ready;
            const {publicKey}=await call('key');
            const urlSafe=publicKey.replace(/-/g,'+').replace(/_/g,'/');
            const key=Uint8Array.from(atob(urlSafe.padEnd(Math.ceil(urlSafe.length/4)*4,'=')),char=>char.charCodeAt(0));
            subscription=await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
          }
        }
        if(subscription)await call('save',{subscription:subscription.toJSON(),enabled:enabled.checked,topics});
        test.disabled=!enabled.checked||!subscription;
        status.textContent=enabled.checked?'Your notification choices were saved for this device.':'Push notifications are off on this device.';
      }catch(error){status.textContent=error.message;}
      finally{setting=false;save.disabled=false;}
    });
    test.onclick=async()=>{
      test.disabled=true;
      try{
        const subscription=await existingSubscription();
        await call('test',{endpoint:subscription?.endpoint});
        status.textContent='Test notification sent.';
      }catch(error){status.textContent=error.message;}
      finally{test.disabled=!enabled.checked;}
    };
    return panel;
  };
})();
