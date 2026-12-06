"use strict";
window.initWinterLeague = ({headers,signedIn}) => {
  const groups=window.ClassTargets;
  const api="https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-winter-api";
  const panel=document.createElement("details");
  panel.id="winter-league";
  panel.className="panel";
  panel.innerHTML='<summary>Tomcat Winter League · Game controls</summary><h2>Games and weekly assignments</h2>'+
    '<div class="row"><label>Class <select id="winter-class"><option value="1">Block 1</option><option value="3">Block 3</option><option value="4">Block 4</option><option value="5">TCT</option><option value="all">All classes</option></select></label>'+
    '<label>Game <select id="winter-mode"><option value="court">Snowcourt Shootout</option><option value="rescue">Operation Whiteout</option></select></label>'+
    '<a id="winter-link">Open class hub</a></div>'+
    '<p id="winter-status" class="muted" role="status"></p>'+
    '<div class="row"><button type="button" id="winter-pause" class="secondary" disabled>Pause game</button>'+
    '<button type="button" id="winter-release" class="secondary" disabled>Unfreeze players</button>'+
    '<button type="button" id="winter-reset" class="secondary" disabled>Reset game</button>'+
    '<label>Round <select id="winter-round"><option value="">Current round</option></select></label></div>'+
    '<div id="winter-records"></div><details><summary>Post a weekly assignment</summary>'+
    '<form id="winter-assignment" class="row"><label>Section <select name="section"><option value="weekly">Weekly assignments</option><option value="makeup">Make-up work</option></select></label>'+
    '<label>Date <input type="date" name="date" required></label>'+
    '<label>Title <input name="title" maxlength="100" required></label>'+
    '<label>Assignment link <input type="url" name="url" required></label><button type="submit">Post to this class</button></form></details>';
  const app=document.querySelector("#app");
  app.prepend(panel);
  const get=id=>panel.querySelector("#winter-"+id);
  const block=get("class"), mode=get("mode"), round=get("round"), classLink=get("link");
  const route=new URLSearchParams(location.search);
  const selectedBlock=route.get("winterBlock");
  const selectedGame=route.get("winterGame");
  if (["1","3","4","5"].includes(selectedBlock)) block.value=selectedBlock;
  if (["court","rescue"].includes(selectedGame)) mode.value=selectedGame;
  let fetching=false, writing=false, revision=0, current=null, previous="", student="";
  const html=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const say=message=>{if(get("status").textContent!==message)get("status").textContent=message;};
  async function request(action,fields={}) {
    const res=await fetch(api,{method:"POST",headers:headers(),cache:"no-store",signal:AbortSignal.timeout(8500),
      body:JSON.stringify({action,block:Number(block.value),mode:mode.value,...fields})});
    const result=await res.json();
    if(!res.ok)throw Error(result.error||"Game dashboard unavailable.");
    return result;
  }
  function draw(data) {
    current=data;
    const active=round.value==="";
    get("pause").disabled=!active||writing;
    get("reset").disabled=!active||writing;
    get("release").disabled=!active||writing||data.paused||!data.players.some(player=>player.frozen);
    get("pause").textContent=data.paused?"Unfreeze game":"Pause game";
    const currentRound=round.value;
    const choices='<option value="">Current round · '+data.round+'</option>'+
      data.archive.slice().reverse().map(row=>'<option value="'+row.round+'">Saved round '+row.round+'</option>').join("");
    if(round.dataset.options!==choices) {
      round.innerHTML=choices;
      round.dataset.options=choices;
      round.value=currentRound;
    }
    const selected=active?data:data.archive.find(entry=>String(entry.round)===round.value);
    if(!selected)return;
    const signature=JSON.stringify([selected,student,mode.value]);
    if(signature===previous)return;
    previous=signature;
    const teams=["Black Ice","Rim Reapers","Frost Vipers","Whiteout Wolves"];
    const players=selected.players.slice().sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));
    const coach=mode.value==="rescue"?'<p>'+selected.crews.map((crew,index)=>teams[index]+' · '+crew.packs+' packs'+
      (crew.finished?' · Delivered':'')).join(' | ')+'</p>':'';
    const body=players.map(p=>'<tr><td>'+html(p.name)+'</td><td>'+
      (mode.value==="rescue"?teams[p.team]:p.points+' points')+'</td><td>'+p.notes.length+'</td><td>'+p.leaves+'</td><td>'+
      (active?(p.frozen?"Frozen":p.turn>=10?"Finished":"Active"):"Saved")+'</td><td><button type="button" data-answer="'+p.id+'">View answers</button> '+
      (active?'<button type="button" class="secondary" data-freeze="'+p.id+'" data-paused="'+!p.frozen+'">'+(p.frozen?"Unfreeze player":"Freeze player")+'</button>':'')+'</td></tr>').join("");
    const player=players.find(p=>p.id===student);
    const response=player?'<h3>'+html(player.name)+' · Answers</h3><ol>'+player.notes.map(item=>'<li><strong>'+html(item.prompt)+'</strong><br>'+
      html(item.choice)+' '+(item.work?'<br>Work: '+html(item.work):'')+'<br>'+(item.correct?"Correct":"Miss")+'</li>').join("")+
      (player.draft?'<li><strong>Live draft</strong><br>'+html(player.draft.prompt)+'<br>'+html(player.draft.choice)+
        (player.draft.work?'<br>Work: '+html(player.draft.work):'')+'</li>':'')+'</ol>':'';
    get("records").innerHTML=coach+(body?'<div class="table-wrap"><table><thead><tr><th scope="col">First name</th><th scope="col">Score / crew</th><th scope="col">Answers</th><th scope="col">Departures</th><th scope="col">Status</th><th scope="col">Controls</th></tr></thead><tbody>'+body+'</tbody></table></div>':'<p>No players in this round.</p>')+response;
  }
  async function refresh() {
    if(!panel.open||!signedIn()||fetching||writing)return;
    fetching=true;
    const capture=revision;
    try {
      if(block.value==='all'){
        const states=await Promise.all(groups.targets(block).map(async option=>({label:option.text,
          data:await request('teacher_view',{block:Number(option.value)})})));
        if(capture===revision&&!writing){
          current={paused:states.every(entry=>entry.data.paused)};
          get('pause').disabled=get('reset').disabled=false;
          get('pause').textContent=current.paused?'Unfreeze games':'Pause games';
          get('release').disabled=!states.some(entry=>!entry.data.paused&&entry.data.players.some(player=>player.frozen));
          get('records').replaceChildren(...states.map(({label,data})=>Object.assign(document.createElement('p'),{
            textContent:label+' · Round '+data.round+' · '+data.players.length+' players'+(data.paused?' · Paused':'')
          })));
        }
        return;
      }
      const data=await request("teacher_view");
      if(capture===revision&&!writing) {
        draw(data);
        if(get("status").dataset.error==="yes"){say("");get("status").dataset.error="";}
      }
    } catch(error) {
      if(capture===revision){say(error.message);get("status").dataset.error="yes";}
    } finally {fetching=false;}
  }
  async function change(action,fields,message) {
    if(writing)return;
    revision++;
    writing=true;
    const capture=revision;
    get("pause").disabled=get("release").disabled=get("reset").disabled=true;
    try {
      if(block.value==='all'){
        const outcome=await groups.apply(block,value=>request(action,{...fields,block:Number(value)}));
        if(capture===revision)say(groups.summary(outcome,action==='teacher_schedule'?'Posted to':'Updated'));
        return !outcome.failed.length;
      }
      const data=await request(action,fields);
      if(capture===revision) {
        current=data;
        say(message);
      }
    } catch(error){say(error.message);return false;}
    finally {writing=false;if(capture!==revision||block.value==='all')refresh();else if(current)draw(current);}
    return true;
  }
  function select() {
    previous="";
    student="";
    round.value="";
    round.dataset.options="";
    current=null;
    revision++;
    get("records").replaceChildren();
    get("pause").disabled=get("release").disabled=get("reset").disabled=true;
    round.disabled=classLink.hidden=block.value==='all';
    if(!classLink.hidden)classLink.href="classroom/?block="+block.value;
    get('assignment').querySelector('[type=submit]').textContent=block.value==='all'?'Post to all classes':'Post to this class';
    say("");
    refresh();
  }
  block.addEventListener("change",select);
  mode.addEventListener("change",select);
  round.addEventListener("change",()=>{student="";if(current)draw(current);});
  panel.addEventListener("toggle",refresh);
  get("pause").addEventListener("click",()=>{if(current)change("teacher_pause",{paused:!current.paused},!current.paused?"Game paused.":"Game released.");});
  get("release").addEventListener("click",()=>change("teacher_release_players",{},"Paused players were released."));
  get("reset").addEventListener("click",()=>{
    if(current&&confirm("Start a new round? All current answers and scores will be saved.")){
      student="";
      change("teacher_reset",{},"A new round is ready. The previous round is saved.");
    }
  });
  get("records").addEventListener("click",event=>{
    const inspect=event.target.closest("[data-answer]");
    const control=event.target.closest("[data-freeze]");
    if(inspect&&current){student=inspect.dataset.answer;draw(current);}
    if(control&&current)change("teacher_pause",{id:control.dataset.freeze,paused:control.dataset.paused==="true"},
      control.dataset.paused==="true"?"Player frozen.":"Player released.");
  });
  get("assignment").addEventListener("submit",async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const targetBlock=block.value;
    if(await change("teacher_schedule",Object.fromEntries(new FormData(form)),"Assignment posted to the selected class hub.")){
      form.reset();
      form.dispatchEvent(new CustomEvent("winter-activity-posted",{bubbles:true,detail:{block:targetBlock}}));
    }
  });
  select();
  setInterval(refresh,3000);
};
