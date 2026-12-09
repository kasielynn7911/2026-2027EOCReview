const QUESTIONS=["What’s one thing you did this week that you’re proud of?","What’s something that didn’t click at first? What helped it make sense?","What do you do when you get stuck on a problem?","What’s one way a classmate helped you, or you helped a classmate?","Where have you noticed math showing up outside school?","What’s one thing you enjoy doing outside of class?","What’s a song, game, book, or show you’d recommend, and why?","If you could teach the class one thing you’re good at, what would it be?","What’s one goal you’re working toward right now?","What advice would you give a ninth grader who’s having a rough week?"];
const names={1:"Block 1",3:"Block 3",4:"Block 4",5:"TCT"};
const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
const field=(label,input)=>{const e=el("label",label);e.append(input);return e;};
const button=(label,fn)=>Object.assign(el("button",label),{type:"button",onclick:fn});
const option=(v,t)=>Object.assign(el("option",t),{value:String(v)});
const target=(type)=>Object.assign(el("input"),{type});
const status=()=>{const p=el("p");p.setAttribute("role","status");return p;};
const textImage=value=>typeof value==="string"&&value.length<=1600000&&/^[A-Za-z0-9+/]+={0,2}$/.test(value);
function monday(next=false){
 const stamp=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const d=new Date(stamp+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7)+(next?7:0));return d.toISOString().slice(0,10);
}
function photo(value,alt){
 if(!textImage(value))return null;
 const img=el("img");img.alt=alt;img.className="ttd-spotlight-portrait";img.src="data:image/jpeg;base64,"+value;return img;
}
async function encode(file){
 if(!file||file.size>20*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Choose a JPG, PNG, or WebP image up to 20 MB.");
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  const scale=Math.min(1,850/Math.max(img.width,img.height));
  const canvas=el("canvas");canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
  const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw Error("Could not prepare the photo.");
  ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL("image/jpeg",.84).split(",")[1];
  if(!textImage(data))throw Error("The photo could not be prepared. Try a smaller image.");
  return data;
 }finally{URL.revokeObjectURL(url);}
}
export const CHEER_OPTIONS=["Congratulations! You earned it.","Keep up the great work!","Your hard work is paying off!","Way to go, Student of the Week!"];
function familyInviteInstructions(url,invite){
 return [
  "Hi! Here’s your private Family Portal link. Please don’t forward it.",
  url,
  invite?"1. Open the link in Safari on your iPhone. Your one-time invite code is already filled in. Tap Continue. The invite expires after 48 hours.":"1. Open the link in Safari on your iPhone. Paste your returning sign-in key and tap Continue. Don’t use your original invite code.",
  invite?"2. Save the returning sign-in key the portal shows you. The invite works only once; the returning key is your backup.":"2. Keep your returning key somewhere private as a backup.",
  "3. Once you’re signed in, tap Set up Face ID or device passcode, then Set up a passkey. Follow your phone’s prompt. If Face ID isn’t available, use your phone’s passcode. You don’t need a separate portal PIN.",
  "4. Next time, open the Family Portal and tap Sign in with Face ID or device passcode.",
  "To leave a note, go to Class updates → Student of the Week → Send congratulations, type a personal comment, and tap Send to the honoree. I’ll review it before it’s shared privately with your child."
 ].join("\n\n");
}
function ownerSpotlightTools(host,api,week){
 const menu=el("details");menu.className="ttd-spotlight-questionnaire";menu.append(el("summary","Student of the Week Tools"));host.append(menu);
 const studentReview=el("details"),studentStatus=status(),list=el("ul");
 async function checkStudent(){
  studentStatus.textContent="Checking student congratulations…";list.replaceChildren();
  try{
   const {counts}=await api("owner_questionnaire_student-review",{week});
   if(!studentReview.isConnected)return;
   const total=(counts||[]).reduce((a,b)=>a+b,0);
   studentStatus.textContent=total?(total===1?"1 student congratulations received.":total+" student congratulations received."):"No student congratulations yet.";
   for(const [i,choice] of CHEER_OPTIONS.entries())if(counts?.[i])list.append(el("li",choice+" ("+counts[i]+")"));
  }catch(e){studentStatus.textContent=e.message;}
 }
 studentReview.append(el("summary","Review Student Congratulations"),el("p","Students choose from prewritten messages. This shows the choices they sent."),button("Refresh student congratulations",()=>void checkStudent()),studentStatus,list);
 studentReview.addEventListener("toggle",()=>{if(studentReview.open)void checkStudent();});
 const share=el("details"),shareStatus=status(),confirm=target("checkbox"),output=el("textarea");
 output.rows=10;output.readOnly=true;output.setAttribute("aria-label","Private message and setup instructions");
 const returning="https://www.theteachersdashboard.com/classroom-edition/parent/?sign-in=1";
 const copied=button("Copy link and steps",async()=>{
  try{await navigator.clipboard.writeText(output.value);shareStatus.textContent="Copied. Send it only to the verified guardian.";}
  catch{output.focus();output.select();shareStatus.textContent="Text selected. Copy it and send it privately.";}
 });
 const generate=button("Generate private family link",async()=>{
  if(generate.disabled||!confirm.checked){shareStatus.textContent="Confirm you’ve verified the guardian before generating a link.";return;}
  generate.disabled=true;shareStatus.textContent="Generating a one-time link…";
  try{
   const r=await api("owner_questionnaire_share-invite",{week,confirm:true});
   if(!/^[a-f0-9]{64}$/.test(r?.code||""))throw Error("The link could not be generated.");
   output.value=familyInviteInstructions(returning+"#invite="+r.code,true);
   shareStatus.textContent="Private link ready. It is for the verified guardian only and works once.";
   confirm.checked=false;
  }catch(e){shareStatus.textContent=e.message;}
  finally{generate.disabled=false;}
 });
 output.value=familyInviteInstructions(returning,false);
 share.append(el("summary","Share Private Family Link"),el("p","If the family has already joined, copy the returning sign-in steps below. Generate a one-time link only for a verified guardian who needs an invitation."),
  field("I’ve verified that this is the honoree’s guardian.",confirm),generate,
  button("Use returning sign-in steps",()=>{output.value=familyInviteInstructions(returning,false);shareStatus.textContent="Returning sign-in steps ready. No new invite created.";}),output,copied,shareStatus);
 menu.append(studentReview,share);
 return menu;
}
export function mountCheerControls(host,api,role,feature){
 if(!host||!/^\d{4}-\d{2}-\d{2}$/.test(feature?.week||""))return;
 const week=feature.week;
 const day=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const weekday=new Date(day+"T12:00:00Z").getUTCDay();
 const accepting=weekday!==0&&weekday!==6&&(week!=="2026-12-07"||day<="2026-12-10");
 if(accepting){
 const form=el("details");form.append(el("summary","Send congratulations"));
 const select=el("select");select.setAttribute("aria-label","Choose a congratulations message");
 CHEER_OPTIONS.forEach((message,i)=>select.append(new Option(message,String(i))));
 const msg=el("p");msg.setAttribute("role","status");
 let note;
 if(role==="family"){note=el("textarea");note.maxLength=240;note.rows=3;note.placeholder="Optional: write a personal note, up to 240 characters. No contact details or links.";note.setAttribute("aria-label","Personal comment for teacher review");}
 const send=button("Send to the honoree",async()=>{
  send.disabled=true;msg.textContent="Sending…";
  try{
   const personal=note?.value.trim();
   const r=await api(role+"_questionnaire_cheer-send",{week,...(personal?{note:personal}:{choice:Number(select.value)})});
   msg.textContent=r.already?"You’ve already sent congratulations.":r.review?"Note sent to Ms. Young for review.":"Congratulations sent.";
   select.disabled=true;if(note)note.disabled=true;
  }catch(e){msg.textContent=e.message;send.disabled=false;}
 });
 form.append(select);if(note)form.append(el("p","Or write a personal comment for Ms. Young to review."),note);
 form.append(send,msg);host.append(form);
 }
 if(role!=="owner")return;
 const menu=ownerSpotlightTools(host,api,week);
 const review=el("details"),heading=el("summary","Review Family Congratulations"),list=el("div");
 review.append(heading,list);menu.prepend(review);menu.prepend(menu.querySelector("summary"));
 let rseq=0;
 async function reviewNotes(){
  const seq=++rseq;list.replaceChildren(el("p","Checking for notes…"));
  try{
   const result=await api("owner_questionnaire_cheer-review",{week});
   if(seq!==rseq||!review.isConnected)return;
   const rows=result.pending||[];list.replaceChildren();
   if(!rows.length){list.append(el("p","No family notes waiting."));return;}
   for(const row of rows){
    const item=el("div");item.append(el("p",row.note));
    const controls=[];
    for(const [label,decision] of [["Approve for Bellwork","approved"],["Don’t share","hidden"]]){
     const b=button(label,async()=>{
      controls.forEach(x=>x.disabled=true);
      try{await api("owner_questionnaire_cheer-moderate",{week,id:row.id,decision});await reviewNotes();}
      catch(e){item.append(el("p",e.message));controls.forEach(x=>x.disabled=false);}
     });
     controls.push(b);item.append(b);
    }
    list.append(item);
   }
  }catch(e){if(seq===rseq)list.replaceChildren(el("p",e.message));}
 }
 review.addEventListener("toggle",()=>{if(review.open)void reviewNotes();});
}

export function displayFeature(feature){
 const box=el("article");box.className="ttd-questionnaire-feature";
 const kicker=el("p","🏆 Student of the Week"),head=el("h2",feature.name),img=photo(feature.portrait,"Approved portrait of "+feature.name);
 box.append(kicker,head);if(img)box.append(img);
 if(feature.note)box.append(Object.assign(el("p",feature.note),{style:"white-space:pre-wrap;overflow-wrap:anywhere"}));
 const list=el("dl");for(const item of feature.answers||[])if(QUESTIONS[item.index]&&item.text){list.append(el("dt",QUESTIONS[item.index]),el("dd",item.text));}
 box.append(list);return box;
}
function questionnaire(entry,api,role){
 const root=el("section");root.className="ttd-spotlight-questionnaire";
 root.append(el("h2","Your Student of the Week spotlight"),el("p","Week of "+entry.week+" · Only this account and Ms. Young can see this form. All questions and the photo are optional. Use no names of classmates, contact details, or other private details."));
 const form=el("form"),message=status();
 const controls=QUESTIONS.map((q,i)=>{const a=el("textarea");a.rows=2;a.maxLength=420;a.value=entry.answers?.[i]||"";form.append(field((i+1)+". "+q,a));return a;});
 const image=target("file"),remove=target("checkbox"),permit=target("checkbox");
 image.accept="image/jpeg,image/png,image/webp";
 const portraitHost=el("div");
 const describe=()=>{portraitHost.replaceChildren();const img=photo(entry.portrait,"Saved portrait, not yet shared unless published");if(img)portraitHost.append(img);};
 describe();
 form.append(field("Optional photo (you only; no one else pictured)",image),portraitHost,field("Remove the saved photo",remove));
 permit.checked=entry.permission===true;
 form.append(field("I have permission for Ms. Young to share my selected answers and optional photo with all signed-in TTD classroom blocks and verified families, after her review.",permit));
 const save=button("Save draft",()=>void send("draft")),submit=button("Submit to Ms. Young",()=>void send("submit"));
 form.append(save,submit,message);
 root.append(form);
 function lock(){
  const locked=entry.state!=="open";for(const c of [...controls,image,remove,permit,save,submit])c.disabled=locked;
  if(locked)message.textContent="Your questionnaire has been submitted.";
 }
 let busy=false;
 async function send(verb){
  if(busy||entry.state!=="open")return;
  busy=true;save.disabled=submit.disabled=true;message.textContent=verb==="submit"?"Submitting privately…":"Saving your draft…";
  try{
   const data=await api(role+"_questionnaire_"+verb,{week:entry.week,revision:entry.revision,answers:controls.map(a=>a.value),
    photo:image.files?.[0]?await encode(image.files[0]):null,removePhoto:remove.checked,permission:permit.checked});
   entry=data.entry;image.value="";remove.checked=false;describe();message.textContent=verb==="submit"?"Submitted to Ms. Young. Nothing was published.":"Draft saved.";
  }catch(error){message.textContent=error.message;}
  finally{busy=false;lock();}
 }
 form.onsubmit=e=>e.preventDefault();lock();return root;
}
async function mountLatePortrait(host,api){
 const data=await api("family_questionnaire_photo-status");
 if(!host.isConnected||!data.available)return;
 const card=el("section");card.className="ttd-spotlight-questionnaire";
 const message=status();card.append(el("h2","Add a Student of the Week photo"),message);host.append(card);
 if(data.saved){message.textContent="Your photo was saved privately for Ms. Young.";return;}
 const input=target("file");input.accept="image/*";
 const send=button("Save photo privately",async()=>{
  if(!input.files?.[0]){message.textContent="Choose a photo first.";return;}
  send.disabled=input.disabled=true;
  message.textContent="Saving your photo…";
  try{
   const r=await api("family_questionnaire_photo-save",{photo:await encode(input.files[0])});
   if(!r.saved)throw Error("The photo wasn’t saved.");
   input.value="";message.textContent="Your photo was saved privately for Ms. Young. It has not been published.";
  }catch(e){message.textContent=e.message||"The photo didn’t save. Try again.";send.disabled=input.disabled=false;}
 });
 card.append(field("Choose a photo of your child only",input),send);
}
export function mountQuestionnaireAudience(host,api,role){
 host.classList.add("ttd-spotlight-audience");
 Promise.allSettled([api(role+"_questionnaire_featured"),api(role+"_questionnaire_inbox")]).then(([a,b])=>{
  if(!host.isConnected)return;
  host.replaceChildren();
  if(a.status==="fulfilled"&&a.value.feature){host.append(displayFeature(a.value.feature));if(role!=="student")mountCheerControls(host,api,role,a.value.feature);}
  if(b.status==="fulfilled")for(const entry of b.value.entries||[])host.append(questionnaire(entry,api,role));
  if(role==="family")void mountLatePortrait(host,api).catch(()=>{});
  if(!host.childNodes.length&&role==="family")host.append(el("p",a.status==="rejected"?"The spotlight couldn’t be checked right now.":"Student of the Week · No spotlight posted yet."));
 });
}
export function mountQuestionnaireOwner(host,api){
 if(!host||host.dataset.questionnaire)return;host.dataset.questionnaire="ready";
 host.classList.add("ttd-spotlight-questionnaire");
 const body=el("div"),progress=status(),week=target("date");week.value=new Date().getDay()>=4?monday(true):monday();week.step="7";week.min=monday();
 const choose=field("Week of Monday",week);
 const writeup=el("textarea");writeup.rows=7;writeup.maxLength=1200;writeup.placeholder="Paste the write-up you want to publish.";
 const template=el("details");template.append(el("summary","See the ten-question template"));const ol=el("ol");
 for(const q of QUESTIONS)ol.append(el("li",q));template.append(ol);
 const letter=el("details");letter.append(el("summary","Letter you can copy or print"),el("p","Dear Student and Family,\n\nCongratulations on being named Student of the Week! This recognition celebrates effort, growth, and the ways you help make our classroom a better place to learn.\n\nIf you’d like, sign in to your dashboard or the Family Portal and complete the short questionnaire. The questions and photo are optional. Please include only the student in any photo. Responses go to me first, and I’ll share only what has permission to appear in the signed-in spotlight.\n\nCongratulations again!\nMs. Young"));
 const cp=button("Copy letter",async()=>{try{await navigator.clipboard.writeText(letter.querySelector("p").textContent);progress.textContent="Letter copied. Nothing was sent.";}catch{progress.textContent="Select the draft text to copy it.";}});letter.append(cp);
 host.append(el("p","One honoree for all blocks. Select a specific student and/or verified linked guardian to receive a private questionnaire. This does not send a letter or email."),choose,button("Reload week",()=>void load()),template,letter,field("Spotlight write-up (no grades or private details)",writeup),progress,body);
 let sequence=0;
 async function load(){
  const n=++sequence;body.replaceChildren();writeup.value="";writeup.disabled=true;progress.textContent="Checking the selected week…";
  try{const r=await api("owner_questionnaire_get",{week:week.value});if(n!==sequence)return;progress.textContent="";writeup.value=r.draft||"";writeup.disabled=false;render(r.entry,n,r.announcement,r.privatePhoto,r.photoUploadOpen);}
  catch(e){if(n===sequence)progress.textContent=e.message;}
 }
 async function mutation(action,payload,control,n){
  if(n!==sequence)return;control.disabled=true;week.disabled=true;
  try{await api("owner_questionnaire_"+action,{week:week.value,...payload});await load();}
  catch(e){if(n===sequence)progress.textContent=e.message;}
  finally{control.disabled=false;week.disabled=false;}
 }
 function render(row,n,announcement,privatePhoto,photoUploadOpen){
  const publishButton=(get)=>{
   const action=button(week.value>monday()?"Schedule write-up for Monday":"Publish write-up to all blocks",()=>{
    const selected=get();if(!selected.player||!writeup.value.trim()){progress.textContent="Choose the honoree and enter the write-up first.";return;}
    void mutation("announce",{...selected,note:writeup.value,confirm:true},action,n);
   });return action;
  };
  if(announcement){
   const hide=button("Unpublish write-up",()=>void mutation("hide",{},hide,n));
   body.append(el("p",announcement.name+"’s write-up is "+(week.value>monday()?"scheduled for Monday.":"published.")),hide);
  }
  if(row&&row.state!=="withdrawn"){
   body.append(publishButton(()=>({block:row.block,player:row.player,name:row.student_name})));
   body.append(el("h3",row.student_name+" · "+(row.state==="published"&&row.week>monday()?"scheduled for "+row.week:row.state)),el("p","Block: "+names[row.block]));
   const latePortrait=photo(privatePhoto,"Photo privately submitted after publication");
   if(latePortrait)body.append(el("p",row.shared_portrait?"This photo is posted with the spotlight.":"Photo saved privately. It isn’t posted to any class."),latePortrait);
   if(photoUploadOpen&&!latePortrait){
    const image=target("file");image.accept="image/jpeg,image/png,image/webp";
    const upload=button("Save photo privately",async()=>{
     if(upload.disabled)return;
     if(!image.files?.[0]){progress.textContent="Choose a photo first.";return;}
     upload.disabled=true;
     try{await mutation("photo-save",{photo:await encode(image.files[0])},upload,n);}
     catch(e){progress.textContent=e.message;upload.disabled=image.disabled=false;}
    });
    body.append(field("Upload a Student of the Week photo",image),upload);
   }
   if(photoUploadOpen&&latePortrait&&(!row.portrait||row.portrait===privatePhoto)){
    if(row.shared_portrait){
     const hide=button("Hide photo only",()=>void mutation("photo-hide",{revision:row.revision},hide,n));body.append(hide);
    }else{
     const consent=target("checkbox");
     const post=button("Post photo to all blocks",()=>{
      if(!consent.checked){progress.textContent="Confirm permission to share this photo first.";return;}
      void mutation("photo-post",{revision:row.revision,confirm:true},post,n);
     });
     body.append(field("I have permission to share this photo with signed-in classes and linked families.",consent),post);
    }
   }
   if(row.state==="submitted"||row.state==="published"){
    const picks=[];for(let i=0;i<10;i++)if(row.answers[i]){
     const c=target("checkbox");c.checked=row.state==="published"&&row.shared_answers.includes(i);
     c.disabled=row.state==="published";body.append(field(QUESTIONS[i]+" — "+row.answers[i],c));picks.push([i,c]);
    }
    const img=photo(row.portrait,"Returned portrait for teacher review"),sharePhoto=target("checkbox"),consent=target("checkbox");
    if(img){body.append(img,field("Share the portrait",sharePhoto));sharePhoto.checked=row.shared_portrait;sharePhoto.disabled=row.state==="published";}
    if(row.state==="submitted"){
     if(row.permission){
      body.append(field("I verified the required permissions and approve sharing this write-up and the selected items with ALL signed-in blocks and linked families.",consent));
      const publish=button(row.week>monday()?"Schedule for Monday in all blocks":"Publish to all blocks",()=>{if(!consent.checked){progress.textContent="Confirm school and family permission first.";return;}void mutation("publish",{revision:row.revision,confirm:true,note:writeup.value,share:picks.filter(([,c])=>c.checked).map(([i])=>i),photo:sharePhoto.checked},publish,n);});
      body.append(publish);
     }else body.append(el("p","No sharing permission was provided. Nothing can be published."));
    }else{
     const unpublish=button("Unpublish feature",()=>void mutation("unpublish",{revision:row.revision},unpublish,n));body.append(unpublish);
    }
   }
   const withdraw=button("Withdraw questionnaire",()=>{if(window.confirm("Withdraw this questionnaire and hide any feature?"))void mutation("withdraw",{revision:row.revision},withdraw,n);});body.append(withdraw);
   return;
  }
  const block=el("select"),student=el("select"),guardian=el("select"),toStudent=target("checkbox"),name=target("text"),consent=target("checkbox");
  for(const [k,v] of Object.entries(names))block.append(option(k,v));
  student.append(option("","Choose a student"));guardian.append(option("","No guardian"));name.maxLength=40;
  const send=button("Deliver private questionnaire",()=>{if(!consent.checked){progress.textContent="Confirm delivery to the selected recipient.";return;}void mutation("send",{block:Number(block.value),player:student.value,grant:guardian.value||null,toStudent:toStudent.checked,name:name.value,confirm:true},send,n);});
  body.append(field("Block",block),field("Student account",student),field("First name to display after approval",name),field("Deliver to this student’s dashboard",toStudent),field("Or select a verified guardian in the Family Portal",guardian),field("I approve delivering this questionnaire to the selected account(s).",consent),send,publishButton(()=>({block:Number(block.value),player:student.value,name:name.value})));
  let ver=0;
  const roster=async()=>{
   const t=++ver;student.replaceChildren(option("","Choose a student"));guardian.replaceChildren(option("","No guardian"));name.value="";consent.checked=false;
   try{const r=await api("owner_roster",{block:Number(block.value)});if(t===ver&&n===sequence){for(const s of r.students)student.append(option(s.id,s.name));
    if(announcement&&Number(block.value)===announcement.block&&r.students.some(s=>s.id===announcement.player)){student.value=announcement.player;void student.onchange();}
   }}
   catch(e){if(t===ver&&n===sequence)progress.textContent=e.message;}
  };
  block.onchange=()=>void roster();
  student.onchange=async()=>{
   const t=++ver;guardian.replaceChildren(option("","No guardian"));consent.checked=false;
   if(!student.value)return;
   const label=student.selectedOptions[0]?.textContent||"";name.value=label.replace(/ \(.+\)$/,"").split(/\s+/)[0];
   try{const r=await api("owner_questionnaire_guardians",{block:Number(block.value),player:student.value});
    if(t!==ver||n!==sequence)return;
    for(const [i,g] of r.guardians.entries())guardian.append(option(g.id,"Guardian "+(i+1)+" · joined "+String(g.redeemed_at).slice(0,10)));
   }catch(e){if(t===ver&&n===sequence)progress.textContent=e.message;}
  };
  guardian.onchange=()=>consent.checked=false;toStudent.onchange=()=>consent.checked=false;
  if(announcement)block.value=String(announcement.block);void roster();
 }
 week.onchange=()=>void load();void load();
}
