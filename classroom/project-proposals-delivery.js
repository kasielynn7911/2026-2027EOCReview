'use strict';
(() => {
const api='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/ttd-project-proposals';
const create=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
const button=(label,action)=>Object.assign(create('button',label),{type:'button',onclick:action});
const field=(name,input)=>{const label=create('label');input.setAttribute('aria-label',name);label.append(create('span',name),input);return label;};
const definition=[
 ['title','Project title',100],['idea','What do you want to make? How will it work?',3000],
 ['math','What Algebra I will you show? Include numbers, a rule, an equation, or a graph.',3000],
 ['supplies','What materials, prices, or measurements do you need?',2000]
];
const icons={'':'No graphic',star:'⭐ Star',chart:'📊 Graph',calculator:'🧮 Calculator',pizza:'🍕 Pizza',coins:'🪙 Money',bulb:'💡 Idea',ruler:'📏 Measure',truck:'🚚 Food truck',check:'✅ Check',camera:'📷 Photo',heart:'♥ Heart'};
const fonts={sans:'Arial, sans-serif',serif:'Georgia, serif',mono:'monospace'};
const panels=['Left panel','Center panel','Right panel'];
const prompts=['Explain your idea and what you’re making.','Show your algebra. A table, equation, or graph fits here.','Explain your results, cost per person, or what you learned.'];
const hex=/^#[a-f0-9]{6}$/i;
const imagePattern=/^data:image\/jpeg;base64,[a-z0-9+/]+={0,2}$/i;
const blank=()=>({title:'',idea:'',math:'',supplies:'',panels:panels.map((_,i)=>({heading:['The idea','The algebra','The result'][i],text:'',bg:['#d8ffef','#fff6ba','#ffd9f2'][i],ink:'#172536',icon:'',font:'sans',image:''}))});
const format=t=>new Date(t).toLocaleString('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const encode=new TextEncoder(),decode=new TextDecoder();
const rank=data=>{
 const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?
   Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v;
 return JSON.stringify(sorted(data));
};
const hexBytes=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
async function hashDraft(draft){return hexBytes(await crypto.subtle.digest('SHA-256',encode.encode(rank(draft))));}
async function recoveryVault(session){
 try{
  const raw=await crypto.subtle.digest('SHA-256',encode.encode('TTD private project backup v1\n'+session));
  const id='ttd-project-recovery-v1:'+hexBytes(raw).slice(0,32);
  const key=await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);
  const to64=bytes=>{const data=new Uint8Array(bytes);let str='';for(let i=0;i<data.length;i+=8192)str+=String.fromCharCode(...data.subarray(i,i+8192));return btoa(str);};
  const from64=value=>Uint8Array.from(atob(value),x=>x.charCodeAt(0));
  return {
   async read(){
    try{
     const envelope=JSON.parse(localStorage.getItem(id)||'null');
     if(!envelope||typeof envelope.body!=='string'||envelope.body.length>1250000)return null;
     if(envelope.expires<Date.now()){localStorage.removeItem(id);return null;}
     const opened=await crypto.subtle.decrypt({name:'AES-GCM',iv:from64(envelope.iv)},key,from64(envelope.body));
     return JSON.parse(decode.decode(opened));
    }catch{return null;}
   },
   async save(data,latest){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const body=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encode.encode(JSON.stringify(data)));
    if(!latest())return false;
    localStorage.setItem(id,JSON.stringify({iv:to64(iv),body:to64(body),expires:Date.now()+7*86400000}));
    return true;
   },
   clear(){try{localStorage.removeItem(id);}catch{}}
  };
 }catch{return null;}
}
async function call(headers,action,payload={},background=false){
 const body=JSON.stringify({action,...payload});
 const keepalive=background&&encode.encode(body).byteLength<60000;
 const r=await fetch(api,{method:'POST',cache:'no-store',credentials:'omit',headers:{...headers,'Content-Type':'application/json'},
   body,keepalive,signal:AbortSignal.timeout(14000)});
 const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'The project could not be saved.'),{status:r.status});return data;
}
function poster(data){
 const stage=create('div');stage.className='ttdp-poster';stage.setAttribute('aria-label','Trifold poster preview');
 data.panels.forEach((p,i)=>{
  const article=create('article');
  if(hex.test(p.bg))article.style.backgroundColor=p.bg;
  if(hex.test(p.ink))article.style.color=p.ink;
  if(Object.hasOwn(fonts,p.font))article.style.fontFamily=fonts[p.font];
  const title=create('h4',p.heading||panels[i]);
  article.append(create('small',panels[i]),title);
  if(p.icon&&Object.hasOwn(icons,p.icon)){const graphic=create('div',icons[p.icon].split(' ')[0]);graphic.className='ttdp-icon';article.append(graphic);}
  if(p.image&&p.image.length<=100000&&imagePattern.test(p.image)){
   const image=Object.assign(create('img'),{src:p.image,alt:'Graphic for '+panels[i].toLowerCase()});article.append(image);
  }
  if(p.text)article.append(create('p',p.text));
  stage.append(article);
 });
 return stage;
}
async function makeImage(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('Choose one JPG, PNG, or WebP image under 8 MB.');
 const bmp=await createImageBitmap(file);
 try{
  const scale=Math.min(1,560/Math.max(bmp.width,bmp.height)), canvas=create('canvas');
  canvas.width=Math.max(1,Math.round(bmp.width*scale));canvas.height=Math.max(1,Math.round(bmp.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bmp,0,0,canvas.width,canvas.height);
  for(const quality of [.75,.56,.4,.25]){const data=canvas.toDataURL('image/jpeg',quality);if(data.length<=100000&&imagePattern.test(data))return data;}
  throw Error('That picture is too detailed. Try a smaller one.');
 }finally{bmp.close();}
}
function student(host){
 const account=window.tomcatStudent;if(!host||!account)return;
 let context=null,openedDirect=false;
 const gate=()=>document.documentElement.hasAttribute('data-bellwork-first');
 const deepLink=()=>location.hash==='#student-project-proposals'||location.pathname.endsWith('/classroom/projects.html');
 const identity=()=>{const a=account.account?.(),h=account.sessionHeaders?.()||{},key=h.Authorization||h.authorization||h['x-student-session'];return a?.id&&!a.needsPassword&&key?{id:a.id,key,h}:null;};
 function bind(){
  const auth=identity();
  if(context&&auth&&context.id===auth.id&&context.key===auth.key){context.reveal?.();return;}
  openedDirect=false;
  if(context){clearTimeout(context.timer);context.feedbackNotice?.remove();context=null;}
  host.replaceChildren();host.hidden=!auth;if(!auth)return;
  const c={...auth,revision:0,data:blank(),dirty:false,busy:false,loaded:false,conflict:false,change:0,timer:null,backupVersion:0,backedUp:false,baseHash:'',closePending:false,liveShare:false};
  c.vault=recoveryVault(c.key);
  context=c;const current=()=>context===c&&identity()?.key===c.key;
  const card=create('details');card.className='ttdp-card';
  const summary=create('summary','Proposed Project Ideas');
  const body=create('div');body.className='ttdp-body';
  const status=create('p');status.setAttribute('role','status');status.className='ttdp-status';
  const sent=create('p');sent.className='ttdp-sent';
  const form=create('div');form.hidden=true;
  const intro=create('p','Plan your idea, then build a trifold. As you edit, your latest draft saves and is shared with Ms. Young. Send to Ms. Young turns in a separate final copy.');
  const feedback=create('section');feedback.className='ttdp-feedback';feedback.hidden=true;
  const feedbackTitle=create('h3','Feedback from Ms. Young');feedbackTitle.tabIndex=-1;
  const feedbackItems=create('div');feedback.append(feedbackTitle,feedbackItems);
  const notice=button('New project feedback from Ms. Young',()=>{
   if(!current()||gate())return;
   card.open=true;setTimeout(()=>{if(!current())return;feedbackTitle.focus({preventScroll:true});feedback.scrollIntoView({block:'nearest'});},100);
  });
  notice.className='ttdp-feedback-banner';notice.hidden=true;c.feedbackNotice=notice;
  (document.getElementById('student-account')||host).after(notice);
  let feedbackBusy=false,feedbackDigest='',lastCheck=0;
  async function checkFeedback(force=false){
   if(!current()||document.hidden||gate()||feedbackBusy||(!force&&Date.now()-lastCheck<22000))return;
   feedbackBusy=true;lastCheck=Date.now();
   try{
    const {items}=await call(c.h,'student_feedback');if(!current())return;
    const rows=Array.isArray(items)?items:[],unread=rows.filter(row=>!row.seen_at);
    notice.hidden=card.open||!unread.length;
    notice.textContent='New project feedback from Ms. Young'+(unread.length>1?' ('+unread.length+')':'');
    if(card.open){
     feedback.hidden=false;
     const summary=JSON.stringify(rows.map(row=>[row.id,row.created_at]));
     if(summary!==feedbackDigest||!feedbackItems.childElementCount){
      feedbackDigest=summary;
      feedbackItems.replaceChildren(...(rows.length?rows.map(row=>{
       const item=create('article');item.append(create('small',format(row.created_at)),create('p',row.message));return item;
      }):[create('p','No feedback yet.')]));
     }
     if(unread.length)void call(c.h,'student_feedback_seen',{ids:unread.map(row=>row.id)}).catch(()=>{});
    }
   }catch{/* Retry with the next active check, holding the last visible result. */}
   finally{feedbackBusy=false;}
  }
  c.feedbackTick=()=>void checkFeedback();
  void checkFeedback(true);

  const preview=create('div');
  const draw=()=>preview.replaceChildren(poster(c.data));
  function changed(redraw=true,manual=true){
   if(!current())return;
   if(manual)c.liveShare=true;
   c.dirty=true;c.change++;c.backedUp=false;clearTimeout(c.timer);void backup();
   status.textContent=c.conflict?'Copy your edits before reloading to get the newer draft.':'Unsaved changes…';
   if(!c.conflict)c.timer=setTimeout(()=>void save(false),275);
   if(redraw)draw();
  }
  async function backup(){
   if(!c.dirty||!c.loaded)return;
   const version=++c.backupVersion, draft=structuredClone(c.data), revision=c.revision, baseHash=c.baseHash, sharedIntent=c.liveShare;
   try{
    const vault=await c.vault;
    if(!vault||c.backupVersion!==version||!c.dirty)return;
    c.backedUp=await vault.save({draft,revision,baseHash,sharedIntent},()=>c.backupVersion===version&&c.dirty);
   }catch{/* The server save still runs if this device restricts local storage. */}
  }
  function clearBackup(){
   const version=++c.backupVersion;
   c.backedUp=false;
   void c.vault.then(vault=>{if(c.backupVersion===version&&!c.dirty)vault?.clear();});
  }
  async function clearConflict(){
   const {record}=await call(c.h,'load');
   if(!current())return false;
   const latest=record?.draft||blank(), latestHash=await hashDraft(latest);
   if(!current())return false;
   if(latestHash!==c.baseHash&&rank(latest)!==rank(c.data))return false;
   c.revision=record?.revision||0;c.baseHash=latestHash;
   if(rank(latest)===rank(c.data)){c.dirty=false;clearBackup();}
   return true;
  }
  async function save(sending,background=false){
   if(!current()||!c.loaded||c.conflict)return;
   if(sending&&(!c.data.title.trim()||!c.data.idea.trim())){status.textContent='Add a project title and idea before sending.';return;}
   if(c.busy){if(background)c.closePending=true;else if(!sending)c.timer=setTimeout(()=>void save(false),400);return;}
   if(!sending&&!c.dirty)return;
   const snapshot=structuredClone(c.data), now=c.change;
   c.busy=true;saveButton.disabled=true;sendButton.disabled=true;
   status.textContent=sending?'Sending to your teacher…':'Saving your draft…';
   try{
    const {record}=await call(c.h,sending?'send':'save',{revision:c.revision,project:snapshot,teacher_preview:c.liveShare||sending},background);
    if(!current())return;
    c.revision=record.revision;c.baseHash=await hashDraft(record.draft||snapshot);
    if(!current())return;
    c.dirty=c.change!==now;if(c.dirty)void backup();else clearBackup();
    if(record.sent_at){sent.textContent='Last sent to your teacher: '+format(record.sent_at)+'. New edits appear as a draft. Send again to replace the submitted copy.';sendButton.textContent='Send updated proposal';}
    status.textContent=sending?'Proposal and trifold sent.':c.dirty?'Saving newer edits…':'Draft saved.';
   }catch(e){
    if(current()){
     if(e.status===409){
      c.conflict=!(await clearConflict().catch(()=>false));
      if(!c.conflict&&c.dirty)c.closePending=true;
     }
     if(current())status.textContent=c.conflict?'A newer draft is on the server. Reload this page to compare your saved copy.':
       c.dirty?'Server save pending. Your work will retry when the connection returns.':'Draft saved.';
    }
   }
   finally{
    if(current()){
     c.busy=false;saveButton.disabled=c.conflict;sendButton.disabled=c.conflict;
     const close=c.closePending;c.closePending=false;
     if(c.dirty&&(c.change!==now||close)&&!c.conflict){
      clearTimeout(c.timer);
      if(close)queueMicrotask(()=>void save(false,true));else c.timer=setTimeout(()=>void save(false),275);
     }
    }
   }
  }
  const saveButton=button('Save draft',()=>void save(false)),sendButton=button('Send to Ms. Young',()=>void save(true));
  const retry=button('Retry loading',()=>void load());retry.hidden=true;
  const recovery=create('div');recovery.hidden=true;
  function build(){
   const editor=create('div');editor.className='ttdp-guides';
   for(const [id,label,len] of definition){
    const input=Object.assign(create(id==='title'?'input':'textarea'),{value:c.data[id],maxLength:len});
    if(id!=='title')input.rows=3;
    input.oninput=()=>{c.data[id]=input.value;changed(false);};
    editor.append(field(label,input));
   }
   const tools=create('div');tools.className='ttdp-panel-edit';
   const selected=create('select');
   panels.forEach((label,i)=>selected.add(new Option(label,i)));
   const controls=create('div');controls.className='ttdp-fields';
   function edit(){
    const i=Number(selected.value), data=c.data.panels[i];
    const tip=create('p',prompts[i]);tip.className='ttdp-tip';
    const heading=Object.assign(create('input'),{value:data.heading,maxLength:100});
    const body=Object.assign(create('textarea'),{value:data.text,maxLength:1700,rows:5});
    const bg=Object.assign(create('input'),{type:'color',value:data.bg});
    const ink=Object.assign(create('input'),{type:'color',value:data.ink});
    const graphic=create('select');Object.entries(icons).forEach(([v,label])=>graphic.add(new Option(label,v)));graphic.value=data.icon;
    const font=create('select');[['sans','Clean'],['serif','Classic'],['mono','Typewriter']].forEach(([v,label])=>font.add(new Option(label,v)));font.value=data.font;
    for(const [key,input] of Object.entries({heading,text:body,bg,ink,icon:graphic,font}))input.oninput=()=>{data[key]=input.value;changed();};
    const image=Object.assign(create('input'),{type:'file',accept:'image/jpeg,image/png,image/webp'});
    const remove=button('Remove uploaded image',()=>{data.image='';remove.disabled=true;changed();});remove.disabled=!data.image;
    image.onchange=async()=>{try{const file=image.files?.[0];if(!file)return;image.disabled=true;const src=await makeImage(file);if(current()){data.image=src;remove.disabled=false;changed();}}catch(e){if(current())status.textContent=e.message;}finally{image.value='';image.disabled=false;}};
    const style=create('div');style.className='ttdp-style';
    style.append(field('Background',bg),field('Text color',ink),field('Font',font),field('Graphic',graphic));
    controls.replaceChildren(tip,field('Panel heading',heading),field('Panel text',body),style,field('Add your own picture',image),remove);
   }
   selected.onchange=edit;edit();draw();
   tools.append(field('Which panel do you want to edit?',selected),controls);
   const actions=create('div');actions.className='ttdp-actions';actions.append(saveButton,sendButton);
   form.replaceChildren(editor,create('h3','Trifold poster builder'),tools,create('h3','Your poster preview'),preview,actions);
  }
  async function load(){
   if(!current()||c.loaded||c.busy)return;
   c.busy=true;retry.hidden=true;status.textContent='Loading your saved project…';
   try{
    const {record}=await call(c.h,'load');
    if(!current())return;
    if(record){c.data=record.draft;c.revision=record.revision;if(record.sent_at){sent.textContent='Last sent to your teacher: '+format(record.sent_at)+'. New edits appear as a draft. Send again to replace the submitted copy.';sendButton.textContent='Send updated proposal';}}
    c.baseHash=await hashDraft(c.data);
    const vault=await c.vault, cached=await vault?.read();
    if(!current())return;
    build();c.loaded=true;form.hidden=false;status.textContent=record?'Your draft is ready.':'Start with a project idea.';
    if(cached?.draft&&Array.isArray(cached.draft.panels)&&cached.draft.panels.length===3){
     if(rank(cached.draft)===rank(c.data)){clearBackup();return;}
     const restore=()=>{
      recovery.hidden=true;c.data=cached.draft;c.conflict=false;c.liveShare=Boolean(cached.sharedIntent);build();changed(true,false);
      status.textContent='Recovered your unsent edits. Saving your draft…';
     };
     if(cached.revision===c.revision||cached.baseHash===c.baseHash)restore();
     else{
      recovery.hidden=false;form.hidden=true;
      recovery.replaceChildren(create('p','A newer draft is on the server, and this browser has unsaved changes. Choose which version to continue with.'),
       button('Keep the server draft',()=>{recovery.hidden=true;form.hidden=false;clearBackup();}),
       button('Restore my unsent edits',()=>{form.hidden=false;restore();}));
     }
    }
   }catch(e){if(current()){status.textContent=e.message;retry.hidden=false;}}
   finally{if(current())c.busy=false;}
  }
  c.reconnect=()=>{if(c.dirty&&!c.conflict)void save(false);};
  c.flush=()=>{if(!c.dirty||c.conflict)return;clearTimeout(c.timer);void backup();void save(false,true);};
  card.ontoggle=()=>{if(card.open){notice.hidden=true;void load();void checkFeedback(true);}else void checkFeedback(true);};
  body.append(intro,sent,feedback,recovery,form,status,retry);card.append(summary,body);host.append(card);
  c.reveal=()=>{
   if(openedDirect||!current()||gate()||!deepLink())return;
   openedDirect=true;card.open=true;
   requestAnimationFrame(()=>{if(current()&&!gate())host.scrollIntoView({block:'start'});});
  };
  c.reveal();
 }
 document.addEventListener('classroom-student-session',bind);
 document.addEventListener('classroom-bellwork-gate',()=>{context?.reveal?.();context?.feedbackTick?.();});
 new MutationObserver(()=>context?.reveal?.()).observe(document.documentElement,{attributes:true,attributeFilter:['data-bellwork-first']});
 addEventListener('hashchange',()=>{openedDirect=false;context?.reveal?.();});
 Promise.resolve(account.ready).then(bind,bind);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)context?.flush?.();else context?.reconnect?.();});
 addEventListener('pagehide',()=>context?.flush?.());
 addEventListener('beforeunload',e=>{if(context?.dirty&&!context.backedUp){context.flush?.();e.preventDefault();e.returnValue='';}});
 addEventListener('online',()=>{context?.reconnect?.();context?.feedbackTick?.();});
 setInterval(()=>context?.feedbackTick?.(),7500);
}
window.mountProjectProposalInbox=({host,headers,signedIn})=>{
 if(!host||document.getElementById('teacher-project-proposals'))return;
 const card=create('details');card.id='teacher-project-proposals';card.className='ttdp-card';
 const wrap=create('div');wrap.className='ttdp-body';
 const picker=create('select');for(const [val,label] of [['','All classes'],[1,'Block 1'],[3,'Block 3'],[4,'Block 4'],[5,'TCT']])picker.add(new Option(label,val));
 const items=create('div'),status=create('p'),detail=create('div'),feedbackHost=create('div');status.setAttribute('role','status');
 const unposted=new Map();
 let sequence=0,detailSeq=0,mode='draft',active=null,painted='',running=false,detailStamp='';
 const stamp=item=>mode==='draft'?item.teacher_draft_at:item.sent_at;
 const previewLabel=item=>item.sent_at&&Date.parse(item.sent_at)>=Date.parse(item.teacher_draft_at)?'Matches submitted copy':'Draft · not submitted';
 const unreadDraft=item=>mode==='draft'&&item.teacher_draft_at&&(!item.teacher_seen_draft_at||Date.parse(item.teacher_seen_draft_at)<Date.parse(item.teacher_draft_at));
 const tab=(label,value)=>button(label,()=>{if(mode===value)return;mode=value;reset();});
 const working=tab('In progress','draft'),submitted=tab('Submitted','submitted');
 function paintTabs(){working.setAttribute('aria-pressed',String(mode==='draft'));submitted.setAttribute('aria-pressed',String(mode==='submitted'));}
 paintTabs();
 const announcement=create('p');
 function reset(){
  sequence++;detailSeq++;running=false;active=null;detailStamp='';painted='';
  items.replaceChildren();detail.replaceChildren();feedbackHost.replaceChildren();status.textContent='Loading projects…';
  announcement.textContent=mode==='draft'?'Shows the latest synced drafts as students work. Drafts are not submissions.':'Shows the copies students sent to you.';
  paintTabs();void list();
 }
 async function list(){
  if(!signedIn()||!card.open||document.hidden||running)return;
  const n=sequence;running=true;
  try{
   const data=await call(headers(),'teacher_list',{block:Number(picker.value),view:mode});
   if(n!==sequence||!card.open)return;
   const rows=data.items||[];
   const count=rows.length+' '+(mode==='draft'?(rows.length===1?'synced draft':'synced drafts'):(rows.length===1?'submission':'submissions'));
   const message=rows.length?count:mode==='draft'?'No live drafts have synced for this view yet.':'No proposals have been submitted for this view yet.';
   if(status.textContent!==message)status.textContent=message;
   const key=JSON.stringify(rows.map(item=>[item.account_id,item.name,item.block,stamp(item),item.sent_at,item.teacher_seen_draft_at]));
   if(key!==painted){
    painted=key;
    const focused=document.activeElement?.dataset?.projectAccount;
    const labels=create('ul');labels.className='ttdp-inbox';
    rows.forEach(item=>{
     const li=create('li'), control=button(item.name,()=>void view(item,n));
     control.dataset.projectAccount=item.account_id;
     const line=[item.block===5?'TCT':'Block '+item.block,format(stamp(item)),mode==='draft'?previewLabel(item):'Submitted',unreadDraft(item)?'New':''].filter(Boolean).join(' · ');
     li.append(control,create('span',line));labels.append(li);
    });
    items.replaceChildren(labels);
    if(focused)for(const control of labels.querySelectorAll('button'))if(control.dataset.projectAccount===focused)control.focus({preventScroll:true});
   }
   if(active){
    const current=rows.find(item=>item.account_id===active);
    if(!current){active=null;detailSeq++;detailStamp='';detail.replaceChildren();feedbackHost.replaceChildren();}
    else if(detailStamp!==stamp(current))void view(current,n,true);
   }
  }catch(e){if(n===sequence&&card.open)status.textContent=e.message;}
  finally{if(n===sequence)running=false;}
 }
 async function view(item,listSequence,quiet=false){
  const ticket=++detailSeq,changedStudent=active!==item.account_id;active=item.account_id;const selectedMode=mode;
  if(changedStudent||!feedbackHost.childElementCount)mountFeedback(item,listSequence);
  if(!quiet)detail.replaceChildren(create('p','Loading '+item.name+'’s project…'));
  try{
   const {project}=await call(headers(),'teacher_view',{account:item.account_id,view:selectedMode});
   if(ticket!==detailSeq||sequence!==listSequence||!card.open)return;
   const data=selectedMode==='draft'?project.teacher_draft:project.sent;
   if(!data)return;
   detailStamp=selectedMode==='draft'?project.teacher_draft_at:project.sent_at;
   const info=create('dl');info.className='ttdp-proposal-text';
   definition.slice(1).forEach(([key,label])=>info.append(create('dt',label),create('dd',data[key]||'Not entered')));
   const subtitle=selectedMode==='draft'?'Live draft for '+item.name+' · '+format(detailStamp)+' · '+previewLabel(project):
    'Submitted by '+item.name+' · '+format(detailStamp);
   detail.replaceChildren(create('h3',data.title||'Untitled project'),create('p',subtitle),info,poster(data));
   if(selectedMode==='draft')void call(headers(),'teacher_mark_read',{account:item.account_id,stamp:detailStamp}).then(()=>void deliveries()).catch(()=>{});
  }catch(e){if(ticket===detailSeq&&sequence===listSequence)detail.replaceChildren(create('p',e.message));}
 }
 function mountFeedback(item,listSequence){
  const footer=create('section');footer.className='ttdp-feedback';
  footer.append(create('h3','Feedback for '+item.name));
  const textarea=Object.assign(create('textarea'),{rows:3,maxLength:1800,placeholder:'Leave a note or suggest a next step…',value:unposted.get(item.account_id)||''});
  textarea.oninput=()=>unposted.set(item.account_id,textarea.value);
  const feedbackStatus=create('p');feedbackStatus.setAttribute('role','status');
  const thread=create('div');let pendingId='',pendingText='',busy=false;
  const stillCurrent=()=>listSequence===sequence&&active===item.account_id&&footer.isConnected&&card.open;
  async function loadFeedback(){
   try{
    const {items}=await call(headers(),'teacher_feedback_list',{account:item.account_id});
    if(!stillCurrent())return;
    thread.replaceChildren(...(items.length?items.map(row=>{
     const note=create('article');note.append(create('small',format(row.created_at)+(row.seen_at?' · Seen':' · Sent')),create('p',row.message));return note;
    }):[create('p','No feedback sent yet.')]));
   }catch(e){if(stillCurrent())thread.replaceChildren(create('p',e.message));}
  }
  const send=button('Send feedback to '+item.name,async()=>{
   if(!stillCurrent()||busy)return;
   const message=textarea.value.trim();
   if(!message){feedbackStatus.textContent='Write a note before sending.';textarea.focus();return;}
   if(message!==pendingText){pendingText=message;pendingId=crypto.randomUUID();}
   busy=true;send.disabled=true;textarea.disabled=true;feedbackStatus.textContent='Sending feedback…';
   try{
    await call(headers(),'teacher_feedback_send',{account:item.account_id,message,request_id:pendingId});
    if(!stillCurrent())return;
    unposted.delete(item.account_id);textarea.value='';pendingText='';pendingId='';feedbackStatus.textContent='Feedback sent to '+item.name+'’s student dashboard.';
    void loadFeedback();
   }catch(e){if(stillCurrent())feedbackStatus.textContent=e.message;}
   finally{busy=false;send.disabled=false;textarea.disabled=false;}
  });
  footer.append(field('Write feedback',textarea),send,feedbackStatus,thread);
  feedbackHost.replaceChildren(footer);void loadFeedback();
 }
 const header=document.querySelector('.dashboard-header-actions')||wrap;
 const openInbox=button('Project inbox',()=>{
  card.open=true;if(mode!=='draft'){mode='draft';reset();}
  card.scrollIntoView({block:'start'});card.querySelector('summary')?.focus({preventScroll:true});
 });
 openInbox.id='ttdp-inbox-button';openInbox.hidden=true;header.append(openInbox);
 const alert=create('p');alert.id='ttdp-delivery-alert';alert.setAttribute('role','status');alert.hidden=true;header.append(alert);
 const desktop=window.isSecureContext&&typeof Notification==='function'?button('Enable browser alerts',async()=>{
  try{
   const permission=await Notification.requestPermission();
   if(permission==='granted'){desktop.hidden=true;alert.hidden=false;alert.textContent='Project alerts are on while this dashboard is open.';}
   else{alert.hidden=false;alert.textContent='Browser alerts are off. Your inbox will still show new drafts here.';}
  }catch{alert.hidden=false;alert.textContent='Browser alerts are unavailable. Your inbox still updates here.';}
 }):null;
 if(desktop&&Notification.permission==='granted')desktop.hidden=true;
 let unreadBefore=null,deliveryBusy=false,alertTimer=0;
 async function deliveries(){
  openInbox.hidden=host.hidden||!signedIn();
  if(openInbox.hidden){unreadBefore=null;alert.hidden=true;return;}
  if(deliveryBusy)return;
  if(document.hidden&&(!desktop||Notification.permission!=='granted'))return;
  deliveryBusy=true;
  try{
   const {unread}=await call(headers(),'teacher_unread');
   if(host.hidden||!signedIn())return;
   openInbox.textContent=unread?'Project inbox · '+unread+' new':'Project inbox';
   if(unread>(unreadBefore??0)){
    alert.hidden=false;alert.textContent=unread===1?'A project draft arrived in your inbox.':unread+' project drafts are unread.';
    clearTimeout(alertTimer);
    alertTimer=setTimeout(()=>{alert.hidden=true;},9000);
    if(desktop&&Notification.permission==='granted'&&document.hidden){
     try{const n=new Notification('New project draft',{body:'Open your private teacher dashboard to read it.',tag:'ttd-project-draft'});n.onclick=()=>{window.focus();openInbox.click();n.close();};}catch{/* The dashboard badge still works. */}
    }
   }
   unreadBefore=unread;
  }catch{/* Leave the latest unread badge in place until the next check. */}
  finally{deliveryBusy=false;}
 }
 picker.onchange=reset;card.ontoggle=()=>{if(card.open)reset();else{sequence++;detailSeq++;running=false;active=null;detail.replaceChildren();feedbackHost.replaceChildren();items.replaceChildren();}};
 const choices=create('div');choices.className='ttdp-actions';choices.append(working,submitted,button('Refresh projects',list));if(desktop)choices.append(desktop);
 wrap.append(announcement,field('Class',picker),choices,status,items,detail,feedbackHost);
 card.append(create('summary','Proposed Project Ideas'),wrap);host.prepend(card);
 setInterval(()=>void list(),6000);setInterval(()=>void deliveries(),8000);
 new MutationObserver(()=>void deliveries()).observe(host,{attributes:true,attributeFilter:['hidden']});void deliveries();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void list();});
};
const host=document.getElementById('student-project-proposals');if(host)student(host);
})();
