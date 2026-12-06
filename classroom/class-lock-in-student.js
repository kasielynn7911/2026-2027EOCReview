'use strict';
const lockInThumbnail=new URL('thumbnails/class-lock-in.webp',document.currentScript.src).href;
window.initClassLockInStudent=({scope,headers,anchor,eligible})=>{
  if(!scope||!anchor)return;
  const {call,el,button,letter,clock,gradeText}=window.ClassLockIn;
  const panel=el('details');panel.className='panel lock-in lock-in-student';panel.id='class-lock-in';
  const summary=el('summary');
  const thumbnail=Object.assign(el('img'),{
    src:lockInThumbnail,
    alt:'',width:112,height:63,loading:'lazy'
  });
  summary.append(thumbnail,document.createTextNode('Class Lock-In'));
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
  panel.append(summary,title,status,prompt,timer,choices,actions,reasons,feedback);
  if(window.classroomLevelLink)panel.append(window.classroomLevelLink('lock-in',
    scope.startsWith('a:')?scope.slice(2):null,scope.startsWith('b:')?scope.slice(2):null));
  anchor.before(panel);
  let state={},key='',selected=null,signature='',busy=false,reading=false,lastJoin=0,message='',revision=0,left=null,reporting=false;

  function paint(){
    const {phase,question,response,locked,paused,frozen}=state;
    title.textContent=state.title||'Class Lock-In';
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
      open?(response!=null?'Answer locked in.':'Choose an answer, then lock it in.'):
      reveal?'Answer revealed.':'Waiting for your teacher to start.');
    const visible=(open||reveal||phase==='closed')&&!blocked&&Boolean(question);
    prompt.textContent=visible?question.prompt:'';
    if(!visible)timer.hidden=true;
    const nextSignature=JSON.stringify([key,visible,open,reveal,question?.choices,response,selected,busy,submitted,reveal?question?.answer:null,reveal?question?.choiceFeedback:null,reveal?question?.explanation:null]);
    if(signature!==nextSignature){
      signature=nextSignature;
      choices.replaceChildren(...(visible?question.choices:[]).map((answer,index)=>{
        const option=button(letter(index)+'. '+answer,()=>{
          if(!open||!count.open()||state.response!=null||left||submitted)return;
          selected=index;message='';paint();
          choices.children[index]?.focus({preventScroll:true});
        });
        option.disabled=!open||response!=null||busy||submitted;
        if(reveal){
          if(index===question.answer){
            option.classList.add('lock-in-correct');
            option.append(el('span',' · Correct answer'));
          }
        }else option.setAttribute('aria-pressed',String(selected===index||response===answer));
        return option;
      }));
      reasons.hidden=!(reveal&&question);
      reasons.replaceChildren(...(reveal&&question?question.choices.map((choice,index)=>{
        const correct=index===question.answer;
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
    lock.disabled=selected===null||busy||!count.open();
    if(reveal&&question)feedback.textContent=response==null?
      'Correct answer: '+question.choices[question.answer]+'.':
      'You chose '+response+'.'+(response===question.choices[question.answer]?' Correct.':''); 
    else if(phase==='finished'&&state.grade?.possible>0){
      const {correct,answered,possible}=state.grade;
      feedback.textContent='Final grade: '+gradeText(correct,possible)+' · '+(possible-answered)+' unanswered';
    }else feedback.textContent='';
  }
  function update(result){
    const next=result.round||'';
    if(key!==next){key=next;selected=null;left=null;window.GameCoach.clear(feedback);}
    state=result;message='';
    count.update(result);paint();
    if(state.phase==='reveal'&&!state.locked&&!state.frozen&&!state.paused&&state.question&&state.response!=null){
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
      selected===null||state.response!=null||!key||state.submittedAt)return;
    busy=true;revision++;paint();
    const round=key;
    try{
      update(await call(scope,'answer',{round,choice:selected},headers()));
    }catch(error){message=error.message;}
    finally{busy=false;paint();void poll();}
  }
  async function submitLesson(){
    if(busy||!eligible()||!key||!state.canSubmitLesson||state.submittedAt)return;
    if(!window.confirm('Turn in your work now? You can submit with unanswered questions. Your answers will be locked after you submit.'))return;
    const round=key;
    const choice=state.response==null&&count.open()&&!left&&!state.frozen&&!state.paused&&!state.locked?selected:null;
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
    if(!eligible()||!panel.open||state.submittedAt||!state.focus||state.response!=null||state.frozen||left||state.phase!=='open'||!count.open())return;
    left=key;revision++;paint();
    void reportDeparture(left);
  }
  async function poll(){
    if(!panel.open||!eligible()||reading||busy||document.hidden)return;
    if(left){await reportDeparture(left);return;}
    reading=true;
    const version=revision,join=!state.phase||['setup','finished'].includes(state.phase)||Date.now()-lastJoin>10000;
    try{
      const result=await call(scope,join?'join':'status',{},headers());
      if(version!==revision)return;
      if(join)lastJoin=Date.now();
      update(result);
    }catch(error){if(version===revision){message=error.message;state={};count.update(state);paint();}}
    finally{reading=false;}
  }
  panel.addEventListener('toggle',()=>{
    if(panel.open){lastJoin=0;void poll();}
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)away();
    else void poll();
  });
  setInterval(poll,1250);
  paint();
};
