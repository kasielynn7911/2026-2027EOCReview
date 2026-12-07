'use strict';
(()=>{
const host=document.getElementById('student-independent-lesson');
const options=[[1,'Block 1'],[3,'Block 3'],[4,'Block 4'],[5,'TCT']];
const allowed=new Set(options.map(x=>x[0]));
const isLegacy=location.hostname==='kasielynn7911.github.io';
const api='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/'+(isLegacy?'':'owner-classroom-gateway/')+'class-lock-in';
const el=(tag,s='')=>Object.assign(document.createElement(tag),{textContent:s});
const button=(s,fn)=>Object.assign(el('button',s),{type:'button',onclick:fn});
const note=()=>{const p=el('p');p.setAttribute('role','status');return p};
async function call(block,action,headers,extra={}){
 const r=await fetch(api,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',...headers},signal:AbortSignal.timeout(12000),
  body:JSON.stringify({scope:'a:'+block,action,...extra})});
 const body=await r.json();if(!r.ok)throw Error(body.error||'Student Lesson could not connect.');return body;
}
if(!host){
 const anchor=document.getElementById('teacher-lesson');
 if(!anchor||typeof teacherHeaders!=='function')return;
 const panel=el('details');panel.className='panel lock-in';panel.id='teacher-independent-lesson';
 const status=note(), results=el('div'), select=el('select'), label=el('label','Class ');
 for(const [id,name] of options)select.append(new Option(name,id));
 const reload=button('Refresh submissions',load);
 label.append(select);panel.append(el('summary','Student Lesson submissions'),label,reload,status,results);anchor.after(panel);
 let generation=0;
 async function load(){
  const g=++generation;results.replaceChildren();status.textContent='Checking submissions…';reload.disabled=true;
  try{
   const data=await call(Number(select.value),'student_lesson_results',teacherHeaders(),{teacher:true});
   if(g!==generation)return;
   if(!data.lesson){status.textContent='No Student Lesson assigned.';return;}
   status.textContent=data.lesson.title+' · '+data.rows.length+' submitted';
   const list=el('ul');for(const row of data.rows)list.append(el('li',row.name+' — '+row.correct+'/'+row.total+' · '+new Date(row.submitted_at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})));
   results.append(list);
  }catch(e){if(g===generation)status.textContent=e.message;}
  finally{if(g===generation)reload.disabled=false;}
 }
 select.addEventListener('change',load);
 panel.addEventListener('toggle',()=>{if(panel.open)void load()});return;
}
const body=host.querySelector('[data-lesson-body]'),status=host.querySelector('[role=status]'), account=window.tomcatStudent;
const block=Number(new URLSearchParams(location.search).get('block')||1);
if(!body||!status||!allowed.has(block))return;
const who=()=>account?.account?.();
const pending=()=>document.documentElement.hasAttribute('data-bellwork-first');
let active='',generation=0,loadState='',current=null;
const reload=button('Load Student Lesson',()=>void refresh(true));
host.append(reload);
function save(key,answers){try{localStorage.setItem(key,JSON.stringify(answers));return true}catch{return false}}
const integerQuestion=q=>q?.responseType==='integer'||Number.isInteger(q?.numericAnswer);
const integerCode=value=>{
 const text=String(value).trim();
 if(!/^[+-]?\d{1,5}$/.test(text))return null;
 const n=Number(text);
 return Number.isInteger(n)&&n>=-99999&&n<=99999?200000+n:null;
};
const isIntegerCode=value=>Number.isInteger(value)&&value>=100001&&value<=299999;
function render(data,student,g){
 body.replaceChildren();current=data;
 if(!data.lesson){status.textContent='No Student Lesson is assigned.';return}
 const {id,title,questions}=data.lesson;
 const heading=el('h3',title), progress=note();
 body.append(heading);
 if(data.receipt?.submitted_at){
  status.textContent='Submitted. Your teacher has your work.';reload.hidden=true;return;
 }
 const done=new Set(data.done||[]), storageKey='ttd-student-lesson:'+student.id+':'+id;
 let answers=questions.map(()=>[]);
 try{
  const saved=JSON.parse(localStorage.getItem(storageKey)||'null');
  if(Array.isArray(saved))answers=questions.map((q,i)=>[...new Set(Array.isArray(saved[i])?saved[i].filter(j=>integerQuestion(q)?isIntegerCode(j):Number.isInteger(j)&&j>=0&&j<q.choices.length):[])].slice(0,q.count));
 }catch{}
 status.textContent='Finish all questions on your own. Submit by the end of class.';
 body.append(progress);
 const form=el('form'), fields=[], inputs=[];
 function count(){return questions.filter((q,i)=>done.has(i)||answers[i].length===q.count).length}
 function update(){progress.textContent=count()+' of '+questions.length+' complete';}
 const ordered=questions.map((q,i)=>({q,i})).sort((a,b)=>Number(a.q.number??a.i+1)-Number(b.q.number??b.i+1)||a.i-b.i);
 ordered.forEach(({q,i})=>{
  const field=el('fieldset');fields[i]=field;
  field.append(el('legend','Question '+q.number+': '+q.prompt));
  if(done.has(i)){
   field.append(el('p','Already answered in Teacher Lesson. Your answer carries over.'));form.append(field);return;
  }
  if(integerQuestion(q)){
   const label=el('label','Type your integer answer '), input=el('input');
   input.type='text';input.autocomplete='off';input.spellcheck=false;input.maxLength=7;
   input.value=answers[i].length?String(answers[i][0]-200000):'';
   inputs.push(input);label.append(input);field.append(label);
   input.addEventListener('input',()=>{
    const code=integerCode(input.value);answers[i]=code===null?[]:[code];
    update();const saved=save(storageKey,answers);
    status.textContent=code===null&&input.value.trim()?'Type a whole number without a decimal. Negative numbers are allowed.':saved?'Progress saved on this browser.':'Keep this tab open. This browser could not save your progress.';
   });
   form.append(field);return;
  }
  if(q.count===2)field.append(el('p','Choose two answers.'));
  q.choices.forEach((choice,j)=>{
   const label=el('label'), input=el('input');
   label.style.display='block';input.type=q.count===2?'checkbox':'radio';input.name='student-lesson-question-'+i;input.checked=answers[i].includes(j);inputs.push(input);
   label.append(input,document.createTextNode(' '+String.fromCharCode(65+j)+'. '+choice));field.append(label);
   input.addEventListener('change',()=>{
    if(q.count===1)answers[i]=[j];
    else if(!input.checked)answers[i]=answers[i].filter(v=>v!==j);
    else if(answers[i].length===2){input.checked=false;status.textContent='Uncheck an answer before choosing a different one.';return}
    else answers[i]=[...answers[i],j];
    update();status.textContent=save(storageKey,answers)?'Progress saved on this browser.':'Keep this tab open. This browser could not save your progress.';
   });
  });
  form.append(field);
 });
 const submit=el('button','Submit Student Lesson');submit.type='submit';form.append(submit);
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(submit.disabled||g!==generation||pending())return;
  if(count()!==questions.length){
   const missing=ordered.find(({q,i})=>!done.has(i)&&answers[i].length!==q.count).i;
   status.textContent='Finish question '+questions[missing].number+' before submitting.';
   fields[missing]?.scrollIntoView({block:'center'});fields[missing]?.querySelector('input')?.focus();return;
  }
  submit.disabled=true;for(const input of inputs)input.disabled=true;
  status.textContent='Submitting…';
  try{
   const encoded=questions.map((q,i)=>done.has(i)?null:integerQuestion(q)||q.count===1?answers[i][0]:32+answers[i].reduce((a,b)=>a+(1<<b),0));
   const result=await call(block,'student_lesson_submit',account.sessionHeaders(),{assignment:id,answers:encoded});
   if(g!==generation)return;
   if(!result.receipt?.submitted_at)throw Error('No submission receipt yet. Try again.');
   try{localStorage.removeItem(storageKey)}catch{}
   render({...data,receipt:result.receipt},student,g);
  }catch(e){if(g===generation){status.textContent=e.message;submit.disabled=false;for(const input of inputs)input.disabled=false;}}
 });
 update();body.append(form);
}
async function refresh(force=false){
 const student=who(), id=student?.id||'';
 if(!student||!id||Number(student.block)!==block||student.needsPassword||pending()){
  generation++;active='';loadState='';current=null;body.replaceChildren();reload.hidden=true;
  status.textContent=pending()?'Finish Bellwork first. Then come back to Student Lesson.':'Sign in above to start your Student Lesson.';return;
 }
 if(!force&&active===id&&(loadState==='loading'||current))return;
 active=id;const g=++generation;loadState='loading';reload.hidden=true;status.textContent='Loading Student Lesson…';
 try{const data=await call(block,'student_lesson_load',account.sessionHeaders());if(g!==generation)return;loadState='';render(data,student,g);}
 catch(e){if(g===generation){loadState='';status.textContent=e.message;reload.hidden=false;}}
}
document.addEventListener('classroom-student-session',()=>void refresh());
document.addEventListener('classroom-bellwork-gate',()=>void refresh());
Promise.resolve(account?.ready).then(()=>void refresh(),()=>void refresh());
})();