import { mountRoom } from '../remote-room.mjs?v=4';
import { currentTier, currentStage, nextRecord, normalizeRecord, questionFor, questionCount, routeParts, avoidPassed, submitProject, stages } from './questions.mjs?v=4';
import { checkpointCount } from './course.mjs?v=3';

await window.tomcatStudent?.ready;

const el = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const block = Number(params.get('block'));
const hero = document.querySelector('.hero');
const dialog = el('checkpoint');
const stage = el('stage');
const focusDialog = el('focus-hold');
const focusApi = 'https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-winter-api';
const cover = stage.firstElementChild;
const keys = new Set();
const keyboard = new Map([
  ['w', 'forward'], ['a', 'left'], ['s', 'back'], ['d', 'right'],
  ['ArrowUp', 'forward'], ['ArrowLeft', 'left'], ['ArrowDown', 'back'],
  ['ArrowRight', 'right'], [' ', 'jump']
]);
const classValid = [1, 3, 4, 5].includes(block);
let world, room, record, storageKey, opening = 0;
let phase = 'idle', mode = '', question, firstTry, cleared = 0;
let identity, focusPending, held = false, restoreQuestion = false;
let boostedUntil=0,shieldUntil=0,shield=false;
let competitionPlayer,competitionRequest=false;
let pendingRace = 0, confirmedRace = 0, raceCode = '', syncing = false, jumpTimer;

function cup(action,extra={}) {
  return window.ClassroomGames.call(action,{scope:'a:'+block,game:'obby',...competitionPlayer,...extra});
}
async function standings(){
  if(mode!=='competition'||competitionRequest||document.hidden)return;
  competitionRequest=true;
  try{
    const {rows}=await cup('competition_board');
    const list=el('standings');
    list.replaceChildren(...rows.map(row=>{
      const item=document.createElement('li');
      item.textContent=row.alias+' · '+row.checkpoints+' checkpoints';
      return item;
    }));
  }catch{el('competition-status').textContent='The leaderboard is reconnecting.';}
  finally{competitionRequest=false;}
}

function announce(message) { el('status').textContent = message; }
function blocked() { return !classValid || held || Boolean(window.tomcatPlayGate?.blocked()); }
function focusState(frozen, paused) {
  const next = frozen || paused;
  if (held === next) return;
  held = next;
  keys.clear();
  if (held) {
    restoreQuestion = dialog.open;
    if (restoreQuestion) dialog.close();
    el('focus-heading').textContent = frozen ? 'Your teacher froze your game' : 'Your teacher paused this class';
    if (!focusDialog.open) focusDialog.showModal();
  } else {
    focusDialog.close();
    if (restoreQuestion && ['question','reason','earned'].includes(phase)) dialog.showModal();
    else if (phase === 'run') stage.focus({preventScroll:true});
    restoreQuestion = false;
  }
}
focusDialog.addEventListener('cancel', event => event.preventDefault());

function seatFor(name) {
  const key = 'skyline-seat:' + block + ':' + name.toLowerCase();
  let token = crypto.randomUUID();
  try {
    token = sessionStorage.getItem(key) || token;
    sessionStorage.setItem(key, token);
  } catch {}
  return {name, token};
}

async function updateFocus() {
  if (!identity || focusPending === identity || document.hidden) return;
  const player = identity;
  focusPending = player;
  try {
    const response = await fetch(focusApi, {
      method:'POST', cache:'no-store', signal:AbortSignal.timeout(5500),
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'obby_presence', block, ...player})
    });
    const status = await response.json();
    if (identity !== player) return;
    if (response.status === 423 && status.gamesLocked) window.tomcatPlayGate?.locked(block);
    if (response.ok) focusState(status.frozen === true, status.paused === true);
  } catch {
    // Keep the last teacher instruction when the connection drops.
  } finally {
    if (focusPending === player) focusPending = null;
  }
}

const saveButton=el('save-progress'),saveStatus=el('save-progress-status');
function describeSaving() {
  saveStatus.textContent=window.tomcatStudent?.account()?
    'Signed in. Your progress saves to your account as you play.':
    'Progress saves on this device. Sign in to keep it across devices.';
}
describeSaving();
function save() {
  try {
    const value=JSON.stringify(record);
    if(window.tomcatStudent)window.tomcatStudent.set('skyline',localStorage,storageKey,value);
    else localStorage.setItem(storageKey,value);
    return true;
  } catch { return false; }
}
saveButton.addEventListener('click',async()=>{
  if(!window.tomcatStudent?.account()){
    const panel=el('skyline-account-panel');
    if(panel){
      panel.open=true;
      panel.querySelector('input[name="username"]')?.focus({preventScroll:true});
      panel.scrollIntoView({block:'nearest'});
    }
    saveStatus.textContent='Sign in or create an account below to save across devices.';
    return;
  }
  if(!record){saveStatus.textContent='Start the game to save a checkpoint.';return;}
  saveButton.disabled=true;
  saveStatus.textContent='Syncing your checkpoint…';
  try{
    saveStatus.textContent=save()&&await window.tomcatStudent.saveNow('skyline')?
      'Checkpoint saved to your account.':'Checkpoint has not synced. Try Save progress again.';
  }finally{saveButton.disabled=false;}
});
document.addEventListener('skyline-account-ready',()=>{
  describeSaving();
  if(!record)return;
  opening++;
  world?.destroy();world=null;
  stage.replaceChildren(cover);
  record=null;mode='';phase='idle';identity=null;
  el('solo').disabled=el('competition').disabled=false;
  el('solo').textContent='Play solo';
  el('competition-panel').hidden=el('power-ups').hidden=el('open-question').hidden=el('build').hidden=el('touch').hidden=el('projects').hidden=true;
  el('respawn').disabled=true;
  announce('Choose a play mode to continue from the progress on your signed-in account.');
});

function shuffle(options) {
  const ordered = options.map((label, index) => ({ label, index }));
  for (let i = ordered.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
  }
  return ordered;
}

function renderChoices(legend, options) {
  const title = document.createElement('legend');
  title.textContent = legend;
  const labels = shuffle(options).map(({label, index}) => {
    const wrapper = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'choice';
    radio.value = index;
    radio.required = true;
    wrapper.append(radio, document.createTextNode(label));
    return wrapper;
  });
  el('question').replaceChildren(title, ...labels);
  el('answer').hidden = false;
  el('continue').hidden = true;
  return labels[0].firstElementChild;
}

function showQuestion() {
  if (blocked() || phase !== 'ready' || dialog.open) return;
  question = questionFor(record);
  window.GameCoach.clear(el('feedback'));
  firstTry = !record.missed;
  keys.clear();
  phase = 'question';
  el('question-title').textContent = currentStage(record).code + ' · Question ' + (record.cursor + 1);
  el('feedback').textContent = '';
  el('strategic-response').hidden = question.dok !== 3;
  el('justification').value = '';
  renderChoices(question.prompt, question.options).autofocus = true;
  dialog.showModal();
  el('open-question').hidden = true;
}

document.addEventListener('tomcat-focus-departure',()=>{
  if(!record||!['question','reason'].includes(phase))return;
  const previous=question.prompt;
  do { record.questionVariant=(record.questionVariant||0)+1; }
  while (questionFor(record).prompt===previous);
  phase='ready';
  keys.clear();
  restoreQuestion=false;
  el('question').replaceChildren();
  dialog.close();
  save();
  display();
  announce('Your question was replaced. Open the new one when your teacher releases the pause.');
});

function reviewAttempt(prompt, options, value, correct) {
  window.tomcatReview?.note({
    activity: 'Skyline Obby', standard: question.standard, dok: question.dok,
    prompt, correct, response: options[value], expected: options[0]
  });
}

function clearQuestion() {
  const tierBefore = currentTier(record);
  const stageBefore=currentStage(record).id;
  const updated = nextRecord(record, firstTry);
  avoidPassed(updated);
  const streak=firstTry?(record.streak||0)+1:0;
  const earnedPower=streak>0&&streak%3===0;
  if(question.dok===3)window.tomcatReview?.note({
    activity:'Skyline Obby',standard:question.standard,dok:3,prompt:'Design reasoning · '+question.prompt,
    response:el('justification').value.trim(),expected:question.explanation,correct:null
  });
  record = {
    ...updated, missed: false, earned: true, pieces:[],kitTier:tierBefore,streak,
    power:Math.min(3,(record.power||0)+Number(earnedPower))
  };
  save();
  phase = 'earned';
  el('answer').hidden = true;
  el('continue').hidden = false;
  el('feedback').textContent = currentTier(record)!==tierBefore?
    'DOK '+tierBefore+' mastered and locked. DOK '+currentTier(record)+' opens after this course.' :
    currentStage(record).id!==stageBefore?'Standard mastered. Build this route to unlock the next standard.':
    'Build kit earned.'+(earnedPower?' You also earned a power-up.':'');
  el('continue').focus();
}

el('challenge').addEventListener('submit', event => {
  event.preventDefault();
  if (blocked() || !['question','reason'].includes(phase)) return;
  const selected = new FormData(event.target).get('choice');
  if (selected === null) return;
  if(question.dok===3&&el('justification').value.trim().length<15){
    el('feedback').textContent='Explain your choice and why another answer fails.';
    return;
  }
  const answer = Number(selected);
  const [prompt, options] = phase === 'reason' ? question.reasoning : [question.prompt, question.options];
  reviewAttempt(prompt, options, answer, answer === 0);
  if (answer !== 0) {
    firstTry = false;
    record.missed = true;
    save();
    const reasoning = phase === 'reason';
    const explanation = reasoning ? question.reasoningExplanation : question.explanation;
    const parallel = questionFor({...record, form:record.form + 13});
    const [practicePrompt, practiceOptions] = reasoning ? parallel.reasoning : [parallel.prompt, parallel.options];
    el('feedback').textContent = 'Review the method, then return to the checkpoint question.';
    window.GameCoach.show(el('feedback'), {
      solution:explanation+' The answer is '+options[0]+'.',
      prompt:practicePrompt, choices:practiceOptions, answer:practiceOptions[0],
      hint:reasoning ? parallel.reasoningExplanation : parallel.explanation, blocked
    });
    return;
  }
  window.GameCoach.clear(el('feedback'));
  if (phase === 'question' && question.reasoning) {
    phase = 'reason';
    renderChoices(...question.reasoning).focus({preventScroll:true});
    el('feedback').textContent = 'Now apply the same skill to a second case.';
    return;
  }
  clearQuestion();
});

dialog.addEventListener('cancel', event => event.preventDefault());
el('continue').addEventListener('click', () => {
  if (blocked()) return;
  dialog.close();
  display();
  el('sockets').querySelector('button:not([disabled])')?.focus();
});
el('open-question').addEventListener('click', showQuestion);
for (const type of ['shield','boost'])el('use-'+type).addEventListener('click',()=>{
  if(blocked()||phase!=='run'||!record.power||(type==='shield'&&shield)||(type==='boost'&&performance.now()<boostedUntil))return;
  record.power--;if(type==='shield')shield=true;else boostedUntil=performance.now()+6000;
  save();display();announce(type==='shield'?'Shield ready for one drone or sweeper hit.':'Speed boost active for six seconds.');
});

function display() {
  el('progress').textContent = record.tier>4?'Complete':String(record.stage+1)+' / '+stages.length;
  const tier=currentTier(record),stage=currentStage(record),project=record.tier===4&&phase==='ready';
  el('tier').textContent=record.tier>4?'All design projects submitted':
    'DOK '+tier+' · '+stage.code+' · '+stage.title+(tier<4?' · '+record.passed.length+'/24 mastered':'');
  el('open-question').hidden=phase!=='ready'||record.tier>=4;
  el('build').hidden=phase!=='earned'||dialog.open;
  if(phase==='earned'){
    el('tower-shape').disabled=(record.kitTier||1)<2;
    if(el('piece-shape').selectedOptions[0]?.disabled)el('piece-shape').value='deck';
    drawBuild();
  }
  el('touch').hidden=phase!=='run';
  el('power-ups').hidden=phase!=='run';
  el('power-count').textContent=(record.power||0)+' power-ups';
  el('respawn').disabled=phase!=='run';
  el('projects').hidden=!project;
  if(project)updateProject(stage);
}

function updateProject(stage) {
  const panel=el('project');
  if(panel.dataset.project===stage.id)return;
  panel.dataset.project=stage.id;
  const form=document.createElement('form'), brief=document.createElement('p');
  brief.textContent=stage.code+' · '+stage.project+' Investigate two designs, record results from two trials, revise one design, and explain what changed. Return after collecting your evidence.';
  const label=document.createElement('label');
  label.textContent='Design evidence and revision';
  const evidence=document.createElement('textarea');
  evidence.required=true;evidence.maxLength=600;evidence.minLength=60;evidence.rows=6;
  evidence.value=record.designDraft||'';
  evidence.addEventListener('input',()=>{record.designDraft=evidence.value;save();});
  const submit=document.createElement('button');submit.textContent='Submit design for teacher review';
  label.append(evidence);form.append(brief,label,submit);
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(blocked()||evidence.value.trim().length<60||currentStage(record)!==stage)return;
    window.tomcatReview?.note({activity:'Skyline Obby',standard:stage.code,dok:4,prompt:brief.textContent,
      response:evidence.value.trim(),expected:'Review both trials, mathematical evidence, revision and justification.',correct:null});
    record={...submitProject(record,evidence.value.trim()),designDraft:'',kitTier:4,earned:true,pieces:[]};
    phase='earned';save();display();announce('Design submitted for teacher review. Build the design route to continue.');
  });
  panel.replaceChildren(form);el('projects').open=true;
}

function drawBuild() {
  const pieces=record.pieces||[],buildCount=routeParts(record);
  el('build-count').textContent=pieces.filter(Boolean).length+' of '+buildCount+' pieces placed';
  el('sockets').replaceChildren(...Array.from({length:buildCount},(_,index)=>{
    const label=['Dock edge','Midspan','Ramp','Bridge deck','Observation tower','Landing'][index];
    const button=Object.assign(document.createElement('button'),{
      type:'button',textContent:pieces[index]?label+' ✓':'Place '+label.toLowerCase(),disabled:Boolean(pieces[index])
    });
    button.addEventListener('click',()=>{
      if(blocked()||phase!=='earned'||pieces[index])return;
      const piece={shape:el('piece-shape').value,color:Number(el('bridge-color').value)};
      pieces[index]=piece;
      record.pieces=pieces;
      world.install(index,piece.shape,piece.color);
      save();
      if(pieces.filter(Boolean).length===buildCount)beginRun();
      else {
        drawBuild();
        el('sockets').querySelector('button:not([disabled])')?.focus();
      }
    });
    return button;
  }));
}
function beginRun() {
  phase='run';
  shield=false;shieldUntil=boostedUntil=0;
  stage.focus({preventScroll:true});
  display();
  announce('Route built. Cross it and outrun the drone. Jump over sweepers and keep moving on orange platforms.');
}
el('respawn').addEventListener('click', () => {
  if (blocked() || phase !== 'run') return;
  keys.clear();
  world?.reset(cleared % checkpointCount, false);
  announce('Returned to your last checkpoint. Your bridge is still in place.');
});

async function syncRace() {
  if (mode !== 'race' || blocked() || syncing || pendingRace <= confirmedRace || !room.canAct()) return;
  const code = raceCode;
  syncing = true;
  try {
    while (mode === 'race' && !blocked() && raceCode === code && pendingRace > confirmedRace && room.canAct()) {
      const next = confirmedRace + 1;
      if (!await room.raceCheckpoint(next)) break;
      if (raceCode === code) confirmedRace = Math.max(confirmedRace, next);
    }
  } finally { syncing = false; }
}

function reachGate() {
  if (phase !== 'run' || blocked()) return;
  keys.clear();
  cleared++;
  record.completed++;
  if(mode==='competition')void cup('competition_score',{checkpoint:record.completed}).then(standings).catch(()=>{el('competition-status').textContent='Score could not sync.';});
  record.earned = false;
  record.pieces=[];
  save();
  if (mode === 'race') {
    pendingRace++;
    void syncRace();
  }
  world.reset(cleared % checkpointCount);
  phase = 'ready';
  display();
  announce('Checkpoint reached. Solve the next challenge to earn another bridge.');
  el('open-question').focus({preventScroll:true});
}

async function start(kind, name) {
  if (blocked()) return;
  const token = ++opening;
  world?.destroy();
  world = null;
  stage.replaceChildren(cover);
  dialog.close();
  mode = kind;
  el('solo').textContent=kind==='solo'?'Playing solo':'Play solo';
  el('competition-panel').hidden=kind!=='competition';
  el('competition').disabled=kind==='competition';
  identity = seatFor(name);
  void updateFocus();
  phase = 'loading';
  el('solo').disabled = true;
  el('project').removeAttribute('data-project');
  storageKey = 'skyline-obby:' + block + ':' + name.toLowerCase();
  try { record = normalizeRecord(JSON.parse((window.tomcatStudent ? window.tomcatStudent.get('skyline',localStorage,storageKey) : localStorage.getItem(storageKey)) || 'null')); }
  catch { record = normalizeRecord(null); }
  cleared = kind === 'race' ? confirmedRace : record.completed;
  announce('Loading the skyline…');
  const callbacks = {
    onCheckpoint: reachGate,
    onFall: hit => {
      keys.clear();
      announce(hit==='drone'?'The patrol drone caught you. Try again from your checkpoint.':
        hit==='sweeper'?'A sweeper caught you. Jump as it crosses your path.':'Back at your checkpoint. Your built route is still in place.');
    },
    difficulty: () => record.kitTier || currentTier(record),
    boost: () => performance.now()<boostedUntil,
    protect: () => {
      if(performance.now()<shieldUntil)return true;
      if(!shield)return false;
      shield=false;shieldUntil=performance.now()+1100;announce('Shield used. Keep moving!');return true;
    },
    paused: () => phase !== 'run' || document.hidden || blocked()
  };
  try {
    const { buildWorld } = await import('./scene.mjs?v=3');
    if (token !== opening) return;
    try { world = buildWorld(stage, keys, callbacks); }
    catch {
      const { buildFlatWorld } = await import('./flat.mjs?v=3');
      if (token !== opening) return;
      world = buildFlatWorld(stage, keys, callbacks);
    }
  } catch {
    if (token !== opening) return;
    el('solo').disabled = false;
    phase = 'idle';
    announce('The course could not load. Reload the class link and try again.');
    return;
  }
  world.reset(cleared % checkpointCount);
  phase = record.earned ? 'earned' : 'ready';
  if(record.earned){
    for(const [index,piece] of (record.pieces||[]).entries()){
      if(piece)world.install(index,piece.shape,piece.color);
    }
  }
  if(record.earned&&record.pieces?.filter(Boolean).length===routeParts(record))beginRun();
  else{
    display();
    announce(record.earned?'Place your skyway pieces to continue.':'Open the level question to earn a build kit.');
  }
  el('solo').disabled = kind === 'solo';
  if(kind==='competition')void standings();
  stage.scrollIntoView({block:'nearest'});
}

el('class-link').href = classValid ? '../?block=' + block : '../';
if (classValid) {
  room = mountRoom({
    setup: hero, game: 'obby', block, resumeSaved: params.get('mode') !== 'solo',
    onState(data) {
      confirmedRace = data.state.progress[data.seat];
      if (raceCode === data.code && mode === 'race') return;
      raceCode = data.code;
      pendingRace = confirmedRace;
      void start('race', data.players[data.seat].name);
    },
    onLeave() {
      raceCode = '';
      opening++;
      world?.destroy();
      world = null;
      stage.replaceChildren(cover);
      mode = '';
      phase = 'idle';
      identity = null;
      focusState(false, false);
      dialog.close();
      if (record) display();
      el('solo').disabled = false;
      announce('Play solo or join another room.');
    }
  });
  el('solo').addEventListener('click', () => {
    if (blocked()) return;
    window.tomcatReview?.requirePlayers(1, () => {
      const name = window.tomcatReview.studentName();
      if (!name || !room.detach()) return;
      const url = new URL(location.href);
      url.searchParams.delete('room');
      url.searchParams.set('mode','solo');
      history.replaceState(null,'',url);
      void start('solo', name);
    });
  });
  el('competition').addEventListener('click',()=>{
    if(blocked())return;
    window.tomcatReview?.requirePlayers(1,async()=>{
      const name=window.tomcatReview.studentName();
      if(!name||!room.detach())return;
      competitionPlayer=window.ClassroomGames.student(block,name);
      try{
        const {alias}=await cup('competition_join');
        el('competition-status').textContent='Racing as '+alias+' · Daily class leaderboard';
        await start('competition',name);
      }catch(error){announce(error.message);}
    });
  });
  setInterval(standings,5500);
  setInterval(() => void syncRace(), 1600);
  setInterval(() => void updateFocus(), 2500);
} else {
  el('solo').disabled = true;
  el('competition').disabled = true;
  announce('Open Skyline Obby through your class link in Clever.');
}

function pressMove(movement) {
  keys.add(movement);
  if (movement !== 'jump') return;
  clearTimeout(jumpTimer);
  jumpTimer = setTimeout(() => keys.delete('jump'), 160);
}

window.addEventListener('keydown', event => {
  if (phase !== 'run' || blocked() || event.altKey || event.metaKey || event.ctrlKey ||
      event.target.closest?.('button,input,textarea,select,summary,dialog,a')) return;
  const movement = keyboard.get(event.key) || keyboard.get(event.key.toLowerCase());
  if (!movement) return;
  event.preventDefault();
  if (movement !== 'jump' || !event.repeat) pressMove(movement);
});
window.addEventListener('keyup', event => {
  const movement = keyboard.get(event.key) || keyboard.get(event.key.toLowerCase());
  if (movement !== 'jump') keys.delete(movement);
});
window.addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => {
  keys.clear();
  if (!document.hidden) void updateFocus();
});
stage.addEventListener('pointerdown', () => {
  if (!blocked() && phase === 'run') stage.focus({preventScroll:true});
});
for (const button of el('touch').querySelectorAll('button')) {
  const movement = button.dataset.key;
  button.addEventListener('pointerdown', event => {
    if (phase !== 'run' || blocked()) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    pressMove(movement);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(name, () => { if (movement !== 'jump') keys.delete(movement); });
  }
}
