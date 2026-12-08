'use strict';
(()=>{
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
// Every level has a distinct set of mathematical givens, not just a case number.
// Each family maps its serial number one-to-one into several mixed-radix facts.
function parameters(serial){
 const take=radix=>{const d=serial%radix;serial/=radix;return d;};
 const a=take(11n),b=take(7n),c=take(9n),d=take(8n);
 return {a,b,c,d,extra:serial};
}
const dollars=n=>'$'+n;
const flavors={
 quotes:[
  ['School event catering','school club lunch','meal','meals','set-up fee','setup','red serving trays','bring a banner','lunch starts at noon'],
  ['Team shirt order','school team shirt order','shirt','shirts','screen-print setup fee','setup','blue ink','drop-off by the gym','the design uses school colors'],
  ['Yearbook printing','yearbook club order','book','books','printing setup fee','setup','a matte cover','the shop opens at 9 a.m.','pick up on Friday'],
  ['Club photo prints','club photo order','print','prints','file preparation fee','setup','a glossy finish','pickup at the front desk','a group photo']
 ],
 sales:[
  ['Game-night tickets','game night','ticket','tickets','seats','one room fee','supplies','music starts at 6 p.m.','use green posters'],
  ['Gardening club plant sale','plant sale','plant','plants','plants ready to sell','one table rental','pots and soil','tables are outdoors','yellow tags'],
  ['Art club sticker sale','sticker sale','sticker sheet','sticker sheets','sheets in stock','one printing setup charge','paper and ink','the tablecloth is purple','the booth is by the door'],
  ['The school car wash','car wash','wash','washes','appointments','one equipment rental','soap and towels','play music after lunch','wear club T-shirts']
 ],
 budget:[
  ['Field-trip seats','a field trip','seat','seats','one vehicle fee','cost for each reserved seat','the bus leaves at 8 a.m.','everyone brings a lunch'],
  ['Care packages','a service project','package','packages','one delivery fee','cost for each package','boxes are white','write a note for the recipient'],
  ['Gallery display boards','a gallery walk','board','boards','one delivery charge','cost for each board','displays open on Friday','the invitation is pink'],
  ['Club tournament entries','a school tournament','entry','entries','one registration fee','cost for each entry','the event starts Saturday','bring a team banner']
 ],
 capacity:[
  ['Supply totes','art club supplies','tote','totes','supply kit','supply kits','one loading fee','cost to rent a tote','the totes are gray','the storeroom opens at 8 a.m.'],
  ['Garden seed trays','garden club seedlings','tray','trays','seedling','seedlings','one delivery fee','cost for each tray','labels are green','delivery is on Tuesday'],
  ['Chairs for club meetings','a guest speaker event','cart','carts','chair','chairs','one delivery fee','cost for each cart','chairs are black','doors open at 4 p.m.'],
  ['Concession drink coolers','sports-night concessions','cooler','coolers','bottle','bottles','one equipment fee','cost for each cooler','bottles have blue caps','pickup is at the office']
 ]
};
const rotated=(question,right,wrong1,wrong2,k)=>{
 const items=[right,wrong1,wrong2];const shift=Number(k%3n);
 return [question,items.slice(3-shift).concat(items.slice(0,3-shift)),shift];
};
function generatedCase(level){
 const family=level%4n, serial=level/4n, {a,b,c,d,extra}=parameters(serial);
 const flavor=group=>flavors[group][Number((serial/3n+family)%4n)];
 if(family===0n){
  const [name,event,item,items,fee,,color,place,detail]=flavor('quotes');
  const low=2n+b,high=low+1n+c%3n, tie=12n+a,base=18n+d+8n*extra;
  const fixedA=base+(high-low)*tie, nHigh=tie+2n+c, nLow=tie-1n-d%5n;
  const A=n=>fixedA+low*n, B=n=>base+high*n;
  const budget=B(nHigh)+1n+c/3n, priceA=A(nHigh), priceB=B(nHigh);
  return {
   name,icon:'🧾',job:'You’re comparing two quotes for a '+event+'. Let n be the number of '+items+'.',
   sources:[['Vendor A',[['a '+dollars(fixedA)+' '+fee,1],[dollars(low)+' per '+item,1],[color,0]]],
    ['Vendor B',[['a '+dollars(base)+' '+fee,1],[dollars(high)+' for each '+item,1],[place,0]]],
    ['Order notes',[[nHigh+' '+items+' expected',1],['spend no more than '+dollars(budget),1],[detail,0]]]],
   clueTask:'Mark the one-time fees, per-item prices, order size, and spending limit. Leave out details that don’t change the decision.',
   choices:[
    rotated('Which models represent the quotes?', 'A: '+fixedA+' + '+low+'n; B: '+base+' + '+high+'n',
     'A: '+low+' + '+fixedA+'n; B: '+high+' + '+base+'n','A: '+(fixedA+low)+'n; B: '+(base+high)+'n',serial),
    rotated('At '+nHigh+' '+items+', which quote should the club choose under its '+dollars(budget)+' limit?',
     'A costs '+dollars(priceA)+'. Both fit the budget, but A is cheaper.',
     'B costs '+dollars(priceB)+'. A higher per-item price always costs less.',
     'Neither fits. Both quotes must be added together.',serial+1n),
    rotated('If the order drops to '+nLow+' '+items+', what happens?',
     'B is cheaper at '+nLow+'. Both cost the same at '+tie+' '+items+'.',
     'A is still cheaper because its per-item rate is smaller.','Both quotes now cost the same because the order is smaller.',serial+2n)
   ],
   writing:'Explain why the cheaper quote changes. Use both per-item rates and compare the totals at '+nLow+' and '+nHigh+' '+items+'.',
   hints:['A one-time fee is added only once. A price per item is multiplied by n.',
    'To find a tie, set '+fixedA+' + '+low+'n equal to '+base+' + '+high+'n. Then test a count on each side.'],
   model:'At '+nHigh+', A costs '+dollars(priceA)+' and B costs '+dollars(priceB)+'. At '+nLow+', A costs '+dollars(A(nLow))+' and B costs '+dollars(B(nLow))+'. They tie at '+tie+' '+items+' ('+dollars(A(tie))+'). A starts higher but increases more slowly.',
   key:{family,serial,nHigh,nLow,tie,budget,fixedA,base,high,low,priceA,priceB}
  };
 }
 if(family===1n){
  const [name,event,item,items,limit,fee,materials,detail,promo]=flavor('sales');
  const margin=4n+b, cost=1n+c%4n, price=margin+cost, least=25n+a+11n*extra,
   capacity=least+2n+d, fixed=35n+c, goal=margin*least-fixed;
  const profit=n=>margin*n-fixed;
  return {
   name,icon:'🎟️',job:'Your club is planning its '+event+'. Check the profit goal and the sales limit. Let n be the number of '+items+' sold.',
   sources:[['Money in and out',[[dollars(price)+' for each '+item+' sold',1],[dollars(fixed)+' for '+fee,1],[dollars(cost)+' in '+materials+' per '+item,1],[detail,0]]],
    ['Sales rules',[['earn at least '+dollars(goal)+' in profit',1],['no more than '+capacity+' '+limit,1],[promo,0]]]],
   clueTask:'Mark the phrases that tell you what money comes in, what goes out, and which sales counts are allowed.',
   choices:[
    rotated('Which model represents both rules?',price+'n − ('+fixed+' + '+cost+'n) ≥ '+goal+' and n ≤ '+capacity,
     price+'n ≥ '+goal+' and n ≤ '+capacity,price+'n − ('+fixed+' + '+cost+'n) ≤ '+goal+' and n ≥ '+capacity,serial),
    rotated('Which whole-number sales counts work?',least+' through '+capacity, 'Every count up to '+capacity,
     least+' or more, with no upper limit',serial+1n),
    rotated('Someone suggests selling '+(capacity+1n)+' '+items+' because that earns enough. What would you say?',
     'It earns '+dollars(profit(capacity+1n))+' in profit, but it is over the sales limit.',
     'It qualifies because the profit is high enough.','It fails only because the profit is below the goal.',serial+2n)
   ],
   writing:'Explain why '+least+' works but '+(least-1n)+' and '+(capacity+1n)+' don’t. Use both the profit goal and the sales limit.',
   hints:['Profit is money in minus costs. “At least” includes the goal and values above it.',
    'Each sale brings in '+dollars(margin)+' after its own cost. Subtract the one-time fee, then check the sales limit.'],
   model:'Profit is '+margin+'n − '+fixed+'. At '+(least-1n)+', profit is '+dollars(profit(least-1n))+'; that’s below the '+dollars(goal)+' goal. At '+least+', it equals the goal and fits the limit. At '+(capacity+1n)+', profit reaches '+dollars(profit(capacity+1n))+', but that count is over the limit.',
   key:{family,serial,margin,cost,price,least,capacity,fixed,goal}
  };
 }
 if(family===2n){
  const [name,event,item,items,fee,charge,detail,last]=flavor('budget');
  const fixed=20n+c+9n*extra,rate=3n+b,needed=19n+a,most=needed+d,
   budget=fixed+rate*most+(c%(rate-1n))+1n, spend=n=>fixed+rate*n;
  return {
   name,icon:'📋',job:'You’re arranging '+event+'. The plan has to meet the minimum order and stay within budget. Let n be the number of '+items+'.',
   sources:[['Invoice',[['pay '+dollars(fixed)+' for '+fee,1],[dollars(rate)+' '+charge,1],[detail,0]]],
    ['Planning note',[['need at least '+needed+' '+items,1],['can spend up to '+dollars(budget),1],[last,0]]]],
   clueTask:'Mark the phrases you need to find the cost, the smallest allowed order, and the most you can spend.',
   choices:[
    rotated('Which conditions must be true?',fixed+' + '+rate+'n ≤ '+budget+' and n ≥ '+needed,
     fixed+' + '+rate+'n ≥ '+budget+' and n ≤ '+needed,rate+'n ≤ '+budget+' and n ≥ '+needed,serial),
    rotated('Which orders are possible?',needed+' through '+most+' '+items,needed+' or more, with no limit',
     'Any order up to '+most+', even when it is too small',serial+1n),
    rotated('A planner says to add one more than '+most+'. How should you respond?',
     'That costs '+dollars(spend(most+1n))+', which is over budget.',
     'That works because it is above the required minimum.','That won’t work because it is below the minimum.',serial+2n)
   ],
   writing:'Use the invoice and both rules to explain why '+(needed-1n)+' '+items+' fails, '+most+' works, and '+(most+1n)+' fails.',
   hints:['“At least” sets a minimum count. “Up to” sets a maximum spending amount.',
    'Subtract the one-time fee from the budget first. Divide by the cost per '+item+' and round down only when finding the largest whole order.'],
   model:'We need at least '+needed+' '+items+'. That rules out '+(needed-1n)+'. At '+most+', the order costs '+dollars(spend(most))+', within the '+dollars(budget)+' budget. One more costs '+dollars(spend(most+1n))+', over budget.',
   key:{family,serial,fixed,rate,needed,most,budget}
  };
 }
 const [name,event,unit,units,item,items,fee,charge,other,detail]=flavor('capacity');
 const per=3n+a%7n,least=6n+b,goal=per*least-(1n+c%(per-1n)),rate=8n+d+c*8n,fixed=12n+a+11n*extra,
  budget=fixed+rate*(least+1n)+(c%(rate-1n))+1n, costs=n=>fixed+rate*n, max=least+1n;
 return {
  name,icon:'📦',job:'You’re organizing '+event+'. Pick the fewest '+units+' that hold everything without overspending. Let n be the number of '+units+'.',
  sources:[['Order sheet',[[dollars(fixed)+' for '+fee,1],[dollars(rate)+' '+charge,1],[other,0]]],
   ['Space and budget',[[per+' '+items+' fit in each '+unit,1],['space for at least '+goal+' '+items,1],['spend '+dollars(budget)+' or less',1],[detail,0]]]],
  clueTask:'Mark the rates, one-time fee, amount of space needed, and spending limit.',
  choices:[
   rotated('Which model checks both space and spending?',per+'n ≥ '+goal+' and '+fixed+' + '+rate+'n ≤ '+budget,
    per+'n ≤ '+goal+' and '+fixed+' + '+rate+'n ≥ '+budget,per+'n ≥ '+goal+' and '+rate+'n ≤ '+budget,serial),
   rotated('What is the fewest number of '+units+' that works?',String(least),String(least-1n),String(least+1n),serial+1n),
   rotated('Which explanation shows why '+(least-1n)+' is not enough and '+(max+1n)+' is not allowed?',
     (least-1n)+' has just '+(per*(least-1n))+' spaces, while '+(max+1n)+' costs '+dollars(costs(max+1n))+'.',
     'The smaller order costs too much and the larger one has too little space.','Both are acceptable because only the price per '+unit+' matters.',serial+2n)
  ],
  writing:'Defend your smallest order. Compare the space and cost for '+least+' with the space for one fewer and the cost for two more.',
  hints:['Multiply the capacity per '+unit+' by n. The capacity must meet or exceed the amount of space you need.',
   'Round up to find the smallest whole number that holds everything, then plug it into the cost rule.'],
  model:least+' '+units+' hold '+per*least+' '+items+' and cost '+dollars(costs(least))+', so they meet both rules. '+(least-1n)+' leaves you with '+per*(least-1n)+' spaces, not enough for '+goal+'. '+(max+1n)+' costs '+dollars(costs(max+1n))+', above '+dollars(budget)+'.',
  key:{family,serial,a,b,c,d,per,least,goal,rate,fixed,budget,max}
 };
}
function caseFor(level){
 if(typeof level!=='bigint'||level<0n)throw new RangeError('Expected a nonnegative level number.');
 return level<2n?cases[Number(level)]:generatedCase(level-2n);
}
if(typeof module==='object'&&module?.exports){module.exports={caseFor};return;}
const host=document.getElementById('student-algebra-case-files'),account=window.tomcatStudent,games=document.getElementById('game-cards');
if(!host||!account||!games)return;
const root=document.documentElement,block=Number(new URLSearchParams(location.search).get('block')||1);
const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
const btn=(label,action)=>Object.assign(el('button',label),{type:'button',onclick:action});
const panel=el('div');panel.className='acf-body';host.append(panel);
let who='',index=0n,mounted=false;
function student(){const a=account.account?.();return a?.id&&!a.needsPassword&&Number(a.block)===block&&[1,3,4,5].includes(block)?a.id:'';}
const eligible=()=>Boolean(student())&&!games.hidden&&!root.hasAttribute('data-bellwork-first');
function update(){
 const current=student();
 if(who!==current){who=current;index=0n;mounted=false;panel.replaceChildren();host.open=false;}
 host.hidden=!eligible();panel.inert=host.hidden;
 if(!host.hidden&&host.open&&!mounted){mounted=true;draw();}
}
function next(){
 if(!eligible())return;index++;draw();panel.querySelector('h3')?.focus();
}
function draw(){
 panel.replaceChildren();
 const c=caseFor(index), heading=el('h3',c.icon+' '+c.name);heading.tabIndex=-1;
 const badge=el('p','Level '+(index+1n)+' · DOK 3');badge.className='acf-badge';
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
 const cont=btn('Next level',next);cont.hidden=true;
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
