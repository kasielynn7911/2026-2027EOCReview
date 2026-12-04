import { mountRoom } from '../remote-room.mjs?v=2';
import { bounds, contracts, sections, survey, testTrack } from './track.mjs';

await window.tomcatStudent?.ready;

const $ = id => document.getElementById(id);
const requested = Number(new URLSearchParams(location.search).get('block'));
const block = [1,3,4,5].includes(requested) ? requested : 1;
const storageKey = 'tomcat-coaster-v1:' + block;
const canvas = $('schematic');
const ctx = canvas.getContext('2d');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const width = canvas.width, height = canvas.height;
const ground = height - 50;
const xPixel = x => 50 + x * (width - 100) / 150;
const startCar = {x:0,y:4,speed:0};
const approach = {start:0,end:14,height:()=>4};
let current = 0, selected = 0, built = [null,null,null], recorded = [null,null,null];
let exposedContracts = [];
let car = startCar, track = [], playing = null, frame = 0, started = false, roomChannel;

$('class-link').href = '../?block=' + block;
$('contract').append(...contracts.map((item,index)=>new Option(item.name,index)));

function node(tag,text) {
  const element=document.createElement(tag);
  if(text!==undefined)element.textContent=text;
  return element;
}
function save() {
  try{const value=JSON.stringify({current,selected,built,recorded,exposedContracts}); if(window.tomcatStudent)window.tomcatStudent.set('coaster',sessionStorage,storageKey,value);else sessionStorage.setItem(storageKey,value);}catch{}
}
try {
  const saved=JSON.parse((window.tomcatStudent ? window.tomcatStudent.get('coaster',sessionStorage,storageKey) : sessionStorage.getItem(storageKey))||'null');
  if(Number.isInteger(saved?.current)&&contracts[saved.current]&&saved.built?.length===3){
    current=saved.current;
    if(Array.isArray(saved.exposedContracts))exposedContracts=saved.exposedContracts;
    selected=[0,1,2].includes(saved.selected)?saved.selected:0;
    built=saved.built;
    if(saved.recorded?.length===3)recorded=saved.recorded;
  }
}catch{}
function option(name,choice,index,value) {
  const label=node('label');
  label.className='option';
  const input=node('input');
  input.type='radio';
  input.name=name;
  input.value=index;
  input.required=true;
  input.checked=index===value;
  label.append(input,node('span',choice.label));
  return label;
}
function choices(name,title,list,value) {
  const fieldset=node('fieldset');
  fieldset.append(node('legend',title),...list.map((choice,index)=>option(name,choice,index,value)));
  return fieldset;
}
function readSpecs(){return sections(contracts[current],current);}
function drawControl() {
  const specs=readSpecs(), contract=contracts[current];
  $('contract').value=String(current);
  for(const option of $('contract').options)option.disabled=exposedContracts.includes(Number(option.value));
  $('park').textContent=contract.name+' · Track survey';
  $('blueprint').replaceChildren(...[
    ['Lift release',contract.crest+' m'],['Valley clearance','≥ '+contract.floor+' m'],
    ['Valley exit',contract.exit+' m'],['Return gate at midpoint','≥ '+contract.gate+' m']
  ].map(([label,value])=>{
    const card=node('div');card.append(node('span',label),node('strong',value));return card;
  }));
  $('sections').replaceChildren(...specs.map((spec,index)=>{
    const button=node('button',spec.name+(built[index]?' ✓':''));
    button.type='button';
    button.disabled=Boolean(playing);
    button.setAttribute('aria-pressed',String(selected===index));
    button.addEventListener('click',()=>{selected=index;save();drawControl();});
    return button;
  }));
  const spec=specs[selected], existing=built[selected];
  const prompt=node('p',spec.prompt);
  prompt.className='question';
  $('challenge').replaceChildren(node('p','DOK '+spec.dok+' · '+spec.name),prompt,
    choices('track','Choose a track design',spec.choices,existing?.track));
  if(spec.reasons)$('challenge').append(choices('reason',spec.reasoning[0],spec.reasons,existing?.reason));
  $('install').textContent=existing?'Replace section':'Install section';
  $('build-form').inert=Boolean(playing);
  const count=built.filter(Boolean).length;
  $('track-count').textContent=count+' / 3 sections installed';
  $('test').disabled=count!==3||Boolean(playing);
  $('contract').disabled=Boolean(playing);
}
function stroke(points,color,size,dash=[]) {
  if(!points.length)return;
  ctx.beginPath();
  ctx.setLineDash(dash);
  ctx.moveTo(...points[0]);
  for(const point of points.slice(1))ctx.lineTo(...point);
  ctx.strokeStyle=color;
  ctx.lineWidth=size;
  ctx.stroke();
  ctx.setLineDash([]);
}
function marker(x,y,color,id) {
  ctx.fillStyle=color;
  ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI);ctx.fill();
  ctx.font='13px system-ui';
  if(id)ctx.fillText(id,x+9,y-8);
}
function drawTrack() {
  if(!ctx)return;
  const planned=survey(readSpecs(),built);
  track=planned;
  const all=[approach,...planned.filter(Boolean)];
  const project=contracts[current];
  const maximum=Math.max(project.crest,...all.flatMap(segment=>Array.from({length:25},(_,i)=>segment.height(segment.start+(segment.end-segment.start)*i/24))));
  const grid=Math.ceil((maximum+7)/10)*10;
  const yPixel=y=>ground-y*(ground-45)/grid;

  const sky=ctx.createLinearGradient(0,0,0,height);
  sky.addColorStop(0,'#203c51');sky.addColorStop(1,'#7393a0');ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
  ctx.fillStyle='#4e6b78';
  ctx.beginPath();ctx.moveTo(0,ground);ctx.lineTo(0,ground-65);
  for(let i=0;i<=width;i+=20)ctx.lineTo(i,ground-76-Math.sin(i/89)*27-Math.cos(i/44)*12);
  ctx.lineTo(width,ground);ctx.fill();
  ctx.fillStyle='#1b363a';ctx.fillRect(0,ground,width,height-ground);
  for(let y=0;y<=grid;y+=10){
    stroke([[xPixel(0),yPixel(y)],[xPixel(150),yPixel(y)]],'#daeaf23e',1,[5,8]);
    ctx.fillStyle='#e4eff4';ctx.font='13px system-ui';ctx.fillText(String(y),19,yPixel(y)+4);
  }
  for(const position of [0,...bounds]){
    stroke([[xPixel(position),ground],[xPixel(position),45]],'#e2eff640',1,[4,6]);
    ctx.fillStyle='#d5e9ec';ctx.font='14px system-ui';ctx.fillText(position+' m',xPixel(position)-12,height-20);
  }
  const stairs=[[44,project.crest],[104,project.exit],[127,project.gate]];
  for(const [x,y] of stairs)marker(xPixel(x),yPixel(y),'#9de8f9',x===127?'Gate':'');
  for(const segment of all){
    const points=[];
    for(let x=segment.start;x<=segment.end;x+=1)points.push([xPixel(x),yPixel(segment.height(x))]);
    for(let x=segment.start+4;x<segment.end;x+=8){
      const sx=xPixel(x), sy=yPixel(segment.height(x));
      stroke([[sx-3,ground],[sx,sy+5],[sx+4,ground]],'#24434a',4);
    }
    stroke(points.map(([x,y])=>[x,y+5]),'#732c1b',7);
    stroke(points,'#ffb879',4);
  }
  for(let i=0;i<planned.length;i++){
    const left=i===0?approach:planned[i-1],right=planned[i];
    if(left&&right&&Math.abs(left.height(left.end)-right.height(right.start))>.05){
      const x=xPixel(right.start),low=yPixel(left.height(left.end)),high=yPixel(right.height(right.start));
      stroke([[x,low],[x,high]],'#ff8a8c',3,[3,4]);
    }
  }
  ctx.save();
  ctx.translate(xPixel(car.x),yPixel(car.y)-10);
  const rail=all.find(segment=>car.x>=segment.start&&car.x<=segment.end);
  if(rail){
    const previous=Math.max(rail.start,car.x-.3),next=Math.min(rail.end,car.x+.3);
    ctx.rotate(Math.atan2(yPixel(rail.height(next))-yPixel(rail.height(previous)),xPixel(next)-xPixel(previous)));
  }
  ctx.fillStyle='#101e2e';
  ctx.fillRect(-13,-6,25,10);
  ctx.fillStyle='#ffdf65';
  ctx.fillRect(-10,-11,18,6);
  ctx.fillStyle='#f3f9ff';
  ctx.fillRect(9,-4,5,3);
  ctx.fillStyle='#07141d';
  for(const x of [-8,8]){ctx.beginPath();ctx.arc(x,5,3.5,0,Math.PI*2);ctx.fill();}
  ctx.restore();
  canvas.setAttribute('aria-label','Coaster elevation diagram with '+planned.filter(Boolean).length+' built sections. Test car at '+Math.round(car.x)+' metres.');
  $('position').textContent=Math.round(car.x)+' m';
  $('height').textContent=car.y.toFixed(1)+' m';
  $('speed').textContent=Math.round(car.speed*3.6)+' km/h';
}
function resetRun(){
  $('verdict').hidden=true;
  $('track-practice').replaceChildren();
  $('next').hidden=true;
  $('status').textContent=built.every(Boolean)?'Ready for a test run.':'Install all three sections to run a test.';
  car=startCar;
}
function begin(){
  if(window.tomcatPlayGate?.blocked())return;
  started=true;
  $('start').hidden=true;
  $('workshop').hidden=false;
  $('contract-label').hidden=false;
  $('jump').hidden=false;
  resetRun();
  drawControl();
  drawTrack();
}
function install(event){
  event.preventDefault();
  if(playing||window.tomcatPlayGate?.blocked())return;
  const fields=new FormData(event.currentTarget);
  built[selected]={track:Number(fields.get('track')),reason:fields.has('reason')?Number(fields.get('reason')):null};
  const missing=built.findIndex(section=>!section);
  if(missing>=0)selected=missing;
  save();
  resetRun();
  drawControl();
  drawTrack();
}
function record(result) {
  let understood=true;
  const practiceRoot=$('track-practice');
  practiceRoot.replaceChildren();
  const practiceIndex=(current+1)%contracts.length;
  const parallels=sections(contracts[practiceIndex],practiceIndex);
  for(const [index,spec] of readSpecs().entries()){
    const {track,reason}=built[index], design=spec.choices[track], evidence=spec.reasons?.[reason];
    const correct=design.correct&&(!spec.reasons||evidence?.correct===true);
    understood=understood&&correct;
    if(!correct){
      const parallel=parallels[index];
      const anchor=node('h4',spec.name);
      practiceRoot.append(anchor);
      window.GameCoach.show(anchor,{
        solution:spec.feedback+' Choose '+spec.choices.find(choice=>choice.correct).label+'.'+
          (spec.reasons?' '+spec.reasons.find(choice=>choice.correct).label:''),
        prompt:parallel.prompt, choices:parallel.choices.map(choice=>choice.label),
        answer:parallel.choices.find(choice=>choice.correct).label,hint:parallel.feedback
      });
    }
    const answer=design.label+(evidence?' · '+evidence.label:'');
    if(recorded[index]===answer)continue;
    window.tomcatReview?.note({activity:'Roller Coaster Engineer',standard:spec.standard,dok:spec.dok,prompt:spec.prompt,
      response:answer,expected:spec.feedback+' Test result: '+result.report+'.',correct});
    recorded[index]=answer;
  }
  save();
  return understood;
}
function complete(result) {
  playing=null;
  $('resume').hidden=true;
  $('verdict').hidden=false;
  const proof=record(result);
  if(roomChannel.current())void roomChannel.test(current,built);
  const passed=result.report==='Passed'&&proof;
  $('verdict').dataset.passed=String(passed);
  $('verdict-title').textContent=passed?'Ride certified':result.report==='Passed'?'Track passed · Check your reasoning':'Test needs revision';
  $('verdict-detail').textContent=result.reason+(result.report==='Passed'&&!proof?' Review your design choices or reasoning before certification.':'')+
    ' Peak speed: '+Math.round(result.peak*3.6)+' km/h.';
  $('next').hidden=!passed||current===contracts.length-1;
  $('status').textContent=passed?(current===contracts.length-1?'Final contract certified.':'Ready for the next build.'):'Replace a section and test again.';
  drawControl();
}
function animate(now) {
  if(!playing)return;
  if(document.hidden||window.tomcatPlayGate?.blocked()){
    pause();
    return;
  }
  const {result}=playing;
  const samples=result.samples;
  const last=samples.at(-1);
  if(!playing.time)playing.time=now;
  const elapsed=Math.min(45,now-playing.time)/1000;
  playing.time=now;
  playing.distance+=Math.max(3,car.speed)*elapsed*2.2;
  while(playing.index<samples.length-2&&samples[playing.index+1].distance<playing.distance)playing.index++;
  const from=samples[playing.index],to=samples[playing.index+1]||last;
  if(playing.distance>=last.distance){
    car=last;
    drawTrack();
    complete(result);
    return;
  }
  const ratio=Math.min(1,(playing.distance-from.distance)/(to.distance-from.distance||1));
  car={x:from.x+(to.x-from.x)*ratio,y:from.y+(to.y-from.y)*ratio,speed:from.speed+(to.speed-from.speed)*ratio};
  drawTrack();
  frame=requestAnimationFrame(animate);
}
function pause(){
  if(!playing)return;
  cancelAnimationFrame(frame);
  playing.time=0;
  $('resume').hidden=false;
  $('status').textContent='Review Focus paused the test.';
}
function test(){
  if(playing||!built.every(Boolean)||window.tomcatPlayGate?.blocked()||(roomChannel.current()&&!roomChannel.canAct()))return;
  if(!track.every(Boolean))return;
  const result=testTrack(contracts[current],track);
  resetRun();
  if(reduceMotion.matches){
    car=result.samples.at(-1);
    drawTrack();
    complete(result);
    return;
  }
  playing={result,index:0,time:0,distance:0};
  $('status').textContent='Test running…';
  drawControl();
  frame=requestAnimationFrame(animate);
}
function switchContract(index){
  if(playing||!contracts[index]||exposedContracts.includes(index))return;
  current=index;
  selected=0;
  built=[null,null,null];
  recorded=[null,null,null];
  save();
  resetRun();
  drawControl();
  drawTrack();
}
document.addEventListener('tomcat-focus-departure',()=>{
  if(!started||playing||$('challenge').hidden)return;
  const candidates=contracts.map((_,index)=>index).filter(index=>index!==current&&!exposedContracts.includes(index));
  if(!candidates.length)exposedContracts=[];
  exposedContracts.push(current);
  const next=candidates.find(index=>Math.floor(index/6)===Math.floor(current/6))??
    candidates[0]??((current+1)%contracts.length);
  switchContract(next);
  $('status').textContent='A new build contract replaced the one that was open when you left.';
});
$('start').addEventListener('click',()=>{
  if(window.tomcatReview)window.tomcatReview.requirePlayers(1,begin);
  else begin();
});
$('build-form').addEventListener('submit',install);
$('test').addEventListener('click',test);
$('contract').addEventListener('change',event=>switchContract(Number(event.target.value)));
$('next').addEventListener('click',()=>{switchContract(current+1);$('sections').querySelector('button')?.focus();});
$('resume').addEventListener('click',()=>{
  if(!playing||document.hidden||window.tomcatPlayGate?.blocked())return;
  $('resume').hidden=true;
  $('status').textContent='Test running…';
  frame=requestAnimationFrame(animate);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&started)pause();});

roomChannel=mountRoom({setup:document.querySelector('.hero'),game:'coaster',block,
  onState(){if(!started)begin();},
  onLeave(){if(started)drawControl();}
});
