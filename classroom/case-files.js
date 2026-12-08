'use strict';
(()=>{
const host=document.getElementById('student-algebra-case-files'),account=window.tomcatStudent,games=document.getElementById('game-cards');
if(!host||!account||!games)return;
const cases=[
 {
 name:'The food truck quote', icon:'🚚',job:'You’re choosing lunch for a school club. Let n be the number of meals.',
 sources:[
  ['Oak Street Tacos · Quote A',[['one $60 setup fee',1],['$4 per meal',1],['blue serving trays',0]]],
  ['Route 51 Grill · Quote B',[['one $20 setup fee',1],['$6 for each meal',1],['parked by the gym',0]]],
  ['Club order · What we need',[['26 meals expected',1],['no more than $180',1],['deliver at noon',0]]]
 ],
 clueTask:'Tap the phrases that explain the setup fees, per-meal costs, headcount, and spending limit. Leave out details that don’t affect the decision.',
 choices:[
  ['Which pair of expressions matches the two quotes?',['A: 60 + 4n; B: 20 + 6n','A: 60n + 4; B: 20n + 6','A: 64n; B: 26n'],0],
  ['At 26 meals, which quote is the better choice under the $180 budget?',['B: $176, because its setup fee is smaller.','A: $164, because both are within budget and A costs $12 less.','Neither: together the quotes exceed $180.'],1],
  ['If only 16 students come, what happens?',['A is still cheaper because $4 per meal is lower.','The quotes match because both prices fall.','B is cheaper at 16. The prices match at 20 meals.'],2]
 ],
 writing:'Write why the cheaper choice changes when the number of meals changes. Use the setup fees, the per-meal prices, and at least one total.',
 hints:['“One setup fee” is paid once. “Per meal” and “for each meal” tell you what to multiply by n.','At a tie, the bills are equal. Set 60 + 4n equal to 20 + 6n, then compare on both sides of that meal count.'],
 model:'At 26 meals, A costs $164 and B costs $176. At 16 meals, A costs $124 and B costs $116. The two costs match at 20 meals ($140). B starts cheaper, but each added meal costs $2 more with B.'
 },
 {
 name:'The fundraiser checkpoint', icon:'🎟️',job:'Your club is selling game-night tickets. Check which plans earn enough without selling more seats than you have. Let n be the number of tickets sold.',
 sources:[
  ['Club treasurer · Money in and out',[['$6 for each ticket sold',1],['one $48 room fee',1],['$2 in supplies per ticket sold',1],['music starts at 6 p.m.',0]]],
  ['Club leader · Rules',[['at least $72 in profit',1],['no more than 32 seats',1],['use green posters',0]]]
 ],
 clueTask:'Tap the phrases you need to model ticket income, costs, the minimum profit, and the seat limit.',
 choices:[
  ['Which model represents both rules?',['6n ≥ 72 and n ≤ 32','6n − (48 + 2n) ≤ 72 and n ≥ 32','6n − (48 + 2n) ≥ 72 and n ≤ 32'],2],
  ['Which ticket counts actually work?',['30, 31, or 32','Any whole number from 12 to 32','30 or any larger whole number'],0],
  ['The treasurer says 33 tickets is a solution because it earns enough. What is the best response?',['They’re right: the profit rule is the only rule that matters.','33 earns $84 in profit, but it exceeds the 32-seat limit.','33 misses the goal because $84 is less than $72.'],1]
 ],
 writing:'Use “at least” and “no more than” to explain why 30 works but 29 and 33 do not. Include a number for each rule you check.',
 hints:['Profit means money in minus money out. “At least” allows equality and anything higher; “no more than” allows equality and anything lower.','After costs, each ticket contributes $4 toward the room fee and profit. Compare 4n − 48 with $72, then check your answer against 32 seats.'],
 model:'Profit is 4n − 48. At 29 tickets, profit is $68, which misses the goal. At 30 tickets, profit is $72 and there are enough seats. At 33 tickets, profit is $84, but there are only 32 seats.'
 }
];
const root=document.documentElement,block=Number(new URLSearchParams(location.search).get('block')||1);
const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
const btn=(label,action)=>Object.assign(el('button',label),{type:'button',onclick:action});
const panel=el('div');panel.className='acf-body';host.append(panel);
let who='',index=0,mounted=false;
function student(){const a=account.account?.();return a?.id&&!a.needsPassword&&Number(a.block)===block&&[1,3,4,5].includes(block)?a.id:'';}
const eligible=()=>Boolean(student())&&!games.hidden&&!root.hasAttribute('data-bellwork-first');
function update(){
 const current=student();
 if(who!==current){who=current;index=0;mounted=false;panel.replaceChildren();host.open=false;}
 host.hidden=!eligible();panel.inert=host.hidden;
 if(!host.hidden&&host.open&&!mounted){mounted=true;draw();}
}
function next(){
 if(!eligible())return;index++;draw();panel.querySelector('h3')?.focus();
}
function draw(){
 panel.replaceChildren();
 if(index===cases.length){
  const done=el('div');done.className='acf-finish';
  const h=el('h3','Both cases closed.');h.tabIndex=-1;
  done.append(h,el('p','You used the story to build a model, checked what was possible, and backed up each decision.'),
   btn('Play again',()=>{if(eligible()){index=0;draw();panel.querySelector('h3')?.focus();}}));
  panel.append(done);return;
 }
 const c=cases[index], heading=el('h3',c.icon+' '+c.name);heading.tabIndex=-1;
 const badge=el('p','Case '+(index+1)+' of '+cases.length+' · DOK 3');badge.className='acf-badge';
 const stands=el('p','Tennessee Algebra I · A1.A.CED.A.1 and A1.A.CED.A.3');stands.className='acf-standards';
 const intro=el('p',c.job);
 const evidence=el('div');evidence.className='acf-evidence';
 const selected=new Set(),all=[];
 let closed=false,hints=0;
 c.sources.forEach(([label,phrases])=>{
  const slip=el('section');slip.className='acf-slip';slip.append(el('h4',label));
  for(const [phrase,isClue] of phrases){
   const control=btn(phrase,()=>{
    if(!eligible()||closed)return;
    if(selected.has(control))selected.delete(control);else selected.add(control);
    control.setAttribute('aria-pressed',String(selected.has(control)));
    tally.textContent=selected.size+' clue'+(selected.size===1?'':'s')+' selected';
   });
   control.className='acf-clue';control.setAttribute('aria-pressed','false');all.push({control,isClue});slip.append(control);
  }
  evidence.append(slip);
 });
 const tally=el('p','0 clues selected');tally.className='acf-tally';
 const decision=el('div');decision.className='acf-decision';
 const picks=c.choices.map(([question,options])=>{
  const select=el('select');select.setAttribute('aria-label',question);select.add(new Option('Choose an answer',''));
  options.forEach((option,i)=>select.add(new Option(option,String(i))));
  const label=el('label',question);label.append(select);decision.append(label);return select;
 });
 const reason=Object.assign(el('textarea'),{rows:3,maxLength:650,placeholder:'I chose this because …'});
 reason.setAttribute('aria-label','Explain your reasoning');
 const reasoning=el('label',c.writing);reasoning.append(reason);decision.append(reasoning);
 const feedback=el('p');feedback.className='acf-feedback';feedback.setAttribute('role','status');
 const hintsBody=el('ol');hintsBody.className='acf-hints';hintsBody.setAttribute('aria-live','polite');
 const hint=btn('Hint 1 of 2',()=>{
  if(!eligible()||closed||hints===2)return;
  hintsBody.append(el('li',c.hints[hints++]));hint.disabled=hints===2;
  hint.textContent=hints===2?'Both hints used':'Hint 2 of 2';
 });
 const cont=btn(index===0?'Open case 2':'Finish',next);cont.hidden=true;
 const check=btn('Check my case',()=>{
  if(!eligible()||closed)return;
  const picked=all.filter(x=>selected.has(x.control));
  if(picked.some(x=>!x.isClue)){feedback.textContent='One of your clues doesn’t change the math. Remove it and check the story again.';return;}
  if(picked.length<all.filter(x=>x.isClue).length){feedback.textContent='You found some useful clues. Which price, rule, or limit haven’t you marked yet?';return;}
  if(picks.some(x=>!x.value)){feedback.textContent='Choose a model and answer both decision questions.';return;}
  const wrong=picks.findIndex((input,i)=>Number(input.value)!==c.choices[i][2]);
  if(wrong>=0){feedback.textContent=wrong===0?'Check the model against the phrases you marked. What changes with n, and what does not?':'Recheck decision '+(wrong+1)+'. Test the numbers against both rules in the story.';picks[wrong].focus();return;}
  if(!reason.value.trim()){feedback.textContent='Add your explanation before you close the case.';reason.focus();return;}
  closed=true;for(const x of [...all.map(x=>x.control),...picks,reason,check,hint])x.disabled=true;
  feedback.textContent='Your clues, model, and decisions check out. Compare your explanation: '+c.model;
  cont.hidden=false;cont.focus();
 });
 const actions=el('div');actions.className='acf-actions';actions.append(hint,check,cont);
 panel.append(badge,heading,stands,intro,el('h4','1. Mark the evidence'),el('p',c.clueTask),evidence,tally,
  el('h4','2. Make the call and defend it'),decision,actions,hintsBody,feedback);
}
host.addEventListener('toggle',update);
document.addEventListener('classroom-student-session',update);
document.addEventListener('classroom-bellwork-gate',update);
new MutationObserver(update).observe(games,{attributes:true,attributeFilter:['hidden']});
new MutationObserver(update).observe(root,{attributes:true,attributeFilter:['data-bellwork-first']});
Promise.resolve(account.ready).then(update,update);update();
})();
