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
async function call(headers,action,payload={}){
 const r=await fetch(api,{method:'POST',cache:'no-store',credentials:'omit',headers:{...headers,'Content-Type':'application/json'},
   body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(14000)});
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
  if(context){clearTimeout(context.timer);context=null;}
  host.replaceChildren();host.hidden=!auth;if(!auth)return;
  const c={...auth,revision:0,data:blank(),dirty:false,busy:false,loaded:false,conflict:false,change:0,timer:null};
  context=c;const current=()=>context===c&&identity()?.key===c.key;
  const card=create('details');card.className='ttdp-card';
  const summary=create('summary','Proposed Project Ideas');
  const body=create('div');body.className='ttdp-body';
  const status=create('p');status.setAttribute('role','status');status.className='ttdp-status';
  const sent=create('p');sent.className='ttdp-sent';
  const form=create('div');form.hidden=true;
  const intro=create('p','Plan your idea, then build a trifold. Drafts save as you work. Your teacher only sees the copy you send.');
  const preview=create('div');
  const draw=()=>preview.replaceChildren(poster(c.data));
  function changed(redraw=true){
   if(!current())return;
   c.dirty=true;c.change++;clearTimeout(c.timer);
   status.textContent=c.conflict?'Copy your edits before reloading to get the newer draft.':'Unsaved changes…';
   if(!c.conflict)c.timer=setTimeout(()=>void save(false),1000);
   if(redraw)draw();
  }
  async function save(sending){
   if(!current()||!c.loaded||c.conflict)return;
   if(sending&&(!c.data.title.trim()||!c.data.idea.trim())){status.textContent='Add a project title and idea before sending.';return;}
   if(c.busy){if(!sending)c.timer=setTimeout(()=>void save(false),400);return;}
   if(!sending&&!c.dirty)return;
   const snapshot=structuredClone(c.data), now=c.change;
   c.busy=true;saveButton.disabled=true;sendButton.disabled=true;
   status.textContent=sending?'Sending to your teacher…':'Saving your draft…';
   try{
    const {record}=await call(c.h,sending?'send':'save',{revision:c.revision,project:snapshot});
    if(!current())return;
    c.revision=record.revision;c.dirty=c.change!==now;
    if(record.sent_at){sent.textContent='Last sent to your teacher: '+format(record.sent_at)+'. Edits stay private until you send again.';sendButton.textContent='Send updated proposal';}
    status.textContent=sending?'Proposal and trifold sent.':c.dirty?'Saving newer edits…':'Draft saved.';
   }catch(e){if(current()){c.conflict=e.status===409;status.textContent=e.message;}}
   finally{
    if(current()){
     c.busy=false;saveButton.disabled=c.conflict;sendButton.disabled=c.conflict;
     if(c.dirty&&c.change!==now&&!c.conflict){clearTimeout(c.timer);c.timer=setTimeout(()=>void save(false),400);}
    }
   }
  }
  const saveButton=button('Save draft',()=>void save(false)),sendButton=button('Send to Ms. Young',()=>void save(true));
  const retry=button('Retry loading',()=>void load());retry.hidden=true;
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
    if(record){c.data=record.draft;c.revision=record.revision;if(record.sent_at){sent.textContent='Last sent to your teacher: '+format(record.sent_at)+'. Edits stay private until you send again.';sendButton.textContent='Send updated proposal';}}
    build();c.loaded=true;form.hidden=false;status.textContent=record?'Your draft is ready.':'Start with a project idea.';
   }catch(e){if(current()){status.textContent=e.message;retry.hidden=false;}}
   finally{if(current())c.busy=false;}
  }
  c.reconnect=()=>{if(c.dirty&&!c.conflict)void save(false);};
  card.ontoggle=()=>{if(card.open)void load();};
  body.append(intro,sent,form,status,retry);card.append(summary,body);host.append(card);
  c.reveal=()=>{
   if(openedDirect||!current()||gate()||!deepLink())return;
   openedDirect=true;card.open=true;
   requestAnimationFrame(()=>{if(current()&&!gate())host.scrollIntoView({block:'start'});});
  };
  c.reveal();
 }
 document.addEventListener('classroom-student-session',bind);
 document.addEventListener('classroom-bellwork-gate',()=>context?.reveal?.());
 new MutationObserver(()=>context?.reveal?.()).observe(document.documentElement,{attributes:true,attributeFilter:['data-bellwork-first']});
 addEventListener('hashchange',()=>{openedDirect=false;context?.reveal?.();});
 Promise.resolve(account.ready).then(bind,bind);
 addEventListener('beforeunload',e=>{if(context?.dirty){e.preventDefault();e.returnValue='';}});
 addEventListener('online',()=>context?.reconnect?.());
}
window.mountProjectProposalInbox=({host,headers,signedIn})=>{
 if(!host||document.getElementById('teacher-project-proposals'))return;
 const card=create('details');card.id='teacher-project-proposals';card.className='ttdp-card';
 const wrap=create('div');wrap.className='ttdp-body';
 const picker=create('select');for(const [val,label] of [['','All classes'],[1,'Block 1'],[3,'Block 3'],[4,'Block 4'],[5,'TCT']])picker.add(new Option(label,val));
 const items=create('div');const status=create('p');status.setAttribute('role','status');const detail=create('div');let sequence=0,detailSeq=0;
 async function list(){
  if(!signedIn()||!card.open)return;
  const n=++sequence;detailSeq++;detail.replaceChildren();items.replaceChildren();status.textContent='Loading sent proposals…';
  try{
   const data=await call(headers(),'teacher_list',{block:Number(picker.value)});
   if(n!==sequence)return;
   status.textContent=data.items.length?data.items.length+' sent proposal'+(data.items.length===1?'':'s'):'No proposals have been sent for this view yet.';
   const labels=create('ul');labels.className='ttdp-inbox';
   data.items.forEach(item=>{
    const li=create('li'), line=(item.block===5?'TCT':'Block '+item.block)+' · '+format(item.sent_at);
    li.append(button(item.name,()=>void view(item,n)),create('span',line));labels.append(li);
   });
   items.replaceChildren(labels);
  }catch(e){if(n===sequence)status.textContent=e.message;}
 }
 async function view(item,listSequence){
  const ticket=++detailSeq;
  detail.replaceChildren(create('p','Loading '+item.name+'’s proposal…'));
  try{
   const {project}=await call(headers(),'teacher_view',{account:item.account_id});
   if(ticket!==detailSeq||sequence!==listSequence)return;
   const data=project.sent;
   const info=create('dl');info.className='ttdp-proposal-text';
   definition.slice(1).forEach(([key,label])=>info.append(create('dt',label),create('dd',data[key]||'Not entered')));
   detail.replaceChildren(create('h3',data.title),create('p','Submitted by '+item.name+' · '+format(project.sent_at)),info,poster(data));
  }catch(e){if(ticket===detailSeq&&sequence===listSequence)detail.replaceChildren(create('p',e.message));}
 }
 picker.onchange=list;card.ontoggle=()=>{if(card.open)void list();else{sequence++;detailSeq++;detail.replaceChildren();items.replaceChildren();}};
 wrap.append(create('p','Privately review each student’s submitted idea and poster. Unsent draft changes don’t appear here.'),field('Class',picker),button('Refresh submissions',list),status,items,detail);
 card.append(create('summary','Proposed Project Ideas'),wrap);host.prepend(card);
};
const host=document.getElementById('student-project-proposals');if(host)student(host);
})();
