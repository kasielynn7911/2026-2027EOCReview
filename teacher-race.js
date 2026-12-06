'use strict';
window.initTomcatRace = ({headers, signedIn}) => {
  const endpoint = 'https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-race-api';
  const $ = id => document.getElementById(id);
  const panel = $('tct-race');
  const roomSelect = $('race-room-select');
  const classSelect = $('race-block-select');
  const groups=window.ClassTargets;
  classSelect.add(new Option('All classes','all'));
  const all=()=>classSelect.value==='all';
  const currentBlock=()=>Number(all()?roomSelect.selectedOptions[0]?.dataset.block:classSelect.value);

  const table = $('race-score-rows');
  let room = '', player = '', racePaused=false, isLoading = false, raceVersion = 0, lastScores = '', lastAnswers = '';

  async function request(action, extra = {}) {
    const response = await fetch(endpoint,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(9000),
      headers:headers(),body:JSON.stringify({action,room,...extra})});
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Could not load the race.');
    return data;
  }

  function showStatus(text) {
    if ($('race-status').textContent !== text) $('race-status').textContent = text;
  }

  function raceLink() {
    const link = new URL('tct-formula-game.html',location.href);
    if (room) link.searchParams.set('room',room);
    if (currentBlock()) link.searchParams.set('block',currentBlock());
    $('race-student-link').href = link;
  }

  function selectRoom(code) {
    room = code;
    player = '';
    raceVersion++;
    lastScores = lastAnswers = '';
    $('race-player-answers').hidden = true;
    $('race-answer-rows').replaceChildren();
    $('race-start').disabled = true;
    $('race-focus').disabled = true;
    $('race-reset').disabled = true;
    raceLink();
    refresh();
  }

  function cell(text) {
    const node = document.createElement('td');
    node.textContent = text;
    return node;
  }

  function render(roomData, players, attempts, timing) {
    const counts = new Map(), names = new Map();
    for (const entry of players) {
      const name = entry.first_name.toLowerCase(), n = (counts.get(name) || 0) + 1;
      counts.set(name,n);
      names.set(entry.id,entry.first_name + (n > 1 ? ' (' + n + ')' : ''));
    }
    const archived=Boolean(roomData.replaced_by);
    $('race-start').disabled = Boolean(roomData.started_at)||archived;
    $('race-reset').disabled = archived;
    racePaused=Boolean(roomData.focus_paused_at);
    $('race-focus').disabled=archived||!roomData.started_at||Boolean(roomData.winner_id)||timing?.phase==='finished';
    $('race-focus').textContent=racePaused?'Unfreeze race':'Pause race';
    const target = roomData.timed ? 30 : currentBlock() ? 25 : 50;
    const winnerId = timing?.winnerId ?? roomData.winner_id;
    const winner = players.find(p => p.id === winnerId);
    const status=archived?'Archived race · Scores and answers saved':racePaused?'Lockstep · Race paused':winner ? names.get(winner.id) + ' won.' + (roomData.timed
       ? timing.prize ? ' Prize choice: '+timing.prize+'.' : ' Prize requires zero pauses.' : '')
      : timing?.phase==='finished' ? 'Race finished.' : roomData.started_at
      ? players.length+' students · '+(timing?'Round '+Math.min(timing.round+1,30)+' of 30':'Race in progress')
      : players.length+' students · Waiting to start';
    showStatus(status);
    const scored = [...players].sort((a,b)=>(b.id===winnerId)-(a.id===winnerId)||b.score-a.score
      ||(roomData.timed?a.response_ms-b.response_ms||a.id.localeCompare(b.id):0));
    const standings = JSON.stringify([winnerId,roomData.started_at,archived,racePaused,timing?.phase,scored]);
    if (lastScores !== standings) {
      lastScores = standings;
      table.replaceChildren(...scored.map((entry,index) => {
        const row = document.createElement('tr'), control = cell('');
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'View answers';
        button.addEventListener('click',() => {
          player = entry.id;
          raceVersion++;
          lastAnswers = '';
          $('race-answer-rows').replaceChildren();
          $('race-answer-name').textContent = names.get(entry.id) + ' · Saved and live answers';
          $('race-player-answers').hidden = false;
          refresh();
        });
        control.append(button);
        if(!archived&&roomData.started_at&&timing?.phase!=='finished'&&entry.score<target&&(!winnerId||entry.focus_frozen)){
          const freeze=document.createElement('button');
          freeze.className='secondary';
          freeze.type='button';
          freeze.textContent=entry.focus_frozen?'Unfreeze':'Freeze';
          freeze.addEventListener('click',async()=>{
            freeze.disabled=true;
            try{await request('focus_player',{player:entry.id,paused:!entry.focus_frozen});await refresh();}
            catch(error){showStatus(error.message);freeze.disabled=false;}
          });
          control.append(document.createTextNode(' '),freeze);
        }
        const place = ['1st','2nd','3rd'][index] || String(index+1);
        const status = entry.id===winnerId?'Winner':archived?'Archived':entry.score===target||timing?.phase==='finished'?'Finished':entry.focus_frozen?'Frozen':roomData.started_at?'Racing':'Ready';
        row.append(cell(place),cell(names.get(entry.id)),cell(entry.score+' / '+target),cell(roomData.timed?entry.pauses:'—'),cell(status),control);
        return row;
      }));
    }
    if (player) {
      const mark = JSON.stringify(attempts);
      if (mark !== lastAnswers) {
        lastAnswers = mark;
        const rows = attempts.map(attempt => {
          const row = document.createElement('tr');
          row.append(cell(String(attempt.turn + 1)),cell(attempt.prompt),cell(attempt.choice+(attempt.work?' · Work: '+attempt.work:'')),cell(attempt.draft?'Draft · not locked in':(attempt.correct?'Correct':'Missed')+(attempt.review?' · Review work':'')));
          return row;
        });
        if (!rows.length) {
          const row = document.createElement('tr'), empty = cell('No answers yet.');
          empty.colSpan = 4;
          row.append(empty);
          rows.push(row);
        }
        $('race-answer-rows').replaceChildren(...rows);
      }
    }
  }

  async function refresh() {
    if (!signedIn() || !panel.open || !room || isLoading) return;
    const version = raceVersion;
    isLoading = true;
    try {
      const result = await request('teacher_state',{player});
      if (version === raceVersion) render(result.room,result.players,result.attempts,result.timing);
    } catch (error) {
      if (version === raceVersion) showStatus(error.message);
    } finally {
      isLoading = false;
      if (version !== raceVersion) refresh();
    }
  }

  async function loadRooms(preferred = '') {
    if (!signedIn() || !panel.open) return;
    const version = raceVersion;
    try {
      const lists=await Promise.all(groups.targets(classSelect).map(async option=>{
        const value=Number(option.value),result=await request('rooms',{block:value});
        return result.rooms.filter(entry=>Number(entry.block)===value).map(entry=>({...entry,label:option.text}));
      }));
      const rooms=lists.flat();
      if (version !== raceVersion || !panel.open || !signedIn()) return;
      roomSelect.replaceChildren(...rooms.map(entry => {
        const option = document.createElement('option');
        option.value = entry.code;
        option.dataset.block=String(entry.block);
        option.textContent = (all()?entry.label+' · ':'') + (entry.replaced_by ? 'Archived · ' : entry.timed ? 'Timed · ' : '') + entry.code + ' · ' + new Date(entry.created_at).toLocaleString();
        return option;
      }));
      roomSelect.value = preferred || room || rooms.find(entry=>!entry.replaced_by)?.code || rooms[0]?.code || '';
      if (roomSelect.value) selectRoom(roomSelect.value);
      else {selectRoom(''); showStatus('Create a race to open the student lobby.');}
    } catch (error) { showStatus(error.message); }
  }

  panel.addEventListener('toggle',() => { if (panel.open) loadRooms(); });
  roomSelect.addEventListener('change',() => selectRoom(roomSelect.value));
  classSelect.addEventListener('change',() => {$('race-create').textContent=all()?'Create races for all classes':'Create race';selectRoom('');table.replaceChildren();loadRooms();});
  $('race-create').addEventListener('click',async () => {
    const button = $('race-create');
    button.disabled = true;
    try {
      if(all()){
        const result=await groups.apply(classSelect,value=>request('create',{block:Number(value),room:undefined}));
        await loadRooms();
        showStatus(groups.summary(result,'Created races for'));
      }else{
        const result=await request('create',{block:currentBlock()});await loadRooms(result.room.code);
      }
    }
    catch (error) { showStatus(error.message); }
    finally { button.disabled = false; }
  });
  $('race-start').addEventListener('click',async () => {
    $('race-start').disabled = true;
    try { await request('start'); await refresh(); }
    catch (error) { showStatus(error.message); $('race-start').disabled = false; }
  });
  $('race-focus').addEventListener('click',async()=>{
    $('race-focus').disabled=true;
    try{await request('focus_race',{paused:!racePaused});await refresh();}
    catch(error){showStatus(error.message);$('race-focus').disabled=false;}
  });
  $('race-reset').addEventListener('click',async()=>{
    if(!room||!confirm('Reset this race? Students will rejoin a new lobby. You can still view this race’s scores and answers.'))return;
    const button=$('race-reset');
    const version=raceVersion;
    button.disabled=true;
    try{
      const result=await request('reset');
      if(version!==raceVersion||!signedIn())return;
      table.replaceChildren();
      showStatus('Race reset. Students can rejoin. Click Start race when ready.');
      await loadRooms(result.code);
    }catch(error){
      if(version===raceVersion){showStatus(error.message);button.disabled=false;}
    }
  });
  $('race-copy').addEventListener('click',async () => {
    try {
      await navigator.clipboard.writeText($('race-student-link').href);
      $('race-copy').textContent = 'Copied!';
      setTimeout(() => { $('race-copy').textContent = 'Copy student link'; },1500);
    } catch { showStatus('Open the student link and copy it from your address bar.'); }
  });
  setInterval(refresh,2000);
  return () => {
    raceVersion++;
    panel.open=false;
    room=player=lastScores=lastAnswers='';
    $('race-player-answers').hidden=true;
    $('race-answer-name').textContent='';
    $('race-answer-rows').replaceChildren();
    roomSelect.replaceChildren();
    table.replaceChildren();
    raceLink();
    showStatus('');
  };
};
