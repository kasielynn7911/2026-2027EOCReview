'use strict';
(()=>{
 const script=document.currentScript;
 if(!script||window.ttdGamePresenceInstalled)return;window.ttdGamePresenceInstalled=true;
 const base=new URL('./',script.src).pathname;
 const root=base.replace(/classroom\/$/,'');
 const path=location.pathname.replace(/\/index\.html$/,'/');
 const query=new URLSearchParams(location.search);
 const part=path.startsWith(base)?path.slice(base.length):null;
 const standalone=['facts','formulas','chess','obby','midnight-coaster','coaster','custom'].find(key=>part===key+'/')||
  (part==='play.html'?(query.get('game')==='rescue'?'rescue':'court'):
   part==='missions/'?(['flag','escape','rally','case','battleship','vault','patient'].includes(query.get('game'))?query.get('game'):'flag'):
   path===root+'tct-formula-game.html'?'races':'');
 const onHub=['','index.html','lesson.html','projects.html'].includes(part);
 if(!standalone&&!onHub)return;
 const inline={emery:'#emery-dialog[open]',plot:'#student-plot-quest[open]:not([hidden])',clues:'#student-algebra-case-files[open]:not([hidden])',quick:'#student-quick-challenge[open]:not([hidden])'};
 const settings='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/ttd-emery-game';
 const auth=window.tomcatStudent;
 if(!auth)return;
 const blocks=[1,3,4,5];
 const notice='When this game is open and visible, your teacher can see your name, class, and which game is open. This does not track other apps or affect your grade.';
 let current=null,desired='',pending=false,lastSent=0,lastGame='',queued=false;
 function eligible(){
  const account=auth?.account?.();
  const block=Number(query.get('block')||(standalone==='races'?5:1));
  return Boolean(account?.id&&!account.needsPassword&&blocks.includes(Number(account.block))&&Number(account.block)===block);
 }
 function panel(key){return document.querySelector(inline[key]);}
 function pick(){
  if(standalone)return standalone;
  if(panel('emery'))return 'emery';
  if(desired&&panel(desired))return desired;
  return Object.keys(inline).find(panel)||'';
 }
 function display(key){
  const host=standalone?(document.querySelector('main')||document.body):panel(key);
  if(!host||host.querySelector('[data-game-presence-note]')) return;
  const p=document.createElement('p');p.dataset.gamePresenceNote='';p.textContent=notice;
  if(host.matches('details'))host.querySelector('summary')?.after(p);
  else if(host.matches('dialog'))host.querySelector('header')?.after(p);
  else host.append(p);
 }
 function update(){
  if(document.hidden||!eligible())return;
  const key=pick();
  if(!key)return;
  display(key);
  const account=auth.account()?.id;
  if(account!==current){current=account;lastSent=0;lastGame='';}
  if(pending||(lastGame===key&&Date.now()-lastSent<40000))return;
  const headers=auth.sessionHeaders?.()||{};
  if(!(headers.Authorization||headers.authorization||headers['x-student-session']))return;
  pending=true;
  fetch(settings,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({action:'heartbeat',game:key}),signal:AbortSignal.timeout(8000)})
   .then(r=>{if(r.ok&&current===account){lastSent=Date.now();lastGame=key;}})
   .catch(()=>{}).finally(()=>{pending=false;});
 }
 function queue(){
  if(queued)return;queued=true;
  setTimeout(()=>{queued=false;update();},30);
 }
 document.addEventListener('toggle',e=>{if(e.target.matches?.('details[open]'))desired=Object.keys(inline).find(key=>e.target.matches(inline[key]))||desired;queue();},true);
 document.addEventListener('focusin',e=>{desired=Object.keys(inline).find(key=>e.target.closest?.(inline[key]))||desired;queue();});
 document.addEventListener('visibilitychange',queue);
 document.addEventListener('tomcatstudentchange',queue);
 window.addEventListener('online',queue);
 window.addEventListener('pageshow',queue);
 if(onHub)new MutationObserver(queue).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','hidden']});
 setInterval(update,45000);
 queue();Promise.resolve(auth.ready).then(queue).catch(()=>{});
})();