import {mountQuestionnaireAudience,CHEER_OPTIONS} from "./spotlight-questionnaire.js?v=7";
const endpoint="https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/ttd-parent-portal";
let section=null,identity=null,cheers=null,cheerSeq=0;
function clearCheers(){cheerSeq++;cheers?.remove();cheers=null;}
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
function bellworkSurface(){
 const dialog=document.querySelector("dialog.bellwork-first[open]");
 if(dialog&&dialog.querySelector("#student-bellwork"))return dialog;
 if(dialog)return dialog.querySelector("details[open]")?dialog:null;
 return document.querySelector('#student-bellwork[open]');
}
async function syncBellwork(){
 const box=bellworkSurface(),auth=window.tomcatStudent?.sessionHeaders()?.Authorization;
 if(!box||!auth||!identity||auth!==identity){clearCheers();return;}
 if(cheers?.parentNode===box)return;
 const seq=++cheerSeq;
 try{
  const response=await fetch(endpoint,{method:"POST",credentials:"omit",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:auth},body:JSON.stringify({action:"student_questionnaire_cheer-bellwork"})});
  const data=await response.json();
  if(!response.ok||seq!==cheerSeq||auth!==window.tomcatStudent?.sessionHeaders()?.Authorization||bellworkSurface()!==box)return;
  const items=[...(data.messages||[]).map(r=>CHEER_OPTIONS[r.choice]),...(data.notes||[])].filter(t=>typeof t==="string"&&t);
  if(!items.length)return;
  cheers?.remove();cheers=document.createElement("details");cheers.className="ttd-spotlight-audience";cheers.open=true;
  const head=document.createElement("summary");head.textContent="Congratulations from your school community!";
  const list=document.createElement("ul");
  for(const message of items){const row=document.createElement("li");row.textContent=message;list.append(row);}
  cheers.append(head,list);
  if(box.matches("dialog"))box.querySelector("h2")?.after(cheers);else box.querySelector("summary")?.after(cheers);
 }catch{}
}
document.addEventListener("classroom-bellwork-gate",()=>void syncBellwork());
document.addEventListener("toggle",event=>{if(event.target?.matches?.("dialog.bellwork-first, #student-bellwork"))void syncBellwork();},true);
let observedSurface=null;
new MutationObserver(()=>{const next=bellworkSurface();if(next!==observedSurface){observedSurface=next;void syncBellwork();}}).observe(document.body,{childList:true,subtree:true});
function init(){const account=window.tomcatStudent;if(account)Promise.resolve(account.ready).then(reset,()=>{});}
document.addEventListener("classroom-student-session",reset);
window.addEventListener("pageshow",init);
init();