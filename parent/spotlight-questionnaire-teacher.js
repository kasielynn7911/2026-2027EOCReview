import {displayFeature,mountCheerControls} from "./spotlight-questionnaire.js?v=7";
const api="https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/ttd-parent-portal";
const card=document.getElementById("dashboard-student-spotlight");
const app=document.getElementById("app");
const intro=card?.querySelector(".ttd-student-award-name");
const note=card?.querySelector(".ttd-student-award-note");
if(card&&app&&intro&&note){
 const region=document.createElement("div");region.setAttribute("aria-live","polite");
 region.id="dashboard-published-spotlight";note.after(region);
 let controller,last="",stale=true;
 const token=()=>{try{return localStorage.getItem("tomcat-teacher-browser-v1")||"";}catch{return "";}};
 function clear(){controller?.abort();last="";stale=true;region.replaceChildren();intro.hidden=note.hidden=false;}
 async function render(){
  const auth=token();
  if(app.hidden||!/^[a-f0-9]{64}$/.test(auth)){clear();return;}
  if(document.hidden)return;
  if(last&&last!==auth)clear();
  if(controller&&!controller.signal.aborted&&!stale)return;
  controller?.abort();
  const attempt=new AbortController();controller=attempt;stale=false;last=auth;
  try{
   const request=(action,args={})=>fetch(api,{method:"POST",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:attempt.signal,
    headers:{"Content-Type":"application/json","X-Teacher-Browser":auth},body:JSON.stringify({action,...args})});
   const r=await request("owner_questionnaire_featured");
   if(attempt.signal.aborted||app.hidden||token()!==auth)return;
   if(!r.ok){clear();return;}
   const out=await r.json();
   if(attempt.signal.aborted||app.hidden||token()!==auth)return;
   if(out.feature){region.replaceChildren(displayFeature(out.feature));intro.hidden=note.hidden=true;
    mountCheerControls(region,async(action,args)=>{const rr=await request(action,args);const data=await rr.json();if(!rr.ok)throw Error(data.error||"Could not complete this action.");return data;},"owner",out.feature);}
   else{region.replaceChildren();intro.hidden=note.hidden=false;}
  }catch{if(attempt===controller&&!attempt.signal.aborted)stale=true;}
 }
 const refresh=()=>{stale=true;void render();};
 new MutationObserver(()=>{if(app.hidden)clear();else refresh();}).observe(app,{attributes:true,attributeFilter:["hidden"]});
 window.addEventListener("pageshow",refresh);document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
 window.addEventListener("storage",event=>{if(event.key==="tomcat-teacher-browser-v1")refresh();});
 setInterval(()=>{if(!document.hidden&&!region.querySelector("details[open]"))refresh();},45000);
 void render();
}
