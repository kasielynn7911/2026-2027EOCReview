import { mountRoom } from '../remote-room.mjs?v=2';
import { addQuestionVariants, replaceReviewForm, reviewQuestion } from '../review-deck.mjs?v=3';
import { Chess } from './chess-engine.mjs';
import { groups } from './questions.mjs';

await window.tomcatStudent?.ready;

const $ = id => document.getElementById(id);
const block = new URLSearchParams(location.search).get('block');
$('class-link').href = '../?block=' + (['1', '3', '4', '5'].includes(block) ? block : '1');
const storageKey = 'algebra-checkmate:' + (block || 'direct');
const symbols = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const material = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const chess = new Chess();
const squares = [];
const files = 'abcdefgh';
const focus = $('focus');
const promotion = $('promotion');
let pendingPromotion = [];
let selected = '';
let timer;
let state, roomChannel;
const canInteract=()=>!window.tomcatPlayGate?.blocked()&&!state.paused&&(state.mode!=='online'||roomChannel.canAct());
function postRoom(next=false){
  if(state.mode==='online')return roomChannel.submit({...state,moves:chess.history()},next);
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeDeck() {
  const order = shuffle(groups.map((_, index) => index));
  const levels = order.map(() => Math.random() < .5 ? 0 : 1);
  const deck = [0, 1].flatMap(round => order.map((group, index) => [group, levels[index] ^ round]));
  return addQuestionVariants(deck, block || '1');
}

function colorName(color) {
  return color === 'w' ? 'White' : 'Black';
}

function save() {
  if(state.mode!=='online')try { const value=JSON.stringify({ ...state, moves: chess.history() }); if(window.tomcatStudent)window.tomcatStudent.set('chess',sessionStorage,storageKey,value);else sessionStorage.setItem(storageKey,value); } catch {}
}

function question() {
  const slot = state.deck[state.index % state.deck.length];
  const [group, level] = slot;
  const [standard] = groups[group];
  const [prompt, options, explanation, reason] = reviewQuestion(groups, slot);
  return { standard, level: level + 2, prompt, options, explanation, reason };
}

function fillChoices(root, name, options, order, saved) {
  root.replaceChildren(...order.map(index => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    label.className = 'option';
    input.type = 'radio';
    input.name = name;
    input.value = index;
    input.required = true;
    input.checked = saved === index;
    label.append(input, document.createTextNode(options[index]));
    return label;
  }));
}

function nextQuestion() {
  if (chess.isGameOver()) {
    state.phase = 'over';
  } else {
    state.index += 1;
    if (state.index > 0 && state.index % state.deck.length === 0) state.deck = makeDeck();
    state.phase = 'question';
    state.answerOrder = shuffle([0, 1, 2, 3]);
    state.reasonOrder = shuffle([0, 1, 2]);
    state.answer = null;
    state.reason = null;
    state.feedback = '';
  }
  renderChallenge();
  renderBoard();
  save();
}

function renderChallenge() {
  const { standard, level, prompt, options, reason } = question();
  const active = state.phase === 'question';
  $('challenge').textContent = state.phase === 'over' ? 'Match complete' : 'Algebra challenge';
  $('standard').textContent = state.phase === 'over' ? '' : standard + ' · DOK ' + level;
  $('score').textContent = state.correct + ' / ' + state.attempts + ' correct';
  $('coverage').textContent = state.covered.length + ' / ' + groups.length + ' standards practiced';
  $('question-form').hidden = !active;
  $('reason-field').hidden = !reason;
  $('reason-field').disabled = !reason;
  $('prompt').textContent = prompt;
  fillChoices($('answers'), 'answer', options, state.answerOrder, state.answer);
  if (reason) {
    $('reason-prompt').textContent = reason[0];
    fillChoices($('reasons'), 'reason', reason[1], state.reasonOrder, state.reason);
  } else $('reasons').replaceChildren();
  $('feedback').textContent = state.feedback;
  $('computer-turn').hidden = state.phase !== 'miss';
  if (state.phase !== 'miss') window.GameCoach.clear($('feedback'));
}

function canMove() {
  return state?.phase === 'move' && canInteract();
}

function renderBoard() {
  const last = chess.history({ verbose: true }).at(-1);
  const targets = selected && canMove() ? chess.moves({ square: selected, verbose: true }).map(move => move.to) : [];
  const turn = colorName(chess.turn());
  if (chess.isCheckmate()) $('side').textContent = (turn === 'White' ? 'Black' : 'White') + ' wins by checkmate';
  else if (chess.isStalemate()) $('side').textContent = 'Draw by stalemate';
  else if (chess.isDraw()) $('side').textContent = 'Game drawn';
  else $('side').textContent = turn + ' to move';
  const hints = {
    question: 'Answer to unlock a move.',
    move: 'Select a piece, then a highlighted square.',
    miss: 'The computer will make this side’s move.',
    computer: 'The computer is choosing a move…',
    over: 'Start a new match to play again.',
  };
  $('position-status').textContent = (chess.inCheck() && !chess.isGameOver() ? turn + ' is in check. ' : '') + hints[state.phase];
  $('notation').textContent = chess.pgn().replace(/^\s*(?:\[[^\n]*\]\s*)+/, '').trim() || 'No moves yet.';
  for (const square of squares) {
    const key = square.dataset.square;
    const piece = chess.get(key);
    square.textContent = piece ? symbols[piece.type] : '';
    square.setAttribute('aria-label', key + (piece ? ' ' + colorName(piece.color) + ' ' + names[piece.type] : ' empty'));
    square.setAttribute('aria-pressed', String(key === selected));
    square.classList.toggle('white', piece?.color === 'w');
    square.classList.toggle('black', piece?.color === 'b');
    square.classList.toggle('last', last?.from === key || last?.to === key);
    square.classList.toggle('selected', key === selected);
    square.classList.toggle('target', targets.includes(key));
    square.classList.toggle('capture', targets.includes(key) && Boolean(piece));
  }
}

function animateMove() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const move = chess.history({ verbose: true }).at(-1);
  if (!move) return;
  const from = squares.find(square => square.dataset.square === move.from).getBoundingClientRect();
  const to = squares.find(square => square.dataset.square === move.to);
  const destination = to.getBoundingClientRect();
  const piece = document.createElement('span');
  piece.textContent = to.textContent;
  to.replaceChildren(piece);
  piece.animate([
    { transform: 'translate(' + (from.left - destination.left) + 'px,' + (from.top - destination.top) + 'px)' },
    { transform: 'translate(0,0)' },
  ], { duration: 200, easing: 'ease-out' });
}

function rate(color) {
  if (chess.isCheckmate()) return chess.turn() === color ? -100000 : 100000;
  if (chess.isDraw()) return 0;
  return chess.board().flat().reduce((sum, piece) => {
    if (!piece) return sum;
    const center = 7 - Math.abs(files.indexOf(piece.square[0]) - 3.5) - Math.abs(Number(piece.square[1]) - 4.5);
    const value = material[piece.type] + (piece.type === 'k' ? 0 : center * (piece.type === 'p' ? 3 : 2));
    return sum + value * (piece.color === color ? 1 : -1);
  }, 0);
}

function computerMove() {
  const color = chess.turn();
  let bestValue = -Infinity;
  let best;
  for (const move of chess.moves({ verbose: true })) {
    chess.move(move);
    let value = rate(color);
    if (!chess.isGameOver()) {
      value = Infinity;
      for (const reply of chess.moves({ verbose: true })) {
        chess.move(reply);
        value = Math.min(value, rate(color));
        chess.undo();
        if (value < bestValue) break;
      }
    }
    chess.undo();
    if (value > bestValue) { bestValue = value; best = move; }
  }
  if (best) chess.move(best);
}

function stopComputer() {
  clearTimeout(timer);
  timer = undefined;
}

function scheduleComputer() {
  stopComputer();
  if (state.paused || state.phase !== 'computer') return;
  timer = setTimeout(() => {
    if (state.paused || state.phase !== 'computer') return;
    computerMove();
    afterMove();
  }, 400);
}

function afterMove() {
  selected = '';
  if (chess.isGameOver() || state.mode === 'pair' || state.mode==='online' || chess.turn() === 'w') {
    nextQuestion();
  } else {
    state.phase = 'computer';
    renderChallenge();
    renderBoard();
    save();
    scheduleComputer();
  }
  animateMove();
  postRoom(state.phase==='question');
}

function selectSquare(key) {
  if (!canMove() || promotion.open) return;
  const piece = chess.get(key);
  if (piece?.color === chess.turn()) {
    selected = selected === key ? '' : key;
    renderBoard();
    return;
  }
  if (!selected) return;
  const moves = chess.moves({ square: selected, verbose: true }).filter(move => move.to === key);
  if (moves.length > 1) {
    pendingPromotion = moves;
    promotion.returnValue = '';
    promotion.showModal();
  } else if (moves.length) {
    chess.move(moves[0]);
    afterMove();
  }
}

for (let rank = 8; rank >= 1; rank--) {
  for (const [fileIndex, file] of [...files].entries()) {
    const square = document.createElement('button');
    square.type = 'button';
    square.className = 'square ' + ((rank + fileIndex) % 2 === 0 ? 'light' : 'dark');
    square.dataset.square = file + rank;
    square.tabIndex = squares.length ? -1 : 0;
    if (rank === 1 || fileIndex === 0) square.dataset.coordinate = rank === 1 ? file + (fileIndex === 0 ? '1' : '') : rank;
    square.addEventListener('click', () => selectSquare(square.dataset.square));
    square.addEventListener('focus', () => {
      for (const item of squares) item.tabIndex = item === square ? 0 : -1;
    });
    $('board').append(square);
    squares.push(square);
  }
}
$('board').addEventListener('keydown', event => {
  const index = squares.indexOf(event.target);
  if (index < 0) return;
  const column = index % 8;
  const target = { ArrowLeft: column > 0 ? index - 1 : index, ArrowRight: column < 7 ? index + 1 : index,
    ArrowUp: index >= 8 ? index - 8 : index, ArrowDown: index < 56 ? index + 8 : index }[event.key];
  if (target === undefined) return;
  event.preventDefault();
  squares[target].focus();
});


const questionSwapKey=storageKey+':question-swap';
function swapState(next, roomCode) {
  try {
    const swapped=JSON.parse(sessionStorage.getItem(questionSwapKey)||'null');
    if(swapped?.code===roomCode&&swapped.index===next.index&&next.phase==='question'){
      next.deck=[...next.deck];
      next.deck[next.index % next.deck.length]=swapped.slot;
      Object.assign(next,swapped.choices);
    }
  }catch{}
}

document.addEventListener('tomcat-focus-departure',()=>{
  if(state?.phase!=='question')return;
  const room=roomChannel?.current();
  if(state.mode==='online'&&(!room||room.turn!==room.seat))return;
  const index=state.index % state.deck.length;
  const slot=replaceReviewForm(groups,state.deck[index]);
  state.deck=[...state.deck];
  state.deck[index]=slot;
  const choices={answer:null,reason:null,answerOrder:shuffle([0,1,2,3]),
    reasonOrder:shuffle([0,1,2]),feedback:'A new question replaced the one that was open when you left.'};
  Object.assign(state,choices);
  if(room)try{sessionStorage.setItem(questionSwapKey,JSON.stringify({code:room.code,index:state.index,slot,choices}));}catch{}
  renderChallenge();
  save();
});

$('question-form').addEventListener('change', () => {
  if (!state || !canInteract()) return;
  const answers = new FormData($('question-form'));
  state.answer = answers.has('answer') ? Number(answers.get('answer')) : null;
  state.reason = answers.has('reason') ? Number(answers.get('reason')) : null;
  save();
});
$('question-form').addEventListener('submit', event => {
  event.preventDefault();
  if (state.phase !== 'question' || !canInteract()) return;
  const data = new FormData(event.currentTarget);
  const q = question();
  const right = data.get('answer') === '0' && (!q.reason || data.get('reason') === '0');
  const response = [q.options[Number(data.get('answer'))], q.reason?.[1][Number(data.get('reason'))]].filter(Boolean).join(' · ');
  window.tomcatReview?.note({activity:'Algebra Checkmate',standard:q.standard,dok:q.level,prompt:q.prompt,
    response,expected:[q.options[0],q.reason?.[1][0]].filter(Boolean).join(' · '),correct:right},
    state.mode==='pair'&&chess.turn()==='b'?1:0);
  state.attempts += 1;
  if (right) state.correct += 1;
  if (!state.covered.includes(q.standard)) state.covered.push(q.standard);
  state.phase = right ? 'move' : 'miss';
  state.feedback = (right ? 'Correct. Your move! ' : 'The computer takes this move. ') + q.explanation;
  renderChallenge();
  renderBoard();
  save();
  postRoom();
  if (right) squares.find(square => square.tabIndex === 0)?.focus();
  else {
    const slot = state.deck[state.index % state.deck.length];
    const [practicePrompt, practiceOptions, practiceHint] = reviewQuestion(groups, replaceReviewForm(groups, slot));
    window.GameCoach.show($('feedback'), {
      solution:q.explanation+' The answer is '+q.options[0]+'.'+(q.reason?' '+q.reason[1][0]:''),
      prompt:practicePrompt, choices:practiceOptions, answer:practiceOptions[0], hint:practiceHint,
      blocked:()=>!canInteract()
    });
  }
});
$('computer-turn').addEventListener('click', () => {
  if (state.phase !== 'miss' || !canInteract()) return;
  if(state.mode==='online'){
    computerMove();
    afterMove();
    return;
  }
  state.phase = 'computer';
  renderChallenge();
  renderBoard();
  save();
  scheduleComputer();
});

promotion.addEventListener('close', () => {
  const move = pendingPromotion.find(item => item.promotion === promotion.returnValue);
  pendingPromotion = [];
  if (move && canMove()) { chess.move(move); afterMove(); }
});

function start(mode) {
  chess.reset();
  selected = '';
  state = { mode, deck: makeDeck(), index: -1, attempts: 0, correct: 0, covered: [], paused: false };
  $('setup').hidden = true;
  $('match').hidden = false;
  nextQuestion();
  $('match').scrollIntoView({ block: 'start' });
}
for (const button of document.querySelectorAll('[data-start]')) button.addEventListener('click', () => {
  const mode=button.dataset.start;
  if(window.tomcatReview)window.tomcatReview.requirePlayers(mode==='pair'?2:1,()=>start(mode));
  else start(mode);
});
$('restart').addEventListener('click', () => {
  if (state.phase !== 'over' && !confirm('End this match and return to match selection?')) return;
  stopComputer();
  try { if(window.tomcatStudent)window.tomcatStudent.set('chess',sessionStorage,storageKey,null);else sessionStorage.removeItem(storageKey); } catch {}
  state = undefined;
  $('match').hidden = true;
  $('setup').hidden = false;
});

function pause() {
  if (!state || state.phase === 'over' || state.paused) return;
  state.paused = true;
  stopComputer();
  if (promotion.open) promotion.close();
  focus.showModal();
  save();
}
focus.addEventListener('cancel', event => event.preventDefault());
$('resume').addEventListener('click', () => {
  if (document.hidden) return;
  state.paused = false;
  focus.close();
  renderBoard();
  save();
  scheduleComputer();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

try {
  const cached = JSON.parse((window.tomcatStudent ? window.tomcatStudent.get('chess',sessionStorage,storageKey) : sessionStorage.getItem(storageKey)) || 'null');
  if (cached) {
    for (const move of cached.moves) chess.move(move);
    state = cached;
    renderChallenge();
    renderBoard();
    $('setup').hidden = true;
    $('match').hidden = false;
    if (state.paused) focus.showModal();
    else scheduleComputer();
  }
} catch {
  chess.reset();
  state = undefined;
  try { if(window.tomcatStudent)window.tomcatStudent.set('chess',sessionStorage,storageKey,null);else sessionStorage.removeItem(storageKey); } catch {}
}

roomChannel=mountRoom({setup:$('setup'),game:'chess',block:block||'1',
  startingState:()=>({mode:'online',deck:makeDeck(),index:0,attempts:0,correct:0,covered:[],
    paused:false,phase:'question',answerOrder:shuffle([0,1,2,3]),reasonOrder:shuffle([0,1,2]),answer:null,reason:null,feedback:'',moves:[]}),
  onState(data){
    if(focus.open)focus.close();
    if(promotion.open){pendingPromotion=[];promotion.close();}
    stopComputer();
    const hadMoves=chess.history().length;
    selected='';
    chess.reset();
    for(const move of data.state.moves)chess.move(move);
    state={...data.state,paused:false};
    swapState(state,data.code);
    $('match').hidden=false;
    $('setup').hidden=true;
    $('restart').hidden=true;
    renderChallenge();
    renderBoard();
    if(chess.history().length>hadMoves)animateMove();
  },
  onAccess(allowed){
    $('match').inert=state?.mode==='online'&&!allowed;
    for(const button of $('setup').querySelectorAll('[data-start]'))button.hidden=roomChannel?.joined()??false;
  },
  onLeave(){
    if(focus.open)focus.close();
    stopComputer();chess.reset();state=undefined;
    $('match').hidden=true;
    $('match').inert=false;
    $('setup').hidden=false;
    $('restart').hidden=false;
  }
});
