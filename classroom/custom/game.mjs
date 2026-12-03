await window.tomcatStudent?.ready;
const el=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const block=Number(params.get('block')), id=params.get('game');
const api='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-teacher-builder';
const storage='teacher-game:'+block+':'+id;
const slot='custom:'+id;
let game, player, index=0, points=0, attempt=0, ready=false, busy=false;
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
  const unit={sprint:'points',treasure:'treasure tokens',checkpoint:'checkpoints'}[game.theme];
  el('score').textContent=points+' '+unit+' · '+index+' / '+game.total+' questions completed';
}
function draw(){
  score();
  const q=game.questions[index];
  ready=Boolean(q);
  el('question').hidden=!q;
  el('next').hidden=true;
  el('answer').disabled=false;
  el('choices').replaceChildren();
  if(!q){message('Game complete.');return;}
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
function save(){try{cached({index,points});}catch{}}
el('start').onclick=()=>window.tomcatReview?.requirePlayers(1,()=>{
  player=window.tomcatReview.studentName();
  if(!player)return;
  try{
    const saved=JSON.parse(cached()||'null');
    index=saved?.index??0;points=saved?.points??0;
  }catch{}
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
    if(result.correct)points++;
    index++;
    save();score();
    ready=false;
    el('question').hidden=true;
    el('choices').replaceChildren();
    el('next').hidden=false;
    message((result.correct?'Correct. ':'Correct answer: '+result.expected+'. ')+result.explanation);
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
  const art={sprint:'snowcourt.webp',treasure:'mission-vault.webp',checkpoint:'skyline.webp'}[game.theme];
  const hero=el('title').closest('.hero');
  hero.style.backgroundImage='linear-gradient(90deg,#202354 22%,#202354a8),url("../thumbnails/'+art+'")';
  hero.style.backgroundSize='cover';
  hero.style.backgroundPosition='center';
  el('style').textContent={sprint:'Answer questions to earn sprint points.',treasure:'Find a treasure token with each correct answer.',
    checkpoint:'Clear checkpoints by answering correctly.'}[game.theme];
  el('start').disabled=false;
  message('');
}catch(error){message(error.message);}
