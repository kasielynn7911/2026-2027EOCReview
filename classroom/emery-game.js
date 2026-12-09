'use strict';
(()=>{
const api='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/ttd-emery-game';
const scopes=[1,3,4,5];
const el=(tag,t,cls)=>{const d=document.createElement(tag);if(t!==undefined)d.textContent=t;if(cls)d.className=cls;return d};
const bt=(t,cb,cls)=>{const d=el('button',t,cls);d.type='button';d.addEventListener('click',cb);return d};
const append=(p,...nodes)=>{p.append(...nodes.filter(Boolean));return p};
const http=async(headers,body,keepalive=false)=>{const w=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body),keepalive});if(!w.ok)throw Object.assign(Error('Not synced'),{status:w.status});return w.json()};
const partNames=['Frame','Engine','Wheels','Suspension','Drivetrain','Brakes','Steering','Seat & guard','Body & paint','Trail kit'];
const rides=['Dirt bike','Sport ATV','Trail buggy','Enduro bike','Utility ATV','Rock crawler','Side-by-side','Rally UTV','Mini trail truck'];
const builds=['First tracks','Creek runner','Ridge rider','Mud master','Trail scout','Summit edition'];
const setup={Frame:['Steel','Aluminum','Reinforced'],Engine:['Trail torque','Quick response','Endurance'],Wheels:['Trail tread','Mud tread','Rock tread'],Suspension:['Balanced','Soft travel','Firm travel'],Drivetrain:['Standard','Low range','Climb gearing'],Brakes:['Trail disc','Ventilated disc','All-weather'],Steering:['Narrow grip','Wide grip','Comfort grip'],'Seat & guard':['Slim','Padded','Reinforced'],'Body & paint':['Solid','Side stripe','Racing number'],'Trail kit':['Trail light','Splash guards','Skid plate']};
const styles=['Trail','Rally','Creek','Mud'];const bodyColors=['#2ad6ae','#fd7655','#acd949','#29a1ff','#c266f4','#febd40'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const color=x=>/^#[0-9a-f]{6}$/i.test(x)?x:'#2ad6ae';
function model(n,paint,style,earned,parts){
 const type=n%rides.length,cycle=Math.floor(n/rides.length),bike=type===0||type===3,roof=[2,5,6,7,8].includes(type);
 const at=(i)=>i<earned, p=color(paint), shift=styles.indexOf(style)*4, big=parts.Wheels==='Rock tread'?44:parts.Wheels==='Mud tread'?39:34;
 const left=bike?89:78,right=bike?278:282, ax=151+([0,5,2,9,4,6][cycle]||0);
 const wheel=(x,y,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#131a24" stroke="#616d79" stroke-width="4"/><circle cx="'+x+'" cy="'+y+'" r="'+(r*.59)+'" fill="url(#egsteel)" stroke="#121b28" stroke-width="3"/><path d="M '+(x-r*.42)+' '+y+'h'+(r*.84)+' M '+x+' '+(y-r*.42)+'v'+(r*.84)+'" stroke="#304756" stroke-width="3"/><circle cx="'+x+'" cy="'+y+'" r="6" fill="#f4fafb"/>';
 const partsSvg=[
  '<path d="M '+left+' '+ax+' L 147 97 L 200 103 L '+right+' '+ax+' L 130 150 Z" fill="none" stroke="url(#egsteel)" stroke-width="11" stroke-linejoin="round"/>',
  '<path d="M145 113h53l9 36h-65z" fill="url(#egsteel)" stroke="#172234" stroke-width="4"/><path d="M153 121h41m-42 8h43m-35 9h34" stroke="#24354b" stroke-width="3"/>',
  (roof?wheel(left+15,ax-10,big-4)+wheel(right+15,ax-10,big-4):'')+wheel(left,ax,big)+wheel(right,ax,big),
  '<path d="M '+left+' '+(ax-8)+'l55-48m130 51 -38-53" fill="none" stroke="#e6f5ff" stroke-width="6" stroke-linecap="round"/><path d="M111 133l-12-9 23-3-6-10 23-4m104 18 22-6-23-6 15-6" fill="none" stroke="#ffb62d" stroke-width="3"/>',
  '<path d="M '+left+' '+ax+' L176 '+(ax-6)+'" stroke="#d7dfeb" stroke-width="4" stroke-dasharray="4 3"/>',
  '<circle cx="'+right+'" cy="'+ax+'" r="12" fill="none" stroke="#f49069" stroke-width="3" stroke-dasharray="5 3"/>',
  '<path d="M 237 109 L '+(234+shift)+' 70 h'+(parts.Steering==='Wide grip'?40:27)+'" fill="none" stroke="#d2e4f1" stroke-width="6" stroke-linecap="round"/>',
  (roof?'<path d="M111 112l29-54h75l37 43m-99-43 43 52" fill="none" stroke="url(#egsteel)" stroke-width="8"/>':'')+'<path d="M122 94q18-10 50-2l29 11h-77z" fill="#111925" stroke="#697784" stroke-width="2"/>',
  (bike?'<path d="M 164 90q32-18 57 6l-12 17h-54z M 67 112q26-15 51 1l-3 7H67z M 260 112q31-13 54 12l-3 5q-26-13-51-10z"':'<path d="M43 112l56-21 28 13 102-5 43-20 51 25 11 23-22 4-20-21-26 4-14 25H117l-15-24-27-2-18 22-17-5z"')+' fill="url(#egpaint)" stroke="#101b2f" stroke-width="3"/>'+(parts['Body & paint']==='Side stripe'?'<path d="M163 100l32-3" stroke="#fff" stroke-width="4"/>':parts['Body & paint']==='Racing number'?'<text x="176" y="106" font-size="12" font-weight="900" fill="#182033">'+(n+1)+'</text>':''),
  parts['Trail kit']==='Trail light'?'<path d="M246 81h19l7 13h-23z" fill="#fff2a0" stroke="#6e5530" stroke-width="3"/>':parts['Trail kit']==='Skid plate'?'<path d="M147 156h68l-11 9h-51z" fill="#c9d7df"/>':'<path d="M61 132l-9 21h9l13-21" fill="#32475a"/>'
 ];
 return '<svg viewBox="0 0 360 218" role="img" aria-label="Vehicle assembly preview"><defs><linearGradient id="egsteel" x2="0" y2="1"><stop stop-color="#f0faff"/><stop offset=".5" stop-color="#899fb3"/><stop offset="1" stop-color="#415466"/></linearGradient><linearGradient id="egpaint" x2="0" y2="1"><stop stop-color="#f4fbff"/><stop offset=".36" stop-color="'+p+'"/><stop offset="1" stop-color="'+p+'"/></linearGradient></defs><ellipse cx="183" cy="190" rx="139" ry="12" fill="#080e19" opacity=".55"/><path d="M49 172l45-88 166-11 55 98" fill="none" stroke="#8cd0de" stroke-width="1" stroke-dasharray="5 5" opacity=".6"/>'+partsSvg.filter((_,i)=>at(i)).join('')+'</svg>';
}
function helper(face){
 const girl=face==='Girl',boy=face==='Boy';
 return '<svg viewBox="0 0 120 138" role="img" aria-label="Oil can helper"><defs><linearGradient id="egcan"><stop stop-color="#5d2728"/><stop offset=".3" stop-color="#e47d52"/><stop offset=".62" stop-color="#c84831"/><stop offset="1" stop-color="#632f2e"/></linearGradient><linearGradient id="egneck"><stop stop-color="#46576a"/><stop offset=".45" stop-color="#e3f3f0"/><stop offset="1" stop-color="#597487"/></linearGradient></defs><ellipse cx="60" cy="125" rx="40" ry="9" fill="#23425e" opacity=".3"/><path d="M25 73C7 87 7 109 30 107m57-50c22-13 32 6 10 25" fill="none" stroke="#a3b9bf" stroke-width="7"/><path d="M72 53L98 11 110 7l-7 16-22 37" fill="url(#egneck)" stroke="#48576c" stroke-width="2"/><path d="M22 58q21-20 60-13l15 18-4 48q-25 16-68 1z" fill="url(#egcan)" stroke="#91382d" stroke-width="2"/><path d="M26 65q22-9 48-6" fill="none" stroke="#ffd099" stroke-width="2" opacity=".5"/><ellipse cx="44" cy="78" rx="9" ry="11" fill="#fff"/><ellipse cx="70" cy="77" rx="9" ry="11" fill="#fff"/><circle cx="47" cy="79" r="5" fill="#183453"/><circle cx="73" cy="78" r="5" fill="#183453"/><circle cx="48" cy="76" r="1.6" fill="#fff"/><circle cx="74" cy="75" r="1.6" fill="#fff"/>'+(girl?'<path d="M36 73l-5-5m7 2-3-7m31 6-1-7m7 7 3-7" stroke="#311d36" stroke-width="2" stroke-linecap="round"/><path d="M47 98q6-6 11-2 5-4 12-1-8 13-23 3z" fill="#f579ad" stroke="#77223f"/>':boy?'<path d="M34 66l13-3m17 0 14 1" stroke="#46302b" stroke-width="4" stroke-linecap="round"/><path d="M45 100q12 6 24-2" fill="none" stroke="#442939" stroke-width="3"/><path d="M48 108q10 5 18-1" stroke="#75423a" stroke-width="2" stroke-dasharray="2 2"/>':'<path d="M46 99q13 10 24 0" fill="none" stroke="#542839" stroke-width="3"/>')+'<path d="M32 113l-4 8h21m28-5 5 7h14" stroke="#647a85" stroke-width="5" fill="none" stroke-linecap="round"/></svg>';
}
function select(label,values,value,onchange){const l=el('label',label+' '),s=el('select');s.setAttribute('aria-label',label);values.forEach(v=>{const o=el('option',v);o.value=v;s.append(o)});s.value=value;s.addEventListener('change',()=>onchange(s.value));return append(l,s)}
const time=t=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(t));
window.mountEmeryDepartureLog=({host,headers,signedIn})=>{
 if(!host||document.getElementById('emery-log'))return;
 const findGames=()=>host.querySelector('#teacher-games > .dashboard-tool-content');
 if(!findGames()){
  const wait=new MutationObserver(()=>{if(findGames()){wait.disconnect();window.mountEmeryDepartureLog({host,headers,signedIn});}});
  wait.observe(host,{childList:true,subtree:true});return;
 }
 const games=findGames();
 const preview=el('section');preview.id='emery-preview';preview.setAttribute('aria-label','Emery’s Game teacher preview');
 games.prepend(preview);mountGame(preview,true);
 const online=el('details');online.id='emery-online';
 const onlineList=el('div');onlineList.setAttribute('role','status');
 let onlineSequence=0;
 const canReport=()=>online.open&&games.parentElement.open&&!document.hidden&&signedIn();
 async function checkOnline(){
  if(!canReport()){onlineSequence++;onlineList.replaceChildren();return;}
  const current=++onlineSequence;
  try{
   const {players}=await http(headers(),{action:'who_online'});if(current!==onlineSequence||!canReport())return;
   onlineList.replaceChildren();
   if(!Array.isArray(players)||!players.length){onlineList.textContent='Nobody is online in a dashboard game right now.';return;}
   const list=el('ul');
   players.forEach(x=>list.append(el('li',String(x.name)+' · '+(x.block===5?'TCT':'Block '+x.block)+' · '+String(x.game))));
   append(onlineList,el('p',players.length+' online across all classes'),list);
  }catch(e){if(current===onlineSequence)onlineList.textContent=e.status===403?'Owner sign-in is required.':'Couldn’t refresh the online list. Try again.';}
 }
 append(online,el('summary','Online in Games'),el('p','All classes, including TCT. Shows students with a dashboard game open in the foreground in the last three minutes, even after school.'),bt('Refresh online list',checkOnline),onlineList);
 preview.after(online);online.addEventListener('toggle',checkOnline);games.parentElement.addEventListener('toggle',checkOnline);
 document.addEventListener('visibilitychange',checkOnline);setInterval(checkOnline,20000);
 const showOnline=()=>{if(location.hash==='#emery-online'&&signedIn()){games.parentElement.open=true;online.open=true;requestAnimationFrame(()=>online.scrollIntoView({block:'nearest'}));}};
 showOnline();
 if(location.hash==='#emery-preview'&&signedIn()){
  games.parentElement.open=true;
  requestAnimationFrame(()=>preview.scrollIntoView({block:'nearest'}));
 }
 const pane=el('details');pane.id='emery-log';const sum=el('summary','Emery’s Game · Departures');
 const text=el('p','Last 30 days. Leaving the tab does not lock students out or change their grades.');
 const out=el('div');out.setAttribute('role','status');
 let scope=null,req=0;
 const run=async()=>{if(!pane.open)return;const current=++req;out.textContent='Checking departures…';
  if(!signedIn()){out.textContent='Sign in as the dashboard owner to view departures.';return;}
  try{const {items}=await http(headers(),{action:'report',block:scope});if(current!==req)return;
   out.replaceChildren();
   if(!items.length){out.textContent='No departures recorded for this view.';return;}
   const table=el('table'),thead=el('thead'),tr=el('tr'),tbody=el('tbody');
   ['Student','Class','Build','Activity','Time (Central)'].forEach(t=>append(tr,el('th',t)));append(thead,tr);
   items.forEach(x=>{const row=el('tr');[x.name,x.block===5?'TCT':'Block '+x.block,x.level,x.phase==='test-drive'?'Test drive':'Build',time(x.at)].forEach(y=>append(row,el('td',String(y))));tbody.append(row)});
   append(out,el('p','Showing '+items.length+' most recent departures.'),append(table,thead,tbody));
  }catch(e){if(current===req)out.textContent=e.status===403?'Owner sign-in is required.':'The log is unavailable. Try Refresh.';}
 };
 const names=['All classes','Block 1','Block 3','Block 4','TCT'];const pick=select('Class',names,names[0],v=>{scope=scopes[names.indexOf(v)-1]??null;run()});
 append(pane,sum,text,append(el('div',undefined,'eg-row'),pick,bt('Refresh',run)),out);
 online.after(pane);pane.addEventListener('toggle',run);
 const purge=()=>{if(!signedIn()){req++;pane.open=false;out.replaceChildren();online.open=false;checkOnline();}else if(!online.open)showOnline();};
 document.getElementById('lock')?.addEventListener('click',()=>setTimeout(purge,0));
 new MutationObserver(purge).observe(host,{attributes:true,attributeFilter:['hidden']});
};
const starter=[
 {part:'Frame bolts',tip:'Find the missing amount.',
  example:'Try this first: 3 + x = 10. Cover the x. Ask: 3 plus what makes 10? 10 − 3 = 7, so x is 7.',
  prompt:'The frame needs 8 bolts. You have 3. In 3 + x = 8, how many more bolts do you need?',
  choices:['3 more','5 more','8 more','11 more'],key:1,
  hints:['Start at 3. Count up to 8: 4, 5, 6, 7, 8. How many steps?','You can also take the 3 bolts you have away from the 8 you need: 8 − 3.'],
  fixes:['3 is what you already have. Find what is missing.','','8 is the total. You already have some of those bolts.','11 adds 3 to the total. Here you want the difference.'],
  check:'3 + 5 = 8. Your frame is ready.'},
 {part:'Wheel spokes',tip:'Split the total into equal groups.',
  example:'2x means 2 groups of x. If 2x = 10, split 10 into 2 equal groups. That gives 5 in each group.',
  prompt:'Two wheels need 12 spokes total in this model. Both wheels get the same number. In 2x = 12, what is x?',
  choices:['24 spokes per wheel','10 spokes per wheel','6 spokes per wheel','12 spokes per wheel'],key:2,
  hints:['Picture two empty trays, one for each wheel. Share 12 evenly between them.','Divide both sides of 2x = 12 by 2.'],
  fixes:['24 doubles the total. Start with 12 and split it.','Taking away 2 is different from splitting into 2 groups.','','12 is for both wheels together. Look for the number on one wheel.'],
  check:'6 + 6 = 12. Both wheels are ready.'},
 {part:'Engine mounts',tip:'Undo what was taken away.',
  example:'If x − 2 = 6, put those 2 back: 6 + 2 = 8. Check: 8 − 2 = 6.',
  prompt:'Four mounts were used. Seven are left. In x − 4 = 7, how many mounts did the shop start with?',
  choices:['3 mounts','7 mounts','28 mounts','11 mounts'],key:3,
  hints:['Start with what is left. Put the 4 used mounts back.','Add 4 to both sides: x = 7 + 4.'],
  fixes:['3 takes away 4 again. You need to put those 4 back.','7 is what is left, not what the shop started with.','The equation subtracts 4. Undo subtraction by adding 4.',''],
  check:'11 − 4 = 7. The engine mounts are ready.'},
 {part:'Brake kit',tip:'Undo the added amount first. Then split evenly.',
  example:'For 2x + 3 = 11, take away 3 on both sides so 2x = 8. Now split 8 into two equal groups. x = 4.',
  prompt:'The brake kit is $19: three matching parts and a $4 fee. In 3x + 4 = 19, how much is each part?',
  choices:['$5','$15','$7.67','$23'],key:0,
  hints:['Take away the one-time $4 fee first. What is 19 − 4?','Now you have 3x = 15. Split $15 evenly across 3 parts.'],
  fixes:['','$15 is what all three parts cost together.','$7.67 is what you get if you add the fee before dividing. Remove the fee first.','$23 adds the fee a second time. The fee is already in $19.'],
  check:'Three $5 parts cost $15. The $4 fee makes $19. The brakes are ready.'},
 {part:'Trail lights',tip:'Try the same number in both rules. Then compare.',
  example:'A plan costs $3 plus $2 for each part. For 4 parts: multiply 2 × 4 = 8, then add 3. Total: $11.',
  prompt:'Your bike needs 6 lights. Shop A costs $5 plus $2 per light. Shop B costs $1 plus $3 per light. Which is cheaper?',
  choices:['Shop B, because $1 is less than $5.','Shop A: $17 versus $19.','Shop B: $18 versus $12.','Both cost the same.'],key:1,
  hints:['For each shop, multiply its price per light by 6. Then add its one-time fee.','Compare 5 + 2 × 6 with 1 + 3 × 6.'],
  fixes:['Shop B has the smaller fee, but what do the lights and fee cost together?','','Those numbers leave out the two fees. Check the total for each shop.','Compare complete totals, including the fees.'],
  check:'Shop A is $5 + $12 = $17. Shop B is $1 + $18 = $19. Shop A saves $2.'}
];
function mountGame(host,preview=false){
const auth=window.tomcatStudent;
if(!host||(!preview&&!auth))return;
if(!preview){const area=document.getElementById('games');if(area){const label=area.querySelector('h2');if(label)label.after(host);else area.prepend(host);}}
const block=Number(new URLSearchParams(location.search).get('block')||1);
const bank=window.EmeryQuestions?.bank;
const ready=Array.isArray(bank)&&bank.length===540;
const root=document.documentElement,games=document.getElementById('game-cards');
const account=()=>{if(preview)return {id:'teacher-preview'};const a=auth?.account?.();return a?.id&&!a.needsPassword&&Number(a.block)===block&&scopes.includes(block)?a:null};
const actions=()=>auth?.sessionHeaders?.()||{};
const permitted=()=>preview||(Boolean(account())&&!(games?.hidden)&&!root.hasAttribute('data-bellwork-first'));
const dialog=el('dialog'),bar=el('header',undefined,'eg-bar'),body=el('div',undefined,'eg-content');
dialog.id='emery-dialog';dialog.setAttribute('aria-labelledby','eg-title');
const title=el('h2','Emery’s Game');title.id='eg-title';const top=append(el('section'),title,el('small','ALGEBRA I • OFF-ROAD BUILD LAB'));
const focusBtn=bt('Full screen',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(dialog.requestFullscreen)await dialog.requestFullscreen();}catch{}});
const launch=bt(preview?'🏍️ Play Emery’s Game':'🏍️ Emery’s Game',()=>{if(!permitted())return;switchAccount();dialog.showModal();render();},'eg-launch');
launch.setAttribute('aria-haspopup','dialog');
const launchHelp=el('small');launch.append(launchHelp);host.append(launch);
const close=()=>{if(dialog.open)dialog.close()};
const guideToggle=bt('Guided Garage',()=>{if(!state)return;endDrive();state.guideMode=!state.guideMode;save();focusHeading=true;render()},'eg-guide-switch');
append(dialog,append(bar,top,append(el('div'),guideToggle,document.fullscreenEnabled?focusBtn:null,bt('Back to dashboard',close))),body);document.body.append(dialog);
let person='',storeKey='',state=null,track=null,drive=false,oneDeparture=false,flushing=false,displayError='';
const blank=()=>({idx:0,run:0,paint:bodyColors[0],style:'Trail',parts:{},garage:[],name:'Torque',face:'Boy',events:[],guideMode:false,guideStep:0,guideRuns:0});
function read(){try{return JSON.parse(localStorage.getItem(storeKey)||'null')}catch{return null}}
function save(){try{localStorage.setItem(storeKey,JSON.stringify(state))}catch{}}
function switchAccount(){
 const a=account(),id=a?.id||'';if(id===person)return;
 endDrive();close();person=id;storeKey=id?'ttd-emery-v1:'+id+':'+block:'';
 state=id?{...blank(),...read()}:null;displayError='';oneDeparture=false;
 if(state){state.idx=clamp(Number.isInteger(state.idx)?state.idx:0,0,540);state.events=Array.isArray(state.events)?state.events:[];state.garage=Array.isArray(state.garage)?state.garage:[];}
}
function gate(){
 switchAccount();host.hidden=false;
 const canPlay=permitted();launch.disabled=!canPlay;
 const hint=preview?'Teacher preview. No grades or departures are recorded.'
  :canPlay?'Build it. Prove it. Ride it. • 54 builds · 540 challenges'
  :!account()?'Sign in above to play.':root.hasAttribute('data-bellwork-first')?'Finish your bellwork to play.':'Waiting for class games to open.';
 if(launchHelp.textContent!==hint)launchHelp.textContent=hint;
 if(!canPlay)close();
}
function endDrive(){track?.destroy?.();track=null;drive=false;}
function queued(){
 const cutoff=Date.now()-7*86400000+60000;
 return state?.events.filter(x=>Date.parse(x.at)>cutoff).slice(0,15)||[];
}
function removeEvents(ids){
 const set=new Set(ids);state.events=state.events.filter(e=>!set.has(e.id));save();
}
function flush(force=false){
 const current=person,ev=queued(),headers=actions();
 if(preview||(flushing&&!force)||!current||!ev.length||!account()||!(headers.Authorization||headers.authorization||headers['x-student-session']))return;
 flushing=true;
 http(headers,{action:'record',events:ev},force).then(x=>{if(current===person&&Array.isArray(x.accepted))removeEvents(x.accepted)}).catch(()=>{}).finally(()=>{flushing=false});
}
function departure(){
 if(preview||!dialog.open||!state||!account()||state.garage.length>=54||oneDeparture||!crypto.randomUUID)return;
 oneDeparture=true;state.events.push({id:crypto.randomUUID(),level:Math.min(54,Math.floor(state.idx/10)+(state.idx%10===0&&state.idx>0&&state.garage.length<state.idx/10?0:1)),phase:drive?'test-drive':'build',at:new Date().toISOString()});
 state.events=state.events.filter(x=>Date.parse(x.at)>Date.now()-7*86400000+60000).slice(-180);save();flush(true);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)departure();else{oneDeparture=false;flush()}});
window.addEventListener('pagehide',departure);window.addEventListener('online',()=>flush());
dialog.addEventListener('close',()=>{endDrive();if(document.fullscreenElement===dialog)document.exitFullscreen().catch(()=>{});oneDeparture=false;flush();});
new MutationObserver(gate).observe(root,{attributes:true,attributeFilter:['data-bellwork-first','data-student-account']});
if(games)new MutationObserver(gate).observe(games,{attributes:true,attributeFilter:['hidden']});
document.addEventListener('tomcatstudentchange',gate);gate();setInterval(()=>{gate();flush()},5000);
let focusHeading=false;
function heading(t){const h=el('h3',t);h.tabIndex=-1;return h}
function reveal(){if(!focusHeading)return;focusHeading=false;body.querySelector('.eg-task h3,.eg-track h3')?.focus()}
function render(){
 if(!dialog.open||!state)return;
 guideToggle.textContent=state.guideMode?'Back to regular builds':'Guided Garage';
 guideToggle.setAttribute('aria-pressed',String(Boolean(state.guideMode)));
 body.replaceChildren();
 if(state.guideMode){renderGuided();reveal();return;}
 if(!ready){body.append(el('p','The question bank did not load. Close the game and refresh your dashboard.'));return}
 if(displayError){body.append(el('p',displayError,null));displayError=''}
 const complete=state.idx>0&&state.idx%10===0&&state.garage.length<state.idx/10;
 if(state.idx>=540&&!complete){const all=append(el('section',undefined,'eg-card eg-task'),heading('Garage complete!'),el('p','54 vehicles built. All 540 challenges completed.'),buildHistory());body.append(all);reveal();return;}
 const n=complete?Math.floor(state.idx/10)-1:Math.floor(state.idx/10),earned=complete?10:state.idx%10;
 const vehicle=rides[n%rides.length],build=builds[Math.floor(n/rides.length)],tag=vehicle+' · '+build;
 const lhs=el('div'),side=el('section',undefined,'eg-card'),preview=el('div',undefined,'eg-model'),buildTitle=heading(tag);
 const paint=el('input');paint.type='color';paint.setAttribute('aria-label','Vehicle color');paint.value=color(state.paint);
 const draw=()=>preview.innerHTML=model(n,state.paint,state.style,earned,state.parts);
 paint.addEventListener('input',()=>{state.paint=color(paint.value);save();draw()});
 const custom=select('Build style',styles,state.style,x=>{state.style=x;save();draw()});
 const list=el('ul',undefined,'eg-parts');
 partNames.forEach((p,i)=>list.append(el('li',(i<earned?'✓ ':'🔒 ')+p,i<earned?'done':null)));
 draw();
 append(side,el('span','Build '+(n+1)+' / 54','eg-pill'),buildTitle,preview,el('p',earned+' of 10 parts installed','eg-buildnote'),append(el('div',undefined,'eg-row'),append(el('label','Paint '),paint),custom),list);
 if(earned>0){
  const installed=partNames.slice(0,earned),desired=state.editPart&&installed.includes(state.editPart)?state.editPart:installed.at(-1);
  const settings=el('div',undefined,'eg-row');
  const fit=p=>{state.editPart=p;settings.replaceChildren(select('Installed part',installed,p,fit),select('Part option',setup[p],state.parts[p]||setup[p][0],v=>{state.parts[p]=v;save();draw()}))};fit(desired);
  side.append(settings);
 }
 append(lhs,side,helperCard(),buildHistory());
 const rhs=el('div');
 if(complete)rhs.append(driveCard(n,vehicle,tag));else rhs.append(questionCard(n,earned));
 body.append(append(el('div',undefined,'eg-layout'),lhs,rhs),el('p',preview?'Teacher preview • Separate saved progress. No grades or departures are recorded here.':'Practice only • No grades are written. Leaving this tab while playing is logged for your teacher, but does not lock your screen. Progress saves in this browser.','eg-help'));
 reveal();
}
function buildHistory(){
 if(!state.garage.length)return null;
 const details=el('details',undefined,'eg-card');details.append(el('summary','My garage · '+state.garage.length+' completed'));
 const list=el('ol');
 state.garage.forEach((item,j)=>{const row=el('li',rides[j%rides.length]+' • '+builds[Math.floor(j/rides.length)]+' · '+item.runs+' test drive'+(item.runs===1?'':'s'));const dot=el('span',' ●');dot.style.color=color(item.paint);row.append(dot);list.append(row)});
 return append(details,list);
}
function helperCard(){
 const card=el('section',undefined,'eg-card eg-helper'),art=el('div'),c=el('div'),name=el('input'),caption=el('p','Your shop helper can give two hints per challenge.','eg-caption');
 const h=el('h4',state.name||'Your oil-can helper');
 const draw=()=>{art.innerHTML=helper(state.face)};
 draw();name.maxLength=24;name.value=state.name;name.placeholder='e.g. Torque';name.setAttribute('aria-label','Oil can helper name');
 name.addEventListener('input',()=>{state.name=name.value.slice(0,24);h.textContent=state.name||'Your oil-can helper';save()});
 append(c,h,caption,append(el('label','Helper name '),name),select('Helper look',['Girl','Boy','Neutral'],state.face,v=>{state.face=v;draw();save()}));
 return append(card,art,c);
}
function questionCard(n,earned){
 const q=bank[state.idx],pane=el('section',undefined,'eg-card eg-task'),choices=el('div',undefined,'eg-answers'),st=el('p','', 'eg-feedback'),hintList=el('ol',undefined,'eg-hints');
 const apply=el('div',undefined,'eg-row');
 st.setAttribute('role','status');
 let stage=0,pick=-1,hints=0,done=false;
 const prompt=el('p',q.prompt,'eg-prompt'),headingEl=heading('Earn the '+partNames[earned].toLowerCase());
 const hint=bt('Hint 1 of 2',()=>{
  if(done||hints>=2)return;
  const who=state.name.trim()||'Your helper';hintList.append(el('li',who+': '+q.hints[hints]));
  hints++;hint.textContent=hints===2?'2 hints used':'Hint 2 of 2';hint.disabled=hints===2;
 });
 function show(){
  choices.replaceChildren();pick=-1;submit.disabled=true;submit.textContent=stage?'Check reasoning':'Check answer';
  (stage?q.reasoningChoices:q.choices).forEach((label,i)=>{
   const b=bt(label,()=>{pick=i;submit.disabled=false;[...choices.children].forEach((x,j)=>x.setAttribute('aria-pressed',String(i===j)));},'eg-choice');
   b.setAttribute('aria-pressed','false');choices.append(b);
  });
 }
 const submit=bt('Check answer',()=>{
  if(pick<0||done||!permitted())return;
  const correct=stage?q.reasoningCorrect:q.correct;
  if(pick!==correct){st.className='eg-feedback bad';st.textContent='Not quite. Check your reasoning and try again.';return;}
  if(!stage&&q.reasoningPrompt&&Array.isArray(q.reasoningChoices)&&Number.isInteger(q.reasoningCorrect)){
   stage=1;prompt.textContent=q.prompt+'\n\n'+q.reasoningPrompt;st.className='eg-feedback good';st.textContent='That answer checks out. Now pick the reasoning that supports it.';show();choices.firstElementChild?.focus();return;
  }
  done=true;choices.querySelectorAll('button').forEach(x=>x.disabled=true);hint.disabled=true;
  st.className='eg-feedback good';st.textContent=q.explanation||'That checks out.';
  submit.replaceWith(bt('Install '+partNames[earned],()=>{
   if(!permitted())return;
   const p=partNames[earned];if(!state.parts[p])state.parts[p]=setup[p][0];state.editPart=p;state.idx++;save();focusHeading=true;render();
  },'eg-go'));
 },'eg-go');
 show();
 const meta=el('p','Challenge '+(earned+1)+' / 10 • '+q.standard+' • DOK 3','eg-caption');
 append(pane,headingEl,meta,prompt,choices,append(apply,submit,hint),hintList,st);
 return pane;
}
function renderGuided(){
 const step=Number.isInteger(state.guideStep)?clamp(state.guideStep,0,starter.length):0;
 const done=step===starter.length;
 const lhs=el('div'),side=el('section',undefined,'eg-card'),preview=el('div',undefined,'eg-model');
 preview.innerHTML=model(0,state.paint,state.style,Math.floor(step*10/starter.length),{});
 const title=heading('Guided dirt bike');
 const bar=el('progress');bar.max=starter.length;bar.value=step;bar.setAttribute('aria-label','Guided parts installed');
 append(side,title,el('p',step+' of '+starter.length+' parts installed. Take your time.','eg-buildnote'),bar,preview);
 append(lhs,side,helperCard());
 const rhs=el('div');
 if(done){rhs.append(driveCard(0,'Dirt bike','Guided dirt bike',true));}
 else {
  const q=starter[step],pane=el('section',undefined,'eg-card eg-task');
  const intro=el('p','Read one step. Try it. You can retry without losing a part. There’s no timer.','eg-caption');
  const choices=el('div',undefined,'eg-answers'),feedback=el('p','','eg-feedback'),hintList=el('ol',undefined,'eg-hints'),actions=el('div',undefined,'eg-row');
  feedback.setAttribute('role','status');
  let selected=-1,hinted=0,solved=false;
  const hint=bt('Hint 1 of 2',()=>{
   if(solved||hinted>=2)return;
   hintList.append(el('li',q.hints[hinted++]));hint.textContent=hinted===2?'2 hints used':'Hint 2 of 2';hint.disabled=hinted===2;
  });
  let submit=bt('Check my answer',()=>{
   if(selected<0||solved||!permitted())return;
   if(selected!==q.key){feedback.className='eg-feedback bad';feedback.textContent=q.fixes[selected]+' Try again.';return;}
   solved=true;feedback.className='eg-feedback good';feedback.textContent=q.check;
   choices.querySelectorAll('button').forEach(x=>x.disabled=true);hint.disabled=true;
   const install=bt('Install part',()=>{if(!permitted())return;state.guideStep=step+1;save();focusHeading=true;render()},'eg-go');
   submit.replaceWith(install);install.focus();
  },'eg-go');
  submit.disabled=true;
  q.choices.forEach((x,i)=>{const button=bt(x,()=>{
   selected=i;submit.disabled=false;
   [...choices.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  },'eg-choice');button.setAttribute('aria-pressed','false');choices.append(button)});
  const sample=append(el('details',undefined,'eg-worked'),el('summary','Show me an example'),el('p',q.example));
  pane.append(heading('Part '+(step+1)+': '+q.part),intro,el('p',q.tip,'eg-caption'),sample,el('p',q.prompt,'eg-prompt'),choices,append(actions,submit,hint),hintList,feedback);
  rhs.append(pane);
 }
 body.append(append(el('div',undefined,'eg-layout'),lhs,rhs),el('p','Guided Garage is optional practice. You can switch to regular builds anytime.','eg-help'));
}
function driveCard(n,vehicle,tag,guided=false){
 const pane=el('section',undefined,'eg-card eg-track'),h=heading('Build complete. Hit the trail.'),st=el('p','','eg-feedback');st.setAttribute('role','status');
 const controls=el('div',undefined,'eg-row'),canvasWrap=el('div');let runStatus='';
 const runs=()=>guided?state.guideRuns:state.run;
 const limit=guided?1:3;
 function options(){
  controls.replaceChildren();canvasWrap.replaceChildren();h.textContent='Build complete. Hit the trail.';
  append(controls,runs()<limit?bt(guided?'Test drive your guided bike':'Start test drive '+(runs()+1)+' of 3',start,'eg-go'):null,bt(guided?'Try the regular builds':n===53?'Finish my garage':'Next build',()=>{
   if(guided){if(!permitted())return;endDrive();state.guideMode=false;save();focusHeading=true;render();return;}
   if(!permitted())return;endDrive();state.garage.push({paint:state.paint,style:state.style,runs:state.run,parts:{...state.parts}});state.run=0;state.parts={};state.editPart=null;state.paint=bodyColors[(n+1)%bodyColors.length];save();focusHeading=true;render();
  }));
  st.textContent=runStatus||(guided?'You earned this ride. You can also go straight to the regular builds.':'Take up to three drives, or roll straight into your next build.');
 }
 function start(){
  if(!permitted()||runs()>=limit)return;
  if(!window.EmeryTrack?.start){st.textContent='The track did not load. Refresh and reopen the game to try again.';return;}
  h.textContent=guided?'Guided dirt bike test drive':'Test drive '+(runs()+1)+' of 3 • '+tag;
  const cvs=el('canvas');cvs.setAttribute('aria-label','Off-road course');cvs.tabIndex=0;
  const help=el('p','Arrow keys or W/A/S/D to drive. Space to jump. On a touch screen, press and hold the controls below.','eg-caption');
  const pad=el('div',undefined,'eg-pad');
  [['← Left','left'],['Gas ↑','gas'],['Brake ↓','brake'],['Right →','right'],['Jump','jump']].forEach(([label,key])=>{
   const b=bt(label,()=>{});
   b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture?.(e.pointerId);track?.control(key,true)});
   for(const t of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(t,()=>track?.control(key,false));
   b.addEventListener('keydown',e=>{if(e.code==='Enter'||e.code==='Space'){e.preventDefault();track?.control(key,true)}});
   b.addEventListener('keyup',e=>{if(e.code==='Enter'||e.code==='Space'){e.preventDefault();track?.control(key,false)}});
   pad.append(b)
  });
  st.textContent='Follow the dirt track. Look for jumps, mud and creek crossings.';
  canvasWrap.replaceChildren(cvs,help,pad);controls.replaceChildren(bt('End this drive',()=>{endDrive();options()}));
  drive=true;
  try{track=window.EmeryTrack.start(cvs,{color:state.paint,vehicle,parts:{...state.parts,style:state.style},run:runs()+1,onFinish(stats){
   if(!drive)return;const sec=Number(stats?.time);const j=Number(stats?.jumps);endDrive();if(guided)state.guideRuns++;else state.run++;save();
   runStatus='Drive '+runs()+' finished'+(Number.isFinite(sec)?' in '+sec.toFixed(1)+' seconds':'')+(Number.isFinite(j)?' with '+j+' jumps':'')+'.';options();
  }});}catch{endDrive();runStatus='The track couldn’t load in this browser. You can keep building.';options()}
  cvs.focus();
 }
 append(pane,h,el('p','Ride through mud, cross a creek and jump hills on the dirt track.'),st,controls,canvasWrap);options();return pane;
}
}
mountGame(document.getElementById('emery-tile'));
})();
