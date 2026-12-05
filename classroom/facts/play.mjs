import {title, maxLevel, defaultSeconds, tracks, stageFor, createDeck, minimumFor, explanation, practiceFor, roundClock} from './facts.mjs?v=1';

const el = id => document.getElementById(id);
const block = Number(new URLSearchParams(location.search).get('block'));
const account = window.tomcatStudent;
const gradeApi = window.ClassroomGames;
const blocked = () => document.hidden || (window.tomcatPlayGate?.blocked() ?? true);
const scope = 'a:'+block;
const slot = 'facts';
const storageKey = 'fact-relay:'+block;
let save, track = 'course', round, ready = false, busy = false, lastTick = performance.now(), canCount = false;
let showingHelp = false, lastClock;

el('back').href = '../?block='+block;
el('track').append(...Object.entries(tracks).map(([id,label])=>new Option(label,id)));

function store() {
  account.set(slot,localStorage,storageKey,JSON.stringify(save));
}

function paint() {
  const level = track === 'course' ? save.level : 1;
  const practice = stageFor(track,level);
  const previous = save.scores[track];
  const waiting = save.rounds[track];
  const showRound = Boolean(round);
  el('track').disabled = !ready || showRound || busy;
  el('start').disabled = !ready || showRound || busy;
  el('start').textContent = waiting ? 'Resume round' : 'Start round';
  el('progress').textContent = (track === 'course' ? 'Level '+level+' of '+maxLevel+' · ' : '')+
    practice.label+' · Aim for '+minimumFor(practice)+' of '+practice.count+
    (previous ? ' · Last round: '+previous.correct+'/'+previous.total : '');
  el('round').hidden = !showRound;
  el('examples').hidden = showRound;
  if(!round && track === 'course' && level===15)el('division').open=true;
}

function showFact() {
  const fact = round.deck[round.index];
  el('round-heading').textContent = round.stage.label;
  el('counter').textContent = 'Fact '+(round.index+1)+' of '+round.deck.length+' · '+round.correct+' correct';
  el('prompt').textContent = fact.prompt;
  el('answer').value = round.pending?.value ?? '';
  el('answer').readOnly = Boolean(round.pending);
  el('check').textContent = round.pending ? 'Retry saving answer' : 'Check answer';
  el('feedback').textContent = '';
  el('answer-form').hidden = false;
  el('next').hidden = true;
  paint();
  tick();
  el('answer').focus();
}

function finish(timeUp) {
  const {stage,correct,index,deck} = round;
  const mastered = correct >= minimumFor(stage);
  const advanced = mastered && track==='course' && save.level<maxLevel;
  if(advanced)save.level++;
  save.scores[track] = {correct,total:deck.length};
  delete save.rounds[track];
  round = null;
  showingHelp = false;
  canCount = false;
  window.GameCoach.clear(el('feedback'));
  store();
  let next = 'Try another round when you’re ready.';
  if(advanced)next = 'Unlocked: '+stageFor(track,save.level).label+'.';
  else if(mastered && track==='course')next = 'You mastered Level 200. You can keep practicing here.';
  else if(mastered)next = 'You met the practice target.';
  el('result').textContent = (timeUp?'Time’s up. ':'Round complete. ')+correct+' correct out of '+deck.length+
    (index<deck.length?' ('+index+' attempted). ':'. ')+next;
  el('result').hidden = false;
  paint();
  el('start').focus();
}

function tick() {
  const now = performance.now();
  // Count only while the question is available, including the time spent entering the answer.
  if(round && round.left!==null && canCount && !blocked()){
    round.left = Math.max(0,round.left-(now-lastTick));
    if(round.left===0){finish(true);lastTick=now;return;}
  }
  lastTick = now;
  canCount = Boolean(round && !blocked() && !busy && !showingHelp && !round.pending);
  if(!round)return;
  const value = roundClock(round.left);
  if(value!==lastClock){
    lastClock=value;
    el('clock').textContent=value;
    el('clock-label').hidden=round.left===null;
    el('clock').toggleAttribute('data-low',round.left!==null && round.left<=10000);
  }
}

async function start() {
  if(!ready || blocked() || busy || round)return;
  busy = true;
  paint();
  try {
    if(!save.rounds[track]){
      const policy = await gradeApi.call('policy',{scope});
      if(blocked() || gradeApi.access(policy,slot)!=='open')return;
      const seconds = policy.games.facts?.seconds ?? defaultSeconds;
      const stage = stageFor(track,track==='course'?save.level:1);
      save.rounds[track] = {stage,deck:createDeck(stage),index:0,correct:0,left:seconds?seconds*1000:null};
    }
    round = save.rounds[track];
    el('result').hidden = true;
    store();
    if(round.index===round.deck.length)finish(false);
    else showFact();
  } catch {
    el('result').textContent = 'Could not load the class timer. Try again.';
    el('result').hidden = false;
  } finally {
    busy = false;
    paint();
    tick();
  }
}

function next() {
  if(!round || blocked())return;
  showingHelp = false;
  window.GameCoach.clear(el('feedback'));
  if(round.index===round.deck.length)finish(false);
  else showFact();
}

el('track').addEventListener('change',()=>{
  track = el('track').value;
  el('result').hidden=true;
  paint();
});
el('start').addEventListener('click',()=>void start());
el('next').addEventListener('click',next);
el('answer-form').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!round||busy||blocked())return;
  tick();
  if(!round)return;
  const fact = round.deck[round.index];
  const value = el('answer').value.trim().replace('−','-');
  round.pending ??= {id:crypto.randomUUID(),value};
  const {id,value:response} = round.pending;
  busy = true;
  el('check').disabled = true;
  el('answer').readOnly = true;
  tick();
  store();
  try {
    const grade = await gradeApi.call('fact_answer',{scope,game:slot,attempt:id,op:fact.op,left:fact.left,right:fact.right,response},
      account.sessionHeaders());
    window.tomcatReview.note({id,activity:title,standard:grade.standard,dok:1,prompt:grade.prompt,
      correct:grade.correct,response:grade.response,expected:grade.expected});
    round.index++;
    round.correct+=Number(grade.correct);
    delete round.pending;
    if(grade.correct){
      store();
      if(round.index===round.deck.length)finish(false);
      else showFact();
    }else{
      showingHelp = true;
      el('answer-form').hidden=true;
      el('next').hidden=false;
      el('feedback').textContent='Review the steps. The round timer is stopped during practice.';
      const parallel = practiceFor(fact);
      window.GameCoach.show(el('feedback'),{solution:explanation(fact),prompt:parallel.prompt,answer:parallel.answer,blocked});
      store();
    }
  } catch(error) {
    el('feedback').textContent=error.message+' Retry to save this answer.';
    el('check').textContent='Retry saving answer';
  } finally {
    busy = false;
    el('check').disabled = false;
    tick();
  }
});

el('try-division').addEventListener('submit',event=>{
  event.preventDefault();
  if(blocked())return;
  el('example-result').textContent=Number(el('example-answer').value)===5?
    'Correct. Five groups of 3 make 15 because 5 × 3 = 15.':
    'Count by threes to 15. How many jumps did that take?';
});

document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&round)store();
  canCount=false;
  tick();
});
document.addEventListener('tomcat-focus-departure',()=>{
  if(!round||round.pending||showingHelp||busy)return;
  const {deck,index}=round;
  if(index+1<deck.length)[deck[index],deck[index+1]]=[deck[index+1],deck[index]];
  showFact();
  store();
});
window.addEventListener('pagehide',()=>{ if(round)store(); });
setInterval(tick,100);

if(account){
  await account.ready;
  const person = account.account();
  if(person){
    try {save=JSON.parse(account.get(slot,localStorage,storageKey));}catch{}
    save ??= {level:1,rounds:{},scores:{}};
    ready=true;
    window.tomcatReview.requirePlayers(1,()=>{
      gradeApi.track(block,[person.firstName]);
      paint();
    });
  }
}
