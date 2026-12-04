const api='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-game-room-api';
const create=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
const codePattern=/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{7}$/;
const firstName=/^\p{L}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*$/u;

export function mountRoom({setup,game,block,startingState,onState,onLeave,onAccess=()=>{},resumeSaved=true}){
  const key='game-room:'+block+':'+game;
  const panel=create('details');panel.className='panel multiplayer-room';
  const summary=create('summary','Play together · Up to 4 devices');
  const form=create('form'), title=create('p','Create a room, or enter the room code a classmate shares.');
  const nameLabel=create('label','First name '), name=create('input');
  name.name='name';name.required=true;name.maxLength=40;name.autocomplete='off';
  nameLabel.append(name);
  const codeLabel=create('label','Room code '), code=create('input');
  code.name='code';code.autocapitalize='characters';code.maxLength=7;code.autocomplete='off';codeLabel.append(code);
  const host=create('button','Create room');host.type='submit';host.value='create';
  const join=create('button','Join room');join.type='submit';join.value='join';
  form.append(title,nameLabel,codeLabel,host,join);
  const lobby=create('div');lobby.className='room-lobby';lobby.hidden=true;
  const roomCode=create('strong'), roster=create('ol'), turn=create('p'), message=create('p');
  message.setAttribute('role','status');
  const controls=create('div');controls.className='room-actions';
  const start=create('button','Start game'), copy=create('button','Copy room code'), share=create('button','Copy invite link');
  const leave=create('button','Leave room');
  for(const button of [start,copy,share,leave])button.type='button';
  controls.append(start,copy,share,leave);
  lobby.append(roomCode,roster,turn,controls);
  panel.append(summary,form,lobby,message);
  setup.after(panel);
  let room=null, credential='', sending=false, reading=false, lastVersion=-1, practiceName='';
  const invited=new URLSearchParams(location.search).get('room')||'';
  if(resumeSaved&&codePattern.test(invited)){panel.open=true;code.value=invited;}
  try{const saved=resumeSaved?JSON.parse(sessionStorage.getItem(key)||'null'):null;if(saved?.code&&saved.token){credential=saved.token;code.value=saved.code;panel.open=true;}}catch{}
  function allowed(){return !document.hidden&&!window.tomcatPlayGate?.blocked();}
  function current(){return room?.status==='playing'?room:null;}
  function canAct(){return !!current()&&!sending&&allowed()&&(room.turn===null||room.turn===room.seat);}
  async function request(action,fields={}){
    const r=await fetch(api,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(6500),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({action,block:Number(block),game,token:credential,code:room?.code||code.value.toUpperCase(),...fields})});
    const data=await r.json();
    if(!r.ok){
      if(r.status===423)window.tomcatPlayGate?.locked(Number(block));
      throw Object.assign(Error(data.error||'Room could not sync.'),{status:r.status});
    }
    return data;
  }
  function clear(){
    const started=room?.status==='playing';
    room=null;credential='';lastVersion=-1;practiceName='';
    try{sessionStorage.removeItem(key);}catch{}
    form.hidden=false;lobby.hidden=true;
    if(started)onLeave();
    syncControls();
  }
  function syncControls(){
    host.disabled=sending;join.disabled=sending;
    start.hidden=!room||room.seat!==0||room.status!=='lobby';
    start.disabled=sending||(room?.players.length||0)<2;
    leave.disabled=sending;
    leave.textContent=room?.seat===0?'Close room':'Leave room';
    onAccess(canAct());
  }
  function receive(data){
    if(data.status==='closed'){clear();message.textContent='The room host ended the game.';return;}
    if(room&&data.version<lastVersion)return;
    const changed=!room||data.version!==lastVersion;
    room=data;lastVersion=data.version;
    form.hidden=true;lobby.hidden=false;
    roomCode.textContent='Room code '+data.code+' · '+data.players.length+'/4 joined';
    const scores=data.state?.scores;
    const progress=data.state?.progress;
    const teamGame=['mission:flag','mission:rally','mission:battleship','mission:vault'].includes(game);
    roster.replaceChildren(...data.players.map((player,index)=>create('li',player.name+
      (index===data.seat?' (you)':'')+(scores?' · '+scores[index].certified.length+' certified · '+scores[index].tests+' test runs':'')+
      (progress?' · '+progress[index]+' levels cleared':'')+
      (data.status==='playing'&&game==='chess'?' · '+(index%2===0?'White':'Black'):
        data.status==='playing'&&teamGame?' · '+(index%2===0?'Side 1':'Side 2'):'')
    )));
    turn.textContent=data.status==='lobby'?(data.seat===0?'Start when your group is ready.':'Waiting for the host to start.'):
      game==='obby'?'Build and race on your own device.':
      data.turn===null?'Build on your own screen and compare certified rides.':
      data.turn===data.seat?'Your turn · Choose your answer on this device.':
        data.players[data.turn].name+' is taking a turn. Your answer controls will open when it is your turn.';
    if(practiceName!==data.players[data.seat].name){
      practiceName=data.players[data.seat].name;
      window.tomcatReview?.useName(practiceName);
    }
    try{sessionStorage.setItem(key,JSON.stringify({code:data.code,token:credential}));}catch{}
    if(data.status==='playing'&&changed)onState(data);
    syncControls();
  }
  async function write(action,fields={}){
    if(sending||!allowed())return false;
    sending=true;syncControls();
    try{
      const data=await request(action,fields);
      message.textContent='';
      receive(data);
      return true;
    }catch(error){
      message.textContent=error.message;
      if(action==='update') {
        try{lastVersion=-1;receive(await request('state'));}
        catch{message.textContent='Waiting to reconnect to the room.';}
      }
      return false;
    }finally{sending=false;syncControls();}
  }
  async function poll(){
    if(reading||sending||!credential||!allowed())return;
    const previous=credential;
    reading=true;
    try{
      const data=await request('state');
      if(!sending&&credential===previous){message.textContent='';receive(data);}
    }catch(error){
      if(credential!==previous)return;
      if(error.status===404||error.status===403)clear();
      message.textContent=error.message;
    }finally{reading=false;}
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const action=event.submitter?.value||'join';
    const student=name.value.trim().normalize('NFC');
    if(!firstName.test(student)){message.textContent='Enter your first name only.';return;}
    if(action==='join'&&!codePattern.test(code.value.trim().toUpperCase())){message.textContent='Enter the seven-character room code.';return;}
    credential=crypto.randomUUID();lastVersion=-1;
    void write(action,{name:student,code:code.value.trim().toUpperCase()}).then(ok=>{if(!ok&&!room)credential='';});
  });
  start.addEventListener('click',()=>{if(room?.status==='lobby')void write('start',{state:startingState?.()});});
  async function copyText(value){
    try{await navigator.clipboard.writeText(value);message.textContent='Copied.';}
    catch{message.textContent=value;}
  }
  copy.addEventListener('click',()=>void copyText(room.code));
  share.addEventListener('click',()=>{
    const link=new URL(location.href);link.searchParams.set('room',room.code);void copyText(link.href);
  });
  leave.addEventListener('click',async()=>{
    if(room?.seat===0){await write('close');}
    else{clear();message.textContent='You left the room.';}
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){void poll();syncControls();}});
  setInterval(poll,1200);
  void poll();
  return {current,canAct,joined:()=>Boolean(room),detach(){
    if(sending)return false;
    clear();panel.open=false;return true;
  },submit:(state,next=false)=>canAct()&&write('update',{state,next,version:room.version}),
    raceCheckpoint:checkpoint=>canAct()&&write('obby_checkpoint',{checkpoint}),
    test:(contract,built)=>canAct()&&write('coaster_test',{contract,built})};
}
