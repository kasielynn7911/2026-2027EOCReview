'use strict';

window.initSkylineFocus = ({ classSelect, headers, panel }) => {
  const groups=window.ClassTargets;
  const api = 'https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-winter-api';
  const heading = document.createElement('h2');
  heading.textContent = 'Skyline Obby · Teacher controls';
  const hint = document.createElement('p');
  hint.textContent = 'Students appear here after starting Skyline Obby. Select their block above.';
  const play = document.createElement('a');
  play.textContent = 'Open student game';
  const pause = document.createElement('button');
  pause.type = 'button';
  pause.disabled = true;
  pause.textContent = 'Pause class';
  const controls = document.createElement('div');
  controls.className = 'row';
  controls.append(pause, play);
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const list = document.createElement('ul');
  panel.append(heading, hint, controls, status, list);
  let reading = null, writing = false, paused = false, signature = '';

  function draw(data) {
    paused = data.paused;
    pause.disabled = writing;
    pause.textContent = paused ? 'Resume class' : 'Pause class';
    const players = data.players.slice().sort((a,b) =>
      Number(b.frozen) - Number(a.frozen) || a.name.localeCompare(b.name) || b.seen - a.seen);
    const next = JSON.stringify([players.map(p=>[p.id,p.block,p.frozen,p.name]), paused]);
    if (signature === next) return;
    signature = next;
    list.replaceChildren(...players.map(player => {
      const row = document.createElement('li');
      row.className = 'row';
      const label = document.createElement('strong');
      label.textContent = player.name + (player.classLabel?' · '+player.classLabel:'') + (player.frozen ? ' · Frozen' : paused ? ' · Class paused' : '');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = player.frozen ? 'Unfreeze' : 'Freeze';
      button.setAttribute('aria-label', button.textContent + ' ' + player.name);
      button.addEventListener('click', () => void change('teacher_obby_focus',
        {id:player.id,frozen:!player.frozen}, player.name + (player.frozen ? ' was released.' : ' was frozen.'),player.block));
      row.append(label, button);
      return row;
    }));
    if (!players.length) {
      const empty = document.createElement('li');
      empty.textContent = 'No Skyline players have checked in for this block.';
      list.append(empty);
    }
  }

  async function request(action, block, fields, signal) {
    const response = await fetch(api, {
      method:'POST', cache:'no-store', headers:headers(), signal,
      body:JSON.stringify({action,block:Number(block),...fields})
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Skyline controls are unavailable.');
    return data;
  }

  async function refresh() {
    if (!panel.open || !panel.getClientRects().length || reading || writing) return;
    const block = classSelect.value;
    const abort = new AbortController();
    reading = abort;
    try {
      const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(6500)]);
      const views=await Promise.all(groups.targets(classSelect).map(async option=>{
        const result=await request('teacher_obby_list',option.value,{},signal);
        return {...result,players:result.players.map(player=>({...player,block:option.value,
          classLabel:block==='all'?option.text:''}))};
      }));
      if (!abort.signal.aborted && block === classSelect.value && !writing)
        draw({paused:views.every(view=>view.paused),players:views.flatMap(view=>view.players)});
    } catch (error) {
      if (!abort.signal.aborted) status.textContent = error.message;
    } finally {
      if (reading === abort) reading = null;
    }
  }

  async function change(action, fields, message, playerBlock) {
    if (writing) return;
    reading?.abort();
    reading = null;
    writing = true;
    const block = classSelect.value;
    controls.inert = list.inert = true;
    try {
      if(block==='all'){
        if(playerBlock)await request(action,playerBlock,fields,AbortSignal.timeout(6500));
        else{
          const outcome=await groups.apply(classSelect,value=>request(action,value,fields,AbortSignal.timeout(6500)));
          message=groups.summary(outcome,'Updated');
        }
        if(block===classSelect.value)status.textContent=message;
        return;
      }
      const data = await request(action, block, fields, AbortSignal.timeout(6500));
      if (block === classSelect.value) {
        draw(data);
        status.textContent = message;
      }
    } catch (error) {
      if (block === classSelect.value) status.textContent = error.message;
    } finally {
      controls.inert = list.inert = false;
      writing = false;
      pause.disabled = block !== classSelect.value;
      if (block !== classSelect.value||block==='all') void refresh();
    }
  }

  pause.addEventListener('click', () => void change('teacher_obby_pause',
    {paused:!paused}, paused ? 'Skyline class resumed.' : 'Skyline class paused.'));
  function selectClass() {
    play.hidden=classSelect.value==='all';
    if(!play.hidden)play.href = window.tomcatGameCards.linkFor('obby', classSelect.value);
    reading?.abort();
    reading = null;
    signature = '';
    list.replaceChildren();
    pause.disabled = true;
    status.textContent = '';
    void refresh();
  }
  classSelect.addEventListener('change', selectClass);
  panel.addEventListener('toggle', () => void refresh());
  selectClass();
  setInterval(() => void refresh(), 2500);
};
