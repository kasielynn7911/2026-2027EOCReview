'use strict';
(()=>{
const host=document.getElementById('student-plot-quest'), account=window.tomcatStudent, gameCards=document.getElementById('game-cards');
if(!host||!account||!gameCards)return;
const gridNS='http://www.w3.org/2000/svg', span=34, mid=240;
const max=6,min=-6, point=(x,y)=>[mid+span*x,mid-span*y];
const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
const svg=(tag,attrs={},text)=>{const n=document.createElementNS(gridNS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;};
const button=(text,action)=>Object.assign(el('button',text),{type:'button',onclick:action});
const num=n=>n<0?'−'+Math.abs(n):String(n);
const pair=([x,y])=>'('+num(x)+', '+num(y)+')';
const dir=(n,positive,negative)=>n===0?'stay in place':'go '+Math.abs(n)+' '+(n===1||n===-1?'space':'spaces')+' '+(n>0?positive:negative);
const guided=[
 {target:[0,0],text:'Start at the origin',detail:'Find where the x-axis and y-axis cross. Tap (0, 0).'},
 {target:[-3,0],text:'Move across for x',detail:'The first number is −3. Start at (0, 0) and go 3 spaces left. Stay on the x-axis for now.'},
 {target:[-3,2],text:'Move up or down for y',detail:'The second number is 2. From (−3, 0), go 2 spaces up. Tap the final point.'},
 {target:[2,-3],text:'Try it with a hint',detail:'Start at (0, 0). Go 2 spaces right for x. Then go 3 spaces down for y. Tap the final point.'}
];
const rounds=[
 ['plot',[4,2]],['plot',[-2,4]],['read',[3,-2]],['plot',[-4,-1]],['read',[-2,3]],['plot',[0,-4]],
 ['read',[-5,0]],['plot',[0,0]],['read',[-3,-4]],['plot',[5,-3]],['read',[0,5]],['plot',[-5,4]]
];
const root=document.documentElement;
const expected=Number(new URLSearchParams(location.search).get('block')||1);
const wrap=el('div');wrap.className='plotq-body';host.append(wrap);
let owner='',progress=0,round=0,score=0,tries=0,phase='reason-start',solved=false,help=false,cursor=[0,0],choices=[],started=false;
const eligible=()=>{const a=account.account?.();return a?.id&&!a.needsPassword&&Number(a.block)===expected&&[1,3,4,5].includes(expected)?a.id:'';};
const available=()=>Boolean(eligible())&&!gameCards.hidden&&!root.hasAttribute('data-bellwork-first');
function updateAccess(){
 const who=eligible();
 if(owner!==who){owner=who;reset();started=false;host.open=false;wrap.replaceChildren();}
 host.hidden=!available();wrap.inert=host.hidden;
 if(!host.hidden&&host.open&&!started){started=true;render();}
}
function reset(){progress=round=score=tries=0;phase='reason-start';solved=help=false;cursor=[0,0];choices=[];}
function shuffle(input){const out=input.slice();for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[j],out[i]]=[out[i],out[j]];}return out;}
function choicesFor([x,y]){
 const options=[[x,y]], keys=new Set([String([x,y])]);
 for(const p of [[y,x],[-x,y],[x,-y],[x,y===6?5:y+1],[x===6?5:x+1,y],[0,0]]){
  if(keys.has(String(p)))continue;
  keys.add(String(p));options.push(p);
  if(options.length===4)break;
 }
 return shuffle(options);
}
function makeGraph(config=null){
 const graphic=svg('svg',{viewBox:'0 0 480 480','aria-hidden':'true'});
 graphic.append(svg('rect',{x:0,y:0,width:480,height:480,fill:'#fff',rx:12}));
 for(const [x,y,style] of [[36,36,'lime'],[240,36,'blue'],[36,240,'pink'],[240,240,'sun']]){
  graphic.append(svg('rect',{x,y,width:204,height:204,class:'plotq-quadrant-'+style}));
 }
 for(let i=min;i<=max;i++){
  const x=point(i,0)[0],y=point(0,i)[1],cls=i===0?'plotq-axis':'plotq-line';
  graphic.append(svg('line',{class:cls,x1:x,y1:36,x2:x,y2:444}),svg('line',{class:cls,x1:36,y1:y,x2:444,y2:y}));
  if(i!==0){
   graphic.append(svg('text',{x,y:259,class:'plotq-tick','text-anchor':'middle'},num(i)));
   graphic.append(svg('text',{x:227,y:y+5,class:'plotq-tick','text-anchor':'end'},num(i)));
  }
 }
 graphic.append(svg('text',{x:450,y:235,class:'plotq-axis-label'},'x'),svg('text',{x:250,y:29,class:'plotq-axis-label'},'y'),svg('text',{x:228,y:260,class:'plotq-tick','text-anchor':'end'},'0'));
 if(config?.anchor){
  const [x,y]=point(...config.anchor);
  graphic.append(svg('circle',{cx:x,cy:y,r:9,class:'plotq-answer'}),svg('text',{x:x-20,y:y-11,class:'plotq-axis-label'},'A'));
  return {graphic};
 }
 const target=phase==='guide'?guided[progress].target:rounds[round][1];
 const isRead=phase==='solo'&&rounds[round][0]==='read';
 const [tx,ty]=point(...target);
 const line=(a,b)=>{const [x1,y1]=point(...a),[x2,y2]=point(...b);graphic.append(svg('line',{x1,y1,x2,y2,class:'plotq-path'}));};
 if((phase==='guide'&&progress<3)||solved||(help&&isRead)){
  if(!isRead||help||solved){line([0,0],[target[0],0]);line([target[0],0],target);}
 }
 if(isRead||solved||(phase==='guide'&&progress<3)){
  graphic.append(svg('circle',{cx:tx,cy:ty,r:8,class:isRead||solved?'plotq-answer':'plotq-guide-dot'}));
  if(isRead)graphic.append(svg('text',{x:tx+(target[0]>4?-15:15),y:ty-10,class:'plotq-axis-label'},'P'));
 }
 const marker=svg('circle',{r:10,class:'plotq-cursor'});
 if(!isRead&&!solved){graphic.append(marker);const [cx,cy]=point(...cursor);marker.setAttribute('cx',cx);marker.setAttribute('cy',cy);}
 return {graphic,marker,isRead};
}
function reasonView(){
 const opening=phase==='reason-start';
 const prompt=opening?{
  a:[-4,3],b:[4,-3],title:'Which move works every time?',
  directions:'Place B directly opposite A across the origin. The origin must be halfway between A and B. Two students disagree: one says swap x and y. The other says change both signs. Which rule always works?',
  rules:['Swap x and y','Change both signs'],right:'1',
  evidence:'Which fact proves the origin is halfway between A and B?',
  choices:['Both points are the same distance from the x-axis.','The x-coordinates add to 0, and the y-coordinates add to 0.','The x and y numbers switch places.'],proof:'1',
  counter:'Which starting point shows that swapping x and y does NOT always work?',
  tests:[[0,0],[2,-5],[-4,4]],test:'1',
  justification:'Explain why your counterexample breaks the other rule.',
  hint:'Track x and y separately. The midpoint is halfway between the two x-values and halfway between the two y-values. Test both rules on another point.',
  model:'For A (−4, 3), B is (4, −3). Each pair of coordinates adds to zero. Swapping (2, −5) gives (−5, 2); the x-coordinates do not cancel.'
 }:{
  a:[-3,-2],b:[3,-2],title:'On your own: Reflect across the y-axis',
  directions:'Place B on the other side of the y-axis. It must be the same height as A and equally far from that axis. Compare two rules. Which one always works?',
  rules:['Change both signs','Change only the sign of x'],right:'1',
  evidence:'Which fact proves B is a reflection across the y-axis?',
  choices:['The points have the same y-coordinate and opposite x-coordinates.','Both coordinates change signs.','Only the y-coordinate changes signs.'],proof:'0',
  counter:'Which starting point shows that changing BOTH signs does NOT always work?',
  tests:[[4,0],[2,-5],[-3,0]],test:'1',
  justification:'Use your counterexample to explain what must stay the same.',
  model:'A (−3, −2) reflects to B (3, −2). The y-value stays −2. For (2, −5), changing both signs gives (−2, 5), which is not at the same height.'
 };
 const heading=el('h3',prompt.title);heading.tabIndex=-1;
 const progressNote=el('p',opening?'DOK 3 · Test two rules':'DOK 3 · Apply your reasoning');progressNote.className='plotq-progress';
 const stage=el('div');stage.className='plotq-stage';stage.tabIndex=0;stage.setAttribute('role','group');stage.setAttribute('aria-label','Coordinate grid. Use arrows to move B; press Enter to confirm its location.');
 const graph=makeGraph({anchor:prompt.a});stage.append(graph.graphic);
 const marker=svg('circle',{r:9,class:'plotq-cursor',visibility:'hidden'});
 const label=svg('text',{class:'plotq-axis-label',visibility:'hidden'},'B');graph.graphic.append(marker,label);
 const picked=el('p','A is at '+pair(prompt.a)+'. Tap a grid intersection for B, or use arrows and Enter.');
 picked.className='plotq-cursor-note';picked.setAttribute('aria-live','polite');
 let location=null,moving=[0,0],checked=false;
 function move(x,y,select){
  moving=[x,y];if(select)location=moving.slice();
  const [cx,cy]=point(x,y);for(const n of [marker,label])n.setAttribute('visibility','visible');
  marker.setAttribute('cx',cx);marker.setAttribute('cy',cy);label.setAttribute('x',cx+(x>3?-21:11));label.setAttribute('y',cy-11);
  picked.textContent=(select?'B is at ':'Cursor is at ')+pair(moving)+(select?'.':'. Press Enter to set B.');
 }
 stage.onkeydown=e=>{
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
  if(!available()||checked||(!Object.hasOwn(delta,e.key)&&!['Enter',' '].includes(e.key)))return;
  e.preventDefault();
  if(e.key==='Enter'||e.key===' '){move(...moving,true);return;}
  const [dx,dy]=delta[e.key];move(Math.min(max,Math.max(min,moving[0]+dx)),Math.min(max,Math.max(min,moving[1]+dy)),false);
 };
 graph.graphic.onclick=e=>{
  if(!available()||checked)return;
  const inverse=graph.graphic.getScreenCTM()?.inverse();if(!inverse)return;
  const pixel=new DOMPoint(e.clientX,e.clientY).matrixTransform(inverse);
  const x=Math.round((pixel.x-mid)/span),y=Math.round((mid-pixel.y)/span);
  if(x>=min&&x<=max&&y>=min&&y<=max)move(x,y,true);
 };
 function choose(name,options){
  const select=el('select');select.setAttribute('aria-label',name);select.add(new Option('Choose one',''));
  options.forEach((option,i)=>select.add(new Option(option,String(i))));
  const field=el('label',name);field.append(select);return {select,field};
 }
 const rule=choose('Which rule always works?',prompt.rules),proof=choose(prompt.evidence,prompt.choices),counter=choose(prompt.counter,prompt.tests.map(pair));
 const writing=Object.assign(el('textarea'),{rows:2,maxLength:420,placeholder:'This rule works because … The other rule fails when …'});
 writing.setAttribute('aria-label','Explain your reasoning');
 const writingLabel=el('label',prompt.justification);writingLabel.append(writing);
 const feedback=el('p');feedback.className='plotq-response';feedback.setAttribute('role','status');
 const hint=opening?button('Get a hint',()=>{if(available())feedback.textContent=prompt.hint;}):null;
 const check=button('Check my reasoning',()=>{
  if(!available()||checked)return;
  if(!location){feedback.textContent='Plot B before checking.';return;}
  if(!rule.select.value||!proof.select.value||!counter.select.value||!writing.value.trim()){
   feedback.textContent='Choose a rule, choose your evidence and test point, then write why the other rule fails.';return;
  }
  if(String(location)!==String(prompt.b)){feedback.textContent=opening?'Recheck B. Is the origin halfway between your two x-values and your two y-values?':'Recheck B. Is it at the same height as A and just as far from the y-axis?';return;}
  if(rule.select.value!==prompt.right){feedback.textContent='B is correct. Now choose the rule that produced it and works for every starting point.';return;}
  if(proof.select.value!==prompt.proof){feedback.textContent='Your rule is correct. Pick the fact that proves both conditions in the question.';return;}
  if(counter.select.value!==prompt.test){feedback.textContent='For that test point, both rules give the same result. Find a starting point where the rules produce different results.';return;}
  checked=true;
  for(const input of [rule.select,proof.select,counter.select,writing,check,hint].filter(Boolean))input.disabled=true;
  feedback.textContent='Your plot, rule, and evidence check out. Compare your explanation: '+prompt.model;
  next.hidden=false;next.focus();
 });
 const next=button(opening?'Continue to the plotting guide':'Start the quick rounds',()=>{
  if(!available()||!checked)return;
  phase=opening?'guide':'solo';cursor=[0,0];render();wrap.querySelector('h3')?.focus();
 });next.hidden=true;next.dataset.next='';
 const controls=el('div');controls.className='plotq-reason';
 controls.append(rule.field,proof.field,counter.field,writingLabel,feedback);
 const actions=el('div');actions.className='plotq-actions';
 if(hint)actions.append(hint);
 actions.append(check,next);controls.append(actions);
 const graphicArea=el('div');graphicArea.append(stage,picked);
 const arena=el('div');arena.className='plotq-arena';arena.append(graphicArea,controls);
 wrap.append(progressNote,heading,el('p',prompt.directions),arena);
}

function render(){
 wrap.replaceChildren();
 if(phase==='reason-start'||phase==='reason-solo'){reasonView();return;}
 if(phase==='done'){
  const deck=el('div');deck.className='plotq-finish';
  deck.append(el('h3','📍 Mission complete!'),el('p',score+' of '+rounds.length+' correct on the first try.'),
    el('p','Remember: start at the origin, move across for x, then up or down for y.'),
    button('Play again',()=>{reset();render();wrap.querySelector('h3')?.focus();}),
    button('Replay the guide',()=>{reset();phase='guide';render();wrap.querySelector('h3')?.focus();}));
  deck.firstElementChild.tabIndex=-1;wrap.append(deck);return;
 }
 const g=phase==='guide',current=g?guided[progress]:rounds[round],target=g?current.target:current[1];
 const title=el('h3',g?current.text:current[0]==='read'?'Read point P':'Plot '+pair(target));title.tabIndex=-1;
 const subtitle=el('p',g?'Learn it · Step '+(progress+1)+' of '+guided.length:'On your own · Round '+(round+1)+' of '+rounds.length+' · '+score+' right first try');
 subtitle.className='plotq-progress';
 const instructions=el('p',g?current.detail:current[0]==='read'?'Which ordered pair names point P?':'Tap where this point belongs. Start at the origin.');
 const arena=el('div');arena.className='plotq-arena';
 const stage=el('div');stage.className='plotq-stage';
 const {graphic,marker,isRead}=makeGraph();
 stage.append(graphic);
 const cursorNote=el('p');cursorNote.className='plotq-cursor-note';cursorNote.setAttribute('aria-live','polite');
 if(!isRead){
  stage.tabIndex=0;stage.setAttribute('role','group');stage.setAttribute('aria-label','Coordinate grid. Use arrows to move and Enter to place your point.');
  cursorNote.textContent='Keyboard: use arrow keys, then Enter. Point: '+pair(cursor)+'.';
  const move=(x,y)=>{cursor=[x,y];const [cx,cy]=point(x,y);marker.setAttribute('cx',cx);marker.setAttribute('cy',cy);
   cursorNote.textContent='Keyboard point: '+pair(cursor)+'. Press Enter to place it.';};
  stage.addEventListener('keydown',e=>{
   const moves={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
   if(!available()||solved||(!Object.hasOwn(moves,e.key)&&![' ','Enter'].includes(e.key)))return;
   e.preventDefault();
   if(e.key===' '||e.key==='Enter'){answer(cursor);return;}
   const [dx,dy]=moves[e.key];move(Math.min(max,Math.max(min,cursor[0]+dx)),Math.min(max,Math.max(min,cursor[1]+dy)));
  });
  graphic.addEventListener('click',e=>{
   if(!available()||solved)return;
   const inverse=graphic.getScreenCTM()?.inverse();if(!inverse)return;
   const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(inverse);
   const x=Math.round((pt.x-mid)/span),y=Math.round((mid-pt.y)/span);
   if(x<min||x>max||y<min||y>max)return;
   move(x,y);answer([x,y]);
  });
 }else{
  stage.setAttribute('role','img');stage.setAttribute('aria-label','Point P is '+dir(target[0],'right','left')+' of the origin, then '+dir(target[1],'up','down')+'.');
 }
 const tools=el('div');tools.className='plotq-toolbox';
 const response=el('p');response.className='plotq-response';response.setAttribute('role','status');
 const actionRow=el('div');actionRow.className='plotq-actions';
 function advance(){
  if(!available()||!solved)return;
  solved=help=false;tries=0;cursor=[0,0];choices=[];
  if(phase==='guide'){progress++;if(progress>=guided.length)phase='reason-solo';}
  else{round++;if(round>=rounds.length)phase='done';}
  render();wrap.querySelector('h3')?.focus();
 }
 const next=button(g&&progress===guided.length-1?'Start the solo challenge':'Next',advance);next.hidden=!solved;
 const hint=button('Hint',()=>{
  if(!available()||solved)return;help=true;
  const [x,y]=target;
  response.textContent=isRead?'First count left or right from (0, 0). Then count up or down. Write x first.':
    'From (0, 0), '+dir(x,'right','left')+' for x. Then '+dir(y,'up','down')+' for y.';
 });
 const show=button('Show me',()=>complete(true));show.hidden=tries<2||solved;
 if(isRead){
  if(!choices.length)choices=choicesFor(target);
  const options=el('div');options.className='plotq-options';options.setAttribute('aria-label','Answer choices');
  for(const option of choices){
   const control=button(pair(option),()=>answer(option));control.disabled=solved;options.append(control);
  }
  tools.append(options);
 }
 function complete(revealed){
  if(!available()||solved)return;solved=true;
  if(!g&&!revealed&&tries===1)score++;
  render();
  const msg=wrap.querySelector('[role=status]'),n=wrap.querySelector('[data-next]');
  msg.textContent=(revealed?'Here it is: ':'You got it: ')+pair(target)+'.';
  n.focus();
 }
 function answer(candidate){
  if(!available()||solved)return;
  tries++;
  if(candidate[0]===target[0]&&candidate[1]===target[1]){complete(false);return;}
  const [x,y]=candidate;
  response.textContent=pair(candidate)+' is not this point. '+(target[0]!==x?'Check x first: left or right.':target[1]!==y?'Your x is right. Check y: up or down.':'Try again.');
  show.hidden=tries<2;
 }
 if(solved)response.textContent='The point is '+pair(target)+'.';
 hint.hidden=solved;next.dataset.next='';actionRow.append(hint,show,next);
 if(!g)actionRow.append(button('Replay the guide',()=>{if(available()){reset();phase='guide';render();wrap.querySelector('h3')?.focus();}}));
 tools.append(response,actionRow);arena.append(stage,tools);
 wrap.append(subtitle,title,instructions,arena);
 if(!isRead&&!solved)wrap.append(cursorNote);
}
host.addEventListener('toggle',updateAccess);
document.addEventListener('classroom-student-session',updateAccess);
document.addEventListener('classroom-bellwork-gate',updateAccess);
new MutationObserver(updateAccess).observe(gameCards,{attributes:true,attributeFilter:['hidden']});
new MutationObserver(updateAccess).observe(root,{attributes:true,attributeFilter:['data-bellwork-first']});
Promise.resolve(account.ready).then(updateAccess,updateAccess);updateAccess();
})();
