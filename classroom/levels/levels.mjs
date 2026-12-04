const url=new URL(location.href),params=url.searchParams,block=params.get('block'),classId=params.get('class');
const game=params.get('game');
const scope=classId?'b:'+classId:'a:'+block;
const max=200, endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/classroom-campaign';
const el=id=>document.getElementById(id);
const node=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const panel=el('level-panel'),form=el('level-form'),select=el('level-select'),feedback=el('level-feedback');
const next=el('level-next'),check=el('level-check');
el('level-back').href=classId?'../../biology/?class='+encodeURIComponent(classId):'../?block='+encodeURIComponent(block||'');
const cover=window.tomcatGameCards?.cards[game]?.image||(game==='lock-in'?'thumbnails/class-lock-in.webp':null);
if(cover){el('level-image').src='../'+cover;el('level-image').hidden=false;}
await window.tomcatStudent?.ready;
let token=classId?'':window.tomcatStudent?.sessionHeaders()?.Authorization||'';
if(classId)try{
  const value=localStorage.getItem('biology-student:'+classId);
  if(value)token='Bearer '+value;
}catch{}
let task,completed=0,busy=false,fields=[],written=[];
let accountId=window.tomcatStudent?.account()?.id;
if(classId)try{accountId=localStorage.getItem('biology-student-name:'+classId);}catch{}
const draftKey=()=>accountId?'campaign-draft:'+scope+':'+accountId+':'+game+':'+task.level:null;
function draftValue(){
  const key=draftKey();
  try{return key?JSON.parse(localStorage.getItem(key)||'null'):null;}catch{return null;}
}
function saveDraft(){
  const key=draftKey();
  if(key)try{localStorage.setItem(key,JSON.stringify([...fields,...written].map(input=>input.value)));}catch{}
}
const status=message=>{el('level-status').textContent=message;};
function inputFor(field){
  if(field.options){
    const input=node('select');
    input.append(Object.assign(new Option('Choose a plan',''),{disabled:true}),...field.options.map(x=>new Option(x,x)));
    input.value='';
    input.required=true;
    return input;
  }
  return Object.assign(node('input'),{type:'text',inputMode:'numeric',pattern:'[+-]?[0-9]+',maxLength:25,required:true,autocomplete:'off'});
}
async function call(payload){
  const response=await fetch(endpoint,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(10000),
    headers:{'Content-Type':'application/json',Authorization:token},body:JSON.stringify({scope,game,...payload})});
  const data=await response.json();
  if(!response.ok)throw Object.assign(Error(data.error||'Levels could not connect.'),{status:response.status});
  return data;
}
function progress(){
  el('level-progress').textContent=completed+' / '+max+' levels cleared';
  el('level-stages').replaceChildren(...['Recall','Apply','Strategize','Investigate'].map((label,i)=>{
    const item=node('li','DOK '+(i+1)+' · '+label+' · '+(i*50+1)+'–'+((i+1)*50));
    if(task.depth===i+1)item.setAttribute('aria-current','step');
    return item;
  }));
  select.replaceChildren(...Array.from({length:Math.min(completed+1,max)},(_,i)=>
    new Option('Level '+(i+1)+(i<completed?' · cleared':''),String(i+1))));
  select.value=String(task.level);
}
function render(){
  status(task.zone+' · DOK '+task.depth);
  el('level-title').textContent=task.title+' levels';
  el('level-brief').textContent='Level '+task.level+' · '+task.objective;
  el('level-context').textContent=task.lesson;
  el('level-prompt').textContent=task.prompt;
  el('level-cases').replaceChildren(...(task.cases||[]).map(data=>{
    const article=node('article');
    article.append(node('h3',data.name),node('p',data.text));
    return article;
  }));
  fields=[];written=[];
  const area=el('level-fields');
  area.replaceChildren();
  for(const field of task.fields){
    const label=node('label',field.label),input=inputFor(field);
    input.setAttribute('aria-label',field.label);
    input.addEventListener('input',()=>input.removeAttribute('aria-invalid'));
    label.append(input);area.append(label);fields.push(input);
  }
  for(const instruction of task.written||[]){
    const label=node('label',instruction),input=Object.assign(node('textarea'),{required:true,maxLength:1000,rows:4});
    label.className='level-writing';
    label.append(input);area.append(label);written.push(input);
  }
  const cleared=completed>=task.level;
  const saved=!cleared&&draftValue();
  if(Array.isArray(saved))[...fields,...written].forEach((input,index)=>{if(typeof saved[index]==='string')input.value=saved[index];});
  form.hidden=cleared;
  next.hidden=!cleared||completed>=max;
  feedback.textContent=completed>=max?'Level 200 cleared. This game’s level path is complete.':cleared?'Level cleared.':'';
  progress();
  panel.hidden=false;
}
async function openLevel(level){
  if(busy)return;
  busy=true;select.disabled=true;check.disabled=true;next.disabled=true;
  try{
    const result=await call({action:'level',...(level===undefined?{}:{level})});
    task=result.task;completed=result.completed;render();el('level-brief').focus();
  }catch(error){
    status(error.message);
    if(task)select.value=String(task.level);
    else if(token&&error.status!==401&&!document.getElementById('level-retry')){
      const retry=Object.assign(node('button','Try again'),{id:'level-retry',type:'button'});
      retry.addEventListener('click',()=>{retry.remove();void openLevel();});
      el('level-status').after(retry);
    }
  }finally{busy=false;select.disabled=false;check.disabled=false;next.disabled=false;}
}
form.addEventListener('input',saveDraft);
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||!task)return;
  busy=true;check.disabled=true;select.disabled=true;
  try{
    const data=await call({action:'submit',level:task.level,responses:fields.map(x=>x.value),written:written.map(x=>x.value)});
    if(data.wrong?.length){
      fields.forEach((input,index)=>{if(data.wrong.includes(index))input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');});
      feedback.textContent=data.hint;
      fields[data.wrong[0]].focus();
      return;
    }
    completed=data.completed;
    const key=draftKey();
    if(key)try{localStorage.removeItem(key);}catch{}
    form.hidden=true;next.hidden=completed>=max;
    feedback.textContent=completed>=max?'Level 200 cleared. This game’s level path is complete.':
      data.submittedForReview?'Level cleared. Your written project was submitted for teacher review.':'Level cleared.';
    progress();
    if(!next.hidden)next.focus();
  }catch(error){feedback.textContent=error.message;}
  finally{busy=false;check.disabled=false;select.disabled=false;}
});
select.addEventListener('change',()=>void openLevel(Number(select.value)));
next.addEventListener('click',()=>void openLevel(Math.min(max,completed+1)));
if(token&&game)void openLevel();
else status(game?'Sign in through your class dashboard first.':'Open levels from a game on your class dashboard.');
