'use strict';
window.initTeacherBuilder=({headers,signedIn,demoRequest,workspaceRequest,subject,saveStandards})=>{
  const api='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-teacher-builder';
  const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
  const button=(title,fn)=>Object.assign(make('button',title),{type:'button',onclick:fn});
  const panel=make('details');
  panel.className='panel dashboard-dropdown';
  panel.id='teacher-game-builder';
  const h1=document.querySelector('header h1')||document.querySelector('h1');
  const display=make('input');
  display.maxLength=60;
  display.value=h1?.textContent.trim()||'';
  function field(label,control){
    const wrapper=make('label',label+' ');
    wrapper.append(control);
    return wrapper;
  }
  function area(rows,placeholder){
    return Object.assign(make('textarea'),{rows,placeholder});
  }
  const status=make('p');
  status.setAttribute('role','status');
  const library=make('select');
  const title=make('input');
  title.maxLength=85;
  const games=window.TomcatGameStyles;
  const themes=make('select');
  const styleHint=make('p');
  styleHint.id='teacher-game-style-hint';
  themes.setAttribute('aria-describedby',styleHint.id);
  for(const [value,style] of Object.entries(games.styles))themes.add(new Option(style.label,value));
  function describeStyle(){styleHint.textContent=games.styles[themes.value]?.hint||'';}
  themes.addEventListener('change',describeStyle);
  describeStyle();
  const block=make('select');
  for(const [name,value] of [['Draft only',''],['Block 1','1'],['Block 3','3'],['Block 4','4'],['TCT','5']])
    block.add(new Option(name,value));
  const ai=area(4,'Describe what students should see, do, and practice.');
  ai.maxLength=1800;
  const chat=make('div');
  chat.className='builder-conversation';
  chat.setAttribute('role','log');
  chat.setAttribute('aria-label','Game design conversation');
  chat.tabIndex=0;
  let instructions=[];
  function addTurn(name,text){
    const turn=make('article');
    turn.className=name==='You'?'builder-message builder-message-user':'builder-message';
    turn.append(make('strong',name),make('p',text));
    chat.append(turn);
    chat.scrollTop=chat.scrollHeight;
  }
  function beginConversation(draft){
    instructions=[];
    chat.replaceChildren();
    addTurn('Game Builder',draft?'“'+draft.title+'” is open. What would you like to change?':
      'Tell me about the game you picture. What are students doing, and what should they practice?');
    ai.value='';
    ai.placeholder=draft?'Describe the changes you want.':'Describe what students should see, do, and practice.';
  }
  function updateDraft(draft,previous){
    const count=draft.questions.length;
    const theme=games.styles[draft.theme];
    const parts=['“'+draft.title+'” has '+count+' '+(count===1?'question.':'questions.')];
    if(!previous||previous.theme!==draft.theme)parts.push(theme.label+'. '+theme.hint);
    else if(previous.title!==draft.title)parts.push('I updated the title.');
    if(previous&&encode(previous.questions)===encode(draft.questions))parts.push('I kept your questions and answer key.');
    parts.push('Preview the draft or tell me what to change next.');
    addTurn('Game Builder',parts.join(' '));
  }
  const standards=area(2,'List your standards or learning targets.');
  const input=area(7,'Question,Choice A,Choice B,Choice C,Choice D,Answer (A–D),Standard,Explanation');
  const upload=Object.assign(make('input'),{type:'file',accept:'.csv,.tsv,.json,.txt'});
  const aiStatus=make('p');
  let saved=[], current='', running=false, connected=false, browserAI=false, loaded=false;
  let localWorker, localJob;
  const canRunLocal=typeof Worker==='function'&&typeof WebAssembly==='object';
  const localApprovalKey='tomcat-local-game-model-v1';
  const cancel=button('Cancel AI draft',()=>stopLocal('AI draft stopped.'));
  cancel.hidden=true;
  function stopLocal(message){
    localWorker?.terminate();
    localWorker=null;
    localJob?.reject(Error(message));
  }
  function localDraft(previous,instruction){
    let approved=false;
    try{approved=localStorage.getItem(localApprovalKey)==='yes';}catch{}
    if(!approved){
      const accepted=confirm('Download the browser AI model? The first use needs about 525 MB of downloads. Later drafts can reuse the download.');
      if(!accepted)throw Error('AI download canceled.');
      try{localStorage.setItem(localApprovalKey,'yes');}catch{}
    }
    localWorker??=new Worker(new URL((workspaceRequest?'../':'')+'classroom/local-game-ai-worker.mjs?v=3',location.href),{type:'module'});
    cancel.hidden=false;
    return new Promise((resolve,reject)=>{
      const finish=(callback,value)=>{
        clearTimeout(timer);
        localJob=null;
        cancel.hidden=true;
        callback(value);
      };
      const timer=setTimeout(()=>stopLocal('The browser AI took too long. Try again after the download finishes.'),360000);
      localJob={reject:error=>finish(reject,error)};
      localWorker.onerror=()=>stopLocal('Chrome could not load the AI model. The model download may be blocked on this network.');
      localWorker.onmessage=({data})=>{
        if(data.status==='complete')finish(resolve,{game:data.draft});
        if(data.status==='error')finish(reject,Error(data.message));
        if(data.status==='loading')status.textContent='Loading the browser AI model…';
        if(data.status==='download')status.textContent='Downloading the browser AI model · '+data.percent+'%';
        if(data.status==='ready'||data.status==='writing')status.textContent='Writing your game draft in this browser…';
      };
      status.textContent='Loading the browser AI model…';
      localWorker.postMessage({instruction,context:instructions.slice(-3),subject,standards:standards.value,theme:themes.value,themes:Object.keys(games.styles),previous});
    });
  }
  async function request(action,fields={}){
    if(workspaceRequest)return workspaceRequest(action,fields);
    if(demoRequest)return demoRequest(action,fields);
    const response=await fetch(api,{method:'POST',cache:'no-store',headers:headers(),signal:AbortSignal.timeout(action==='generate'?40000:8000),
      body:JSON.stringify({action,...fields})});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'Game Builder is unavailable.');
    return data;
  }
  function applyName(name){
    if(!name)return;
    display.value=name;
    if(h1)h1.textContent=name;
  }
  async function act(run,message){
    if(running||!signedIn())return;
    running=true;
    status.textContent=message;
    try{await run();}catch(error){status.textContent=error.message;}
    finally{running=false;}
  }
  function encode(questions){
    const row=q=>[q.prompt,...q.choices,'ABCD'[q.answer],q.standard,q.explanation].map(v=>'"'+String(v||'').replaceAll('"','""')+'"').join(',');
    return questions.map(row).join('\n');
  }
  function parse(raw){
    if(!raw.trim())return [];
    if(raw.trimStart().startsWith('[')||raw.trimStart().startsWith('{')){
      const object=JSON.parse(raw);
      if(!Array.isArray(object)&&!Array.isArray(object.questions))throw Error('Use a JSON array of questions or a questions property.');
      return Array.isArray(object)?object:object.questions;
    }
    const separator=raw.split('\n')[0].includes('\t')?'\t':',';
    const rows=[];
    let value='', row=[], quoted=false;
    for(let i=0;i<raw.length;i++){
      const c=raw[i];
      if(c==='"'){
        if(quoted&&raw[i+1]==='"'){value+='"';i++;}
        else quoted=!quoted;
      }else if(!quoted&&c===separator){row.push(value);value='';}
      else if(!quoted&&c==='\n'){rows.push([...row,value]);row=[];value='';}
      else if(c!=='\r')value+=c;
    }
    if(quoted)throw Error('Close the quote in your question file.');
    rows.push([...row,value]);
    const entries=rows.filter(r=>r.some(v=>v.trim()));
    if(entries[0]?.[0]?.trim().toLowerCase()==='question'&&/choice|option/i.test(entries[0][1]||''))entries.shift();
    return entries.map(([prompt,a,b,c,d,answer,standard='',explanation=''],i)=>{
      const correct='ABCD'.indexOf((answer||'').trim().toUpperCase());
      if(!prompt||![a,b,c,d].every(Boolean)||correct<0||!answer||answer.trim().length!==1)
        throw Error('Question '+(i+1)+' needs four choices and an answer letter A–D.');
      return {prompt,choices:[a,b,c,d],answer:correct,standard,explanation};
    });
  }
  function game(){
    const questions=parse(input.value);
    return {title:title.value,theme:themes.value,questions};
  }
  function use(draft){
    title.value=draft?.title||'';
    themes.value=draft?.theme||'sprint';
    describeStyle();
    input.value=draft?.questions?encode(draft.questions):'';
  }
  function choose(){
    current=library.value;
    const item=saved.find(game=>game.id===current);
    block.value=String(item?.block||'');
    standards.value=item?.standards||workspaceStandards;
    use(item);
    preview.hidden=true;
    beginConversation(item);
  }
  let workspaceStandards='';
  async function refresh(){
    if(!signedIn())return;
    const data=await request('library');
    if(Array.isArray(data.classes)){
      const currentClass=block.value;
      block.replaceChildren(new Option('Draft only',''),...data.classes.map(item=>new Option(item.name,item.id)));
      block.value=data.classes.some(item=>item.id===currentClass)?currentClass:'';
    }
    if(saveStandards){
      workspaceStandards=data.standards||'';
      if(!loaded)standards.value=workspaceStandards;
    }
    loaded=true;
    connected=data.ai;
    archive.hidden=!data.archive;
    settings.hidden=false;
    applyName(data.name);
    saved=data.games;
    library.replaceChildren(new Option('New game',''),...saved.map(item=>new Option(item.title,item.id)));
    library.value=current;
    aiStatus.textContent=connected?'Review the draft and answer key before publishing.':
      canRunLocal?'AI drafts run in this browser. The first use downloads the model. Review the questions and answer key.':
        'This browser cannot run the local AI model. You can still upload and publish questions.';
    browserAI=Boolean(globalThis.LanguageModel&&await globalThis.LanguageModel.availability().then(value=>value==='available').catch(()=>false));
    if(!connected&&browserAI)aiStatus.textContent='Drafts use the AI model installed in this browser. Review every answer before publishing.';
    generate.disabled=!(connected||browserAI||canRunLocal);
  }
  const generate=button('Send',()=>void act(async()=>{
    const instruction=ai.value.trim();
    if(!instruction){status.textContent='Describe the game or change you want.';ai.focus();return;}
    const previous=input.value.trim()||title.value.trim()?game():null;
    const context=instructions.length?'\nEarlier directions, unless the newest request changes them: '+instructions.slice(-3).join(' / ').slice(-1300):'';
    addTurn('You',instruction);
    ai.value='';
    ai.disabled=generate.disabled=library.disabled=save.disabled=true;
    try{
      let data;
      if(connected)data=await request('generate',{instruction:instruction+context,standards:standards.value,previous});
      else if(browserAI){
        const session=await globalThis.LanguageModel.create();
        try{
          const raw=await session.prompt('Create or revise a teacher game. Return a single JSON object with title, theme (one of '+Object.keys(games.styles).join(', ')+'), and questions. Each question needs prompt, standard, choices (exactly four distinct strings), answer (0-based index), and explanation. Follow the requested standards and subject. '+JSON.stringify({instruction:instruction+context,standards:standards.value,previous}));
          data={game:JSON.parse(raw.replace(/^\s*```(?:json)?\s*/i,'').replace(/\s*```\s*$/,''))};
          if(!data.game?.title||!Array.isArray(data.game.questions)||!data.game.questions.length||
            data.game.questions.some(q=>!q.prompt||q.choices?.length!==4||!Number.isInteger(q.answer)||q.answer<0||q.answer>3))
            throw Error('The AI draft was incomplete. Try a more specific request.');
        }finally{session.destroy();}
      }else if(canRunLocal)data=await localDraft(previous,instruction);
      else return;
      if(!data?.game||!Array.isArray(data.game.questions)||!data.game.questions.length)throw Error('I could not finish that draft. Try adding a topic or a question to start with.');
      if(!games.styles[data.game.theme])data.game.theme=previous?.theme||'sprint';
      use(data.game);
      preview.hidden=true;
      instructions.push(instruction);
      updateDraft(data.game,previous);
      ai.placeholder='Describe the changes you want.';
      status.textContent='Draft ready. Review the questions and answers before publishing.';
    }catch(error){
      ai.value=instruction;
      addTurn('Game Builder',error.message);
      throw error;
    }finally{
      ai.disabled=generate.disabled=library.disabled=save.disabled=false;
      ai.focus();
    }
  },'Drafting your game…'));
  generate.disabled=true;
  ai.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.isComposing){
      event.preventDefault();
      generate.click();
    }
  });
  const standardsUpload=Object.assign(make('input'),{type:'file',accept:'.txt,.csv,.tsv,.json'});
  standardsUpload.addEventListener('change',async()=>{
    const file=standardsUpload.files[0];
    if(!file)return;
    try{
      if(file.size>15000)throw Error('Choose a standards file smaller than 15 KB.');
      const contents=await file.text();
      if(standardsUpload.files[0]!==file)return;
      standards.value=contents;
      status.textContent=saveStandards?'Standards loaded. Choose Save standards to reuse them in new games.':'Standards loaded.';
    }catch(error){status.textContent=error.message;}
  });
  upload.addEventListener('change',async()=>{
    const file=upload.files[0];
    if(!file)return;
    try{
      if(file.size>150000)throw Error('Choose a file smaller than 150 KB.');
      const questions=parse(await file.text());
      if(upload.files[0]!==file)return;
      if(!questions.length)throw Error('The file did not contain questions.');
      input.value=encode(questions);
      status.textContent='Imported '+questions.length+' questions. Review them below.';
    }catch(error){status.textContent=error.message;}
  });
  library.addEventListener('change',choose);
  const save=button('Save game',()=>void act(async()=>{
    const data=await request('save',{id:current||null,block:block.value?(workspaceRequest?block.value:Number(block.value)):null,standards:standards.value,game:game()});
    current=data.id;
    document.dispatchEvent(new Event('teacher-game-library-changed'));
    await refresh();
    status.textContent=block.value?'Game published on the selected class page.':'Draft saved in your game library.';
  },'Saving your game…'));
  const profile=button('Save display name',()=>void act(async()=>{
    const data=await request('profile',{name:display.value});
    applyName(data.name);
    status.textContent='Display name saved.';
  },'Saving your display name…'));
  const archive=make('details');
  archive.hidden=true;
  const archiveSelect=block.cloneNode(true);
  archiveSelect.remove(0);
  const term=Object.assign(make('input'),{maxLength:65,placeholder:'Fall 2026'});
  const archiveList=make('ul');
  const archiveStatus=make('p');
  archiveStatus.setAttribute('role','status');
  let archiving=false;
  async function showArchives(){
    const {archives}=await request('archives');
    archiveList.replaceChildren(...archives.map(item=>{
      const row=make('li');
      const label='Block '+item.block+' · '+item.term;
      row.append(make('span',(item.block===5?'TCT':label.split(' · ')[0])+' · '+item.term+' '),
        button('Download archive',async()=>{
          try{
            const data=await request('archive_download',{id:item.id});
            const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
            const link=Object.assign(make('a'),{href:url,download:'Class-archive-'+item.block+'-'+item.archived_at.slice(0,10)+'.json'});
            link.click();
            setTimeout(()=>URL.revokeObjectURL(url),1500);
          }catch(error){archiveStatus.textContent=error.message;}
        }));
      return row;
    }));
    if(!archives.length)archiveList.append(make('li','No archived classes yet.'));
  }
  const archiveButton=button('Archive and open a fresh class',async()=>{
    if(archiving||!term.value.trim())return;
    const target=Number(archiveSelect.value);
    const name=target===5?'TCT':'Block '+target;
    const confirmation=prompt('Archive '+name+' for '+term.value.trim()+'? This saves a historical copy and clears the live roster, results and posted assignments for this block. Existing Clever links will open the fresh class. Type ARCHIVE to confirm.');
    if(confirmation!=='ARCHIVE')return;
    archiving=true;archiveButton.disabled=true;archiveStatus.textContent='Saving the class archive…';
    try{
      await request('archive',{block:target,term:term.value,confirm:confirmation});
      await showArchives();
      await refresh();
      archiveStatus.textContent=name+' was archived. Its existing Clever link now opens a fresh class.';
      term.value='';
    }catch(error){archiveStatus.textContent=error.message;}
    finally{archiving=false;archiveButton.disabled=false;}
  });
  archive.append(make('summary','Archive a class'),field('Class to archive',archiveSelect),field('Semester name',term),
    make('p','Save the semester’s results before starting a fresh roster on the same Clever link.'),
    archiveButton,archiveStatus,archiveList);
  archive.addEventListener('toggle',()=>{if(archive.open)void showArchives().catch(error=>{archiveStatus.textContent=error.message;});});
  const settings=make('details');
  settings.id='teacher-display-name';
  settings.hidden=true;
  settings.className='panel teacher-builder';
  settings.append(make('summary','Edit display name'),field('Your display name',display),profile);
  const profileStatus=make('p');
  profileStatus.setAttribute('role','status');
  settings.append(profileStatus);
  new MutationObserver(()=>{profileStatus.textContent=status.textContent;}).observe(status,{childList:true});
  const preview=make('section');
  preview.hidden=true;
  preview.setAttribute('aria-label','Game preview');
  const previewButton=button('Preview game',()=>{
    try{
      const draft=game();
      if(!draft.title.trim()||!draft.questions.length)throw Error('Add a title and a question to preview.');
      let index=0,active=true;
      const run=games.initial(draft.theme,draft.questions.length);
      games.memoryBoard(run,draft.questions.length);
      const board=make('div'), tally=make('p');
      tally.setAttribute('aria-live','polite');
      preview.hidden=false;
      function update(){
        tally.textContent=games.metric(run);
        games.render(board,run,{active,
          onChoice(action){games.select(run,action);update();},
          onFlip(tile){if(games.flip(run,tile))update();}
        });
      }
      function renderQuestion(){
        const q=draft.questions[index];
        active=Boolean(q);
        if(!q){
          preview.replaceChildren(make('h3','Preview complete'),tally,board,make('p',games.ending(run)));
          update();return;
        }
        const response=make('p');
        response.setAttribute('role','status');
        const options=q.choices.map((choice,i)=>button(choice,()=>{
          for(const button of options)button.disabled=true;
          active=false;
          games.answer(run,i===q.answer);
          update();
          response.textContent=i===q.answer?'Correct.':'Correct answer: '+q.choices[q.answer]+'.';
          next.hidden=false;
        }));
        const next=button('Next question',()=>{index++;renderQuestion();});
        next.hidden=true;
        preview.replaceChildren(make('h3',draft.title),tally,board,make('p',q.prompt),...options,response,next);
        update();
      }
      renderQuestion();
      preview.scrollIntoView({block:'nearest'});
    }catch(error){status.textContent=error.message;}
  });
  const standardsSave=button('Save standards',()=>void act(async()=>{
    const saved=await request('standards',{standards:standards.value});
    workspaceStandards=saved.standards;
    status.textContent='Standards saved for new games.';
  },'Saving standards…'));
  standardsSave.hidden=!saveStandards;
  const classField=field('Class',block);
  classField.hidden=Boolean(demoRequest);
  const controls=make('div');
  controls.className='teacher-builder';
  const editor=make('details');
  editor.className='builder-editor';
  editor.append(make('summary','Edit details or upload questions'),field('Saved games',library),
    field('Game title',title),field('Game style',themes),styleHint,
    field('Standards or learning targets',standards),field('Upload standards',standardsUpload),standardsSave,
    field('Upload questions and standards',upload),
    make('p','CSV columns go in this order. Question, four choices, correct answer letter, standard, and optional explanation.'),
    field('Edit questions',input));
  const composer=make('div');
  composer.className='builder-composer';
  const sendActions=make('div');
  sendActions.className='builder-actions';
  sendActions.append(generate,cancel);
  composer.append(field('Describe your game',ai),sendActions,aiStatus);
  const draftActions=make('div');
  draftActions.className='builder-actions';
  draftActions.append(previewButton,classField,save);
  controls.classList.add('builder-studio');
  controls.append(chat,composer,status,editor,draftActions,preview);
  beginConversation();
  panel.append(make('summary','Game Builder'),controls);
  document.getElementById('app').append(panel,settings,archive);
  archive.id='teacher-class-archive';
  archive.className='panel dashboard-dropdown teacher-builder';
  panel.addEventListener('toggle',()=>{if(panel.open&&!loaded)void act(async()=>{await refresh();status.textContent='';},'Loading your game library…');});
  const app=document.getElementById('app');
  const onReady=new MutationObserver(()=>{
    if(signedIn()&&!app.hidden){
      onReady.disconnect();
      void act(async()=>{await refresh();status.textContent='';},'Loading your game library…');
    }
  });
  onReady.observe(app,{attributes:true,attributeFilter:['hidden']});
  return {refresh};
};
