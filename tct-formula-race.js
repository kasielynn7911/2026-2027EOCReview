(() => {
  'use strict';
  const endpoint = 'https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-race-api';
  const $ = id => document.getElementById(id);
  const roomPattern = /^[A-F0-9]{8}$/;
  const tokenPattern = /^[a-f0-9]{64}$/;
  let room = new URLSearchParams(location.search).get('room')?.toUpperCase() || '';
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
      progress.style.width = player.score * 2 + '%';
      const marker = document.createElement('span');
      marker.className = 'marker';
      marker.style.left = Math.max(3,Math.min(96,player.score * 2)) + '%';
      marker.textContent = winner === player.id ? '★' : '›';
      path.append(progress, marker);
      const total = document.createElement('span');
      total.className = 'score';
      total.textContent = player.score + '/50';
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
      winnerId = state.room.winner_id;
      $('join').hidden = true;
      $('race').hidden = false;
      showTrack(state.players, me.id, winnerId);
      message('race-message', !state.room.started_at ? 'Waiting for Ms. Young to start the race.' :
        me.score === 50 ? 'You finished all 50 cards!' : 'Correct answers move you forward. Missed cards come back.');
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
    for (const button of $('options').children) button.disabled = true;
    try {
      const result = await request('answer',{turn:current.turn,choice});
      waitingForNext = true;
      message('feedback',(result.correct ? 'Correct! +1 point. ' : 'Answer: ' + result.answer + '. ') + result.rule);
      $('next').textContent = result.score === 50 ? 'Finish' : 'Next card';
      $('next').hidden = false;
      $('next').focus();
    } catch (error) {
      message('game-error',error.message);
      if (error.status === 409) current = null;
      for (const button of $('options').children) button.disabled = false;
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
      await request('join',{name:$('name').value});
      try { sessionStorage.setItem('tct-race-' + room,token); } catch {}
      await poll();
    } catch (error) {
      token = '';
      $('room-field').hidden = false;
      message('join-error',error.message);
    } finally { $('join-button').disabled = false; }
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
    if ($('options').hidden || busy || waitingForNext || !/^[1-4]$/.test(event.key)) return;
    event.preventDefault();
    $('options').children[Number(event.key)-1]?.click();
  });
  (async () => {
    if (!roomPattern.test(room)) {
      try { room = (await request('current_room')).code || ''; } catch {}
    }
    if (roomPattern.test(room)) {
      setRoom(room);
      token = readToken();
      if (token) await poll();
    }
  })();
  setInterval(poll,2000);
})();
