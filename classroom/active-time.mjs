export function trackClassroomTime({eligible,send}){
  let activeSince=0,lastInteraction=0,tracking=false;
  function markActivity(){
    if(!eligible()||document.hidden)return;
    const now=performance.now();
    if(!activeSince||now-lastInteraction>90000)activeSince=now;
    lastInteraction=now;
  }
  for(const event of ['pointerdown','keydown','scroll','input']){
    document.addEventListener(event,eventData=>{
      if(eventData.isTrusted)markActivity();
    },{capture:true,passive:true});
  }
  function stopTracking(){activeSince=lastInteraction=0;}
  document.addEventListener('visibilitychange',stopTracking);
  window.addEventListener('blur',stopTracking);
  setInterval(async()=>{
    if(!eligible()||document.hidden||!document.hasFocus()||tracking)return;
    if([...document.querySelectorAll('video')].some(video=>!video.paused&&!video.ended&&video.readyState>=2))markActivity();
    const now=performance.now();
    if(!activeSince||now-activeSince<15000||now-lastInteraction>90000)return;
    tracking=true;
    try{await send();}catch{}
    finally{tracking=false;}
  },15000);
}
