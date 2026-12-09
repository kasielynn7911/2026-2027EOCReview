import {mountQuestionnaireAudience} from "./spotlight-questionnaire.js?v=3";
const endpoint="https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/ttd-parent-portal";
let section=null,identity=null;
function reset(){
 const account=window.tomcatStudent,anchor=document.getElementById("student-account");
 if(!account||!anchor)return;
 const current=account.account(),authorization=account.sessionHeaders()?.Authorization;
 if(!current||current.needsPassword||!authorization){section?.remove();section=null;identity=null;return;}
 if(identity===authorization&&section?.isConnected)return;
 section?.remove();identity=authorization;
 section=document.createElement("section");section.className="page";anchor.after(section);
 const api=async(action,args={})=>{
  if(account.sessionHeaders()?.Authorization!==authorization)throw Error("Sign in again.");
  const response=await fetch(endpoint,{method:"POST",credentials:"omit",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:authorization},body:JSON.stringify({action,...args})});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||"Questionnaire is unavailable.");
  return data;
 };
 mountQuestionnaireAudience(section,api,"student");
}
function init(){const account=window.tomcatStudent;if(account)Promise.resolve(account.ready).then(reset,()=>{});}
document.addEventListener("classroom-student-session",reset);
window.addEventListener("pageshow",init);
init();