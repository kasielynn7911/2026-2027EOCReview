import { mountRoom } from '../remote-room.mjs?v=2';
import { addQuestionVariants, replaceReviewForm, reviewQuestion } from '../review-deck.mjs?v=3';
import { groups } from '../chess/questions.mjs';
import { flag, rally, battleship, vault } from './competition.mjs';
import { escape, investigation, patient } from './cooperation.mjs';

await window.tomcatStudent?.ready;

const missions = { flag, escape, rally, case: investigation, battleship, vault, patient };
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const requested = params.get('game');
const key = Object.hasOwn(missions, requested) ? requested : 'flag';
const game = missions[key];
const block = ['1', '3', '4', '5'].includes(params.get('block')) ? params.get('block') : '1';
const storageKey = 'algebra-mission-v1:' + block + ':' + key;
const focus = $('focus');
let session, roomChannel;
let passTimer, passFor='';
const canInteract=()=>!window.tomcatPlayGate?.blocked()&&!session.paused&&(session.mode!=='online'||roomChannel.canAct());
function postRoom(next=false){if(session.mode==='online')return roomChannel.submit(session,next);}
function onlineHandoff(allowed){
  const room=roomChannel?.current();
  const active=Boolean(allowed&&room&&session?.mode==='online'&&session.phase==='feedback');
  const finished=session&&session.index+1>=session.deck.length;
  if(!active||finished||session.records.at(-1)?.right===false||!$('decision-form').hidden){
    clearTimeout(passTimer);passFor='';
    return;
  }
  const key=room.code+':'+room.version;
  if(key===passFor)return;
  clearTimeout(passTimer);passFor=key;
  passTimer=setTimeout(()=>{
    if(roomChannel.current()?.version===room.version&&session?.phase==='feedback'&&canInteract())continueGame();
  },3600);
}

document.title = game.title;
$('title').textContent = game.title;
$('class-link').href = '../?block=' + block;
$('overview').textContent = game.intro;
$('scene-title').textContent = game.area;
$('solo').textContent = game.competitive ? 'Play the computer' : 'Play solo';
document.documentElement.style.setProperty('--accent', game.accent);
document.documentElement.style.setProperty('--scene-image', 'url("../thumbnails/mission-' + key + '.webp")');

function node(tag, text) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
}

function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function makeDeck(mode) {
  const order = shuffle(groups.map((_, index) => index));
  const offset = Math.random() < .5 ? 0 : 1;
  const first = order.map((group, index) => [group, (index + offset) % 2]);
  const second = first.map(([group, level]) => [group, 1 - level]);
  // In pass-and-play, each learner gets all nine standards, with alternating DOK.
  const deck = mode === 'pair' ? first.flatMap((item, i) => [item, second[i]]) : [...first, ...shuffle(second)];
  return addQuestionVariants(deck, block);
}

function save() {
  if(session.mode!=='online')try { const value=JSON.stringify(session); if(window.tomcatStudent)window.tomcatStudent.set('mission:'+key,sessionStorage,storageKey,value);else sessionStorage.setItem(storageKey,value); } catch {}
}

function question() {
  const slot = session.deck[Math.min(session.index, session.deck.length - 1)];
  const [group, level] = slot;
  const [standard] = groups[group];
  const [prompt, answers, explanation, reason] = reviewQuestion(groups, slot);
  return { standard, level: level + 2, prompt, answers, explanation, reason };
}

function side() {
  if(session.mode==='online')return (roomChannel.current()?.turn??0)%2;
  return session.mode === 'pair' ? Math.min(session.index, session.deck.length - 1) % 2 : 0;
}

function teamLabel(index) {
  if (!game.competitive) return 'Player ' + (index + 1);
  return game.teams[index] + (session.mode === 'solo' && index === 1 ? ' · Computer' : '');
}

function renderChoices(container, group, options, order, current) {
  container.replaceChildren(...order.map(index => {
    const label = node('label');
    label.className = 'option';
    const input = node('input');
    input.type = 'radio';
    input.name = group;
    input.value = index;
    input.required = true;
    input.checked = String(index) === current;
    label.append(input, document.createTextNode(options[index]));
    return label;
  }));
}

function showQuestion() {
  const finished = session.phase === 'finish';
  const waiting = session.phase === 'handoff';
  const active = session.phase === 'question';
  const current = question();
  const attempted = session.records.length;
  const correct = session.records.filter(record => record.right).length;
  $('turn').textContent = finished ? 'Review finished' : session.mode === 'solo' && !game.competitive ? 'Solo review' : teamLabel(side());
  $('progress').textContent = correct + ' correct · ' + attempted + '/' + session.deck.length + ' answered';
  $('question-heading').textContent = finished ? 'Review results' : waiting ? 'Pass the device' : 'Algebra challenge';
  $('standard').textContent = finished || waiting ? '' : current.standard + ' · DOK ' + current.level;
  $('question-form').hidden = !active;
  $('next-turn').hidden = !['feedback', 'handoff'].includes(session.phase);
  $('next-turn').textContent = waiting ? 'Start my turn' : attempted === session.deck.length ? 'See results' :
    session.mode==='online'?'Pass to the next player':'Continue';
  $('review').textContent = waiting ? teamLabel(side()) + ', select Start my turn when you’re ready.' : session.feedback || '';
  $('summary').hidden = !finished;
  if (session.phase !== 'feedback') window.GameCoach.clear($('review'));
  if (active) {
    $('prompt').textContent = current.prompt;
    renderChoices($('choices'), 'answer', current.answers, session.answerOrder, session.answer);
    $('reason-field').hidden = !current.reason;
    $('reason-field').disabled = !current.reason;
    if (current.reason) {
      $('reason-prompt').textContent = current.reason[0];
      renderChoices($('reasons'), 'reason', current.reason[1], session.reasonOrder, session.reason);
    } else $('reasons').replaceChildren();
  }
  if (!finished) return;

  if (game.competitive) {
    const points = game.points(session.progress);
    const result = points[0] === points[1] ? 'Tie.' : teamLabel(points[0] > points[1] ? 0 : 1) + ' wins.';
    $('outcome').textContent = result + ' ' +
      points.map((score, i) => teamLabel(i) + ': ' + score + ' ' + game.unit).join(' · ');
  } else $('outcome').textContent = game.outcome(session.progress);
  $('standards').replaceChildren(...groups.map(([standard]) => {
    const records = session.records.filter(record => record.standard === standard);
    return node('li', standard + ' · ' + records.map(record =>
      'DOK ' + record.level + ' ' + (record.right ? '✓' : 'review')).join(' · '));
  }));
}

function addAction(button, action) {
  button.type = 'button';
  button.dataset.action = action;
  button.addEventListener('click', () => {
    if (session.phase !== 'action' || !canInteract()) return;
    const result = game.act(session.progress, side(), action, question().level);
    if (!result) return;
    session.event = result;
    session.phase = 'feedback';
    render();
    postRoom();
    $('next-turn').focus();
  });
}

function showDecision(decision) {
  const form = $('decision-form');
  form.hidden = !decision;
  $('decision-fields').replaceChildren();
  if (!decision) return;
  $('decision-intro').textContent = decision.title;
  $('decision-submit').textContent = decision.submit;
  const label = node('label', decision.label);
  let input;
  if (decision.digits) {
    input = node('input');
    input.inputMode = 'numeric';
    input.maxLength = decision.digits;
    input.pattern = '[0-9]{' + decision.digits + '}';
    input.autocomplete = 'off';
  } else {
    input = node('select');
    input.add(new Option('Choose a finding', ''));
    for (const [value, text] of decision.options) input.add(new Option(text, value));
  }
  input.name = 'decision';
  input.required = true;
  label.append(input);
  $('decision-fields').append(label);
  if (decision.evidence) {
    const fields = node('fieldset');
    fields.append(node('legend', 'Supporting evidence'));
    for (const [id, text] of decision.evidence) {
      const check = node('input');
      check.type = 'checkbox';
      check.name = 'evidence';
      check.value = id;
      const option = node('label');
      option.className = 'option';
      option.append(check, document.createTextNode(text));
      fields.append(option);
    }
    $('decision-fields').append(fields);
  }
}

function showScene() {
  const scene = game.scene(session.progress, side(), session.phase);
  $('scene-summary').textContent = scene.summary;
  $('metrics').replaceChildren(...scene.metrics.map(text => node('span', text)));
  $('board').style.setProperty('--columns', scene.columns || 1);
  $('board').setAttribute('aria-label', game.area);
  $('board').replaceChildren(...scene.cells.map(({ title, detail, tone, action }) => {
    const item = node(action === undefined ? 'div' : 'button');
    item.className = tone;
    item.append(node('strong', title));
    if (detail) item.append(node('small', detail));
    if (action !== undefined) {
      if (key === 'flag') item.setAttribute('aria-label', 'Move to ' + title + (detail ? ' · ' + detail : ''));
      if (key === 'battleship') item.setAttribute('aria-label', 'Search ' + title);
      addAction(item, action);
    }
    return item;
  }));
  $('actions').replaceChildren(...(scene.actions || []).map(({ id, label }) => {
    const button = node('button', label);
    addAction(button, id);
    return button;
  }));
  showDecision(session.phase === 'handoff' ? null : scene.decision);
  $('event').textContent = session.event || '';
}

function render() {
  showScene();
  showQuestion();
  save();
}

function start(mode) {
  session = {
    mode, deck: makeDeck(mode), progress: game.initialize(), index: 0,
    records: [], paused: false, phase: 'question', event: '', feedback: '',
  };
  $('match').hidden = false;
  $('setup').hidden = true;
  prepareQuestion();
}

function prepareQuestion() {
  session.answerOrder = shuffle([0, 1, 2, 3]);
  session.reasonOrder = shuffle([0, 1, 2]);
  session.answer = null;
  session.reason = null;
  render();
}

function continueGame() {
  if (session.phase === 'handoff') {
    session.phase = 'question';
    prepareQuestion();
    $('question-heading').setAttribute('tabindex', '-1');
    $('question-heading').focus();
    return;
  }
  if (session.phase !== 'feedback') return;
  if (session.mode === 'solo' && game.competitive) {
    const round = session.index;
    const result = game.robot(session.progress, round);
    session.event += (session.event ? ' ' : '') + (result ? 'Computer turn: ' + result : 'The computer held position.');
  }
  session.index++;
  session.feedback = '';
  if (session.index >= session.deck.length) {
    session.phase = 'finish';
    render();
  } else if (session.mode === 'pair') {
    session.phase = 'handoff';
    render();
    $('next-turn').focus();
  } else {
    session.phase = 'question';
    prepareQuestion();
  }
  postRoom(session.phase==='question');
}


const questionSwapKey=storageKey+':question-swap';
function swapState(next, roomCode) {
  try {
    const swapped=JSON.parse(sessionStorage.getItem(questionSwapKey)||'null');
    if(swapped?.code===roomCode&&swapped.index===next.index&&next.phase==='question'){
      next.deck=[...next.deck];
      next.deck[next.index]=swapped.slot;
      Object.assign(next,swapped.choices);
    }
  }catch{}
}

document.addEventListener('tomcat-focus-departure',()=>{
  if(session?.phase!=='question')return;
  const room=roomChannel?.current();
  if(session.mode==='online'&&(!room||room.turn!==room.seat))return;
  const index=session.index;
  const slot=replaceReviewForm(groups,session.deck[index]);
  session.deck=[...session.deck];
  session.deck[index]=slot;
  const choices={answer:null,reason:null,answerOrder:shuffle([0,1,2,3]),
    reasonOrder:shuffle([0,1,2]),feedback:'A new question replaced the one that was open when you left.'};
  Object.assign(session,choices);
  if(room)try{sessionStorage.setItem(questionSwapKey,JSON.stringify({code:room.code,index:session.index,slot,choices}));}catch{}
  render();
  save();
});

$('question-form').addEventListener('change', () => {
  if (session.phase !== 'question' || !canInteract()) return;
  const answers = new FormData($('question-form'));
  session.answer = answers.get('answer');
  session.reason = answers.get('reason');
  save();
});
$('question-form').addEventListener('submit', event => {
  event.preventDefault();
  if (session.phase !== 'question' || !canInteract()) return;
  const answers = new FormData(event.currentTarget);
  const { standard, level, explanation, reason, prompt, answers: options } = question();
  const right = answers.get('answer') === '0' && (!reason || answers.get('reason') === '0');
  window.tomcatReview?.note({activity:game.title,standard,dok:level,prompt,correct:right,
    response:[options[Number(answers.get('answer'))],reason?.[1][Number(answers.get('reason'))]].filter(Boolean).join(' · '),
    expected:[options[0],reason?.[1][0]].filter(Boolean).join(' · ')},session.mode==='online'?0:side());
  session.records.push({ standard, level, right, side: side() });
  session.feedback = (right ? 'Correct. Choose your next action. ' : 'The correct answer is ' + options[0] + '. ') + explanation;
  session.event = right ? '' : game.miss?.(session.progress, side()) || 'No action earned this turn.';
  session.phase = right ? 'action' : 'feedback';
  const scene = game.scene(session.progress, side(), session.phase);
  if (right && !scene.actions?.length && !scene.cells.some(cell => cell.action !== undefined)) {
    session.phase = 'feedback';
    session.feedback = 'Correct. ' + explanation;
    session.event = 'No game actions remain. Continue the review.';
  }
  render();
  postRoom();
  if (session.phase === 'action') document.querySelector('[data-action]')?.focus();
  else if (right) $('next-turn').focus();
  else {
    const slot = session.deck[session.index];
    const [practicePrompt, practiceOptions, practiceHint] = reviewQuestion(groups, replaceReviewForm(groups, slot));
    window.GameCoach.show($('review'), {
      solution:explanation+' The answer is '+options[0]+'.'+(reason?' '+reason[1][0]:''),
      prompt:practicePrompt, choices:practiceOptions, answer:practiceOptions[0], hint:practiceHint,
      blocked:()=>!canInteract()
    });
  }
});
$('decision-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!canInteract() || $('decision-form').hidden) return;
  session.event = game.decide(session.progress, new FormData(event.currentTarget));
  render();
  postRoom();
  $('event').setAttribute('tabindex', '-1');
  $('event').focus();
});
$('next-turn').addEventListener('click', () => { if (canInteract()) continueGame(); });
for (const button of document.querySelectorAll('[data-mode]')) {
  button.addEventListener('click', () => {
    const mode=button.dataset.mode;
    if(window.tomcatReview)window.tomcatReview.requirePlayers(mode==='pair'?2:1,()=>start(mode));
    else start(mode);
  });
}
$('restart').addEventListener('click', () => {
  if (session.phase !== 'finish' && !confirm('End this game and start over?')) return;
  session = undefined;
  try { if(window.tomcatStudent)window.tomcatStudent.set('mission:'+key,sessionStorage,storageKey,null);else sessionStorage.removeItem(storageKey); } catch {}
  $('match').hidden = true;
  $('setup').hidden = false;
  $('solo').focus();
});

function pause() {
  if (!session || session.phase === 'finish' || session.paused) return;
  session.paused = true;
  focus.showModal();
  save();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
focus.addEventListener('cancel', event => event.preventDefault());
$('resume').addEventListener('click', () => {
  if (document.hidden) return;
  session.paused = false;
  focus.close();
  save();
});

try {
  const saved = JSON.parse((window.tomcatStudent ? window.tomcatStudent.get('mission:'+key,sessionStorage,storageKey) : sessionStorage.getItem(storageKey)) || 'null');
  if (saved?.deck?.length === 18 && saved.index >= 0 && saved.progress &&
      ['question', 'action', 'feedback', 'handoff', 'finish'].includes(saved.phase)) {
    session = saved;
    render();
    $('match').hidden = false;
    $('setup').hidden = true;
    if (session.paused) focus.showModal();
  }
} catch {
  session = undefined;
  try { if(window.tomcatStudent)window.tomcatStudent.set('mission:'+key,sessionStorage,storageKey,null);else sessionStorage.removeItem(storageKey); } catch {}
}

roomChannel=mountRoom({setup:$('setup'),game:'mission:'+key,block,
  startingState:()=>({mode:'online',deck:[...makeDeck('pair'),...makeDeck('pair')],progress:game.initialize(),
    index:0,records:[],paused:false,phase:'question',event:'',feedback:'',
    answerOrder:shuffle([0,1,2,3]),reasonOrder:shuffle([0,1,2]),answer:null,reason:null}),
  onState(data){
    if(focus.open)focus.close();
    session={...data.state,paused:false};
    swapState(session,data.code);
    $('match').hidden=false;
    $('setup').hidden=true;
    $('restart').hidden=true;
    render();
  },
  onAccess(allowed){
    $('match').inert=session?.mode==='online'&&!allowed;
    $('solo').hidden=roomChannel?.joined()??false;
    $('pair').hidden=roomChannel?.joined()??false;
    onlineHandoff(allowed);
  },
  onLeave(){
    clearTimeout(passTimer);passFor='';
    if(focus.open)focus.close();
    session=undefined;
    $('match').hidden=true;
    $('match').inert=false;
    $('setup').hidden=false;
    $('restart').hidden=false;
  }
});
