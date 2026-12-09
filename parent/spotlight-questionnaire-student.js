import {mountQuestionnaireAudience,CHEER_OPTIONS,mountCheerControls} from "./spotlight-questionnaire.js?v=8";
const endpoint="https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/ttd-parent-portal";
let section=null,identity=null,cheers=null,cheerSeq=0;
function clearCheers(){cheerSeq++;cheers?.remove();cheers=null;cardKey="";sentAlready=false;}
function reset(){
 const account=window.tomcatStudent,anchor=document.getElementById("student-account");
 if(!account||!anchor)return;
 const current=account.account(),authorization=account.sessionHeaders()?.Authorization;
 if(!current||current.needsPassword||!authorization){clearCheers();section?.remove();section=null;identity=null;return;}
 if(identity===authorization&&section?.isConnected)return;
 section?.remove();clearCheers();identity=authorization;
 section=document.createElement("section");section.className="page";anchor.after(section);
 const api=async(action,args={})=>{
  if(account.sessionHeaders()?.Authorization!==authorization)throw Error("Sign in again.");
  const response=await fetch(endpoint,{method:"POST",credentials:"omit",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:authorization},body:JSON.stringify({action,...args})});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||"Questionnaire is unavailable.");
  return data;
 };
 mountQuestionnaireAudience(section,api,"student");
 syncBellwork();
}
const chicagoDay=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
let timer,cardKey="",observed="",sentAlready=false;
function mountAt(position){
 const bellwork=document.querySelector("#student-bellwork"),dialog=document.querySelector("dialog.bellwork-first[open]");
 if(position==="login")return {after:document.querySelector("#student-account")};
 if(position==="before")return {after:dialog?.querySelector("h2")||bellwork?.querySelector("summary")};
 if(position==="receive"&&Number(window.tomcatStudent?.account()?.block)===5)return {after:document.querySelector("#student-account")};
 if(["receive","after"].includes(position))return dialog?{}:{after:bellwork||document.querySelector("#student-account")};
 return {};
}
async function syncBellwork(){
 const day=chicagoDay(),auth=window.tomcatStudent?.sessionHeaders()?.Authorization;
 if(!auth||!identity||auth!==identity||day<"2026-12-09")return;
 const seq=++cheerSeq;
 const request=async(action,args={})=>{
  const response=await fetch(endpoint,{method:"POST",credentials:"omit",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:auth},body:JSON.stringify({action,...args})});
  const data=await response.json();if(!response.ok)throw Error(data.error||"Congratulations are unavailable.");return data;
 };
 try{
  const data=await request("student_questionnaire_cheer-bellwork");
  if(seq!==cheerSeq||auth!==window.tomcatStudent?.sessionHeaders()?.Authorization)return;
  const {after}=mountAt(data.position);
  if(!after?.isConnected){cheers?.remove();cheers=null;cardKey="";return;}
  if(data.position==="receive"){
   const items=[...(data.messages||[]).map(r=>CHEER_OPTIONS[r.choice]),...(data.notes||[])].filter(t=>typeof t==="string"&&t);
   const key=JSON.stringify(items),existing=cheers?.isConnected&&cardKey===key&&after.nextElementSibling===cheers;
   if(existing)return;
   const wasOpen=cheers?.open??true;
   cheers?.remove();cheers=document.createElement("details");cheers.className="ttd-spotlight-audience";cheers.open=wasOpen;
   const head=document.createElement("summary");head.textContent="Congratulations from your school community!";
   const list=document.createElement(items.length?"ul":"p");
   if(!items.length)list.textContent="No messages yet. You can check again here.";
   for(const message of items){const row=document.createElement("li");row.textContent=message;list.append(row);}
   const refresh=document.createElement("button");refresh.type="button";refresh.textContent="Refresh congratulations";refresh.onclick=()=>void syncBellwork();
   cheers.append(head,list,refresh);after.after(cheers);cardKey=key;return;
  }
  if(cheers?.isConnected&&after.nextElementSibling===cheers&&cardKey===data.position)return;
  cheers?.remove();cheers=document.createElement("section");cheers.className="ttd-spotlight-audience";after.after(cheers);cardKey=data.position;
  if(sentAlready){const status=document.createElement("p");status.textContent="You’ve already sent congratulations.";cheers.append(status);return;}
  mountCheerControls(cheers,async(action,args)=>{const r=await request(action,args);if(r.sent||r.already)sentAlready=true;return r;},"student",{week:data.week});
 }catch{}
}
function syncSoon(){clearTimeout(timer);timer=setTimeout(()=>void syncBellwork(),200);}
document.addEventListener("classroom-bellwork-gate",syncSoon);
document.addEventListener("toggle",event=>{if(event.target?.matches?.("dialog.bellwork-first, #student-bellwork"))syncSoon();},true);
new MutationObserver(()=>{
 const bellwork=document.querySelector("#student-bellwork"),dialog=document.querySelector("dialog.bellwork-first");
 const state=[Boolean(bellwork),Boolean(bellwork?.open),Boolean(dialog?.open),Boolean(dialog?.contains(bellwork))].join(":");
 if(state!==observed){observed=state;syncSoon();}
}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["open"]});
setInterval(()=>{if(!document.hidden&&identity&&chicagoDay()>="2026-12-09")void syncBellwork();},25000);
function init(){const account=window.tomcatStudent;if(account)Promise.resolve(account.ready).then(reset,()=>{});}
document.addEventListener("classroom-student-session",reset);
window.addEventListener("pageshow",init);
init();