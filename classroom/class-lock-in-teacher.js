'use strict';
window.initClassLockInTeacher=({headers,signedIn,classes,scopeFor,anchor,generate})=>{
  if(!anchor||!classes)return;
  const {call,el,button,field,letter,clock,gradeText}=window.ClassLockIn;
  const {parse,encode}=window.ClassroomQuestionImport;
  const readQuestions=()=>parse(questions.value,{lesson:true});
  const writeQuestions=items=>{questions.value=encode(items,{lesson:true});};
  const pdf=()=>import('./lesson-pdf.mjs?v=2');
  let questionImport;
  const actions=(...children)=>{const group=el('div');group.className='lock-in-actions';group.append(...children);return group;};
  const panel=el('details');panel.id='teacher-lesson';panel.className='panel lock-in';
  const classSelect=el('select');
  const lastClassKey='class-lock-in-last-class:'+location.pathname;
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
  const draftStatus=el('p');draftStatus.setAttribute('role','status');
  const savedFiles=el('ul');savedFiles.hidden=true;
  const drafts=window.createClassLockInDrafts({headers,onStatus:(selected,text)=>{
    if(scope===selected)draftStatus.textContent=text;
  }});
  const notice=el('p');notice.setAttribute('role','status');
  const live=el('div'),board=el('dialog');
  board.className='lock-in lock-in-board';board.setAttribute('aria-label','Promethean board presentation');
  const boardTitle=el('h2'),boardMode=el('p'),boardNotes=el('div'),boardQuestion=el('h3'),boardTime=el('output');
  const boardChoices=el('ol'),boardAnswer=el('p'),boardMedia=el('div');
  boardQuestion.classList.add('lock-in-question-text');
  boardTime.className='lock-in-clock';boardChoices.className='lock-in-choices';
  boardNotes.className='lock-in-notes';
  boardMedia.className='lock-in-media';
  const boardClock=clock(boardTime);
  const statuses={
    setup:'Prepare your lesson',teach:'Teach and discuss',open:'Choose and lock in an answer',
    paused:'Timer paused',closed:'Time’s up',reveal:'Answer reveal',finished:'Lesson complete'
  };
  let scope='',state={},dirty=false,busy=false,reading=false,revision=0,media=null,lastReport='',lastBoard='',requestOwnToken=0;
  let files={},loadingDraft=false,draftReady=false,draftGeneration=0,publishing=false,imports=0;
  const grouped=()=>scope.endsWith(':all');
  const assetLabels={board:'Board file',questions:'Question source',key:'Answer key source'};
  function snapshot(){
    return {title:title.value,seconds:seconds.value,lesson:lesson.value,questions:questions.value,assets:{...files}};
  }
  function queueDraft(){
    drafts.update(scope,snapshot());
  }
  function changed(){
    dirty=true;
    queueDraft();
  }
  function savedFileList(){
    const links=Object.entries(files).map(([kind,asset])=>{
      const line=el('li');
      const open=button(assetLabels[kind]+': '+asset.name,async()=>{
        const selected=scope;
        const tab=window.open('about:blank','_blank');
        if(tab)tab.opener=null;
        try{
          const {url}=await drafts.file(selected,kind);
          if(tab)tab.location.href=url;
          else location.assign(url);
        }catch(error){tab?.close();draftStatus.textContent=error.message;}
      });
      line.append(open);
      return line;
    });
    savedFiles.replaceChildren(...links);
    savedFiles.hidden=!links.length;
  }
  async function restoreBoard(selected){
    if(!files.board||scope!==selected)return;
    const path=files.board.path;
    const {url}=await drafts.file(selected,'board');
    if(scope!==selected||files.board?.path!==path)return;
    if(media?.local)URL.revokeObjectURL(media.url);
    media={url,image:files.board.type.startsWith('image/'),local:false};
    material();
  }
  async function loadDraft(selected,generation){
    try{
      const row=await drafts.load(selected);
      if(generation!==draftGeneration)return;
      draftReady=true;
      const draft=row.pending||row.content;
      if(!draft)return;
      title.value=draft.title||'';
      seconds.value=draft.seconds||'45';
      lesson.value=draft.lesson||'';
      questions.value=draft.questions||'';
      files=draft.assets||{};
      dirty=true;
      syncPublishedDraft();
      savedFileList();
      draftStatus.textContent=row.pending?'Draft changes pending…':'Draft restored.';
      if(files.board)void restoreBoard(selected).catch(error=>{if(scope===selected)draftStatus.textContent=error.message;});
    }catch(error){
      if(generation===draftGeneration)draftStatus.textContent=error.message;
    }finally{
      if(generation===draftGeneration){loadingDraft=false;paint();void poll();}
    }
  }
  function syncPublishedDraft(){
    if(grouped()||!state.questions)return;
    if(!dirty||title.value.trim()!==(state.title||'')||lesson.value.trim()!==(state.lesson||'')||
      Number(seconds.value)!==(state.seconds||45))return;
    try{
      const items=readQuestions().map(item=>({...item,
        prompt:item.prompt.trim(),choices:item.choices.map(value=>value.trim()),
        standard:item.standard?.trim(),explanation:item.explanation?.trim(),
        choiceFeedback:item.choiceFeedback?.map(value=>value.trim())
      }));
      if(encode(items,{lesson:true})===encode(state.questions,{lesson:true}))dirty=false;
    }catch{}
  }
  async function persistFile(file,kind,current){
    const selected=scope;
    const asset=await drafts.upload(selected,kind,file);
    if(!current())return;
    files={...files,[kind]:asset};
    savedFileList();
    queueDraft();
    await drafts.flush(selected);
  }

  function syncClasses(){
    const options=[...classes.options].filter(option=>{
      const scope=scopeFor(option.value);
      return /^a:(1|3|4|5)$/.test(scope)||/^b:[a-f0-9-]{36}$/i.test(scope);
    });
    let current=classSelect.value;
    try{current||=localStorage.getItem(lastClassKey)||'';}catch{}
    window.ClassTargets.populate(classSelect,options,current||classes.value);
  }
  function selectClass(){
    if(media?.local)URL.revokeObjectURL(media.url);
    scope=classSelect.value?scopeFor(classSelect.value):'';
    if(scope)try{localStorage.setItem(lastClassKey,classSelect.value);}catch{}
    media=null;files={};
    state={};dirty=false;lastBoard='';lastReport='';revision++;
    const generation=++draftGeneration;
    draftReady=false;
    loadingDraft=Boolean(scope&&signedIn()&&panel.open);
    title.value=lesson.value=questions.value='';seconds.value='45';
    lessonFile.value=questionFile.value=keyFile.value='';boardMedia.replaceChildren();
    keyStatus.textContent='';keyList.replaceChildren();answerKey.open=false;
    report.replaceChildren();notice.textContent='';uploadStatus.textContent='';
    draftStatus.textContent='';savedFileList();
    paint();
    if(loadingDraft)void loadDraft(scope,generation);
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
    const status=control===keyFile?keyStatus:uploadStatus;
    const file=control.files[0],selected=scope;
    if(!file)return;
    imports++;classSelect.disabled=true;paint();
    try{
      const current=()=>selected===scope&&control.files[0]===file;
      const result=await apply(file,current);
      if(current())status.textContent=result||'Saved '+file.name+'.';
    }catch(error){if(selected===scope&&control.files[0]===file){status.textContent=error.message;control.value='';}}
    finally{imports--;classSelect.disabled=imports>0;paint();}
  }
  lessonFile.addEventListener('change',()=>void upload(lessonFile,async(file,current)=>{
    if(file.size>25*1024*1024)throw Error('Choose a lesson file under 25 MB.');
    const image=/^image\/(?:jpeg|png|webp|gif|avif|bmp)$/i.test(file.type);
    const pdf=/\.pdf$/i.test(file.name);
    if(image||pdf){
      if(pdf&&await file.slice(0,5).text()!=='%PDF-')throw Error('That file is not a readable PDF.');
      if(!current())return;
      if(media?.local)URL.revokeObjectURL(media.url);
      media={url:URL.createObjectURL(pdf?new Blob([file],{type:'application/pdf'}):file),image,local:true};
      material();
      await persistFile(file,'board',current);
      return;
    }
    if(!/\.(txt|md)$/i.test(file.name))throw Error('Upload a text, PDF, or image file.');
    if(file.size>24000)throw Error('Choose a text lesson under 24 KB.');
    const text=await file.text();
    if(current()){lesson.value=text;changed();await drafts.flush(scope);}
  }));
  function writeDraft(items){
    writeQuestions(items);
    changed();
    renderAnswerKey();
  }
  const progress=(current,status=uploadStatus)=>message=>{if(current())status.textContent=message;};
  questionFile.addEventListener('change',()=>{questionImport=upload(questionFile,async(file,current)=>{
    if(/\.pdf$/i.test(file.name)){
      const {questions:items,skipped,tagged}=await (await pdf()).questionsFromPdf(file,progress(current));
      if(!items.length)throw Error('No complete A–D questions were found. Check that the PDF has numbered questions and labeled choices.');
      if(items.length>100)throw Error('This PDF has more than 100 questions. Split it into smaller lessons.');
      if(current()){
        if(!title.value.trim())title.value=file.name.replace(/\.pdf$/i,'').slice(0,120);
        writeDraft(items);
        answerKey.open=true;
        await drafts.flush(scope);
        if(current())await persistFile(file,'questions',current);
      }
      const missing=items.filter(item=>item.answer==null).length;
      return 'Imported '+items.length+(tagged?' of '+(items.length+skipped.length):'')+' questions.'+
        (missing?' '+missing+' need an answer key.':' Review the answer key.')+
        (skipped.length?' Review questions left in the original PDF: '+skipped.join(', ')+'.':'');
    }
    if(file.size>850000)throw Error('Choose a question file under 850 KB.');
    const draft=parse(await file.text(),{lesson:true});
    if(!draft.length)throw Error('The file has no questions.');
    if(current()){writeDraft(draft);await drafts.flush(scope);if(current())await persistFile(file,'questions',current);}
  });});
  keyFile.addEventListener('change',()=>void upload(keyFile,async(file,current)=>{
    await questionImport;
    if(!current())return;
    const items=readQuestions();
    if(!items.length)throw Error('The question import has no usable questions yet. Check the message below the question PDF.');
    const key=await (async()=>{
      if(/\.pdf$/i.test(file.name))return (await pdf()).keyFromPdf(file,progress(current,keyStatus));
      if(file.size>24000)throw Error('Choose a text key under 24 KB.');
      const {readAnswerDetails}=await import('./lesson-pdf-parse.mjs?v=2');
      return readAnswerDetails(await file.text());
    })();
    if(!key.size)throw Error('No numbered answer letters were found in that key.');
    if(!current())return;
    let matched=0;
    const updated=items.map((item,index)=>{
      const entry=key.get(item.number??index+1);
      if(!Number.isInteger(entry?.answer))return item;
      matched++;
      return {...item,answer:entry.answer,explanation:entry.explanation||item.explanation};
    });
    if(!matched)throw Error('The answer numbers do not match your imported questions.');
    writeDraft(updated);
    await drafts.flush(scope);
    if(current())await persistFile(file,'key',current);
    return 'Matched '+matched+' of '+items.length+' answers. Review the private answer key.';
  }));
  for(const input of [title,seconds,lesson,questions])input.addEventListener('input',changed);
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
        writeQuestions(items);changed();updateLabel();
      });
      entry.append(label,field('Correct answer',select));
      const reasons=item.choiceFeedback||[];
      item.choiceFeedback=[0,1,2,3].map(i=>reasons[i]||'');
      for(const [i,choice] of item.choices.entries()){
        const input=Object.assign(el('textarea'),{rows:2,maxLength:700,value:item.choiceFeedback[i],readOnly:!editable});
        input.addEventListener('input',()=>{
          item.choiceFeedback[i]=input.value;
          writeQuestions(items);changed();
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
  addEventListener('beforeunload',event=>{
    if(imports){event.preventDefault();event.returnValue=true;}
  });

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
  async function save(){
    if(!scope||loadingDraft||busy||publishing||imports)return;
    const selected=scope;
    publishing=true;paint();
    try{
      queueDraft();
      const {version}=await drafts.flush(selected);
      if(scope!==selected)return;
      const draft=readQuestions(),time=Number(seconds.value);
      if(!title.value.trim()||draft.length<1||draft.length>100)
        throw Error('Enter a lesson title and between 1 and 100 questions.');
      const missing=draft.findIndex(question=>!Number.isInteger(question.answer));
      if(missing!==-1){
        answerKey.open=true;
        throw Error('Draft saved. Choose the correct answer for question '+(draft[missing].number??missing+1)+' before starting a lesson.');
      }
      if(!Number.isInteger(time)||time<10||time>59)throw Error('Choose a timer from 10 to 59 seconds.');
      const plan={title:title.value,lesson:lesson.value,seconds:time,questions:draft};
      if(grouped()){
        busy=true;paint();
        try{
          await call(scope,'save_group',{teacher:true,version,...plan},headers());
          for(const option of window.ClassTargets.entries(classSelect))drafts.invalidate(scopeFor(option.value));
          if(scope===selected)notice.textContent='Saved to all classes. Choose a class to start teaching.';
        }finally{busy=false;paint();}
      }else await send('save',plan);
    }catch(error){if(scope===selected)notice.textContent=error.message;}
    finally{publishing=false;paint();}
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
    if(dirty||publishing){notice.textContent='Save your changes before starting.';return;}
    void send('start');
  });
  const openBoard=button('Present on board',async()=>{
    if(!board.open)board.showModal();
    if(files.board&&!media?.local)void restoreBoard(scope).catch(error=>{draftStatus.textContent=error.message;});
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
  const surface=el('div');
  surface.className='lock-in-ink-surface';
  surface.append(boardNotes,boardMedia,boardQuestion,boardTime,boardChoices,boardAnswer);
  const ink=lessonInk(surface);
  board.append(boardTitle,boardMode,ink.toolbar,surface,boardBar);
  board.addEventListener('close',()=>ink.setEnabled(false));
  const bullet=button('Bulleted list',()=>{
    const from=lesson.selectionStart===0?0:lesson.value.lastIndexOf('\n',lesson.selectionStart-1)+1;
    const next=lesson.value.indexOf('\n',Math.max(from,lesson.selectionEnd-1));
    const end=next<0?lesson.value.length:next;
    const lines=lesson.value.slice(from,end).split('\n');
    const marker=/^\s*(?:[-*]|•)\s+/;
    const remove=lines.every(line=>marker.test(line));
    const text=lines.map(line=>remove?line.replace(marker,''):marker.test(line)?line:'- '+line).join('\n');
    lesson.setRangeText(text,from,end,'end');
    lesson.focus();changed();
  });
  lesson.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.shiftKey||lesson.selectionStart!==lesson.selectionEnd)return;
    const cursor=lesson.selectionStart,start=lesson.value.lastIndexOf('\n',cursor-1)+1;
    const prefix=lesson.value.slice(start,cursor);
    if(!/^\s*(?:[-*]|•)\s+/.test(prefix))return;
    event.preventDefault();
    if(/^\s*(?:[-*]|•)\s+$/.test(prefix))lesson.setRangeText('',start,cursor,'end');
    else lesson.setRangeText('\n- ',cursor,cursor,'end');
    changed();
  });
  function paintNotes(text){
    boardNotes.replaceChildren();
    let list=null;
    for(const line of text.split('\n')){
      const entry=/^\s*(?:[-*]|•)\s+(.*)$/.exec(line);
      if(entry){
        if(!list){list=el('ul');boardNotes.append(list);}
        list.append(el('li',entry[1]));
      }else{
        list=null;
        if(line.trim())boardNotes.append(el('p',line));
      }
    }
  }
  editor.append(el('summary','Prepare or upload your lesson'),field('Lesson title',title),field('Timer per question (seconds)',seconds),
    field('Teaching notes for the board',lesson),actions(bullet),field('Upload lesson text, PDF, or image',lessonFile),
    savedFiles,
    field('Multiple-choice questions',questions),field('Import questions from PDF, CSV, TSV, or JSON',questionFile),
    actions(draftButton,saveButton),uploadStatus);
  const draftKeyButton=button('Draft answers and explanations',()=>void draftKey());
  const keyTools=actions(field('Import a separate answer key (PDF or text)',keyFile),draftKeyButton);
  answerKey.append(el('summary','Private answer key'),keyTools,keyStatus,keyList);
  answerKey.addEventListener('toggle',()=>{if(answerKey.open)renderAnswerKey();});
  editor.open=true;
  live.append(privateMode,actions(start,openBoard,finish,focus,lock,only),actions(...remoteButtons),reportPanel);
  panel.append(el('summary','Teacher Lesson · Class Lock-In'),field('Class',classSelect),draftStatus,editor,answerKey,notice,live,board);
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
    const turnedIn=people.filter(person=>person.submitted_at).length;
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
      line.append(el('strong',person.name+(person.submitted_at?' · Submitted':'')));
      if(finished&&possible>0){
        line.append(el('p','Final grade: '+gradeText(correct,possible)+' · '+(possible-answered)+' unanswered'));
      }else{
        line.append(el('p',answered?'Grade on submitted answers: '+gradeText(correct,answered):'No graded answers yet.'));
      }
      if(!finished&&!person.submitted_at)line.append(
        el('p',current?'Locked in: '+current.response+(current.correct?' ✓':' · Missed'):'No answer locked for this question.'),
        button(person.frozen?'Unfreeze student':'Freeze student',()=>void send('freeze',{player:person.player,value:!person.frozen})));
      student.append(el('summary','View responses'),
        el('p',ordered.length?'Best: '+format(ordered[0])+' · Needs practice: '+format(ordered.at(-1)):'Standards appear after tagged questions are answered.'),
        results);
      line.append(student);roster.append(line);
    }
    report.replaceChildren(el('p',headline),el('p',turnedIn+' of '+people.length+' students submitted the lesson.'),roster);
  }
  function paint(){
    const phase=state.phase||'setup',hasLesson=Boolean(state.questions?.length);
    const active=!['setup','finished'].includes(phase);
    editor.hidden=active;
    editor.inert=loadingDraft||publishing;
    answerKey.inert=loadingDraft||publishing;
    keyTools.hidden=active;
    live.hidden=grouped();
    saveButton.textContent=grouped()?'Save lesson to all classes':'Save lesson';
    privateMode.textContent=(statuses[phase]||statuses.setup)+(state.locked?' · Game locked.':'');
    boardMode.textContent=statuses[phase]||statuses.setup;
    boardTitle.textContent=state.title||'Class Lock-In';
    boardClock.update(state);
    ink.show(scope+'|'+(state.round||''),state.position+'|'+(phase==='teach'?'teach':'question'));
    const signature=JSON.stringify([state.round,state.position,phase,state.question,state.lesson]);
    if(signature!==lastBoard){
      lastBoard=signature;
      boardQuestion.textContent=active&&state.question?'Question '+state.position+' of '+state.total+' · '+state.question.prompt:'';
      paintNotes(phase==='teach'?state.lesson||'':'');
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
    start.disabled||=Boolean(imports)||loadingDraft;
    saveButton.disabled||=Boolean(imports)||loadingDraft;
    focus.hidden=lock.hidden=only.hidden=!hasLesson;
    renderReport();
  }
  function update(next){
    const phaseChanged=state.phase!==next.phase;
    state=next;
    syncPublishedDraft();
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
    if(!scope||grouped()||loadingDraft||reading||busy||!signedIn()||(!panel.open&&!board.open)||document.hidden)return;
    reading=true;
    const version=revision;
    try{
      const data=await call(scope,'status',{teacher:true},headers());
      if(version===revision)update(data);
    }catch(error){if(revision===version)notice.textContent=error.message;}
    finally{reading=false;}
  }
  panel.addEventListener('toggle',()=>{
    if(!panel.open||!signedIn())return;
    if(!scope){syncClasses();selectClass();return;}
    if(!draftReady&&!loadingDraft){
      loadingDraft=true;paint();
      void loadDraft(scope,draftGeneration);
    }else void poll();
  });
  new MutationObserver(()=>{
    if(panel.open){const selected=classSelect.value;syncClasses();if(classSelect.value!==selected)selectClass();}
  }).observe(classes,{childList:true,subtree:true});
  setInterval(poll,1300);
  document.addEventListener('visibilitychange',poll);
  syncClasses();selectClass();
};


function lessonInk(surface){
  const {el,button,field}=window.ClassLockIn;
  const ns='http://www.w3.org/2000/svg';
  const overlay=document.createElementNS(ns,'svg');
  overlay.setAttribute('viewBox','0 0 1000 1000');
  overlay.setAttribute('preserveAspectRatio','none');
  overlay.setAttribute('aria-hidden','true');
  overlay.classList.add('lock-in-ink-layer');
  surface.append(overlay);
  let enabled=false,active=null,lesson='',page='';
  const pages=new Map();
  const strokes=()=>pages.get(page)||[];
  const hint=el('span','Write with Apple Pencil or a mouse.');
  const colors=el('select');
  for(const [name,color] of [['Blue','#1347d0'],['Red','#c41449'],['Purple','#751bc2'],['Black','#15111d']])
    colors.add(new Option(name,color));
  const toggle=button('Draw with Apple Pencil',()=>setEnabled(!enabled));
  const undo=button('Undo stroke',()=>{
    finish();
    strokes().pop()?.remove();
    refresh();
  });
  const clear=button('Clear ink',()=>{
    finish();
    pages.delete(page);overlay.replaceChildren();
    refresh();
  });
  const toolbar=el('div');
  toolbar.className='lock-in-ink-toolbar';
  const colorField=field('Ink color',colors);
  toolbar.append(toggle,colorField,undo,clear,hint);
  function refresh(){
    toggle.setAttribute('aria-pressed',String(enabled));
    toggle.textContent=enabled?'Stop drawing':'Draw with Apple Pencil';
    surface.classList.toggle('is-drawing',enabled);
    colorField.hidden=hint.hidden=!enabled;
    undo.disabled=clear.disabled=!strokes().length;
  }
  function setEnabled(value){
    if(!value)finish();
    enabled=value;refresh();
  }
  function show(nextLesson,nextPage){
    if(lesson===nextLesson&&page===nextPage)return;
    finish();
    if(lesson!==nextLesson){pages.clear();lesson=nextLesson;}
    page=nextPage;
    overlay.replaceChildren(...strokes());
    refresh();
  }
  function point(event,rect){
    const limit=value=>Math.round(Math.max(0,Math.min(1000,value))*10)/10;
    return limit(1000*(event.clientX-rect.left)/rect.width)+' '+limit(1000*(event.clientY-rect.top)/rect.height);
  }
  function finish(event){
    if(!active||event&&event.pointerId!==active.id)return;
    const {id}=active;
    active=null;
    if(overlay.hasPointerCapture(id))overlay.releasePointerCapture(id);
  }
  overlay.addEventListener('pointerdown',event=>{
    if(!enabled||active||event.button!==0||!['pen','mouse'].includes(event.pointerType))return;
    const rect=overlay.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    event.preventDefault();
    overlay.setPointerCapture(event.pointerId);
    const path=document.createElementNS(ns,'path');
    const start=point(event,rect);
    path.setAttribute('d','M '+start+' l .01 .01');
    path.setAttribute('stroke',colors.value);
    path.setAttribute('fill','none');
    path.setAttribute('stroke-width','4');
    path.setAttribute('stroke-linecap','round');
    path.setAttribute('stroke-linejoin','round');
    path.setAttribute('vector-effect','non-scaling-stroke');
    active={id:event.pointerId,path,commands:'M '+start+' l .01 .01'};
    const items=strokes();
    items.push(path);pages.set(page,items);
    overlay.append(path);refresh();
  });
  overlay.addEventListener('pointermove',event=>{
    if(active?.id!==event.pointerId)return;
    const rect=overlay.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const samples=event.getCoalescedEvents?.();
    for(const sample of samples?.length?samples:[event])active.commands+=' L '+point(sample,rect);
    active.path.setAttribute('d',active.commands);
  });
  overlay.addEventListener('pointerup',finish);
  overlay.addEventListener('pointercancel',finish);
  overlay.addEventListener('lostpointercapture',finish);
  refresh();
  return {toolbar,show,setEnabled};
}
