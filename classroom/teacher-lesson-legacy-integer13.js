'use strict';
(()=>{
'use strict';
(() => {
  const endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/class-lock-in';
  const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
  const button=(label,action)=>{
    const node=Object.assign(el('button',label),{type:'button'});
    node.addEventListener('click',action);
    return node;
  };
  const field=(label,control)=>{const node=el('label',label);node.append(control);return node;};
  const letter=index=>'ABCDE'[index];
  const gradeText=(correct,possible)=>possible>0?correct+'/'+possible+' ('+Math.round(100*correct/possible)+'%)':'—';

  async function call(scope,action,data,headers,keepalive=false){
    const result=await fetch(endpoint,{
      method:'POST',cache:'no-store',keepalive,signal:AbortSignal.timeout(action==='draft_feedback'?42000:9000),
      headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({scope,action,...data})
    });
    const body=await result.json();
    if(!result.ok)throw Object.assign(Error(body.error||'Class Lock-In is unavailable.'),{status:result.status});
    return body;
  }

  function clock(root){
    let target=0,running=false,paused=0;
    function draw(){
      const seconds=Math.ceil((running?Math.max(0,target-performance.now()):paused)/1000);
      const value=String(seconds).padStart(2,'0')+' s';
      if(root.textContent!==value)root.textContent=value;
      return seconds;
    }
    const timer=setInterval(()=>{
      if(!root.isConnected){clearInterval(timer);return;}
      if(!root.hidden)draw();
    },120);
    return {
      update(state){
        const phase=state.phase;
        running=phase==='open';
        paused=phase==='paused'?state.timeLeft:0;
        target=performance.now()+(state.timeLeft||0);
        root.hidden=!['open','paused','closed'].includes(phase);
        draw();
      },
      open:()=>running&&draw()>0
    };
  }

  window.ClassLockIn={call,el,button,field,letter,clock,gradeText};
})();

'use strict';
const lockInThumbnail=new URL('thumbnails/class-lock-in.webp',document.currentScript.src).href;
window.initClassLockInStudent=({scope,headers,anchor,eligible,liveHost})=>{
  if(!scope||!anchor)return;
  const {call,el,button,letter,clock,gradeText}=window.ClassLockIn;
  const panel=el('details');panel.className='panel lock-in lock-in-student';panel.id='class-lock-in';
  const summary=el('summary');
  const thumbnail=Object.assign(el('img'),{
    src:lockInThumbnail,
    alt:'',width:112,height:63,loading:'lazy'
  });
  const summaryLabel=document.createTextNode(liveHost?'Teacher Lesson':'Class Lock-In');
  summary.append(thumbnail,summaryLabel);
  const title=el('h2'),prompt=el('p'),timer=el('output'),status=el('p'),feedback=el('p');
  status.setAttribute('role','status');
  timer.className='lock-in-clock';
  const count=clock(timer);
  const reasons=el('ul');
  reasons.className='lock-in-option-reasons';
  reasons.setAttribute('aria-label','Why each answer choice is correct or incorrect');
  reasons.hidden=true;
  const choices=el('div');choices.className='lock-in-choices';
  choices.setAttribute('role','group');choices.setAttribute('aria-label','Answer choices');
  const lock=button('Lock in answer',()=>void submit());
  const turnIn=button('Submit lesson work',()=>void submitLesson());
  const actions=el('div');actions.className='lock-in-actions';actions.append(lock,turnIn);
  const lessonBody=el('div');lessonBody.className='lock-in-play-surface';
  lessonBody.append(title,status,prompt,timer,choices,actions,reasons,feedback);
  panel.append(summary);
  let screen,screenButton;
  if(liveHost){
    screen=el('dialog');screen.className='lock-in lock-in-board lock-in-student-screen';
    screen.setAttribute('aria-label','Teacher Lesson full screen');
    screenButton=button('Open full-screen Teacher Lesson',()=>void openScreen());
    screenButton.setAttribute('aria-haspopup','dialog');
    const back=button('Back to dashboard',()=>screen.close());
    const bar=el('div');bar.className='lock-in-actions lock-in-screen-controls';bar.append(back);
    screen.append(bar);panel.append(screenButton);
    screen.addEventListener('close',()=>{
      if(document.fullscreenElement===screen)void document.exitFullscreen?.().catch(()=>{});
      screen.before(lessonBody);
    });
    async function openScreen(){
      if(!eligible()||bellworkPending()||screen.open)return;
      panel.open=true;screen.append(lessonBody);
      try{screen.showModal();}
      catch{screen.before(lessonBody);return;}
      try{await screen.requestFullscreen?.();}catch{/* Full-window fallback remains visible. */}
      void poll(true);
    }
    summary.addEventListener('click',event=>{
      if(bellworkPending()||!eligible())return;
      event.preventDefault();
      void openScreen();
    });
  }
  panel.append(lessonBody);
  if(screen)panel.append(screen);
  if(window.classroomLevelLink)panel.append(window.classroomLevelLink('lock-in',
    scope.startsWith('a:')?scope.slice(2):null,scope.startsWith('b:')?scope.slice(2):null));
  anchor.before(panel);
  let state={},key='',selected=null,signature='',busy=false,reading=false,lastJoin=0,message='',revision=0,left=null,reporting=false;
  let featuredRound='',lastRead=0,joinedRun='',joinRequested=false;
  const runOf=round=>(round||'').split(':')[0];
  const bellworkPending=()=>Boolean(liveHost&&document.documentElement.hasAttribute('data-bellwork-first'));
  const activePhase=phase=>['teach','open','paused','reveal','closed'].includes(phase);
  function present(result){
    if(!liveHost)return;
    const show=result.phase==='open'&&result.question&&result.timeLeft>0&&
      !result.locked&&!result.paused&&!result.frozen&&!result.submittedAt&&!bellworkPending();
    if(['teach','paused'].includes(result.phase)&&result.round&&!bellworkPending()){
      if(panel.parentNode!==liveHost){
        liveHost.append(panel);
        panel.open=true;
      }
    }
    if(show&&result.round&&featuredRound!==result.round){
      featuredRound=result.round;
      if(panel.parentNode!==liveHost)liveHost.append(panel);
      panel.open=true;
    }else if(result.phase==='setup'&&panel.parentNode===liveHost){
      anchor.before(panel);
    }
    const featured=panel.parentNode===liveHost&&activePhase(result.phase);
    summaryLabel.nodeValue=featured?'Teacher Lesson · Live':'Teacher Lesson';
  }

  const integerQuestion=q=>q?.responseType==='integer'||Number.isInteger(q?.numericAnswer);
  const integerCode=value=>{
   const text=String(value).trim();
   if(!/^[+-]?\d{1,5}$/.test(text))return null;
   const n=Number(text);
   return Number.isInteger(n)&&n>=-99999&&n<=99999?200000+n:null;
  };
  const isIntegerCode=value=>Number.isInteger(value)&&value>=100001&&value<=299999;
  const numericLabel=el('label','Type your integer answer ');
  const numericInput=Object.assign(el('input'),{type:'text',autocomplete:'off',spellcheck:false,maxLength:7});
  numericLabel.hidden=true;numericLabel.append(numericInput);choices.before(numericLabel);
  numericInput.addEventListener('input',()=>{
    if(!integerQuestion(state.question)||!count.open()||state.response!=null||busy)return;
    selected=integerCode(numericInput.value);
    message=selected===null&&numericInput.value.trim()?'Type a whole number without a decimal. Negative numbers are allowed.':'';
    paint();
    if(selected!==null&&liveHost&&joinedRun!==runOf(key)){joinRequested=true;void poll();}
  });
  const multiQuestion=q=>q?.selectCount===2||q?.answers?.length===2;
  const selectionReady=()=>integerQuestion(state.question)?isIntegerCode(selected):selected!==null&&(!multiQuestion(state.question)||
    state.question.choices.reduce((n,_choice,i)=>n+Number(Boolean((selected-32)&(1<<i))),0)===2);
  function paint(){
    const {phase,question,response,locked,paused,frozen}=state;
    const multiple=multiQuestion(question),numeric=integerQuestion(question);
    const correctIndexes=question?.answers??[question?.answer];
    title.textContent=state.title||(liveHost?'Teacher Lesson':'Class Lock-In');
    const blocked=locked||paused||frozen||left;
    const open=phase==='open'&&!blocked;
    const submitted=Boolean(state.submittedAt);
    const reveal=phase==='reveal'&&!blocked;
    status.textContent=message||(submitted?'Lesson submitted. '+state.submittedAnswers+
      (state.submittedAnswers===1?' answer turned in.':' answers turned in.'):locked?'This game is locked.':frozen?'Your work is frozen. Ask your teacher to unfreeze it.':
      left?'Reporting that the page lost focus…':paused||phase==='paused'?'Your teacher paused this round.':
      phase==='teach'?'Follow along with the teacher. Your answer choices will appear when the countdown starts.':
      phase==='closed'?'Time’s up. Wait for the answer reveal.':
      phase==='finished'?'Lesson complete. Your results were saved.':
      open?(response!=null?'Answer locked in.':(numeric?'Type your integer answer, then lock it in.':multiple?'Choose two answers, then lock them in.':'Choose an answer, then lock it in.')):
      reveal?'Answer revealed.':'Waiting for your teacher to start.');
    const visible=(open||reveal||phase==='closed')&&!blocked&&Boolean(question);
    prompt.textContent=visible?((multiple||numeric)&&question.number?'Question '+question.number+' · ':'')+question.prompt:'';
    if(!visible)timer.hidden=true;
    numericLabel.hidden=!(open&&numeric&&!submitted&&response==null);
    numericInput.disabled=!open||busy||submitted||response!=null;
    const nextSignature=JSON.stringify([key,visible,open,reveal,question?.choices,response,selected,busy,submitted,reveal?correctIndexes:null,reveal?question?.choiceFeedback:null,reveal?question?.explanation:null]);
    if(signature!==nextSignature){
      signature=nextSignature;
      choices.replaceChildren(...(visible?question.choices:[]).map((answer,index)=>{
        const option=button(letter(index)+'. '+answer,()=>{
          if(!open||!count.open()||state.response!=null||left||submitted)return;
          if(multiple){
            const mask=selected===null?0:selected-32;
            const picked=question.choices.filter((_value,i)=>mask&(1<<i)).length;
            if(!(mask&(1<<index))&&picked>=2){message='You can choose only two. Tap a selected choice to change it.';paint();return;}
            const toggled=mask^(1<<index);
            selected=toggled?32+toggled:null;
          }else selected=index;
          message='';paint();
          if(liveHost&&joinedRun!==runOf(key)){joinRequested=true;void poll();}
          choices.children[index]?.focus({preventScroll:true});
        });
        option.disabled=!open||response!=null||busy||submitted;
        if(reveal){
          if(correctIndexes.includes(index)){
            option.classList.add('lock-in-correct');
            option.append(el('span',' · Correct answer'));
          }
        }else option.setAttribute('aria-pressed',String(multiple?((selected!==null&&Boolean((selected-32)&(1<<index)))||response?.split(' + ').includes(letter(index)+'. '+answer)||false):selected===index||response===answer));
        return option;
      }));
      reasons.hidden=!(reveal&&question&&!numeric);
      reasons.replaceChildren(...(reveal&&question?question.choices.map((choice,index)=>{
        const correct=correctIndexes.includes(index);
        const note=question.choiceFeedback?.[index]||(correct?question.explanation:'');
        const row=el('li');
        row.append(el('strong',letter(index)+'. '+choice+' · '+(correct?'Correct':'Incorrect')));
        if(note)row.append(el('p',note));
        else if(!correct&&question.explanation)row.append(el('p',question.explanation));
        return row;
      }):[]));
    }
    lock.hidden=!open||response!=null||!question||submitted;
    turnIn.hidden=!key||!state.canSubmitLesson||submitted;
    turnIn.disabled=busy;
    lock.textContent=multiple?'Lock in both answers':'Lock in answer';
    lock.disabled=!selectionReady()||busy||!count.open();
    if(reveal&&question){
      const expected=numeric?String(question.numericAnswer??''):correctIndexes.map(i=>multiple?letter(i)+'. '+question.choices[i]:question.choices[i]).join(' + ');
      feedback.textContent=(response==null?'':'You chose '+response+'. ')+(multiple?'Correct answers: ':'Correct answer: ')+expected+'.'+
        ((multiple||numeric)&&question.explanation?' '+question.explanation:'');
    }
    else if(phase==='finished'&&state.grade?.possible>0){
      const {correct,answered,possible}=state.grade;
      feedback.textContent='Final grade: '+gradeText(correct,possible)+' · '+(possible-answered)+' unanswered';
    }else feedback.textContent='';
  }
  function update(result){
    const next=result.round||'';
    if(key!==next){key=next;selected=null;left=null;numericInput.value='';window.GameCoach.clear(feedback);}
    state=result;message='';
    present(result);
    count.update(result);paint();
    if(state.phase==='reveal'&&!state.locked&&!state.frozen&&!state.paused&&state.question&&!multiQuestion(state.question)&&!integerQuestion(state.question)&&state.response!=null){
      const expected=state.question.choices[state.question.answer];
      if(state.response!==expected&&!feedback.nextElementSibling?.classList.contains('game-coach')){
        window.GameCoach.show(feedback,{
          solution:state.question.choiceFeedback?.[state.question.answer]||state.question.explanation||'The correct answer is '+expected+'. Compare it with the other choices using the question.',
          prompt:state.question.prompt,choices:state.question.choices,answer:expected,rework:true,
          blocked:()=>!panel.open||state.phase!=='reveal'||state.frozen||state.paused||state.locked
        });
      }
    }else window.GameCoach.clear(feedback);
  }
  async function submit(){
    if(busy||!eligible()||!count.open()||left||state.frozen||state.locked||state.paused||
      !selectionReady()||state.response!=null||!key||state.submittedAt)return;
    busy=true;revision++;paint();
    const round=key,choice=selected;
    try{
      if(liveHost&&joinedRun!==runOf(round)){
        const joined=await call(scope,'join',{},headers());
        if(joined.round!==round||joined.phase!=='open'||joined.locked||joined.paused||joined.frozen||joined.submittedAt){
          update(joined);
          message='This question is no longer open for answers.';
          return;
        }
        joinedRun=runOf(round);joinRequested=false;
      }
      update(await call(scope,'answer',{round,choice},headers()));
    }catch(error){message=error.message;}
    finally{busy=false;paint();void poll();}
  }
  async function submitLesson(){
    if(busy||!eligible()||!key||!state.canSubmitLesson||state.submittedAt)return;
    if(!window.confirm('Turn in your work now? You can submit with unanswered questions. Your answers will be locked after you submit.'))return;
    const round=key;
    const choice=state.response==null&&count.open()&&!left&&!state.frozen&&!state.paused&&!state.locked&&selectionReady()?selected:null;
    busy=true;revision++;message='';paint();
    try{
      const result=await call(scope,'submit_lesson',{lessonRun:round.split(':')[0],round,choice},headers());
      left=null;update(result);
    }catch(error){message=error.message;paint();}
    finally{busy=false;paint();}
  }
  async function reportDeparture(round){
    if(reporting)return;
    reporting=true;
    try{
      const result=await call(scope,'away',{round},headers(),true);
      if(left!==round)return;
      left=null;update(result);
    }catch(error){
      if(left!==round)return;
      if(error.status===409)left=null;
      message=error.status===409?'':'Waiting to report the focus change. Keep this tab open.';
      paint();
    }finally{reporting=false;}
  }
  function away(){
    if(!eligible()||!panel.open||(liveHost&&joinedRun!==runOf(key))||state.submittedAt||!state.focus||state.response!=null||state.frozen||left||state.phase!=='open'||!count.open())return;
    left=key;revision++;paint();
    void reportDeparture(left);
  }
  async function poll(force=false){
    if((!liveHost&&!panel.open)||!eligible()||reading||busy||document.hidden||bellworkPending())return;
    const now=Date.now();
    if(liveHost&&!force&&!joinRequested&&!activePhase(state.phase)&&now-lastRead<3500)return;
    if(left){await reportDeparture(left);return;}
    reading=true;lastRead=now;
    const version=revision;
    const join=liveHost
      ? panel.open&&joinRequested&&activePhase(state.phase)&&joinedRun!==runOf(key)
      : !state.phase||['setup','finished'].includes(state.phase)||now-lastJoin>10000;
    try{
      const result=await call(scope,join?'join':'status',{},headers());
      if(version!==revision)return;
      if(join){
        lastJoin=Date.now();
        if(liveHost&&activePhase(result.phase)){joinedRun=runOf(result.round);joinRequested=false;}
      }
      update(result);
    }catch(error){if(version===revision){message=error.message;state={};count.update(state);paint();}}
    finally{reading=false;}
  }
  summary.addEventListener('click',()=>{
    if(liveHost&&!panel.open&&activePhase(state.phase)&&joinedRun!==runOf(key))joinRequested=true;
  });
  panel.addEventListener('toggle',()=>{
    if(panel.open){lastJoin=0;void poll(true);}
    else if(liveHost)joinRequested=false;
  });
  if(liveHost){
    document.addEventListener('classroom-bellwork-gate',()=>{
      if(bellworkPending()&&screen?.open)screen.close();
      void poll(true);
    });
    void poll(true);
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)away();
    else void poll(true);
  });
  setInterval(poll,1250);
  paint();
};

'use strict';
(()=>{
const host=document.getElementById('student-live-teacher-lesson'), slot=document.getElementById('student-lesson-anchor'), notice=document.getElementById('student-lesson-notice');
const account=window.tomcatStudent;if(!host||!slot||!notice)return;
const block=Number(new URLSearchParams(location.search).get('block')||1);
let mounted=false;
function sync(){
 const student=account?.account?.(), signedIn=Boolean(student&&Number(student.block)===block&&!student.needsPassword);
 const waiting=document.documentElement.hasAttribute('data-bellwork-first');
 if(signedIn&&!mounted&&typeof window.initClassLockInStudent==='function'){
  window.initClassLockInStudent({scope:'a:'+block,headers:()=>account.sessionHeaders(),anchor:slot,liveHost:host,
   eligible:()=>{const current=account.account();return Boolean(current&&!current.needsPassword&&Number(current.block)===block);}});
  mounted=Boolean(host.querySelector('#class-lock-in'));
 }
 const panel=host.querySelector('#class-lock-in');
 if(panel)panel.hidden=!signedIn||waiting;
 notice.hidden=Boolean(panel&&signedIn&&!waiting);
 notice.textContent=!signedIn?'Sign in above to join your class’s Teacher Lesson.':waiting?'Finish Bellwork first. Then your Teacher Lesson will be here.':'Your Teacher Lesson will show here when your teacher is ready.';
}
document.addEventListener('classroom-student-session',sync);
document.addEventListener('classroom-bellwork-gate',sync);
Promise.resolve(account?.ready).then(sync,sync);sync();
})();

})();
