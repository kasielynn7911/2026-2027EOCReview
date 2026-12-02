(() => {
  'use strict';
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
  const raceGoal = () => block ? 25 : 50;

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
      ? 'Enter your first name and choose your racer. Correct answers and completed written responses move you toward the finish.'
      : 'Enter your first name and choose your racer. Each correct answer moves you one spot. First to 50 wins.';
    $('packet-charts').hidden = !block;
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

  async function request(action, extra = {}) {
    const response = await fetch(endpoint, {method:'POST', cache:'no-store', signal:AbortSignal.timeout(9000),
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({action, room, playerToken:token, ...extra})});
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error || 'Connection failed.'), {status:response.status});
    return data;
  }

  function message(id, value) {
    const node = $(id);
    if (node.textContent !== value) node.textContent = value;
    node.hidden = !value;
  }

  function readToken() {
    try { const value = sessionStorage.getItem('tct-race-' + room); return tokenPattern.test(value || '') ? value : ''; }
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
    const rank = [...ordered].sort((a,b) => (b.id === winner) - (a.id === winner) || b.score - a.score);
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
      marker.style.left = Math.max(4,Math.min(95,player.score / raceGoal() * 100)) + '%';
      path.append(progress, marker);
      const total = document.createElement('span');
      total.className = 'score';
      total.textContent = player.score + '/' + raceGoal();
      lane.append(label,path,total);
      return lane;
    }));
    const winningPlayer = ordered.find(player => player.id === winner);
    message('winner', winningPlayer ? labels.get(winner) + ' reached the finish line first!' : '');
  }

  function showQuestion(question) {
    if (current?.turn === question.turn) return;
    current = question;
    $('play').hidden = false;
    $('submit-packet').hidden = !block;
    $('submit-packet').disabled = false;
    $('options').classList.toggle('packet-mode',Boolean(block));
    if (block) {
      const index = question.number - 1, card = window.DeliberatePacket.questions[index];
      $('standard').textContent = 'Question ' + question.number + ' of 25';
      $('question').textContent = '';
      $('options').innerHTML = window.EOCPacket.render(card,index,{});
      try {
        const saved = JSON.parse(sessionStorage.getItem('tct-packet-work-' + room) || 'null');
        if(saved?.turn === question.turn)window.EOCPacket.restore($('options').querySelector('article'),card,saved.response);
      } catch {}
      $('options').hidden = false;
      $('reveal').hidden = true;
      $('submit-packet').textContent = card.options || card.grid || card.inputs ? 'Check answer' : 'Submit written work';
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

  async function poll() {
    if (!token || polling) return;
    polling = true;
    try {
      const state = await request('state');
      me = state.me;
      if(block !== state.room.block){block = state.room.block;configureRace();}
      winnerId = state.room.winner_id;
      $('join').hidden = true;
      $('race').hidden = false;
      showTrack(state.players, me.id, winnerId);
      message('race-message', !state.room.started_at ? 'Waiting for Ms. Young to start the race.' :
        me.score === raceGoal() ? 'You finished all ' + raceGoal() + ' questions!' : 'Keep going. Missed questions come back.');
      if (waitingForNext || busy) return;
      if (state.question) showQuestion(state.question);
      else $('play').hidden = true;
    } catch (error) {
      if (!me && error.status === 401) { token = ''; return; }
      message(me ? 'race-message' : 'join-error', error.message);
    } finally { polling = false; }
  }

  async function submit(choice) {
    if (busy || waitingForNext || !current) return;
    busy = true;
    message('game-error','');
    const controls = block ? [...$('options').querySelectorAll('input,textarea'),$('submit-packet')] : [...$('options').children];
    for (const el of controls) el.disabled = true;
    try {
      const result = await request('answer',block?{turn:current.turn,...choice}:{turn:current.turn,choice});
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

  $('join-form').addEventListener('submit',async event => {
    event.preventDefault();
    const code = $('room').value.trim().toUpperCase();
    if (!roomPattern.test(code)) { message('join-error','Enter the eight-character race code.'); return; }
    setRoom(code);
    token = readToken() || newToken();
    $('join-button').disabled = true;
    message('join-error','');
    try {
      await request('join',{name:$('name').value,character:$('character').value,outfit:$('outfit').value});
      try { sessionStorage.setItem('tct-race-' + room,token); } catch {}
      await poll();
    } catch (error) {
      token = '';
      $('room-field').hidden = false;
      message('join-error',error.message);
    } finally { $('join-button').disabled = false; }
  });
  function packetAnswer(){
    const card = window.DeliberatePacket.questions[current.number-1];
    return window.EOCPacket.read($('options').querySelector('article'),card);
  }
  $('options').addEventListener('input',() => {
    if(!block || !current || waitingForNext) return;
    try { sessionStorage.setItem('tct-packet-work-' + room,JSON.stringify({turn:current.turn,response:packetAnswer()})); } catch {}
  });
  $('submit-packet').addEventListener('click',() => {
    if(!current || busy || waitingForNext)return;
    const response = packetAnswer();
    if(!window.EOCPacket.complete(response)){message('game-error','Enter your answer or work first.');return;}
    submit(response);
  });
  $('reveal').addEventListener('click',() => { $('reveal').hidden=true; $('options').hidden=false; $('options').children[0]?.focus(); });
  $('next').addEventListener('click',() => {
    waitingForNext = false;
    $('next').hidden = true;
    $('options').hidden = true;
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
      setRoom(room);
      token = readToken();
      if (token) await poll();
    }
  })();
  setInterval(poll,2000);
})();
