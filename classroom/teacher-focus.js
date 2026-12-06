'use strict';
window.initClassroomFocus = ({headers, signedIn}) => {
  const api = 'https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-winter-api';
  const panel = document.createElement('details');
  panel.id = 'classroom-focus';
  panel.className = 'panel dashboard-dropdown';
  const summary = document.createElement('summary');
  summary.textContent = 'Lockstep · Pause or resume students';
  const copy = document.createElement('p');
  copy.textContent = 'Students appear after checking in to a game, test, or worksheet. A screen departure is shown as Page lost focus.';
  const classLabel = document.createElement('label');
  classLabel.textContent = 'Class ';
  const select = document.createElement('select');
  for (const [value,label] of [[1,'Block 1'],[3,'Block 3'],[4,'Block 4'],[5,'TCT']]) select.add(new Option(label,value));
  const requested = new URLSearchParams(location.search).get('focusBlock');
  if ([1,3,4,5].includes(Number(requested))) select.value = requested;
  classLabel.append(select);
  const status = document.createElement('p');
  status.setAttribute('role','status');
  const list = document.createElement('ul');
  panel.append(summary,copy,classLabel,status,list);
  document.querySelector('#app').prepend(panel);
  panel.open = location.hash === '#classroom-focus' || [1,3,4,5].includes(Number(requested));
  let current, changing = false, signature = '';
  const rowButtons = new Set();

  async function request(action, block, fields = {}, signal = AbortSignal.timeout(6500)) {
    const response = await fetch(api,{method:'POST',cache:'no-store',headers:headers(),signal,
      body:JSON.stringify({action,block:Number(block),...fields})});
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Classroom Focus is unavailable.');
    return data;
  }

  function draw(players) {
    const sorted = players.slice().sort((a,b) => Number(b.paused)-Number(a.paused) ||
      a.name.localeCompare(b.name) || b.seen-a.seen);
    const display = JSON.stringify(sorted.map(p=>[p.id,p.block,p.name,p.activity,p.paused,p.reason]));
    if (display === signature) return;
    signature = display;
    rowButtons.clear();
    list.replaceChildren(...sorted.map(player => {
      const row = document.createElement('li');
      row.className = 'row';
      const label = document.createElement('strong');
      const reason = player.paused ? (player.reason === 'away' ? ' · Paused · Page lost focus' : ' · Paused by teacher') : '';
      label.textContent = player.name + ' · ' + player.activity + (select.value==='all'?' · '+player.classLabel:'') + reason;
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'secondary';
      action.textContent = player.paused ? 'Unpause' : 'Pause';
      action.setAttribute('aria-label', action.textContent + ' ' + player.name + ' in ' + player.activity);
      rowButtons.add(action);
      action.addEventListener('click', () => void change(player));
      row.append(label,action);
      return row;
    }));
    if (!sorted.length) {
      const empty = document.createElement('li');
      empty.textContent = 'No students have checked in for this block.';
      list.append(empty);
    }
  }

  async function refresh() {
    if (!panel.open || !signedIn() || current || changing) return;
    const block = select.value;
    const abort = new AbortController();
    current = abort;
    try {
      const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(6500)]);
      const results=await Promise.all(window.ClassTargets.targets(select).map(async option=>{
        const {players}=await request('teacher_focus_list',option.value,{},signal);
        return players.map(player=>({...player,block:option.value,classLabel:option.text}));
      }));
      if (!abort.signal.aborted && block===select.value) draw(results.flat());
    } catch (error) {
      if (!abort.signal.aborted) status.textContent = error.message;
    } finally {
      if (current===abort) current=null;
    }
  }

  async function change(player) {
    if (changing) return;
    current?.abort();
    current = null;
    changing = true;
    const block = select.value;
    for (const button of rowButtons) button.disabled = true;
    try {
      await request('teacher_focus_student',player.block,{id:player.id,paused:!player.paused});
      if (select.value===block) status.textContent = player.name + (player.paused ? ' can continue.' : ' is paused.');
    } catch(error) {
      if (select.value===block) status.textContent = error.message;
    } finally {
      changing = false;
      for (const button of rowButtons) button.disabled = false;
      void refresh();
    }
  }

  select.addEventListener('change',()=>{
    current?.abort();
    current=null;
    signature='';
    list.replaceChildren();
    status.textContent='';
    void refresh();
  });
  panel.addEventListener('toggle',()=>void refresh());
  setInterval(()=>void refresh(),2200);
};
