'use strict';
window.initClassLockInTeacher=({headers,signedIn,classes,scopeFor,anchor,generate})=>{
  if(!anchor||!classes)return;
  const {call,el,button,field,letter,clock,gradeText}=window.ClassLockIn;
  const {parse,encode}=window.ClassroomQuestionImport;
  const readQuestions=()=>parse(questions.value,{lesson:true});
  const writeQuestions=items=>{questions.value=encode(items,{lesson:true});};
  const pdf=()=>import('./lesson-pdf.mjs?v=1');
  const actions=(...children)=>{const group=el('div');group.className='lock-in-actions';group.append(...children);return group;};
  const panel=el('details');panel.id='teacher-lesson';panel.className='panel lock-in';
  const classSelect=el('select');
  const editor=el('details');editor.className='lock-in-editor';
  const title=Object.assign(el('input'),{maxLength:120,placeholder:'Lesson title'});
  const seconds=Object.assign(el('input'),{type:'number',min:'10',max:'59',step:'1',value:'45'});
  const lesson=Object.assign(el('textarea'),{rows:5,maxLength:24000,placeholder:'Learning target, example, or discussion notes'});
  const questions=Object.assign(el('textarea'),{rows:6,maxLength:850000,placeholder:'Question,Choice A,Choice B,Choice C,Choice D,Answer (A–D),Standard,Explanation'});
  const lessonFile=Object.assign(el('input'),{type:'file',accept:'.txt,.md,.pdf,image/*'});
  const questionFile=Object.assign(el('input'),{type:'file',accept:'.pdf,.csv,.tsv,.json,.txt'});
  const keyFile=Object.assign(el('input'),{type:'file',accept:'.pdf,.txt'});
  const answerKey=el('details');
  answerKey.className='lock-in-answer-key';
  answerKey.id='lesson-answer-key';
  const keyList=el('div'),keyStatus=el('p');
  keyStatus.setAttribute('role','status');
  const uploadStatus=el('p');uploadStatus.setAttribute('role','status');
  const notice=el('p');notice.setAttribute('role','status');
  const live=el('div'),board=el('dialog');
  board.className='lock-in lock-in-board';board.setAttribute('aria-label','Promethean board presentation');
  const boardTitle=el('h2'),boardMode=el('p'),boardNotes=el('p'),boardQuestion=el('h3'),boardTime=el('output');
  const boardChoices=el('ol'),boardAnswer=el('p'),boardMedia=el('div');
  boardTime.className='lock-in-clock';boardChoices.className='lock-in-choices';
  boardNotes.className='lock-in-notes';
  boardMedia.className='lock-in-media';
  const boardClock=clock(boardTime);
  const statuses={
    setup:'Prepare your lesson',teach:'Teach and discuss',open:'Choose and lock in an answer',
    paused:'Timer paused',closed:'Time’s up',reveal:'Answer reveal',finished:'Lesson complete'
  };
  let scope='',state={},dirty=false,busy=false,reading=false,revision=0,media=null,lastReport='',lastBoard='',requestOwnToken=0;
  const mediaByClass=new Map();

  function syncClasses(){
    const options=[...classes.options].filter(option=>{
      const scope=scopeFor(option.value);
      return /^a:(1|3|4|5)$/.test(scope)||/^b:[a-f0-9-]{36}$/i.test(scope);
    });
    const current=classSelect.value;
    classSelect.replaceChildren(...options.map(option=>new Option(option.textContent,option.value)));
    if(options.some(option=>option.value===current))classSelect.value=current;
    else if(options.some(option=>option.value===classes.value))classSelect.value=classes.value;
    else if(options.length)classSelect.selectedIndex=0;
  }
  function selectClass(){
    scope=classSelect.value?scopeFor(classSelect.value):'';
    media=mediaByClass.get(scope)||null;
    state={};dirty=false;lastBoard='';lastReport='';revision++;
    title.value=lesson.value=questions.value='';seconds.value='45';
    lessonFile.value=questionFile.value=keyFile.value='';boardMedia.replaceChildren();
    keyStatus.textContent='';keyList.replaceChildren();answerKey.open=false;
    report.replaceChildren();notice.textContent='';uploadStatus.textContent='';
    if(scope){paint();void poll();}
  }
  function material(){
    if(!media){boardMedia.replaceChildren();return;}
    const current=boardMedia.firstElementChild;
    if(current?.dataset.url===media.url)return;
    const node=el(media.image?'img':'object');node.dataset.url=media.url;
    if(media.image){node.src=media.url;node.alt='Uploaded lesson visual';}
    else{
      node.data=media.url;node.type='application/pdf';
      node.append(Object.assign(el('a','Open the uploaded lesson PDF'),{href:media.url,target:'_blank',rel:'noopener'}));
    }
    boardMedia.replaceChildren(node);
  }
  async function upload(control,apply){
    const file=control.files[0],selected=scope;
    if(!file)return;
    try{
      const current=()=>selected===scope&&control.files[0]===file;
      const result=await apply(file,current);
      if(current())uploadStatus.textContent=result||'Loaded '+file.name+'.';
    }catch(error){if(selected===scope)uploadStatus.textContent=error.message;}
  }
  lessonFile.addEventListener('change',()=>void upload(lessonFile,async(file,current)=>{
    if(file.size>25*1024*1024)throw Error('Choose a lesson file under 25 MB.');
    const image=/^image\/(?:jpeg|png|webp|gif|avif|bmp)$/i.test(file.type);
    const pdf=/\.pdf$/i.test(file.name);
    if(image||pdf){
      if(pdf&&await file.slice(0,5).text()!=='%PDF-')throw Error('That file is not a readable PDF.');
      if(!current())return;
      const previous=mediaByClass.get(scope);
      if(previous)URL.revokeObjectURL(previous.url);
      media={url:URL.createObjectURL(pdf?new Blob([file],{type:'application/pdf'}):file),image};
      mediaByClass.set(scope,media);
      material();
      return;
    }
    if(!/\.(txt|md)$/i.test(file.name))throw Error('Upload a text, PDF, or image file.');
    if(file.size>24000)throw Error('Choose a text lesson under 24 KB.');
    const text=await file.text();
    if(current()){lesson.value=text;dirty=true;}
  }));
  function writeDraft(items){
    dirty=true;
    writeQuestions(items);
    renderAnswerKey();
  }
  const progress=current=>message=>{if(current())uploadStatus.textContent=message;};
  questionFile.addEventListener('change',()=>void upload(questionFile,async(file,current)=>{
    if(/\.pdf$/i.test(file.name)){
      const {questions:items,skipped}=await (await pdf()).questionsFromPdf(file,progress(current));
      if(!items.length)throw Error('No complete A–D questions were found. Check that the PDF has numbered questions and labeled choices.');
      if(items.length>100)throw Error('This PDF has more than 100 questions. Split it into smaller lessons.');
      if(current()){
        if(!title.value.trim())title.value=file.name.replace(/\.pdf$/i,'').slice(0,120);
        writeDraft(items);
        answerKey.open=true;
      }
      const missing=items.filter(item=>item.answer==null).length;
      return 'Imported '+items.length+' questions.'+(missing?' '+missing+' need an answer key.':' Review the answer key.')+
        (skipped.length?' Review incomplete PDF questions: '+skipped.join(', ')+'.':'');
    }
    if(file.size>850000)throw Error('Choose a question file under 850 KB.');
    const draft=parse(await file.text(),{lesson:true});
    if(!draft.length)throw Error('The file has no questions.');
    if(current())writeDraft(draft);
  }));
  keyFile.addEventListener('change',()=>void upload(keyFile,async(file,current)=>{
    const key=await (async()=>{
      if(/\.pdf$/i.test(file.name))return (await pdf()).keyFromPdf(file,progress(current));
      if(file.size>24000)throw Error('Choose a text key under 24 KB.');
      const {readAnswerKey}=await import('./lesson-pdf-parse.mjs?v=1');
      return readAnswerKey(await file.text());
    })();
    if(!key.size)throw Error('No numbered answer letters were found in that key.');
    if(!current())return;
    const items=readQuestions();
    let matched=0;
    const updated=items.map((item,index)=>{
      const answer=key.get(item.number??index+1);
      if(!Number.isInteger(answer))return item;
      matched++;
      return {...item,answer};
    });
    if(!matched)throw Error('The answer numbers do not match your imported questions.');
    writeDraft(updated);
    return 'Matched '+matched+' of '+items.length+' answers. Review the private answer key.';
  }));
  for(const input of [title,seconds,lesson,questions])input.addEventListener('input',()=>{dirty=true;});
  questions.addEventListener('change',renderAnswerKey);

  function renderAnswerKey(){
    let items;
    try{items=readQuestions();}
    catch(error){keyList.replaceChildren(el('p',error.message));return;}
    if(!items.length){
      keyList.replaceChildren(el('p','Import or enter questions to build an answer key.'));
      return;
    }
    const editable=['setup','finished'].includes(state.phase||'setup');
    const expanded=new Set([...keyList.querySelectorAll('details[open]')].map(node=>node.dataset.position));
    keyList.replaceChildren(...items.map((item,index)=>{
      const entry=el('details');
      entry.dataset.position=String(index);
      entry.open=expanded.has(entry.dataset.position);
      const label=el('summary');
      const updateLabel=()=>{label.textContent=(item.number??index+1)+'. '+item.prompt+
        (item.answer==null?' · Choose an answer':' · Answer '+letter(item.answer));};
      updateLabel();
      const select=el('select');
      select.append(new Option('Choose the correct answer',''),...item.choices.map((choice,i)=>new Option(letter(i)+'. '+choice,i)));
      select.value=item.answer??'';
      select.disabled=!editable;
      select.addEventListener('change',()=>{
        item.answer=select.value===''?null:Number(select.value);
        dirty=true;writeQuestions(items);updateLabel();
      });
      entry.append(label,field('Correct answer',select));
      const reasons=item.choiceFeedback||[];
      item.choiceFeedback=[0,1,2,3].map(i=>reasons[i]||'');
      for(const [i,choice] of item.choices.entries()){
        const input=Object.assign(el('textarea'),{rows:2,maxLength:700,value:item.choiceFeedback[i],readOnly:!editable});
        input.addEventListener('input',()=>{
          item.choiceFeedback[i]=input.value;
          dirty=true;writeQuestions(items);
        });
        entry.append(field('Explain '+letter(i)+'. '+choice,input));
      }
      if(item.explanation)entry.append(el('p','Imported explanation: '+item.explanation));
      return entry;
    }));
  }

  async function draftKey(){
    const requested=scope,original=questions.value;
    let items;
    try{items=readQuestions();}
    catch(error){keyStatus.textContent=error.message;return;}
    const incomplete=items.filter(item=>item.answer==null||!item.choiceFeedback?.every(Boolean)||item.choiceFeedback.length!==4);
    if(!incomplete.length){keyStatus.textContent='Each question already has an answer and four explanations.';return;}
    draftKeyButton.disabled=true;
    let drafted=0;
    try{
      for(let i=0;i<incomplete.length;i+=8){
        const batch=incomplete.slice(i,i+8);
        keyStatus.textContent='Drafting answers and explanations · '+(i+1)+'–'+(i+batch.length)+' of '+incomplete.length+'…';
        const response=await call(requested,'draft_feedback',{teacher:true,questions:batch},headers());
        if(scope!==requested||questions.value!==original)return;
        response.items.forEach((draft,j)=>{
          const item=batch[j];
          if(!Number.isInteger(draft.answer))return;
          item.answer??=draft.answer;
          item.choiceFeedback=draft.choiceFeedback.map((reason,index)=>item.choiceFeedback?.[index]||reason);
          drafted++;
        });
      }
      writeDraft(items);
      keyStatus.textContent='Drafted feedback for '+drafted+' questions. Review the answers and explanations before saving.';
    }catch(error){
      if(scope!==requested||questions.value!==original)return;
      if(drafted)writeDraft(items);
      keyStatus.textContent=error.message;
    }finally{draftKeyButton.disabled=false;}
  }
  classSelect.addEventListener('change',selectClass);

  async function send(action,data={}){
    if(!scope||!signedIn()||busy)return;
    busy=true;revision++;
    const requested=scope,version=revision;
    notice.textContent='';
    paint();
    try{
      const next=await call(requested,action,{teacher:true,...data},headers());
      if(scope!==requested||version!==revision)return;
      if(action==='save'){dirty=false;notice.textContent='Lesson saved.';}
      if(action==='start')editor.open=false;
      update(next);
    }catch(error){if(scope===requested)notice.textContent=error.message;}
    finally{busy=false;paint();}
  }
  function save(){
    try{
      const draft=readQuestions(),time=Number(seconds.value);
      if(!title.value.trim()||draft.length<1||draft.length>100)
        throw Error('Enter a lesson title and between 1 and 100 questions.');
      const missing=draft.findIndex(question=>!Number.isInteger(question.answer));
      if(missing!==-1){
        answerKey.open=true;
        throw Error('Choose the correct answer for question '+(draft[missing].number??missing+1)+' in the private answer key.');
      }
      if(!Number.isInteger(time)||time<10||time>59)throw Error('Choose a timer from 10 to 59 seconds.');
      return send('save',{title:title.value,lesson:lesson.value,seconds:time,questions:draft});
    }catch(error){notice.textContent=error.message;}
  }
  async function draft(){
    if(!generate||!lesson.value.trim()){uploadStatus.textContent='Enter lesson text to draft questions.';return;}
    const selected=scope,id=++requestOwnToken;
    draftButton.disabled=true;
    uploadStatus.textContent='Drafting questions from the lesson…';
    try{
      const output=await generate(lesson.value);
      if(id!==requestOwnToken||scope!==selected)return;
      writeDraft(output.game.questions);uploadStatus.textContent='Review the generated questions and answer key before saving.';
    }catch(error){if(scope===selected)uploadStatus.textContent=error.message;}
    finally{draftButton.disabled=false;}
  }
  const draftButton=button('Draft questions from lesson',()=>void draft());
  draftButton.hidden=!generate;
  const saveButton=button('Save lesson',()=>void save());
  const start=button('Start teaching',()=>{
    if(dirty){notice.textContent='Save your changes before starting.';return;}
    void send('start');
  });
  const openBoard=button('Present on board',async()=>{
    if(!board.open)board.showModal();
    try{await board.requestFullscreen?.();}catch{}
  });
  const closeBoard=button('Back to teacher dashboard',async()=>{
    if(document.fullscreenElement===board)try{await document.exitFullscreen();}catch{}
    board.close();
  });
  board.addEventListener('close',()=>{
    if(document.fullscreenElement===board)document.exitFullscreen().catch(()=>{});
  });
  const command=(label,action)=>button(label,()=>void send(action));
  const open=command('Start countdown','open'),pause=command('Pause timer','pause'),resume=command('Unpause timer','resume');
  const reveal=command('Reveal answer','reveal'),next=command('Next teaching moment','next');
  const finish=command('End lesson','finish');
  const focus=button('Focus',()=>void send('focus',{value:!state.focus}));
  const lock=button('Lock game',()=>void send('rule',{control:'locked',value:!state.locked}));
  const only=button('Open only this game',()=>void send('rule',{control:'only',value:!state.only}));
  const report=el('div');report.className='lock-in-report';
  const reportPanel=el('details');reportPanel.open=true;
  reportPanel.append(el('summary','Live answers and automatic grades'),report);
  const privateMode=el('p');privateMode.setAttribute('role','status');
  const boardBar=actions(open,pause,resume,reveal,next,closeBoard);
  const remoteButtons=[open,pause,resume,reveal,next].map(control=>button(control.textContent,()=>control.click()));
  board.append(boardTitle,boardMode,boardNotes,boardMedia,boardQuestion,boardTime,boardChoices,boardAnswer,boardBar);
  editor.append(el('summary','Prepare or upload your lesson'),field('Lesson title',title),field('Timer per question (seconds)',seconds),
    field('Teaching notes for the board',lesson),field('Upload lesson text, PDF, or image',lessonFile),
    el('p','PDFs and images are projected from this browser. Text notes and questions are saved with the class lesson.'),
    field('Multiple-choice questions',questions),field('Import questions from PDF, CSV, TSV, or JSON',questionFile),
    actions(draftButton,saveButton),uploadStatus);
  const draftKeyButton=button('Draft answers and explanations',()=>void draftKey());
  const keyTools=actions(field('Import a separate answer key (PDF or text)',keyFile),draftKeyButton);
  answerKey.append(el('summary','Private answer key'),keyTools,keyStatus,keyList);
  answerKey.addEventListener('toggle',()=>{if(answerKey.open)renderAnswerKey();});
  editor.open=true;
  live.append(privateMode,actions(start,openBoard,finish,focus,lock,only),actions(...remoteButtons),reportPanel);
  panel.append(el('summary','Teacher Lesson · Class Lock-In'),field('Class',classSelect),editor,answerKey,notice,live,board);
  anchor.after(panel);
  const shortcut=document.querySelector('[data-open-teacher-lesson]');
  shortcut?.addEventListener('click',()=>{
    if(!signedIn())return;
    panel.open=true;panel.scrollIntoView({block:'start'});panel.querySelector('summary').focus({preventScroll:true});
  });

  function renderReport(){
    const rows=state.attempts||[],people=state.roster||[];
    const finished=state.phase==='finished';
    const possible=state.openedQuestions;
    const key=JSON.stringify([state.round,people,rows,finished,possible]);
    if(key===lastReport)return;
    lastReport=key;
    const groups=new Map();
    for(const row of rows){
      if(!groups.has(row.player))groups.set(row.player,[]);
      groups.get(row.player).push(row);
    }
    const count=rows.filter(row=>row.attempt===state.round).length;
    const headline=finished?
      (possible>0?'Final grades · '+possible+' '+(possible===1?'question':'questions')+' opened':'Lesson complete. No final percentage is available.'):
      count+' / '+people.length+' students locked in for this question';
    if(!people.length){report.replaceChildren(el('p','Students will appear here after opening Class Lock-In.'));return;}
    const expanded=new Set([...report.querySelectorAll('details[open]')].map(item=>item.dataset.student));
    const roster=el('ul');roster.className='lock-in-roster';
    for(const person of people){
      const attempts=groups.get(person.player)||[];
      const correct=person.correct??attempts.filter(row=>row.correct).length;
      const answered=person.answered??attempts.length;
      const current=attempts.find(row=>row.attempt===state.round);
      const line=el('li'),student=el('details'),results=el('ol');
      student.dataset.student=person.player;
      student.open=expanded.has(person.player);
      const fields=new Map();
      for(const item of attempts){
        results.append(el('li',item.prompt+' · '+item.response+' · '+(item.correct?'Correct':'Missed · '+item.expected)+
          (item.standard?' · '+item.standard:'')));
        if(item.standard){
          const tally=fields.get(item.standard)||{right:0,total:0};
          tally.total++;if(item.correct)tally.right++;
          fields.set(item.standard,tally);
        }
      }
      const ordered=[...fields].sort((a,b)=>b[1].right/b[1].total-a[1].right/a[1].total||b[1].total-a[1].total);
      const format=([code,score])=>code+' ('+score.right+'/'+score.total+')';
      line.append(el('strong',person.name));
      if(finished&&possible>0){
        line.append(el('p','Final grade: '+gradeText(correct,possible)+' · '+(possible-answered)+' unanswered'));
      }else{
        line.append(el('p',answered?'Grade on submitted answers: '+gradeText(correct,answered):'No graded answers yet.'));
      }
      if(!finished)line.append(
        el('p',current?'Locked in: '+current.response+(current.correct?' ✓':' · Missed'):'No answer locked for this question.'),
        button(person.frozen?'Unfreeze student':'Freeze student',()=>void send('freeze',{player:person.player,value:!person.frozen})));
      student.append(el('summary','View responses'),
        el('p',ordered.length?'Best: '+format(ordered[0])+' · Needs practice: '+format(ordered.at(-1)):'Standards appear after tagged questions are answered.'),
        results);
      line.append(student);roster.append(line);
    }
    report.replaceChildren(el('p',headline),roster);
  }
  function paint(){
    const phase=state.phase||'setup',hasLesson=Boolean(state.questions?.length);
    const active=!['setup','finished'].includes(phase);
    editor.hidden=active;
    keyTools.hidden=active;
    privateMode.textContent=(statuses[phase]||statuses.setup)+(state.locked?' · Game locked.':'');
    boardMode.textContent=statuses[phase]||statuses.setup;
    boardTitle.textContent=state.title||'Class Lock-In';
    boardClock.update(state);
    const signature=JSON.stringify([state.round,phase,state.question,state.lesson]);
    if(signature!==lastBoard){
      lastBoard=signature;
      boardQuestion.textContent=active&&state.question?'Question '+state.position+' of '+state.total+' · '+state.question.prompt:'';
      boardNotes.textContent=phase==='teach'?state.lesson||'':'';
      boardMedia.hidden=phase!=='teach';
      boardChoices.replaceChildren(...(active?(state.question?.choices||[]):[]).map((choice,index)=>{
        const node=el('li',letter(index)+'. '+choice);
        if(phase==='reveal'&&index===state.question.answer)node.className='lock-in-correct';
        return node;
      }));
      boardAnswer.textContent=phase==='reveal'&&state.question?
        'Correct answer: '+letter(state.question.answer)+'. '+(state.question.explanation||''):'';
      material();
    }
    const availability=[phase==='teach',phase==='open',phase==='paused',['open','closed','paused'].includes(phase),phase==='reveal'];
    [open,pause,resume,reveal,next].forEach((control,index)=>{
      control.hidden=remoteButtons[index].hidden=!availability[index];
      control.disabled=remoteButtons[index].disabled=busy||((index===0||index===2)&&(state.locked||state.paused));
    });
    next.textContent=remoteButtons[4].textContent=state.position===state.total?'Finish lesson':'Next teaching moment';
    focus.textContent='Focus '+(state.focus===false?'off':'on');
    focus.setAttribute('aria-pressed',String(state.focus!==false));
    lock.textContent=state.locked?'Unlock game':'Lock game';
    only.textContent=state.only?'End single-game mode':'Open only this game';
    start.hidden=active||!hasLesson;
    openBoard.hidden=!active;
    finish.hidden=!active;
    for(const control of [start,openBoard,finish,focus,lock,only,saveButton])control.disabled=busy||!scope;
    focus.hidden=lock.hidden=only.hidden=!hasLesson;
    renderReport();
  }
  function update(next){
    const phaseChanged=state.phase!==next.phase;
    state=next;
    const before=questions.value;
    if(!dirty&&state.questions){
      title.value=state.title||'';
      lesson.value=state.lesson||'';
      seconds.value=String(state.seconds||45);
      writeQuestions(state.questions);
    }
    if(answerKey.open&&(before!==questions.value||phaseChanged))renderAnswerKey();
    paint();
  }
  async function poll(){
    if(!scope||reading||busy||!signedIn()||(!panel.open&&!board.open)||document.hidden)return;
    reading=true;
    const version=revision;
    try{
      const data=await call(scope,'status',{teacher:true},headers());
      if(version===revision)update(data);
    }catch(error){if(revision===version)notice.textContent=error.message;}
    finally{reading=false;}
  }
  panel.addEventListener('toggle',()=>{
    if(panel.open){if(!scope){syncClasses();selectClass();}else void poll();}
  });
  new MutationObserver(()=>{
    if(panel.open){const selected=classSelect.value;syncClasses();if(classSelect.value!==selected)selectClass();}
  }).observe(classes,{childList:true,subtree:true});
  setInterval(poll,1300);
  document.addEventListener('visibilitychange',poll);
  syncClasses();selectClass();
};
