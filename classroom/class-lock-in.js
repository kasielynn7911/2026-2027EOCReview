'use strict';
(() => {
  const endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/class-lock-in';
  const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
  const button=(label,action)=>{
    const node=Object.assign(el('button',label),{type:'button'});
    node.addEventListener('click',action);
    return node;
  };
  const field=(label,control)=>{const node=el('label',label);node.append(control);return node;};
  const letter=index=>'ABCD'[index];
  const gradeText=(correct,possible)=>possible>0?correct+'/'+possible+' ('+Math.round(100*correct/possible)+'%)':'—';

  async function call(scope,action,data,headers,keepalive=false){
    const result=await fetch(endpoint,{
      method:'POST',cache:'no-store',keepalive,signal:AbortSignal.timeout(action==='draft_feedback'?42000:9000),
      headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({scope,action,...data})
    });
    const body=await result.json();
    if(!result.ok)throw Object.assign(Error(body.error||'Class Lock-In is unavailable.'),{status:result.status});
    return body;
  }

  function clock(root){
    let target=0,running=false,paused=0;
    function draw(){
      const seconds=Math.ceil((running?Math.max(0,target-performance.now()):paused)/1000);
      const value=String(seconds).padStart(2,'0')+' s';
      if(root.textContent!==value)root.textContent=value;
      return seconds;
    }
    const timer=setInterval(()=>{
      if(!root.isConnected){clearInterval(timer);return;}
      if(!root.hidden)draw();
    },120);
    return {
      update(state){
        const phase=state.phase;
        running=phase==='open';
        paused=phase==='paused'?state.timeLeft:0;
        target=performance.now()+(state.timeLeft||0);
        root.hidden=!['open','paused','closed'].includes(phase);
        draw();
      },
      open:()=>running&&draw()>0
    };
  }

  window.ClassLockIn={call,el,button,field,letter,clock,gradeText};
})();
