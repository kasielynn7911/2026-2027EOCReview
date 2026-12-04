(async () => {
  'use strict';
  await window.tomcatStudent?.ready;
  const endpoint = 'https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-race-api';
  const $ = id => document.getElementById(id);
  const roomPattern = /^[A-F0-9]{8}$/;
  const tokenPattern = /^[a-f0-9]{64}$/;
  const params = new URLSearchParams(location.search);
  let room = params.get('room')?.toUpperCase() || '';
  const requestedBlock = Number(params.get('block'));
  let block = [1,3,4].includes(requestedBlock) ? requestedBlock : 0;
  const faces = {adventurer:'🧑',astronaut:'🧑‍🚀',wizard:'🧙',ninja:'🥷',robot:'🤖',artist:'🧑‍🎨'};
  const shirts = {purple:'#633ca3',pink:'#f0509b',teal:'#13a9a4',green:'#4a9e50',gold:'#f4be3c',blue:'#3386c8'};
  let timedMode = Boolean(block);
  const raceGoal = () => timedMode ? 30 : block ? 25 : 50;

  function avatar(character, outfit, marker = false) {
    const node = document.createElement('span');
    node.className = 'avatar' + (marker ? ' marker' : '');
    node.setAttribute('aria-hidden','true');
    node.style.setProperty('--shirt',shirts[outfit] || shirts.purple);
    const face = document.createElement('span'), shirt = document.createElement('span');
    face.className = 'avatar-face';
    face.textContent = faces[character] || faces.adventurer;
    shirt.className = 'avatar-shirt outfit-' + (Object.hasOwn(shirts,outfit) ? outfit : 'purple');
    node.append(face,shirt);
    return node;
  }

  function preview() {
    $('character-preview').replaceChildren(avatar($('character').value,$('outfit').value));
  }
  $('character').addEventListener('change',preview);
  $('outfit').addEventListener('change',preview);
  preview();

  function configureRace() {
    const title = block ? 'Block ' + block + ' Algebra I Packet Race' : 'Tomcat Formula Race';
    document.title = title;
    $('race-title').textContent = title;
    $('finish-heading').textContent = 'Race to ' + raceGoal() + ' 🏁';
    $('instructions').textContent = block
      ? timedMode ? 'Choose your racer. You have 1:30 for each question. Correct answers move you toward the finish.' : 'Enter your first name and choose your racer. Correct answers and completed written responses move you toward the finish.'
      : 'Enter your first name and choose your racer. Each correct answer moves you one spot. First to 50 wins.';
    $('packet-charts').hidden = !block;
    $('timed-race').hidden = !timedMode;
    if (block && !$('chart-list').children.length) {
      for (const [name,standard,rules] of Object.values(window.DeliberatePacket.sections)) {
        const header = document.createElement('h3'), list = document.createElement('ul');
        header.textContent = name + ' · ' + standard;
        for (const rule of rules) {
          const li = document.createElement('li'); li.textContent = rule; list.append(li);
        }
        $('chart-list').append(header,list);
      }
    }
  }
  configureRace();
  let token = '', me = null, current = null, waitingForNext = false, busy = false, polling = false;
  let latestTrack = '', winnerId = '';
  let focusBlocked = false, raceRunning = false, pendingDeparture = 0, reportingDeparture = null, departureVersion = 0;
  let timing = null, localDeadline = 0, firedRound = -1, pausedCount = 0, away = false;
  let lockedTurn = -1, draftTimer, pendingDraft = null, pendingSwap = null;
  const practiceBank=import("./classroom/coach-algebra.mjs?v=1").catch(()=>null);
  const packetDeck = () => timedMode ? window.TimedPacket.questions : window.DeliberatePacket.questions;
  const pauseStorageKey = () => 'tct-race-pauses-' + room;
  const pendingStorageKey = () => pauseStorageKey() + '-pending';

  const swapKey=()=> 'tct-race-question-swap:'+room;
  const cardIndex=question=>question.cardIndex??question.number-1;
  document.addEventListener('tomcat-focus-departure',()=>{
    if(!current||waitingForNext||lockedTurn===current.turn||$('play').hidden||pendingSwap)return;
    pendingSwap={turn:current.turn,departure:crypto.randomUUID()};
    try{sessionStorage.setItem(swapKey(),JSON.stringify(pendingSwap));}catch{}
    clearTimeout(draftTimer);
    pendingDraft=null;
    $('play').hidden=true;
    $('question').textContent='';
    $('options').replaceChildren();
    current=null;
    void poll();
  });
  function restorePauses(){
    try {
      pausedCount = Number(sessionStorage.getItem(pauseStorageKey())) || 0;
      pendingDeparture = Number(sessionStorage.getItem(pendingStorageKey())) || 0;
      pendingSwap=JSON.parse(sessionStorage.getItem(swapKey())||'null');
    } catch {}
  }


  function openReplacement(data){
    if(!roomPattern.test(data.replacement||'')||data.replacement===room)return false;
    const url=new URL(location.href);
    url.searchParams.set('room',data.replacement);
    if([1,3,4].includes(data.block))url.searchParams.set('block',data.block);
    message('race-message','Ms. Young reset the race. Opening the new lobby…');
    $('play').hidden=true;
    location.replace(url);
    return true;
  }

  async function request(action, extra = {}) {
    const response = await fetch(endpoint, {method:'POST', cache:'no-store', signal:AbortSignal.timeout(9000),
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({action, room, playerToken:token, pauses:timedMode?pausedCount:undefined, ...extra})});
    const data = await response.json();
    if (response.status === 423 && data.gamesLocked) window.tomcatPlayGate?.locked(data.block);
    if (!response.ok && data.replacement)openReplacement(data);
    if (!response.ok) throw Object.assign(new Error(data.error || 'Connection failed.'), {status:response.status});
    return data;
  }

  function message(id, value) {
    const node = $(id);
    if (node.textContent !== value) node.textContent = value;
    node.hidden = !value;
  }

  function accountRace() {
    return window.tomcatStudent?.account()?.block===(block||5);
  }
  function raceSave() {
    if(!accountRace())return null;
    const saved=JSON.parse(window.tomcatStudent.get('race',sessionStorage,'')||'null');
    return saved?.room===room ? saved : null;
  }
  function saveRace(draft) {
    if(!accountRace())return;
    const saved=raceSave();
    window.tomcatStudent.set('race',sessionStorage,'',JSON.stringify({room,token,draft:draft??saved?.draft}));
  }
  function readToken() {
    try { const value = accountRace()?raceSave()?.token:sessionStorage.getItem('tct-race-' + room); return tokenPattern.test(value || '') ? value : ''; }
    catch { return ''; }
  }

  function newToken() {
    return Array.from(crypto.getRandomValues(new Uint8Array(32)), value => value.toString(16).padStart(2,'0')).join('');
  }

  function setRoom(code) {
    room = code;
    $('room').value = code;
    $('room-field').hidden = true;
    const url = new URL(location.href);
    url.searchParams.set('room', code);
    if(block)url.searchParams.set('block',block);
    history.replaceState(null, '', url);
  }

  function showTrack(ordered, id, winner) {
    const code = JSON.stringify([ordered, id, winner]);
    if (code === latestTrack) return;
    latestTrack = code;
    const counts = new Map();
    const labels = new Map();
    for (const player of ordered) {
      const n = (counts.get(player.first_name.toLowerCase()) || 0) + 1;
      counts.set(player.first_name.toLowerCase(), n);
      labels.set(player.id, player.first_name + (n > 1 ? ' (' + n + ')' : ''));
    }
    const rank = [...ordered].sort((a,b) => (b.id === winner) - (a.id === winner) || b.score - a.score
      || (timedMode ? a.response_ms-b.response_ms||a.id.localeCompare(b.id) : 0));
    if(timedMode)$('podium').replaceChildren(...['1st','2nd','3rd'].map((place,i)=>{
      const li=document.createElement('li'),label=document.createElement('strong'),name=document.createElement('span');
      label.textContent=place+' place';
      name.textContent=rank[i]?labels.get(rank[i].id)+' · '+rank[i].score:'—';
      li.append(label,name);return li;
    }));
    $('track').replaceChildren(...rank.map(player => {
      const lane = document.createElement('li');
      lane.className = 'lane' + (id === player.id ? ' me' : '');
      const label = document.createElement('strong');
      label.textContent = labels.get(player.id) + (id === player.id ? ' (you)' : '');
      const path = document.createElement('div');
      path.className = 'path';
      path.setAttribute('aria-hidden','true');
      const progress = document.createElement('span');
      progress.className = 'progress';
      progress.style.width = player.score / raceGoal() * 100 + '%';
      const marker = avatar(player.character,player.outfit,true);
      marker.style.left = player.id===winner?'100%':Math.max(4,Math.min(95,player.score / raceGoal() * 100)) + '%';
      path.append(progress, marker);
      const total = document.createElement('span');
      total.className = 'score';
      total.textContent = player.score + '/' + raceGoal();
      lane.append(label,path,total);
      return lane;
    }));
    const winningPlayer = ordered.find(player => player.id === winner);
    message('winner', winningPlayer ? labels.get(winner) + ' wins!' + (timedMode ? timing.prize ? ' Prize choice: '+timing.prize+'.' : ' Prize requires zero pauses.' : '') : '');
  }

  function showQuestion(question) {
    if (current?.turn === question.turn && current?.revision === question.revision) return;
    current = question;
    $('play').hidden = false;
    $('submit-packet').hidden = !block;
    $('submit-packet').disabled = false;
    $('options').classList.toggle('packet-mode',Boolean(block));
    if (block) {
      const index = cardIndex(question), card = packetDeck()[index];
      $('standard').textContent = 'Question ' + question.number + ' of ' + raceGoal();
      $('question').textContent = '';
      $('options').innerHTML = window.EOCPacket.render(card,index,{});
      try {
        const saved = accountRace()?raceSave()?.draft:JSON.parse(sessionStorage.getItem('tct-packet-work-' + room) || 'null');
        if(saved?.turn === question.turn && (saved.revision??null)===(question.revision??null))window.EOCPacket.restore($('options').querySelector('article'),card,saved.response);
      } catch {}
      $('options').hidden = false;
      $('reveal').hidden = true;
      $('submit-packet').textContent = timedMode ? 'Lock in answer' : card.options || card.grid || card.inputs ? 'Check answer' : 'Submit written work';
      return;
    }
    $('standard').textContent = question.standard + ' · Card ' + question.number + ' of 50';
    $('question').textContent = question.prompt;
    $('options').replaceChildren(...question.choices.map((text, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = (index + 1) + '. ' + text;
      button.addEventListener('click', () => submit(index));
      return button;
    }));
    $('options').hidden = true;
    $('reveal').hidden = false;
    $('question').focus({preventScroll:true});
  }

  function launchFireworks() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas=$('fireworks'),ctx=canvas.getContext('2d');
    if(!ctx)return;
    canvas.hidden=false;
    canvas.width=window.innerWidth;
    canvas.height=window.innerHeight;
    const palette=['#ffda59','#d76dff','#34dfcf','#ff698f','#529eff','#ff974f'];
    const particles=[];
    for(let burst=0;burst<7;burst++){
      const x=canvas.width*(.12+.76*Math.random()),y=canvas.height*(.14+.46*Math.random());
      for(let i=0;i<38;i++){
        const angle=Math.random()*Math.PI*2,speed=2+Math.random()*7;
        particles.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,color:palette[i%palette.length],delay:burst*7});
      }
    }
    let frame=0;
    function draw(){
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.globalAlpha=Math.min(1,(115-frame)/35);
      for(const p of particles){
        if(frame<p.delay)continue;
        p.x+=p.vx;p.y+=p.vy;p.vy+=.095;
        ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,4,4);
      }
      if(++frame<115)requestAnimationFrame(draw);
      else canvas.hidden=true;
    }
    requestAnimationFrame(draw);
  }

  function updateCountdown(){
    if(!timing)return;
    const seconds=timing.phase==='lobby'?90:timing.phase==='paused'?Math.max(0,Math.ceil(((timing.deadline??timing.now)-timing.now)/1000)):timing.phase==='answer'?Math.max(0,Math.ceil((localDeadline-Date.now())/1000)):0;
    $('countdown').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    $('countdown').classList.toggle('urgent',seconds<=10);
    if(timing.phase==='answer'&&!busy)$('submit-packet').disabled=focusBlocked||seconds===0;
  }

  function drawTimed(state){
    timing=state.timing;
    localDeadline=Date.now()+Math.max(0,(timing.deadline??timing.now)-timing.now);
    pausedCount=Math.max(pausedCount,me.pauses);
    winnerId=timing.winnerId;
    const phase=timing.phase,visibleRound=Math.min(timing.round+1,30);
    $('round-counter').textContent=phase==='finished'?'Finish line':phase==='lobby'?'Waiting to start':'Round '+visibleRound+' of 30';
    const winnerRound=timing.resultRound;
    if(Number.isInteger(winnerRound)&&winnerRound>=0&&winnerRound!==firedRound){
      firedRound=winnerRound;
      if(timing.firstCorrect){
        message('round-winner','Round '+(winnerRound+1)+' · First correct: '+timing.firstCorrect+'!');
        launchFireworks();
      }else message('round-winner','Round '+(winnerRound+1)+' · No correct answers.');
    }
    showTrack(state.players,me.id,winnerId);
    updateCountdown();
    message('race-message',phase==='lobby'?'Waiting for Ms. Young to start.':
      phase==='finished'?'Race complete. Check the final standings.':
      phase==='paused'?'Tomcat Focus is holding the race clock.':phase==='reveal'?'Time is up! Get ready for the next round.':
      'Pauses: '+pausedCount+(state.question?' · Lock in before time runs out.':' · Answer locked in.'));
    if(busy)return;
    if(!focusBlocked&&phase==='answer'&&state.question&&state.question.turn!==lockedTurn){
      $('play').hidden=false;
      showQuestion(state.question);
    }else $('play').hidden=true;
  }

  function flushDraft(keepalive=false){
    if(!pendingDraft||!token)return;
    const draft=pendingDraft;
    pendingDraft=null;
    clearTimeout(draftTimer);
    if(keepalive){
      fetch(endpoint,{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'draft',room,playerToken:token,pauses:pausedCount,...draft})}).catch(()=>{});
    }else request('draft',draft).catch(()=>{});
  }
  function savePause(){
    try {
      sessionStorage.setItem(pauseStorageKey(),String(pausedCount));
      if(pendingDeparture)sessionStorage.setItem(pendingStorageKey(),String(pendingDeparture));
      else sessionStorage.removeItem(pendingStorageKey());
    } catch {}
  }
  function reportDeparture(){
    if(!pendingDeparture||!token)return Promise.resolve();
    if(reportingDeparture)return reportingDeparture;
    const count=pendingDeparture;
    reportingDeparture=fetch(endpoint,{method:'POST',keepalive:true,signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'pause',room,playerToken:token,pauses:count})})
      .then(async response=>{
        const data=await response.json();
        if(!response.ok&&data.replacement)openReplacement(data);
        if(!response.ok||!Number.isInteger(data.pauses))throw Error('Tomcat Focus is reconnecting…');
        pausedCount=data.pauses;
        if(pendingDeparture===count)pendingDeparture=0;
        savePause();
      }).finally(()=>{reportingDeparture=null});
    return reportingDeparture;
  }
  function markAway(){
    if(window.tomcatFocus?.active())return;
    if(!raceRunning||!me||focusBlocked||away||pendingDeparture||me.score>=raceGoal()||(timedMode&&timing?.phase!=='answer'))return;
    away=true;
    departureVersion++;
    focusBlocked=true;
    pendingDeparture=Math.max(pausedCount,me.pauses)+1;
    pausedCount=pendingDeparture;
    $('race-focus-banner').hidden=false;
    $('play').hidden=true;
    flushDraft(true);
    savePause();
    reportDeparture().catch(()=>{});
  }
  function markBack(){
    if(document.hidden)return;
    away=false;
    poll();
  }
  document.addEventListener('visibilitychange',()=>document.hidden?markAway():markBack());
  window.addEventListener('blur',markAway);
  window.addEventListener('pagehide',()=>{markAway();flushDraft(true);});
  window.addEventListener('focus',markBack);
  setInterval(updateCountdown,150);

  async function poll() {
    if (!token || polling) return;
    polling = true;
    try {
      if(pendingDeparture)await reportDeparture();
      if(pendingSwap){
        const swap=pendingSwap;
        try{await request('replace_question',swap);}
        catch(error){if(error.status!==409&&error.status!==401)throw error;}
        if(pendingSwap===swap){
          pendingSwap=null;
          try{sessionStorage.removeItem(swapKey());}catch{}
        }
      }
      const version=departureVersion;
      const state = await request('state');
      if(version!==departureVersion)return;
      me = state.me;
      if(me?.first_name){window.tomcatReview?.setBlock(state.room.block);window.tomcatReview?.useName(me.first_name);}
      raceRunning=Boolean(state.room.started_at);
      pausedCount=Math.max(pausedCount,me.pauses);
      focusBlocked=Boolean(state.room.focus_paused_at||me.focus_frozen);
      $('race-focus-banner').hidden=!focusBlocked;
      if(block !== state.room.block||timedMode!==Boolean(state.room.timed)){block=state.room.block;timedMode=Boolean(state.room.timed);configureRace();}
      winnerId = state.room.winner_id;
      $('join').hidden = true;
      $('race').hidden = false;
      if(timedMode){drawTimed(state);return;}
      showTrack(state.players, me.id, winnerId);
      message('race-message', !state.room.started_at ? 'Waiting for Ms. Young to start the race.' :
        me.score === raceGoal() ? 'You finished all ' + raceGoal() + ' questions!' : 'Keep going. Missed questions come back.');
      if(focusBlocked){$('play').hidden=true;return;}
      if(waitingForNext){$('play').hidden=false;return;}
      if (busy) return;
      if (state.question&&!focusBlocked){$('play').hidden=false;showQuestion(state.question);}
      else $('play').hidden = true;
    } catch (error) {
      if (!me && error.status === 401) { token = ''; return; }
      message(me ? 'race-message' : 'join-error', error.message);
    } finally { polling = false; }
  }

  async function submit(choice) {
    if (busy || focusBlocked || pendingSwap || window.tomcatPlayGate?.blocked() || waitingForNext || !current) return;
    busy = true;
    message('game-error','');
    const controls = block ? [...$('options').querySelectorAll('input,textarea'),$('submit-packet')] : [...$('options').children];
    for (const el of controls) el.disabled = true;
    try {
      const result = await request('answer',block?{turn:current.turn,revision:current.revision,...choice}:{turn:current.turn,revision:current.revision,choice});
      const tracker=window.tomcatReview;
      {
        const card=block?packetDeck()[cardIndex(current)]:null;
        const number=cardIndex(current)+1;
        const reviewStandard=number<=6?'A1.A.REI.D.5':number<=12?'A1.A.CED.A.2':number<=18?'A1.F.IF.B.6':number<=25?'A1.F.IF.C.9':
          ['A1.A.APR.A.1','A1.A.REI.B.2.a','A1.S.ID.C.5','A1.F.IF.B.6','A1.F.LE.A.2'][number-26];
        const actual=block?(result.reviewChoice??(card.options?
          [choice.answer].flat().map(value=>card.options[Number(value)]).filter(Boolean).join(' · '):String(choice.answer??''))):current.choices[choice];
        tracker?.note({activity:timedMode?'Timed Packet Race':block?'Packet Race':'TCT Formula Race',
          standard:block?reviewStandard:tracker.standard(current.standard),prompt:card?.prompt||current.prompt,
          response:actual,expected:result.answer||'',correct:timedMode?(result.reviewScore??null):result.review?null:result.correct});
        if(!timedMode&&!result.review&&result.correct===false){
          const submitted=current;
          const prompt=card?.prompt||submitted.prompt;
          const standard=block?reviewStandard:submitted.standard;
          const solution=[result.rule,result.answer?'Correct answer: '+result.answer+'.':''].filter(Boolean).join(' ');
          void practiceBank.then(bank=>{
            if(current!==submitted||!waitingForNext)return;
            const practice=bank?.algebraPractice(standard,prompt,cardIndex(submitted))||{prompt,rework:true};
            window.GameCoach.show($('feedback'),{
              solution, ...practice, blocked:()=>focusBlocked||Boolean(pendingSwap)
            });
          });
        }
      }
      if(timedMode){
        lockedTurn=current.turn;
        $('play').hidden=true;
        message('race-message','Answer locked in. Pauses: '+pausedCount);
        return;
      }
      waitingForNext = true;
      $('submit-packet').hidden = true;
      if(block){
        try { sessionStorage.removeItem('tct-packet-work-' + room); } catch {}
        message('feedback',result.review?'Written work sent to Ms. Young. +1 step.':result.correct?'Correct! +1 step.':'That question will come back for another try.');
      }else{
        message('feedback',(result.correct ? 'Correct! +1 point. ' : 'Answer: ' + result.answer + '. ') + result.rule);
      }
      $('next').textContent = result.score === raceGoal() ? 'Finish' : 'Next card';
      $('next').hidden = false;
      $('next').focus();
    } catch (error) {
      message('game-error',error.message);
      if (error.status === 409) current = null;
      for (const el of controls) el.disabled = false;
    } finally { busy = false; poll(); }
  }

  if(accountRace()){$('name').value=window.tomcatStudent.account().firstName;$('name').readOnly=true;}
  $('join-form').addEventListener('submit',async event => {
    event.preventDefault();
    const code = $('room').value.trim().toUpperCase();
    if (!roomPattern.test(code)) { message('join-error','Enter the eight-character race code.'); return; }
    setRoom(code);
    token = readToken() || newToken();
    restorePauses();
    $('join-button').disabled = true;
    message('join-error','');
    try {
      await request('join',{name:$('name').value,character:$('character').value,outfit:$('outfit').value});
      window.tomcatReview?.useName($('name').value);
      try { if(accountRace())saveRace();else sessionStorage.setItem('tct-race-' + room,token); } catch {}
      await poll();
    } catch (error) {
      token = '';
      $('room-field').hidden = false;
      message('join-error',error.message);
    } finally { $('join-button').disabled = false; }
  });
  function packetAnswer(){
    const card = packetDeck()[cardIndex(current)];
    return window.EOCPacket.read($('options').querySelector('article'),card);
  }
  $('options').addEventListener('input',() => {
    if(!block || !current || focusBlocked || waitingForNext) return;
    const turn=current.turn,revision=current.revision,response=packetAnswer();
    try { if(accountRace())saveRace({turn,revision,response});else sessionStorage.setItem('tct-packet-work-' + room,JSON.stringify({turn,revision,response})); } catch {}
    if(timedMode){
      clearTimeout(draftTimer);
      pendingDraft={turn,revision,...response};
      draftTimer=setTimeout(flushDraft,450);
    }
  });
  $('submit-packet').addEventListener('click',() => {
    if(!current || busy || waitingForNext)return;
    const response = packetAnswer();
    if(!window.EOCPacket.complete(response)){message('game-error','Enter your answer first.');return;}
    if(timedMode && window.TimedPacket.workRequired.includes(cardIndex(current)) && !response.work){
      message('game-error','Enter your reasoning or graphing work before locking in.');return;
    }
    submit(response);
  });
  $('reveal').addEventListener('click',() => { $('reveal').hidden=true; $('options').hidden=false; $('options').children[0]?.focus(); });
  $('next').addEventListener('click',() => {
    waitingForNext = false;
    $('next').hidden = true;
    $('options').hidden = true;
    window.GameCoach.clear($('feedback'));
    message('feedback','');
    current = null;
    poll();
  });
  document.addEventListener('keydown',event => {
    if (block || $('options').hidden || busy || waitingForNext || !/^[1-4]$/.test(event.key)) return;
    event.preventDefault();
    $('options').children[Number(event.key)-1]?.click();
  });
  (async () => {
    if (!roomPattern.test(room)) {
      try { room = (await request('current_room',{block})).code || ''; } catch {}
    }
    if (roomPattern.test(room)) {
      try {
        const next=await request('resolve_room');
        window.tomcatPlayGate?.setBlock(next.block);
        window.tomcatReview?.setBlock(next.block);
        if(next.code!==room&&openReplacement({replacement:next.code,block:next.block}))return;
      } catch {}
      setRoom(room);
      token = readToken();
      restorePauses();
      if (token) await poll();
    }
  })();
  setInterval(poll,2000);
})();
