await window.tomcatStudent?.ready;
const el=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const block=Number(params.get('block')), id=params.get('game');
const api='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-teacher-builder';
const storage='teacher-game:'+block+':'+id;
const slot='custom:'+id;
const mechanics=window.TomcatGameStyles;
let game, player, run, index=0, attempt=0, ready=false, busy=false;
const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
el('back').href='../?block='+block;
function message(text){el('status').textContent=text;}
async function call(action,extra={}){
  const response=await fetch(api,{method:'POST',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,block,id,...extra})});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Unable to open this game.');
  return data;
}
function score(){
  el('score').textContent=mechanics.metric(run)+' · '+index+' / '+game.total+' questions completed';
  mechanics.render(el('game-board'),run,{active:ready,
    onChoice(value){
      if(!ready||busy||window.tomcatPlayGate?.blocked())return;
      mechanics.select(run,value);
      save();score();
    },
    onFlip(tile){
      if(busy||window.tomcatPlayGate?.blocked()||!mechanics.flip(run,tile))return;
      save();score();
      if(!ready&&index>=game.total)message(mechanics.ending(run));
    }
  });
}
function draw(){
  window.GameCoach.clear(el('status'));
  const q=game.questions[index];
  ready=Boolean(q);
  score();
  el('question').hidden=!q;
  el('next').hidden=true;
  el('answer').disabled=false;
  el('choices').replaceChildren();
  if(!q){message(mechanics.ending(run));return;}
  el('choices').append(make('legend',q.prompt));
  const list=[0,1,2,3];
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  for(const option of list){
    const label=make('label');
    const radio=Object.assign(make('input'),{type:'radio',name:'choice',value:option,required:true});
    label.append(radio,document.createTextNode(q.choices[option]));
    el('choices').append(label);
  }
}
function cached(value){
  const key=storage+':'+player.toLowerCase();
  if(window.tomcatStudent){
    if(value===undefined)return window.tomcatStudent.get(slot,sessionStorage,key);
    window.tomcatStudent.set(slot,sessionStorage,key,JSON.stringify(value));
  }else{
    if(value===undefined)return sessionStorage.getItem(key);
    sessionStorage.setItem(key,JSON.stringify(value));
  }
}
function save(){try{cached({index,run});}catch{}}
el('start').onclick=()=>window.tomcatReview?.requirePlayers(1,()=>{
  player=window.tomcatReview.studentName();
  if(!player)return;
  run=mechanics.initial(game.theme,game.total);
  try{
    const saved=JSON.parse(cached()||'null');
    if(Number.isInteger(saved?.index))index=Math.max(0,Math.min(saved.index,game.total));
    if(saved?.run?.theme===game.theme)run={...run,...saved.run};
    else if(Number.isInteger(saved?.points))run=mechanics.initial(game.theme,game.total,saved.points);
  }catch{}
  mechanics.memoryBoard(run,game.total);
  if(game.theme==='memory')save();
  window.tomcatFocus?.start(player,block,game.title);
  el('start').disabled=true;
  message('');
  draw();
});
el('question').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!ready||busy||window.tomcatPlayGate?.blocked())return;
  const selected=new FormData(event.target).get('choice');
  if(selected===null)return;
  const choice=Number(selected);
  const stamp=attempt;
  busy=true;el('answer').disabled=true;
  try{
    const result=await call('answer',{index,choice});
    if(stamp!==attempt||window.tomcatPlayGate?.blocked())return;
    const question=game.questions[index];
    window.tomcatReview?.note({activity:game.title,standard:question.standard,prompt:question.prompt,
      response:question.choices[choice],expected:result.expected,correct:result.correct});
    mechanics.answer(run,result.correct);
    index++;
    ready=false;
    save();score();
    el('question').hidden=true;
    el('choices').replaceChildren();
    el('next').hidden=false;
    message(result.correct?'Correct. '+result.explanation:'Review this question before continuing.');
    if(!result.correct)window.GameCoach.show(el('status'),{
      solution:result.explanation||'Compare the choices with the question. The correct answer is '+result.expected+'.',
      prompt:question.prompt,choices:question.choices,answer:result.expected,rework:true
    });
  }catch(error){message(error.message);}
  finally{busy=false;el('answer').disabled=false;}
});
el('next').onclick=()=>{message('');draw();};
document.addEventListener('tomcat-focus-departure',()=>{
  if(!ready)return;
  attempt++;
  ready=false;
  el('question').hidden=true;
  el('choices').replaceChildren();
  index++;
  save();score();
  message('The exposed question was retired. Continue after your teacher releases the pause.');
  el('next').hidden=false;
});
try{
  game=await call('play');
  document.title=el('title').textContent=game.title;
  const style=mechanics.styles[game.theme]||mechanics.styles.sprint;
  const art=style.art;
  const hero=el('title').closest('.hero');
  hero.style.backgroundImage='linear-gradient(90deg,#202354 22%,#202354a8),url("../thumbnails/'+art+'")';
  hero.style.backgroundSize='cover';
  hero.style.backgroundPosition='center';
  el('style').textContent=style.hint;
  el('start').disabled=false;
  message('');
}catch(error){message(error.message);}
