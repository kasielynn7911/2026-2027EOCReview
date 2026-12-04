import { mountRoom } from '../remote-room.mjs?v=4';
import { currentTier, nextRecord, projectFor, questionFor } from './questions.mjs?v=2';
import { buildCount, checkpointCount } from './course.mjs?v=2';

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
let pendingRace = 0, confirmedRace = 0, raceCode = '', syncing = false, jumpTimer;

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

function save() {
  try { const value=JSON.stringify(record); if(window.tomcatStudent)window.tomcatStudent.set('skyline',localStorage,storageKey,value);else localStorage.setItem(storageKey,value); } catch {}
}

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
  firstTry = !record.missed;
  keys.clear();
  phase = 'question';
  el('question-title').textContent = 'Level ' + (record.completed + 1);
  el('feedback').textContent = '';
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
  const project = tierBefore === 4 ? projectFor(record.index) : null;
  const updated = nextRecord(record, firstTry, question.group);
  record = {
    ...updated, missed: false, earned: true, pieces:[],
    finishedProject: project?.step === 2 ? project.number : record.finishedProject
  };
  save();
  phase = 'earned';
  el('answer').hidden = true;
  el('continue').hidden = false;
  el('feedback').textContent = currentTier(record) === tierBefore ?
    'Build kit earned. Place three parts to open this stretch.' :
    'DOK ' + tierBefore + ' mastered and locked. DOK ' + currentTier(record) + ' opens next.';
  el('continue').focus();
}

el('challenge').addEventListener('submit', event => {
  event.preventDefault();
  if (blocked() || !['question','reason'].includes(phase)) return;
  const selected = new FormData(event.target).get('choice');
  if (selected === null) return;
  const answer = Number(selected);
  const [prompt, options] = phase === 'reason' ? question.reasoning : [question.prompt, question.options];
  reviewAttempt(prompt, options, answer, answer === 0);
  if (answer !== 0) {
    firstTry = false;
    record.missed = true;
    save();
    el('feedback').textContent = question.explanation + ' Try again.';
    return;
  }
  if (phase === 'question' && question.reasoning) {
    phase = 'reason';
    renderChoices(...question.reasoning).focus({preventScroll:true});
    el('feedback').textContent = 'Now choose the reasoning that supports your answer.';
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

function display() {
  el('progress').textContent = String(record.completed + 1);
  const tier = currentTier(record);
  el('tier').textContent = (tier === 4 ? 'DOK 4 design lab' : 'DOK ' + tier) +
    (record.mastered ? ' · DOK ' + (record.mastered > 1 ? '1–' + record.mastered : '1') + ' locked' : '');
  el('open-question').hidden = phase !== 'ready';
  el('build').hidden = phase !== 'earned' || dialog.open;
  if(phase==='earned')drawBuild();
  el('touch').hidden = phase !== 'run';
  el('respawn').disabled = phase !== 'run';
  el('projects').hidden = tier !== 4;
  if (tier === 4) updateProject();
}

function updateProject(design) {
  const current = projectFor(record.index - Number(record.earned && record.index > 0));
  const project = design ? projectFor((design - 1) * 3) : current;
  const panel = el('project');
  const signature = current.number + ':' + project.number;
  if (panel.dataset.project === signature) return;
  panel.dataset.project = signature;
  const brief = document.createElement('p');
  brief.textContent = project.brief + ' Use the next three levels to compare costs and test the built sections. Explain what you would change if the route were 5 meters longer.';
  const form = document.createElement('form');
  const label = document.createElement('label');
  label.textContent = 'Design evidence for your teacher';
  const evidence = document.createElement('textarea');
  evidence.className = 'project-entry';
  evidence.rows = 4;
  evidence.required = true;
  evidence.maxLength = 3200;
  evidence.value = record.projects?.[project.number] || '';
  label.append(evidence);
  const download = document.createElement('button');
  download.textContent = 'Download work to turn in';
  form.append(label, download);
  evidence.addEventListener('input', () => {
    record.projects = {...record.projects, [project.number]: evidence.value};
    save();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const blob = new Blob(['Skyline Obby • Design ' + project.number + '\n\n' + project.brief + '\n\n' + evidence.value], {type:'text/plain'});
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), {href:url, download:'skyline-design-' + project.number + '.txt'});
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const selector = document.createElement('select');
  const projectLabel = document.createElement('label');
  projectLabel.textContent = 'Design ';
  const available = new Set([current.number, ...Object.keys(record.projects || {}).map(Number)]);
  if (record.finishedProject) available.add(record.finishedProject);
  for (const number of [...available].sort((a,b) => b-a)) {
    selector.append(new Option('Design ' + number, String(number), false, number === project.number));
  }
  selector.addEventListener('change', () => updateProject(Number(selector.value)));
  projectLabel.append(selector);
  panel.replaceChildren(projectLabel, brief, form);
}

function drawBuild() {
  const pieces=record.pieces||[];
  el('build-count').textContent=pieces.filter(Boolean).length+' of '+buildCount+' pieces placed';
  el('sockets').replaceChildren(...Array.from({length:buildCount},(_,index)=>{
    const label=['Dock edge','Midspan','Landing'][index];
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
  identity = seatFor(name);
  void updateFocus();
  phase = 'loading';
  el('solo').disabled = true;
  el('project').removeAttribute('data-project');
  storageKey = 'skyline-obby:' + block + ':' + name.toLowerCase();
  const fresh = { mastered:0, index:0, recent:[], completed:0 };
  try { record = {...fresh, ...JSON.parse((window.tomcatStudent ? window.tomcatStudent.get('skyline',localStorage,storageKey) : localStorage.getItem(storageKey)) || 'null')}; }
  catch { record = fresh; }
  cleared = kind === 'race' ? confirmedRace : record.completed;
  announce('Loading the skyline…');
  const callbacks = {
    onCheckpoint: reachGate,
    onFall: hit => {
      keys.clear();
      announce(hit==='drone'?'The patrol drone caught you. Try again from your checkpoint.':
        hit==='sweeper'?'A sweeper caught you. Jump as it crosses your path.':'Back at your checkpoint. Your built route is still in place.');
    },
    paused: () => phase !== 'run' || document.hidden || blocked()
  };
  try {
    const { buildWorld } = await import('./scene.mjs?v=2');
    if (token !== opening) return;
    try { world = buildWorld(stage, keys, callbacks); }
    catch {
      const { buildFlatWorld } = await import('./flat.mjs?v=2');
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
  if(record.earned&&record.pieces?.filter(Boolean).length===buildCount)beginRun();
  else{
    display();
    announce(record.earned?'Place your skyway pieces to continue.':'Open the level question to earn a build kit.');
  }
  el('solo').disabled = kind === 'solo';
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
  setInterval(() => void syncRace(), 1600);
  setInterval(() => void updateFocus(), 2500);
} else {
  el('solo').disabled = true;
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
