"use strict";
(async()=>{
await window.tomcatStudent?.ready;

const practiceBank=import("./coach-algebra.mjs?v=1").catch(()=>null);
const params=new URLSearchParams(location.search);
const labels={1:"Block 1",3:"Block 3",4:"Block 4",5:"TCT"};
const block=Number(params.get("block"));
const mode=params.get("game")==="rescue"?"rescue":"court";
const rescue=mode==="rescue";
const api="https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-winter-api";
const stationNames=["Firehouse","Bridge","Lift Station","Weather Tower","Supply Depot","Radio Ridge","Power Substation","Plow Garage","Shelter"];
const stationArt=["firehouse","bridge","lift-station","weather-tower","supply-depot","radio-ridge","power-substation","plow-garage","shelter"];
const portraits=["Avery","Jordan","Morgan","Taylor"];
const jerseys={Purple:"#530f70",Red:"#982d36",Green:"#1b5a42",Navy:"#153e68"};
const el=id=>document.getElementById(id);
const safe=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const tokenKey="tomcat-winter-session-"+block+"-"+mode;
const slot='winter:'+mode;
let token=window.tomcatStudent?.get(slot,sessionStorage,tokenKey)||sessionStorage.getItem(tokenKey);
if(window.tomcatStudent?.account())token=window.tomcatStudent.get(slot,sessionStorage,tokenKey);
if (!token) {
  token=crypto.randomUUID();
  if(!window.tomcatStudent?.account())sessionStorage.setItem(tokenKey,token);
}
const swapKey=tokenKey+':swap:'+token;
let pendingSwap;
try{pendingSwap=JSON.parse(sessionStorage.getItem(swapKey)||'null');}catch{}
let departure=null;
let state=null, busy=false, visitPending=false, lastView="", lastScores="", hold=false, missedQuestion=null, draftTimer, leaving=false, reading=false;

async function request(action,fields={},options={}) {
  const response=await fetch(api,{method:"POST",cache:"no-store",keepalive:options.keepalive??false,signal:AbortSignal.timeout(6500),
    headers:{"Content-Type":"application/json"},body:JSON.stringify({action,block,mode,token,round:state?.round,...fields})});
  const result=await response.json();
  if (response.status===423&&result.gamesLocked) window.tomcatPlayGate?.locked(block);
  if (!response.ok) {
    const error=Error(result.error||"Unable to connect to the game.");
    error.status=response.status;
    throw error;
  }
  return result;
}
function status(message) {
  el("status").textContent=message;
}
function picture(index) {
  if(index===2) return '<span class="portrait" style="background-image:url(../holiday-preview/morgan.webp);background-size:cover" aria-hidden="true"></span>';
  return '<span class="portrait" style="--position:'+(index%2?100:0)+'% '+(index>1?100:0)+'%" aria-hidden="true"></span>';
}
function outfit(index,jersey,number,gear) {
  return '<div class="player-card custom" style="--jersey:'+jerseys[jersey]+'">'+picture(index)+'<div><strong>'+
    portraits[index]+'</strong><br><span class="uniform">#'+safe(number)+'</span> · '+safe(jersey)+' · '+safe(gear)+'</div></div>';
}
function crewChoices(selected) {
  return state.standings.slice().sort((a,b)=>a.id-b.id).map(team=>'<label><strong>'+safe(team.name)+'</strong><small>'+
    team.seats+' of 5 seats filled</small><input type="radio" name="team" value="'+team.id+'"'+(team.seats>=5?" disabled":"")+
    (team.seats<5&&team.id===Number(selected)&&selected!==""?" checked":"")+' required></label>').join("");
}
function joinView() {
  if(el("join-form")) {
    if(rescue) {
      const selected=el("join-form").elements.team.value;
      const signature=state.standings.map(team=>team.id+":"+team.seats).sort().join(",");
      if (signature!==lastScores) {
        lastScores=signature;
        el("crew-picker").innerHTML=crewChoices(selected);
      }
    }
    return;
  }
  el("join").innerHTML='<h2>'+(rescue?'Choose your crew':'Choose your player')+'</h2><form id="join-form"><label id="name-label">First name only<input name="name" required maxlength="40" autocomplete="off"></label>'+
    (rescue?'<div class="crew-choice" id="crew-picker">'+crewChoices("")+'</div>':
      '<fieldset class="roster"><legend>Players</legend>'+portraits.map((name,index)=>'<label class="person">'+picture(index)+
        '<span>'+name+'</span><input type="radio" name="avatar" value="'+index+'"'+(index===0?' checked':'')+' required></label>').join("")+
      '</fieldset><div class="controls"><label>Jersey color <select name="jersey">'+Object.keys(jerseys).map(name=>'<option>'+name+'</option>').join("")+
      '</select></label><label>Number <input name="number" type="number" min="0" max="99" value="23" required></label>'+
      '<label>Gear <select name="gear"><option>Wristband</option><option>Headband</option><option>Arm sleeve</option></select></label></div>'+
      '<div id="portrait-sample"></div>')+'<button type="submit">'+(rescue?'Join your crew':'Tip off')+'</button></form>';
  const form=el("join-form");
  if(window.tomcatStudent?.account()){form.elements.name.value=window.tomcatStudent.account().firstName;form.elements.name.readOnly=true;}
  if(!rescue){
    const update=()=>{el("portrait-sample").innerHTML=outfit(Number(form.elements.avatar.value),form.elements.jersey.value,form.elements.number.value,form.elements.gear.value);};
    form.addEventListener("input",update);
    update();
  }
  form.addEventListener("submit",event=>{
    event.preventDefault();
    if(busy)return;
    perform("join",Object.fromEntries(new FormData(form)));
  });
}
function updateStandings() {
  const signature=JSON.stringify(state.standings);
  if(signature===lastScores)return;
  lastScores=signature;
  const rows=state.standings.map((row,i)=>'<li><span class="standing-name">'+(rescue?'':picture(row.avatar))+(i+1)+'. '+safe(row.name)+
    (row.id===(rescue?state.player.team:state.player.id)?' <small>(you)</small>':'')+
    '</span><strong>'+row.points+(rescue?' packs':' pts')+'</strong>'+(row.finished?' · Finished':'')+'</li>');
  el("standings").innerHTML='<h2>'+ (rescue?'Crew standings':'Scoreboard')+'</h2><ol class="scoreboard">'+rows.join("")+'</ol>';
}
function optionsMarkup(options,name) {
  return '<div class="'+(rescue?'options':'choices')+'">'+options.map((text,i)=>'<label><input type="radio" name="'+name+'" value="'+i+'" required><span>'+
    safe(text)+'</span></label>').join("")+'</div>';
}
function graphMarkup(q) {
  if(q.table) return '<table class="station-data"><thead><tr><th scope="col">Time</th><th scope="col">Circuit A</th><th scope="col">Circuit B</th></tr></thead>'+
    '<tbody><tr><td>3</td><td>10</td><td>9</td></tr><tr><td>4</td><td>12</td><td>12</td></tr><tr><td>5</td><td>14</td><td>15</td></tr></tbody></table>';
  if(q.graph) return '<figure class="'+(rescue?'station-data':'quadratic')+'"><canvas id="road-graph" width="350" height="155" role="img" aria-label="Downward-opening parabola crossing the horizontal axis at 2 and 8"></canvas><figcaption>Graph of the related quadratic</figcaption></figure>';
  return "";
}
function paintGraph() {
  const canvas=el("road-graph");
  if(!canvas)return;
  const ctx=canvas.getContext("2d"), x=t=>26+t*30, y=n=>92-n*6;
  ctx.fillStyle="#e8f4fc";ctx.fillRect(0,0,350,155);
  ctx.strokeStyle=ctx.fillStyle="#294359";ctx.font="12px system-ui";
  ctx.beginPath();ctx.moveTo(x(0),13);ctx.lineTo(x(0),142);ctx.moveTo(x(0),y(0));ctx.lineTo(x(10),y(0));ctx.stroke();
  for(let t=0;t<=10;t+=2)ctx.fillText(t,x(t)-3,y(0)+17);
  ctx.save();ctx.beginPath();ctx.rect(x(0),9,x(10)-x(0),135);ctx.clip();
  ctx.beginPath();
  for(let i=0;i<=200;i++){const t=i/20;ctx.lineTo(x(t),y(-(t-2)*(t-8)));}
  ctx.strokeStyle="#005b81";ctx.lineWidth=3;ctx.stroke();ctx.restore();
}
function formMarkup(q) {
  const data=q.choices||q.options;
  return '<p class="overline eyebrow">'+safe(q.standard)+' · DOK '+q.dok+'</p><p class="question">'+safe(q.prompt)+'</p>'+
    graphMarkup(q)+'<form id="answer-form"><fieldset class="answer-fields">'+
    (data?optionsMarkup(data,"choice"):'<label class="proof">Your number <input name="choice" type="number" step="any" required></label>')+
    (q.reasons?'<p><strong>'+safe(q.reason)+'</strong></p>'+optionsMarkup(q.reasons,"reason"):"")+
    (q.proof?'<label class="proof">'+safe(q.proof)+'<textarea name="work" minlength="5" maxlength="400" required></textarea></label>':'')+
    '<button type="submit">'+(rescue?'Send dispatch':'Take the shot')+'</button></fieldset></form>';
}
function mapMarkup(crew) {
  return '<div class="map-panel"><p class="legend"><span class="dot blue"></span> Available route <span class="dot green"></span> Checked station</p><div class="map" id="map">'+
    stationNames.map((name,i)=>{
      const current=crew.position===i, done=Object.hasOwn(crew.checked,i);
      const adjacent=crew.position===-1?i===0:!state.question&&(Math.abs(crew.position%3-i%3)+Math.abs(Math.floor(crew.position/3)-Math.floor(i/3))===1);
      const available=adjacent&&!crew.finished;
      return '<button type="button" class="station'+(current?' current':'')+(done?' done':'')+(available?' open':'')+'" style="--station-art:url(../holiday-preview/whiteout/art/'+stationArt[i]+'.webp)" data-station="'+i+'"'+
        (available?'':' disabled')+'><span class="station-label">'+safe(name)+'<small>'+(current?"Your location":done?"Checked":available?"Route open":"Unchecked")+'</small></span></button>';
    }).join("")+'</div></div>';
}
function renderGame() {
  const player=state.player,q=state.question,last=player.last,crew=state.crew;
  if(rescue) {
    const crewName=state.standings.find(row=>row.id===player.team)?.name;
    const feedback=last?'<p class="route-note" role="status">'+safe(last.feedback)+'</p>':'';
    el("play").innerHTML='<div class="mission-head"><div><p class="eyebrow">'+safe(crewName)+'</p><h2>Town map</h2></div><div class="metrics"><span>Stations <strong>'+
      Object.keys(crew.checked).length+' / 9</strong></span><span>Supply packs <strong>'+crew.packs+'</strong></span></div></div><div class="mission-grid">'+
      mapMarkup(crew)+'<div class="challenge" id="challenge" tabindex="-1">'+(crew.finished?'<h3>Supplies delivered!</h3><p>'+crew.packs+
      ' packs reached the shelter.</p>'+feedback:q?'<div class="station-banner" style="--station-art:url(../holiday-preview/whiteout/art/'+stationArt[q.index]+'.webp)" aria-hidden="true"></div>'+
      '<h3>'+safe(q.name)+' dispatch</h3>'+formMarkup(q):feedback+'<p>'+(crew.position<0?'Start at the Firehouse.':'Choose an adjacent route.')+'</p>')+'</div></div>';
    el("map").addEventListener("click",event=>{
      const node=event.target.closest("[data-station]");
      if(node&&!busy)perform("move",{index:Number(node.dataset.station)});
    });
  } else {
    el("play").innerHTML='<p class="overline">Snowcourt Shootout</p><h2>'+(hold?'Shot result':q?'Possession '+(q.index+1)+' of 10':'Final score')+'</h2><div class="game-grid"><div>'+
      (hold&&last?'<p class="game-status" role="status">'+safe(last.feedback)+'</p><button id="continue" type="button">'+(player.turn===10?'See final score':'Next possession')+'</button>':
      q?formMarkup(q):'<p class="question">You scored '+player.points+' points. See the class scoreboard for standings.</p>')+
      '</div><aside>'+outfit(player.avatar,player.jersey,player.number,player.gear)+
      '<div class="court-shot'+(hold&&last?.correct?' shoot':'')+'"><span class="ball" aria-hidden="true"></span></div></aside></div>';
    el("continue")?.addEventListener("click",()=>{hold=false;render();el("answer-form")?.querySelector("input")?.focus();});
  }
  paintGraph();
  const review=el('play').querySelector('.route-note[role="status"],.game-status[role="status"]');
  if(review&&(hold||!q)&&last?.correct===false&&missedQuestion?.result===last.feedback){
    const missed=missedQuestion;
    void practiceBank.then(bank=>{
      if(!review.isConnected||missed!==missedQuestion)return;
      window.GameCoach.show(review,{
        solution:missed.result, ...(bank?.algebraPractice(missed.standard,missed.prompt,missed.index)||
          {prompt:missed.prompt,rework:true}),
        blocked:()=>visitPending||Boolean(pendingSwap)||Boolean(state?.player?.frozen)
      });
    });
  }
  const form=el("answer-form");
  if(form) {
    const fields=()=>({index:q.index,revision:q.revision,...Object.fromEntries(new FormData(form))});
    form.addEventListener("input",()=>{
      clearTimeout(draftTimer);
      const draft=fields();
      draftTimer=setTimeout(()=>{if(!busy&&!visitPending&&form.isConnected)request("draft",draft).catch(()=>{});},650);
    });
    form.addEventListener("submit",event=>{
      event.preventDefault();
      if(busy||visitPending||pendingSwap||window.tomcatPlayGate?.blocked())return;
      clearTimeout(draftTimer);
      perform("submit",fields());
    });
  }
}
function render() {
  if(!state)return;
  const joined=Boolean(state.player);
  const frozen=joined&&(state.player.frozen||visitPending||pendingSwap);
  el("join").hidden=joined;
  el("play").hidden=!joined||frozen;
  el("standings").hidden=!joined;
  el("focus").hidden=!frozen;
  if(!joined){hold=false;missedQuestion=null;lastView="";joinView();return;}
  if(el("join-form")) {el("join").replaceChildren();lastScores="";}
  updateStandings();
  const signature=JSON.stringify([state.round,hold,frozen,state.question?.index,state.question?.revision,state.crew,state.player.last]);
  if(signature===lastView)return;
  lastView=signature;
  if(!frozen)renderGame();
}
async function perform(action,fields) {
  busy=true;
  try {
    const question=state?.question;
    const next=await request(action,fields);
    if(action==="join"&&next.player){
      window.tomcatStudent?.set(slot,sessionStorage,tokenKey,token);
      window.tomcatReview?.useName(next.player.name);
    }
    if(action==="submit"&&question&&next.player){
      const result=next.player.last;
      missedQuestion=result?.correct===false?{...question,result:result.feedback}:null;
      const selections=question.choices||question.options;
      const response=[selections?.[Number(fields.choice)]||String(fields.choice??""),question.reasons?.[Number(fields.reason)]]
        .filter(Boolean).join(" · ");
      if(result&&typeof result.correct==="boolean"){
        window.tomcatReview?.useName(next.player.name);
        window.tomcatReview?.note({activity:rescue?"Operation Whiteout":"Snowcourt Shootout",standard:question.standard,
          dok:question.dok,prompt:question.prompt,response,expected:result.feedback,correct:result.correct});
      }
    }
    if(action==="submit"&&!rescue)hold=true;
    state=next;
    status("");
    render();
    if(rescue&&action==="move")el("challenge")?.focus();
  } catch(error) {
    status(error.message);
  } finally {
    busy=false;
  }
}
async function poll() {
  if(busy||reading||leaving||document.hidden)return;
  reading=true;
  try {
    if(visitPending){await reportLeave();return;}
    if(pendingSwap){
      const queued=pendingSwap;
      try{
        state=await request("replace_question",queued,{keepalive:true});
      }catch(error){
        if(error.status!==409&&error.status!==401)throw error;
      }
      if(pendingSwap===queued){
        pendingSwap=null;
        try{sessionStorage.removeItem(swapKey);}catch{}
      }
      status("The question was replaced after you left the page.");
    }
    const next=await request("state");
    if(!busy&&!visitPending) {
      if(state?.player?.frozen&&next.player&&!next.player.frozen)status("");
      if(next.player&&!state?.player)window.tomcatReview?.useName(next.player.name);
      state=next;
      render();
    }
  } catch(error) {
    status(error.message);
  } finally {reading=false;}
}
async function reportLeave() {
  if(!state?.player||leaving)return;
  leaving=true;
  try{
    state=await request("leave",{departure}, {keepalive:true});
    visitPending=false;
  }catch(error){
    if(error.status===409||error.status===401){
      try {
        const next=await request("state");
        if(next.round!==state.round||!next.player){state=next;visitPending=false;}
      }catch{}
    }
  }finally{leaving=false;if(!visitPending&&!document.hidden)departure=null;render();}
}
document.addEventListener("tomcat-focus-departure",()=>{
  if(pendingSwap||!state?.question||!el("answer-form")||el("play").hidden)return;
  pendingSwap={round:state.round,index:state.question.index,departure:crypto.randomUUID()};
  try{sessionStorage.setItem(swapKey,JSON.stringify(pendingSwap));}catch{}
  clearTimeout(draftTimer);
  el("play").hidden=true;
  el("answer-form")?.remove();
  lastView="";
  void poll();
});
function departed(){
  if(window.tomcatFocus?.active())return;
  if(departure||!state?.player||state.player.frozen||(rescue?state.crew.finished:state.player.turn>=10))return;
  departure=crypto.randomUUID();
  visitPending=true;
  el("play").hidden=true;
  el("focus").hidden=false;
  reportLeave();
}
document.body.classList.add(mode);
if(!labels[block]) {
  status("Open this game from your class page in Clever.");
} else {
  el("class-name").textContent=labels[block];
  el("hub").href="./?block="+block;
  el("title").textContent=rescue?"Operation Whiteout":"Snowcourt Shootout";
  el("overline").textContent=rescue?"Christmas Eve · Team rescue":"Tomcat Winter League · 10 possessions";
  el("instructions").textContent=rescue?"Clear all nine stations, then reach the shelter. Each move uses one supply pack. Incorrect answers use an extra pack. The finished crew with the most packs wins.":"Pick a player and customize your uniform. Correct answers earn two or three points. Highest score wins.";
  document.addEventListener("visibilitychange",()=>{if(document.hidden)departed();else{if(!visitPending)departure=null;poll();}});
  window.addEventListener("pagehide",departed);
  setInterval(poll,2500);
  poll();
}

})();
