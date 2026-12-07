const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search),classId=params.get('class'),rawBlock=Number(params.get('block'));
const block=[1,3,4,5].includes(rawBlock)?rawBlock:1;
const scope=classId?'b:'+classId:'a:'+block,game='formulas',controls=window.ClassroomGames;
const form=$('build'),start=$('start'),next=$('next'),input=$('forge-meaning');
$('back').href=classId?'../../biology/index.html?class='+encodeURIComponent(classId):'../?block='+block;
let token='';
try{if(classId)token=localStorage.getItem('biology-student:'+classId)||'';}catch{}
const headers=classId?{Authorization:'Bearer '+token}:{};
if(classId&&token){
  void Promise.all([import('../active-time.mjs?v=1'),import('../../biology/client.js?v=1')])
    .then(([{trackClassroomTime}])=>trackClassroomTime({
      eligible:()=>Boolean(token),send:()=>window.Biology.call('activity_tick',{classId},token)
    })).catch(()=>{});
}
let person={},rounds,index=0,order=[],busy=false,paused=Boolean(classId),checking=false;
const saved=new Map();
const status=text=>{$('status').textContent=text;};
const call=(action,data={})=>controls.call(action,{scope,game,...person,...data},headers);
const blocked=()=>classId?paused:window.tomcatPlayGate?.blocked();
function tiles(){
  const pieces=rounds[index].tiles;
  function tile(id,built){
    const button=document.createElement('button');
    button.type='button';button.textContent=pieces[id];button.dataset.index=id;
    button.addEventListener('click',()=>{
      if(blocked()||busy)return;
      order=built?order.filter(e=>e!==id):[...order,id];
      tiles();
      $(built?'tiles':'order').querySelector('[data-index="'+id+'"]')?.focus();
    });
    return button;
  }
  $('tiles').replaceChildren(...pieces.flatMap((_,i)=>order.includes(i)?[]:[tile(i,false)]));
  $('order').replaceChildren(...order.map(id=>tile(id,true)));
}
function score(){
  const right=[...saved.values()].filter(item=>item.correct).length;
  $('score').textContent=right+' formulas correct · '+saved.size+' / '+rounds.length+' submitted';
}
function draw(){
  window.GameCoach.clear($('status'));
  while(saved.has('round:'+index))index++;
  score();next.hidden=true;
  if(index>=rounds.length){
    form.hidden=true;status('Forge complete. Your teacher can review your explanations.');
    window.tomcatFocus?.finish();return;
  }
  $('prompt').textContent='Formula '+(index+1)+' · '+rounds[index].prompt;
  $('meaning-label').textContent=rounds[index].meaning;
  order=[];input.value='';form.hidden=false;tiles();
}
async function open(){
  if(busy||rounds)return;
  busy=true;start.disabled=true;
  try{
    const data=await call('formula_open');rounds=data.rounds;
    for(const item of data.saved)saved.set(item.attempt,item);
    status('');draw();
  }catch(error){status(error.message);start.disabled=false;}
  finally{busy=false;}
}
start.addEventListener('click',()=>{
  if(classId){if(!blocked())void open();return;}
  window.tomcatReview?.requirePlayers(1,()=>{
    const name=window.tomcatReview.studentName();
    if(!name)return;
    person=controls.student(block,name);
    window.tomcatFocus?.start(name,block,'Formula Forge');
    void open();
  });
});
$('clear').addEventListener('click',()=>{if(!blocked()&&!busy){order=[];tiles();}});
next.addEventListener('click',()=>{if(!blocked()&&!busy){status('');draw();}});
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(blocked()||busy||saved.has('round:'+index))return;
  const explanation=input.value.trim();
  if(order.length<2||!explanation){status('Arrange the tiles and enter an explanation.');return;}
  const pieces=order.map(id=>rounds[index].tiles[id]);
  busy=true;$('submit').disabled=true;
  try{
    const result=await call('formula_answer',{index,pieces,explanation});
    saved.set('round:'+index,result);score();
    window.tomcatReview?.note({activity:'Formula Forge',prompt:rounds[index].prompt,response:pieces.join(' ')+' · '+explanation,
      expected:result.expected,correct:result.correct});
    form.hidden=true;
    status(result.correct?'Formula correct. Your explanation was saved.':'Your original explanation was saved.');
    if(!result.correct)window.GameCoach.show($('status'),{
      solution:'The formula is '+result.expected+'. Read it from left to right, then match each symbol to the quantity it represents.',
      prompt:rounds[index].prompt+' Write the formula using the tiles as a reference: '+rounds[index].tiles.join(' · '),
      answer:result.expected,rework:true,blocked
    });
    next.textContent=saved.size===rounds.length?'Finish game':'Next formula';
    next.hidden=false;next.focus();
  }catch(error){status(error.message);}
  finally{busy=false;$('submit').disabled=false;}
});
async function watch(){
  if(checking||document.hidden)return;
  checking=true;
  try{
    const state=await call('presence');
    const wasPaused=paused;
    paused=state.locked||state.paused||state.frozen;
    if(paused)status(state.frozen?'Your game is frozen.':state.paused?'Your teacher paused this game.':'This game is locked.');
    else if(wasPaused)status('');
  }catch(error){
    paused=true;status(error.status===401?'Sign in from your Biology class page.':error.message);
  }finally{start.disabled=paused||Boolean(rounds);form.inert=paused;next.disabled=paused;checking=false;}
}
function load(filename,attribute,value){
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='../'+filename;script.dataset[attribute]=value;
    script.onload=resolve;script.onerror=reject;document.head.append(script);
  });
}
if(classId){
  if(token){void watch();setInterval(watch,2400);}
  else status('Sign in from your Biology class page.');
}else{
  try{
    await load('student-focus.js?v=4','focusActivity','Formula Forge');
    await load('review-session.js?v=11','review','class');
    await load('class-lock.js?v=4','guard','game');
    start.disabled=false;
  }catch{status('Refresh to reconnect to your class.');}
}
