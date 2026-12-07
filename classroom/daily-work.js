'use strict';
(()=>{
const base=new URL('./',document.currentScript.src);
const definitions=[['bellwork','Bellwork'],['exit-ticket','Exit Tickets'],['video','Video Lessons']];
const {el,button,field,call}=window.ClassLockIn;
const groups=window.ClassTargets;
const eachClass=(section,scopeFor)=>groups.targets(section).map(option=>scopeFor(option.value));
const letter=index=>'ABCDEFGH'[index];
const localDay=()=>{
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'})
    .formatToParts(new Date()).map(part=>[part.type,part.value]));
  return parts.year+'-'+parts.month+'-'+parts.day;
};
const input=(type,attributes={})=>Object.assign(el('input'),{type,...attributes});
const msg=()=>{const node=el('p');node.setAttribute('role','status');return node;};
const api=(scope,action,kind,day,headers,data={},keepalive=false)=>call(scope,'daily_'+action,{kind,day,...data},headers(),keepalive);
const videoTools=()=>import(new URL('daily-video.mjs?v=1',base).href);
let algebraOptions;
function algebraStandards(list){
  algebraOptions||=import(new URL('obby/algebra-bank.mjs',base).href)
    .then(({stages})=>[...new Map(stages.map(stage=>[stage.code,stage.title]))]);
  void algebraOptions.then(options=>list.replaceChildren(...options.map(([code,title])=>new Option(title||code,code))))
    .catch(()=>{});
}

function shell(kind,label,teacher){
  const panel=el('details');panel.id=(teacher?'teacher-':'student-')+kind;panel.className='panel daily-work';
  const summary=el('summary',label);
  if(kind==='video'){
    const image=Object.assign(el('img'),{src:new URL('thumbnails/video-lessons.webp',base).href,alt:'',className:'daily-cover',loading:'lazy'});
    summary.prepend(image);
  }
  const body=el('div');body.className=teacher?'dashboard-tool-content daily-content':'daily-content';
  panel.append(summary,body);
  return {panel,body};
}
function choiceFields(defaults=false){
  return Array.from({length:4},(_,index)=>input('text',{
    required:true,maxLength:500,placeholder:letter(index),value:defaults?letter(index):''
  }));
}
function answerMenu(){
  const keys=el('select');keys.required=true;
  keys.append(new Option('Choose the correct answer',''),
    ...Array.from({length:4},(_,i)=>new Option(letter(i),String(i))));
  return keys;
}
function questionUrl(encoded){
  return URL.createObjectURL(new Blob([Uint8Array.from(atob(encoded),char=>char.charCodeAt(0))],{type:'application/pdf'}));
}
function mediaLabel(parent,source){
  if(!source.url)return;
  if(source.download){
    const link=el('a','Download '+source.name);link.href=source.url;link.rel='noreferrer';link.download=source.name;parent.replaceChildren(link);
  }else if(source.type==='application/pdf'){
    parent.replaceChildren(Object.assign(el('iframe'),{src:source.url,title:source.name||'Question PDF'}));
  }else{
    parent.replaceChildren(Object.assign(el('img'),{src:source.url,alt:source.name||'Question image'}));
  }
}
function parseTime(value){
  const t=value.trim();
  if(/^\d+$/.test(t))return Number(t);
  const parts=t.split(':');
  if(parts.length===2&&/^\d{1,3}$/.test(parts[0])&&/^[0-5]\d$/.test(parts[1]))
    return Number(parts[0])*60+Number(parts[1]);
  return NaN;
}
const duration=seconds=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');

function teacherPanel({kind,label,options}){
  const {classes,scopeFor,headers,signedIn,mount,subject}=options;
  const video=kind==='video', {panel,body}=shell(kind,label,true);
  const useLibrary=!video&&subject!=='biology';
  const section=el('select'),day=input('date',{required:true,value:localDay()});
  const notice=msg(),live=el('div'),form=el('form'),grid=el('div');grid.className='daily-fields';
  const title=input('text',{required:true,maxLength:120});
  const standard=input('text',{required:true,maxLength:120,placeholder:'Choose or enter a standard code'});
  const standards=el('datalist');standards.id=panel.id+'-standards';standard.setAttribute('list',standards.id);
  if(subject!=='biology')algebraStandards(standards);
  else for(const line of String(options.standards||'').split('\n')){
    const code=line.trim().match(/^[\w.:-]+/)?.[0];
    if(code)standards.append(new Option(line.trim(),code));
  }
  const prompt=Object.assign(el('textarea'),{maxLength:2500,rows:3,placeholder:useLibrary?'Enter the question number students should answer or add directions.':''});
  const file=input('file',video?{accept:'.mp4,.webm'}:{});
  const posted=el('select');
  const fileState=el('p');
  let removeAttachment=false;
  function showAttachment(){
    const name=file.files[0]?.name||(!removeAttachment&&current?.asset?.name);
    fileState.textContent=name?(file.files[0]?'Selected: ':'Saved attachment: ')+name:'';
    clearAttachment.hidden=!(file.files[0]||!removeAttachment&&current?.asset?.path);
  }
  const clearAttachment=button('Remove attachment',()=>{
    if(file.files[0])file.value='';
    else removeAttachment=true;
    stopPreview();showAttachment();
  });
  let listVersion=0;
  async function listPosts(){
    if(!panel.open||!signedIn()||!section.value||!day.value)return;
    if(section.value==='all'){posted.replaceChildren(new Option('Choose one class to see its saved posts',''));return;}
    const version=++listVersion;
    posted.replaceChildren(new Option('Loading posts…',''));
    try{
      const {posts}=await api(scopeFor(section.value),'list',kind,day.value,headers,{teacher:true});
      if(version!==listVersion)return;
      posted.replaceChildren(new Option(posts.length?'Choose a saved post':'No saved posts for this class',''),
        ...posts.map(post=>new Option(post.day+' · '+post.title,post.day)));
      posted.value=day.value;
      if(!posted.value)posted.selectedIndex=0;
    }catch(error){if(version===listVersion)posted.replaceChildren(new Option(error.message,''));}
  }
  posted.addEventListener('change',()=>{
    if(posted.value){day.value=posted.value;day.dispatchEvent(new Event('change'));}
  });
  const packetMenu=el('select');
  const packets=new Map();
  const emptyPacket=new Option('Choose a standard','');
  packetMenu.append(emptyPacket);
  const itemMenu=el('select'),itemField=field('Question',itemMenu);
  const pacing=el('select');
  const durations=kind==='exit-ticket'?[3,2,1]:[7,6,5,4,3,2,1];
  pacing.append(...durations.map(minutes=>new Option(minutes+' min',String(minutes))));
  if(kind==='bellwork')pacing.append(new Option('No countdown',''));
  itemField.hidden=true;itemMenu.disabled=true;
  let libraryLoading=false,itemVersion=0,itemRows=[];
  const focus=input('checkbox',{checked:true});
  const focusLabel=field('Enable Lockstep Focus when posted',focus);
  focusLabel.className='daily-choice';
  const answers=[],choiceArea=el('div'),key=answerMenu(),secondKey=el('select'),youtube=input('url',{placeholder:'https://www.youtube.com/watch?v=…'});
  const preview=el('div');preview.className=video?'daily-preview daily-player':'daily-preview';preview.hidden=true;
  const markers=el('div');markers.className='daily-wide';
  const save=el('button','Post '+(video?'video lesson':kind==='bellwork'?'bellwork':'exit ticket'));save.type='submit';
  const checkpoints=[];
  let current=null,context='',requestId=0,working=false,polling=false,previewPlayer,previewObject,liveSignature='';
  choiceArea.className='daily-fields daily-wide';
  const addChoice=button('Add answer choice',()=>{
    answers.push(input('text',{required:true,maxLength:500}));
    drawChoices(key.value);
    answers.at(-1).focus();
  });
  function drawChoices(selected='',second=secondKey.value){
    key.replaceChildren(new Option('Choose the correct answer',''),
      ...answers.map((_,i)=>new Option(letter(i),String(i))));
    key.value=selected;
    secondKey.replaceChildren(new Option('One correct choice only',''),
      ...answers.map((_,i)=>new Option(letter(i),String(i))));
    secondKey.value=second;
    secondKey.disabled=Boolean(selectedQuestion);
    choiceArea.replaceChildren(...answers.map((choice,i)=>{
      const row=el('div');
      choice.readOnly=Boolean(selectedQuestion);
      const remove=button('Delete choice '+letter(i),()=>{
        const shift=value=>value===''||Number(value)===i?'':String(Number(value)-(Number(value)>i?1:0));
        const first=shift(key.value),second=shift(secondKey.value);
        answers.splice(i,1);
        drawChoices(first,second);
      });
      remove.disabled=answers.length<=2||Boolean(selectedQuestion);
      row.append(field('Choice '+letter(i),choice),remove);
      return row;
    }));
    choiceArea.append(addChoice,field('Correct choice',key),field('Second correct choice (optional)',secondKey));
    addChoice.disabled=answers.length>=8||Boolean(selectedQuestion);
    key.disabled=Boolean(selectedQuestion);
  }
  function setChoices(values,selected='',second=''){
    answers.splice(0,answers.length,...values.map(value=>input('text',{required:true,maxLength:500,value})));
    drawChoices(selected,second);
  }
  function selectClass(){
    const desired=section.value||classes.value;
    groups.populate(section,[...classes.options].filter(option=>option.value!=='0'),desired);
  }
  function stopPreview(){
    previewPlayer?.destroy();previewPlayer=null;
    if(previewObject){URL.revokeObjectURL(previewObject);previewObject=null;}
    preview.replaceChildren();preview.hidden=true;
  }
  let selectedPacket='',selectedQuestion=null;
  async function loadPackets(){
    if(!useLibrary||packets.size||libraryLoading||!signedIn()||!section.value)return;
    libraryLoading=true;
    try{
      const {packets:catalog}=await api(eachClass(section,scopeFor)[0],'catalog',kind,day.value,headers,{teacher:true});
      for(const packet of catalog){
        packets.set(packet.id,packet);
        packetMenu.append(new Option(packet.standard,packet.id));
      }
      packetMenu.value=selectedPacket;
    }catch(error){notice.textContent=error.message;}
    finally{libraryLoading=false;}
  }
  async function loadItems(){
    const request=++itemVersion;
    itemRows=[];itemMenu.disabled=true;itemField.hidden=!selectedPacket;
    itemMenu.replaceChildren(new Option('Loading questions…',''));
    if(!selectedPacket)return;
    try{
      const {items}=await api(eachClass(section,scopeFor)[0],'items',kind,day.value,headers,{teacher:true,packet:selectedPacket});
      if(request!==itemVersion)return;
      itemRows=items;
      itemMenu.replaceChildren(new Option(items.length?'Choose one question':'No indexed single-answer questions',''),
        ...items.map(item=>new Option('Question '+item.number+(item.summary?' · '+item.summary:''),String(item.number))));
      itemMenu.disabled=!items.length;
      itemMenu.value=selectedQuestion==null?'':String(selectedQuestion);
    }catch(error){if(request===itemVersion){notice.textContent=error.message;itemMenu.replaceChildren(new Option('Questions unavailable',''));}}
  }
  function applyQuestion(){
    const item=itemRows.find(row=>row.number===selectedQuestion);
    if(item)setChoices(['A','B','C','D'],String(item.answer));
    else drawChoices(key.value);
  }
  itemMenu.addEventListener('change',()=>{
    selectedQuestion=itemMenu.value?Number(itemMenu.value):null;
    if(!selectedQuestion)key.value='';
    applyQuestion();stopPreview();
    if(selectedQuestion)previewBtn.click();
  });
  packetMenu.addEventListener('change',()=>{
    selectedPacket=packetMenu.value;selectedQuestion=null;key.value='';applyQuestion();void loadItems();
    const packet=packets.get(selectedPacket);
    if(packet){
      standard.value=packet.standard;
      file.value='';
    }
    stopPreview();
  });
  file.addEventListener('change',()=>{
    if(!file.files[0])return;
    if(selectedPacket){
      selectedPacket='';selectedQuestion=null;packetMenu.value='';key.value='';applyQuestion();void loadItems();
    }
    stopPreview();showAttachment();
    if(!video)previewBtn.click();
  });
  function checkpoint(data={}){
    const group=el('fieldset'),row=el('div');row.className='daily-checkpoint';
    const time=input('text',{value:data.time?duration(data.time):'',placeholder:'1:30',required:true});
    const question=input('text',{value:data.prompt||'',maxLength:1000,required:true});
    const options=choiceFields(), correct=answerMenu();
    for(const [index,choice] of options.entries())choice.value=data.choices?.[index]||'';
    correct.value=Number.isInteger(data.answer)?String(data.answer):'';
    const item={group,time,question,options,correct};
    const label=el('legend','Pause and ask a question');
    const capture=button('Use preview time',()=>{
      if(!previewPlayer){notice.textContent='Open the video preview first.';return;}
      time.value=duration(Math.max(1,Math.floor(previewPlayer.time())));
    });
    const remove=button('Remove checkpoint',()=>{
      if(checkpoints.length===1){notice.textContent='A video needs at least one checkpoint.';return;}
      checkpoints.splice(checkpoints.indexOf(item),1);group.remove();
    });
    row.append(field('Timestamp (minutes:seconds)',time),field('Question',question),
      ...options.map((choice,index)=>field('Choice '+letter(index),choice)),field('Correct choice',correct));
    group.append(label,row,capture,remove);markers.append(group);checkpoints.push(item);
  }
  const previewBtn=button(video?'Preview video':'Preview attachment',()=>void perform(async(scope,date)=>{
    stopPreview();
    let source;
    if(file.files[0]){
      const chosen=file.files[0],type=chosen.type||(/\.pdf$/i.test(chosen.name)?'application/pdf':'');
      const inline=/^(?:application\/pdf|image\/(?:png|jpeg|webp|gif|avif|bmp))$/.test(type);
      previewObject=URL.createObjectURL(inline||video?chosen:chosen.slice(0,chosen.size,'application/octet-stream'));
      source={url:previewObject,type,name:chosen.name,download:!video&&!inline};
    }else if(selectedPacket){
      source=await api(scope,selectedQuestion?'item':'packet',kind,date,headers,{teacher:true,packet:selectedPacket,number:selectedQuestion});
    }else if(video&&youtube.value){
      const {youtubeId}=await videoTools();const id=youtubeId(youtube.value);
      if(!id)throw Error('Enter a valid YouTube video link.');
      source={youtube:id};
    }else if(current&&!removeAttachment)source=await api(scope,'media',kind,date,headers,{teacher:true,id:current.id});
    if(!source)throw Error(video?'Choose a video first.':'Choose an attachment first.');
    if(source.pdf){previewObject=questionUrl(source.pdf);source.url=previewObject;}
    preview.hidden=false;
    if(video){
      const {createLessonPlayer}=await videoTools();
      previewPlayer=await createLessonPlayer(preview,source,{teacher:true,onError:message=>{notice.textContent=message;}});
    }else mediaLabel(preview,source);
  }));
  grid.append(field('Class',section),field('Activity date',day),field('Saved posts in this class',posted),field('Title',title),field('Standard',standard),standards,
    field(video?'Directions (optional)':'Question or directions',prompt),
    ...(video?[field('YouTube link (or upload a video)',youtube)]:[]),
    ...(useLibrary?[field('Question bank standard',packetMenu),itemField]:[]),
    ...(!video?[field(kind==='bellwork'?'Bellwork countdown':'Exit ticket countdown',pacing)]:[]),
    field(video?'Upload MP4 or WebM, up to 50 MB':'Upload a photo, PDF, or other file (up to 15 MB)',file),
    focusLabel,previewBtn);
  if(!video)grid.append(fileState,clearAttachment);
  if(video){
    checkpoint();
    grid.append(markers,button('Add checkpoint',()=>{if(checkpoints.length<20)checkpoint();}));
  }else{
    grid.append(choiceArea);
  }
  form.append(grid,preview,save);body.append(form,notice,live);mount.append(panel);
  selectClass();
  new MutationObserver(selectClass).observe(classes,{childList:true,subtree:true});

  function fill(activity){
    current=activity;title.value=activity?.title||label;
    standard.value=activity?.standard||'';prompt.value=activity?.prompt||'';focus.checked=activity?.focus??true;
    file.value='';removeAttachment=false;showAttachment();selectedPacket=activity?.asset?.packet||'';selectedQuestion=activity?.asset?.number??null;
    packetMenu.value=selectedPacket;stopPreview();
    pacing.value=activity?.time_limit_seconds?String(activity.time_limit_seconds/60)
      :kind==='exit-ticket'?'3':activity?'':'6';
    if(useLibrary){if(panel.open)void loadItems();else itemField.hidden=true;}
    if(video){
      youtube.value=activity?.video?.youtube?'https://www.youtube.com/watch?v='+activity.video.youtube:'';
      checkpoints.length=0;markers.replaceChildren();
      for(const q of activity?.checkpoints?.length?activity.checkpoints:[{}])checkpoint(q);
    }else{
      setChoices(activity?.choices||['A','B','C','D'],Number.isInteger(activity?.answer)?String(activity.answer):'',activity?.second_answer==null?'':String(activity.second_answer));
    }
  }
  function control(text,action,data){
    return button(text,()=>void perform(async(scope,date)=>{
      await api(scope,action,kind,date,headers,{teacher:true,id:current.id,...data});
      await load();
    }));
  }
  function render(state){
    const {activity,responses}=state;
    const canEdit=Boolean(activity&&!activity.archived_at&&!responses.length);
    save.disabled=working||Boolean(activity&&!canEdit);
    save.textContent=activity?'Save changes to '+label:'Post '+label;
    const summary=JSON.stringify([activity?.id,activity?.title,activity?.focus,activity?.paused,activity?.archived_at,responses]);
    if(summary===liveSignature)return;
    liveSignature=summary;
    if(!activity){
      const unavailable=button('Delete '+label,()=>{});unavailable.disabled=true;
      live.replaceChildren(el('p','Nothing posted on this date. Choose a saved post above to manage it.'),unavailable);
      return;
    }
    live.replaceChildren(el('h3',activity.title+' · Responses'));
    if(activity.archived_at)live.append(el('p','Archived activity'));
    else live.append(control(activity.focus?'Turn Focus off':'Turn Focus on','focus',{value:!activity.focus}),
      control(activity.paused?'Unpause class':'Pause class','pause',{value:!activity.paused}));
    if(canEdit){
      live.append(button('Delete '+label,()=>void perform(async(scope,date)=>{
        if(!window.confirm('Delete this '+label+' for the selected class and date?'))return;
        await api(scope,'delete',kind,date,headers,{teacher:true,id:activity.id});
        await load(true);void listPosts();
        notice.textContent=label+' deleted.';
      })));
    }
    if(activity.archived_at||responses.length){
      live.append(el('p','This activity can be edited or deleted before students start. Posted student work is kept.'));
    }
    if(!responses.length){live.append(el('p','No students have started yet.'));return;}
    const wrapper=el('div');wrapper.className='daily-response-table';
    const table=el('table'),head=table.createTHead().insertRow(),rows=table.createTBody();
    head.append(...['Student','Status','Answer and explanation'].map(text=>el('th',text)));
    for(const student of responses){
      const row=rows.insertRow(),status=el('td',student.locked_by_teacher?'Locked by teacher':student.submitted_at?'Submitted':student.frozen?'Frozen':'Working');
      if(!student.submitted_at&&!activity.archived_at)status.append(control(student.frozen?'Unfreeze student':'Freeze student',
        'freeze',{value:!student.frozen,player:student.student}));
      if(!video&&!student.submitted_at&&!activity.archived_at&&Number.isInteger(student.choice)&&(activity.second_answer==null||student.second_choice!=null))
        status.append(control('Lock in answer','lock_answer',{player:student.student,draftVersion:student.draft_version}));
      const evidence=el('td');
      if(video){
        for(const [i,q] of (student.checkpoint_answers||[]).entries()){
          const item=activity.checkpoints[i];
          evidence.append(el('p',duration(item.time)+' · '+letter(q.choice)+'. '+item.choices[q.choice]+
            (q.correct?' (correct)':' (incorrect)')+(q.explanation?'\n'+q.explanation:'')));
        }
      }else if(Number.isInteger(student.choice)){
        const picked=[student.choice,student.second_choice].filter(Number.isInteger).sort((a,b)=>a-b);
        const correct=[activity.answer,activity.second_answer].filter(Number.isInteger).sort((a,b)=>a-b);
        const matches=picked.length===correct.length&&picked.every((index,i)=>index===correct[i]);
        evidence.textContent=(student.submitted_at?'':'Draft · ')+picked.map(index=>{
          const value=activity.choices[index];
          return value===letter(index)?letter(index):letter(index)+'. '+value;
        }).join(' / ')+(student.submitted_at?(matches?' (correct)':' (incorrect)'):'')+
          (student.explanation?' · '+student.explanation:'');
      }
      row.append(el('td',student.name),status,evidence);
    }
    wrapper.append(table);live.append(wrapper);
  }

  async function load(reset=false){
    if(!panel.open||!signedIn()||!section.value||!day.value||polling&&!reset)return;
    if(section.value==='all'){
      if(reset){
        requestId++;polling=false;fill(null);
        live.replaceChildren(el('p','Posts go to every class. Open one class to manage its live activity and see student responses.'));
        save.textContent='Post '+label+' to all classes';save.disabled=working;
      }
      return;
    }
    const request=++requestId,selected=scopeFor(section.value)+'|'+day.value;
    polling=true;
    if(selected!==context||reset){context=selected;current=null;save.disabled=true;liveSignature='';live.replaceChildren();stopPreview();}
    try{
      const state=await api(scopeFor(section.value),'status',kind,day.value,headers,{teacher:true});
      if(request!==requestId)return;
      if(reset||state.activity?.id!==current?.id||!state.activity&&!current&&!title.value)fill(state.activity);
      current=state.activity;
      save.disabled=working;
      render(state);
    }catch(error){if(request===requestId)notice.textContent=error.message;}
    finally{if(request===requestId)polling=false;}
  }
  async function perform(task){
    if(working||!signedIn()||!section.value||!day.value)return;
    const scope=eachClass(section,scopeFor)[0],date=day.value;
    working=true;section.disabled=day.disabled=save.disabled=true;notice.textContent='';
    try{await task(scope,date);}
    catch(error){notice.textContent=error.message;}
    finally{working=false;section.disabled=day.disabled=false;void load();}
  }
  async function upload(scope,date){
    const attachment=file.files[0];
    if(!attachment)return null;
    const {asset,url}=await api(scope,'upload',kind,date,headers,{teacher:true,name:attachment.name,size:attachment.size});
    const data=attachment.type===asset.type?attachment:attachment.slice(0,attachment.size,asset.type);
    const response=await fetch(url,{method:'PUT',body:data,signal:AbortSignal.timeout(120000)});
    if(!response.ok)throw Error('The upload did not finish (HTTP '+response.status+'). Choose the file and try again.');
    return asset;
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();
    void perform(async(scope,date)=>{
      const payload={title:title.value,standard:standard.value,prompt:prompt.value,focus:focus.checked,teacher:true};
      async function publish(target,existing){
        const plan={...payload};
        if(video){
          const {youtubeId}=await videoTools();
          const id=youtube.value?youtubeId(youtube.value):null;
          if(youtube.value&&!id)throw Error('Enter a valid link for one YouTube video.');
          if(id&&file.files[0])throw Error('Choose one video source.');
          const markerList=checkpoints.map(marker=>({
            time:parseTime(marker.time.value),prompt:marker.question.value,
            choices:marker.options.map(option=>option.value),answer:Number(marker.correct.value)
          })).sort((a,b)=>a.time-b.time);
          if(markerList.some((item,i)=>!Number.isInteger(item.time)||item.time<1||item.time>21600||
            (i>0&&item.time===markerList[i-1].time)))throw Error('Use a different timestamp after the beginning for each question.');
          const asset=id?null:await upload(target,date)||existing?.video?.file||null;
          if(!id&&!asset)throw Error('Paste a YouTube link or upload a video.');
          plan.video=id?{youtube:id}:{file:asset};plan.checkpoints=markerList;
        }else{
          plan.choices=answers.map(option=>option.value);plan.answer=Number(key.value);
          plan.secondAnswer=secondKey.value===''?null:Number(secondKey.value);
          if(plan.secondAnswer===plan.answer)throw Error('Choose two different correct choices.');
          if(!video)plan.timeLimitSeconds=pacing.value?Number(pacing.value)*60:null;
          if(selectedPacket&&!selectedQuestion&&!(existing?.asset?.packet===selectedPacket&&!existing?.asset?.number))
            throw Error('Choose one question from the selected standard.');
          plan.asset=selectedPacket?{packet:selectedPacket,number:selectedQuestion}:await upload(target,date)
            ||(removeAttachment||existing?.asset?.packet?null:existing?.asset)||null;
          if(selectedPacket&&!selectedQuestion&&!prompt.value.trim())throw Error('Enter the question number or directions students should follow in the packet.');
        }
        await api(target,'publish',kind,date,headers,plan);
      }
      if(section.value==='all'){
        const outcome=await groups.apply(section,async value=>{
          const target=scopeFor(value);
          const {activity,responses}=await api(target,'status',kind,date,headers,{teacher:true});
          if(activity?.archived_at||responses.length)throw Error('Students already started this activity or it was archived.');
          await publish(target,activity);
        });
        notice.textContent=groups.summary(outcome,'Posted to');
        save.disabled=false;
        return;
      }
      await publish(scope,current);
      notice.textContent='Posted to the selected class for '+date+'.';
      await load(true);void listPosts();
    });
  });
  for(const menu of [section,day])menu.addEventListener('change',()=>{void load(true);void loadPackets();void listPosts();});
  panel.addEventListener('toggle',()=>{if(panel.open){void load(true);void loadPackets();void listPosts();}else stopPreview();});
  setInterval(()=>{if(!document.hidden)void load();},5000);
  fill(null);
}

function guidedNotes({classes,scopeFor,scope,headers,signedIn,mount,anchor,eligible}){
  const teacher=Boolean(classes),kind='guided-notes',{panel,body}=shell(kind,'Guided Notes',teacher);
  const section=el('select'),day=input('date',{required:true,value:localDay()});
  const form=el('form'),title=input('text',{required:true,maxLength:120});
  const prompt=Object.assign(el('textarea'),{rows:6,maxLength:12000});
  const file=input('file'),attachment=el('p'),notice=msg(),preview=el('div');
  preview.className='daily-preview';
  const save=Object.assign(el('button','Save Guided Notes'),{type:'submit'});
  const removeFile=input('checkbox');
  const remove=button('Delete Guided Notes',()=>void run(async(send)=>{
    if(!window.confirm('Delete the guided notes for this class and date?'))return;
    await send('delete');await load();notice.textContent='Guided notes deleted.';
  }));
  const currentScope=()=>teacher?scopeFor(section.value):scope;
  const send=(action,payload={},target=currentScope())=>api(target,action,kind,day.value,headers,{teacher,...payload});
  let current=null,version=0,busy=false;
  async function run(task){
    if(busy)return;
    busy=true;section.disabled=day.disabled=save.disabled=remove.disabled=true;
    notice.textContent='';
    try{await task(send);}catch(error){notice.textContent=error.message;}
    finally{busy=false;section.disabled=day.disabled=save.disabled=remove.disabled=false;}
  }
  async function load(){
    if(!panel.open||!day.value||(teacher?(!signedIn()||!section.value):!eligible()))return;
    const request=++version;
    preview.replaceChildren();current=null;form.inert=true;
    if(teacher&&section.value==='all'){
      title.value='';prompt.value='';file.value='';removeFile.checked=false;
      remove.hidden=true;attachment.textContent='Each class keeps its saved attachment unless you upload a replacement.';
      form.inert=false;return;
    }
    try{
      const {activity}=await send('status');
      if(request!==version)return;
      current=activity;
      if(teacher){
        title.value=activity?.title||'';prompt.value=activity?.prompt||'';file.value='';removeFile.checked=false;
        attachment.textContent=activity?.asset?'Saved attachment: '+activity.asset.name:'';
        remove.hidden=!activity;
      }else if(activity){
        const text=el('p',activity.prompt);text.style.whiteSpace='pre-wrap';
        preview.append(el('h3',activity.title),text);
      }else preview.append(el('p','No Guided Notes posted for this date.'));
      if(activity?.asset){
        const source=await send('media');
        if(request===version){const media=el('div');media.className='daily-preview';mediaLabel(media,source);preview.append(media);}
      }
    }catch(error){if(request===version)notice.textContent=error.message;}
    finally{if(request===version)form.inert=false;}
  }
  if(teacher){
    function sync(){
      const previous=section.value;
      groups.populate(section,classes.options,previous||classes.value);
    }
    sync();new MutationObserver(sync).observe(classes,{childList:true,subtree:true});
    form.className='daily-fields';
    form.append(field('Title',title),field('Guided notes or directions',prompt),field('Upload a photo or PDF (up to 15 MB)',file),
      attachment,field('Remove saved attachment',removeFile),save,remove);
    form.onsubmit=event=>{
      event.preventDefault();
      void run(async()=>{
        const publish=async(target,existing)=>{
          let asset=removeFile.checked?null:existing?.asset||null;
          const chosen=file.files[0];
          if(chosen){
            const upload=await send('upload',{name:chosen.name,size:chosen.size},target);
            const response=await fetch(upload.url,{method:'PUT',body:chosen.slice(0,chosen.size,upload.asset.type),signal:AbortSignal.timeout(120000)});
            if(!response.ok)throw Error('The file upload did not finish.');
            asset=upload.asset;
          }
          await send('publish',{title:title.value,prompt:prompt.value,asset},target);
        };
        if(section.value==='all'){
          const outcome=await groups.apply(section,async value=>{
            const target=scopeFor(value),{activity}=await send('status',{},target);
            await publish(target,activity);
          });
          notice.textContent=groups.summary(outcome,'Saved to');return;
        }
        await publish(currentScope(),current);
        await load();notice.textContent='Guided notes saved to the selected class.';
      });
    };
    section.addEventListener('change',()=>void load());
    body.append(field('Class',section),field('Notes date',day),form,notice,preview);
    mount.append(panel);
  }else{
    day.max=localDay();
    body.append(field('Notes date',day),notice,preview);
    anchor.before(panel);
    const refresh=()=>{panel.hidden=!eligible();};
    refresh();setInterval(refresh,3000);
  }
  day.addEventListener('change',()=>void load());
  panel.addEventListener('toggle',()=>{if(panel.open)void load();});
}

const agendaFocusOpen='──── Lesson focus ────';
const agendaFocusClose='──── End lesson focus ────';
const agendaFocusKeys=[['standards','Standards'],['objectives','Objectives'],['vocab','Vocabulary']];
const emptyAgendaFocus=()=>({standards:'',objectives:'',vocab:''});
function normalizeAgendaFocus(value){
  return Object.fromEntries(agendaFocusKeys.map(([key])=>[key,typeof value?.[key]==='string'?value[key].trim().slice(0,2800):'']));
}
function hasAgendaFocus(value){return agendaFocusKeys.some(([key])=>Boolean(value[key]));}
function serializeAgendaFocus(text,value){
  const focus=normalizeAgendaFocus(value);
  if(!hasAgendaFocus(focus))return String(text||'').trim();
  // Text is kept readable on an older classroom page with no separate Lesson Focus box.
  const escape=value=>value.split('\n').map(line=>line.startsWith('  ')||agendaFocusKeys.some(([,label])=>line===label+':')||
    line===agendaFocusOpen||line===agendaFocusClose?'  '+line:line).join('\n');
  const content=agendaFocusKeys.map(([key,label])=>label+':\n'+escape(focus[key])).join('\n');
  return [String(text||'').trim(),agendaFocusOpen+'\n'+content+'\n'+agendaFocusClose].filter(Boolean).join('\n\n');
}
function deserializeAgendaFocus(input){
  const text=String(input||''), last='\n'+agendaFocusClose;
  if(!text.endsWith(last))return {text,focus:null};
  const begin=text.lastIndexOf(agendaFocusOpen+'\n');
  if(begin<0)return {text,focus:null};
  const block=text.slice(begin+agendaFocusOpen.length+1,-last.length), values=emptyAgendaFocus();
  const lines=block.split('\n');
  let index=-1;
  for(const line of lines){
    const i=agendaFocusKeys.findIndex(([,label])=>line===label+':');
    if(i===index+1&&i>=0){index=i;continue;}
    if(index<0)return {text,focus:null};
    values[agendaFocusKeys[index][0]]+=(values[agendaFocusKeys[index][0]]?'\n':'')+
      (line.startsWith('  ')?line.slice(2):line);
  }
  if(index!==agendaFocusKeys.length-1)return {text,focus:null};
  return {text:text.slice(0,begin).trimEnd(),focus:normalizeAgendaFocus(values)};
}
function renderAgendaFocus(focus){
  const box=el('section');box.className='lesson-focus-display';
  box.append(el('h4','Lesson Focus'));
  for(const [key,label] of agendaFocusKeys)if(focus[key]){
    box.append(el('h5',label),el('p',focus[key]));
  }
  return box;
}

function agenda({classes,scopeFor,scope,headers,signedIn,mount,anchor,eligible}){
  const teacher=Boolean(classes),{panel,body}=shell('agenda','Announcements & Agenda',teacher);
  const section=el('select'),day=input('date',{required:true,value:localDay()});
  const form=el('form'),title=input('text',{required:true,maxLength:120});
  const prompt=Object.assign(el('textarea'),{rows:5,maxLength:12000});
  const files=input('file',{multiple:true}),list=el('ul'),notice=msg(),post=el('section');
  const save=Object.assign(el('button','Post agenda'),{type:'submit'});
  const remove=button('Delete post',()=>void update(async()=>{
    if(!window.confirm('Delete this announcement or agenda for the selected class and date?'))return;
    await send('delete');
    await load();
    notice.textContent='Post deleted.';
  }));
  const currentScope=()=>teacher?scopeFor(section.value):scope;
  const send=(action,payload={},target=currentScope())=>api(target,action,'agenda',day.value,headers,{teacher,...payload});
  let current=null,version=0,busy=false,ready=false;
  const uploaded=new WeakMap();
  const focusBox=el('fieldset'),focusFields=emptyAgendaFocus(),focusStatus=msg();
  const includeFocus=input('checkbox');
  focusBox.className='lesson-focus-editor';
  focusBox.append(el('legend','Lesson Focus'),el('p','Edit the student-facing standards, objectives, and vocabulary before posting. Your announcement and attachments stay separate.'),
    field('Include this box when I post',includeFocus));
  let focusRevision=0;
  const localKey=()=>location.pathname+':agenda-lesson-focus:'+day.value;
  function readFocus(){
    return normalizeAgendaFocus(Object.fromEntries(agendaFocusKeys.map(([key])=>[key,focusFields[key].value])));
  }
  function fillFocus(value){
    const clean=normalizeAgendaFocus(value);
    for(const [key] of agendaFocusKeys)focusFields[key].value=clean[key];
    includeFocus.checked=hasAgendaFocus(clean);
  }
  async function suggestFocus(request,{force=false}={}){
    if(!teacher||!ready||request!==version)return;
    const tagged=++focusRevision, date=day.value;
    try{
      const stored=!force?JSON.parse(localStorage.getItem(localKey())||'null'):null;
      const provider=window.loadAgendaMasterFocus;
      if(force&&!provider){focusStatus.textContent='No master planner is connected to this dashboard. Enter and remember your own focus for this date.';return;}
      const found=stored||await provider?.(date);
      if(request!==version||day.value!==date||tagged!==focusRevision)return;
      if(found&&hasAgendaFocus(normalizeAgendaFocus(found))){
        fillFocus(found);focusStatus.textContent=stored?'Filled from your remembered focus for this date.':'Filled from your Master Lesson Plan. You can edit before posting.';
      }else if(force)focusStatus.textContent='No saved lesson focus for this date. You can enter it here.';
    }catch{if(request===version&&tagged===focusRevision)focusStatus.textContent='Could not load the saved lesson focus. You can enter it here.';}
  }
  if(teacher){
    for(const [key,label] of agendaFocusKeys){
      const area=Object.assign(el('textarea'),{rows:key==='standards'?2:4,maxLength:2800});
      focusFields[key]=area;
      area.addEventListener('input',()=>{focusRevision++;includeFocus.checked=hasAgendaFocus(readFocus());focusStatus.textContent=''});
      focusBox.append(field(label,area));
    }
    includeFocus.addEventListener('change',()=>{focusRevision++;});
    const copyButtons=el('div');copyButtons.className='lesson-focus-actions';
    if(!/(?:wright\.html|\/biology\/)/i.test(location.pathname)){
      copyButtons.append(button('Use Master Lesson Plan',()=>void suggestFocus(version,{force:true})));
    }
    copyButtons.append(button('Remember focus for this date',()=>{
      try{
        const entry=readFocus();
        if(!hasAgendaFocus(entry)){localStorage.removeItem(localKey());focusStatus.textContent='Remembered focus cleared on this browser.';}
        else{localStorage.setItem(localKey(),JSON.stringify(entry));focusStatus.textContent='Remembered on this browser for this date. This did not post anything.';}
      }catch{focusStatus.textContent='This browser could not remember the focus. You can still post it.';}
    }));
    focusBox.append(copyButtons,focusStatus);
  }


  function drawFiles(assets){
    list.replaceChildren(...assets.map(({name,path,type})=>{
      const row=el('li'),player=el('div');
      row.append(el('span',name+' '));
      async function openFile(preview=false){
        const request=version;
        try{
          const {url}=await send('media',{path,preview});
          if(request!==version)return;
          if(preview){
            const video=Object.assign(el('video'),{src:url,controls:true,preload:'metadata'});
            player.replaceChildren(video);
            video.focus();
          }else{
            const link=Object.assign(el('a'),{href:url,download:name,rel:'noreferrer'});
            row.append(link);link.click();link.remove();
          }
        }catch(error){if(request===version)notice.textContent=error.message;}
      }
      row.append(button('Download',()=>void openFile()));
      if(type.startsWith('video/'))row.append(button('Open video',()=>void openFile(true)),player);
      if(teacher){
        const removeFile=input('checkbox');
        removeFile.value=path;removeFile.name='remove-file';
        row.append(field('Remove on save',removeFile));
      }
      return row;
    }));
    list.hidden=!assets.length;
  }
  async function load(){
    const request=++version;
    ready=false;form.inert=true;
    focusRevision++;if(teacher){fillFocus(null);focusStatus.textContent='';}
    post.replaceChildren();drawFiles([]);current=null;
    notice.textContent='';
    if(!panel.open||!day.value||(teacher?(!signedIn()||!section.value):!eligible()))return;
    if(teacher&&section.value==='all'){
      title.value='';prompt.value='';files.value='';
      save.textContent='Post agenda to all classes';remove.hidden=true;
      notice.textContent='Any saved attachments stay with their class. New files are added to each post.';
      ready=true;form.inert=false;void suggestFocus(request);return;
    }
    notice.textContent='Loading agenda…';
    try{
      const {activity}=await send('status');
      if(request!==version)return;
      current=activity;
      const stored=deserializeAgendaFocus(activity?.prompt);
      if(teacher){
        title.value=activity?.title||'';prompt.value=stored.text;files.value='';
        if(stored.focus){fillFocus(stored.focus);focusStatus.textContent='Loaded the published focus for this class.';}
        save.textContent=activity?'Update post':'Post agenda';
        remove.hidden=!activity;
      }else if(activity){
        const directions=el('p',stored.text);
        directions.className='agenda-text';
        post.append(el('h3',activity.title));
        if(stored.text)post.append(directions);
        if(stored.focus)post.append(renderAgendaFocus(stored.focus));
      }
      drawFiles(activity?.assets||[]);
      notice.textContent=activity||teacher?'':'No announcements or agenda posted for this date.';
      ready=true;form.inert=false;
      if(teacher&&!stored.focus)void suggestFocus(request);
    }catch(error){
      if(request===version)notice.textContent=error.message;
    }
  }
  async function update(task){
    if(busy||!ready)return;
    busy=true;section.disabled=day.disabled=true;form.inert=true;
    notice.textContent='';
    try{await task();}catch(error){notice.textContent=error.message;}
    finally{busy=false;section.disabled=day.disabled=false;form.inert=!ready;}
  }
  if(teacher){
    function syncClasses(){
      const previous=section.value;
      groups.populate(section,classes.options,previous||classes.value);
      if(previous!==section.value&&!busy)void load();
    }
    syncClasses();
    new MutationObserver(syncClasses).observe(classes,{childList:true,subtree:true});
    form.className='daily-fields';
    form.append(field('Title',title),field('Announcement or agenda',prompt),
      focusBox,field('Attachments · up to 10 files, 50 MB each',files),list,save,remove);
    form.addEventListener('submit',event=>{
      event.preventDefault();
      void update(async()=>{
        const agendaText=serializeAgendaFocus(prompt.value,includeFocus.checked?readFocus():null);
        if(agendaText.length>12000)throw Error('The announcement plus Lesson Focus must be under 12,000 characters. Shorten the text before posting.');
        const removed=new Set([...list.querySelectorAll('input:checked')].map(option=>option.value));
        const chosen=[...files.files];
        const publish=async(target,existing)=>{
          const assets=(existing?.assets||[]).filter(asset=>!removed.has(asset.path));
          if(assets.length+chosen.filter(file=>!assets.some(asset=>asset.path===uploaded.get(file)?.get(target+'/'+day.value)?.path)).length>10)throw Error('Choose up to 10 attachments for this post.');
          if(chosen.some(file=>!file.size||file.size>50*1024*1024))throw Error('Each attachment must be between 1 byte and 50 MB.');
          if(!title.value.trim()||(!agendaText&&!assets.length&&!chosen.length))
            throw Error('Add a title and enter agenda text, add a Lesson Focus, or attach a file.');
          for(const [index,file] of chosen.entries()){
            const key=target+'/'+day.value;
            const byClass=uploaded.get(file)||new Map();
            uploaded.set(file,byClass);
            const previous=byClass.get(key);
            if(previous){
              if(!assets.some(asset=>asset.path===previous.path))assets.push(previous);
              continue;
            }
            notice.textContent='Uploading file '+(index+1)+' of '+chosen.length+'…';
            const upload=await send('upload',{name:file.name,size:file.size},target);
            const response=await fetch(upload.url,{method:'PUT',body:file.slice(0,file.size,upload.asset.type),
              signal:AbortSignal.timeout(180000)});
            if(!response.ok)throw Error('The upload did not finish for '+file.name+'. Try posting again.');
            byClass.set(key,upload.asset);
            assets.push(upload.asset);
          }
          await send('publish',{title:title.value,prompt:agendaText,assets},target);
        };
        if(section.value==='all'){
          const outcome=await groups.apply(section,async value=>{
            const target=scopeFor(value),{activity}=await send('status',{},target);
            await publish(target,activity);
          });
          notice.textContent=groups.summary(outcome,'Posted to');return;
        }
        await publish(currentScope(),current);
        await load();
        if(ready)notice.textContent='Posted to the selected class for '+day.value+'.';
      });
    });
    section.addEventListener('change',()=>void load());
    body.append(field('Class',section),field('Post date',day),form,notice,
      button('Refresh agenda',()=>{if(!busy)void load();}));
    mount.append(panel);
  }else{
    day.max=localDay();
    body.append(field('Agenda date',day),post,list,notice,button('Refresh agenda',()=>void load()));
    anchor.before(panel);
    panel.open=true;
    const refresh=()=>{
      const visible=eligible()&&!document.documentElement.hasAttribute('data-bellwork-first');
      if(panel.hidden===!visible)return;
      panel.hidden=!visible;
      void load();
    };
    panel.hidden=true;
    refresh();
    document.addEventListener('classroom-student-session',refresh);
    document.addEventListener('classroom-bellwork-gate',refresh);
    setInterval(refresh,3000);
  }
  day.addEventListener('change',()=>void load());
  panel.addEventListener('toggle',()=>{if(panel.open&&!panel.hidden&&!busy)void load();});
}

window.initTeacherDailyWork=options=>{
  if(!options.classes||!options.mount)return;
  for(const [kind,label] of definitions)teacherPanel({kind,label,options});
  guidedNotes(options);
  agenda(options);
};

function studentPanel({kind,label,scope,headers,anchor,eligible}){
  const video=kind==='video',{panel,body}=shell(kind,label,false);
  const day=input('date',{value:localDay(),max:localDay()});
  const dateField=field('Activity date',day);
  const title=el('h3'),standard=el('p'),notice=msg(),start=button('Start activity',()=>void change('start'));
  const content=el('div'),prompt=el('p'),pace=el('p'),media=el('div'),form=el('form');
  pace.hidden=true;pace.className='daily-countdown';
  media.className=video?'daily-player':'daily-preview';
  const questions=el('fieldset'),question=el('legend','Choose an answer'),answers=el('div');
  answers.className='daily-answers';
  const explanation=Object.assign(el('textarea'),{name:'explanation',rows:4,maxLength:4000,required:!video});
  const submit=el('button',video?'Submit and continue':'Submit answer and explanation');submit.type='submit';
  const play=button('Start video',()=>{wanted=true;needsTap=false;play.hidden=true;resume();});
  const videoStatus=msg();
  questions.append(question,answers,field(video?'Explain your answer (optional)':'Explain your answer',explanation),submit);
  form.append(questions);content.append(pace,prompt,media,play,videoStatus,form);
  body.append(dateField,title,standard,notice,start,content);anchor.before(panel);
  panel.hidden=true;
  let state,request=0,busy=false,polling=false,departing=false,left=false,mediaFor='',signature='',
    player=null,loadingMedia=false,mediaFailed=false,wanted=false,gate=null,appliedStart=false,pausedByPolicy=false,finished=false,needsTap=false,reachable=false,questionObject=null;
  let lastDraft='',draftTimer,draftSending=false;
  const bellwork=kind==='bellwork';
  const dialog=bellwork?el('dialog'):null;
  const modalTitle=bellwork?el('h2','Bellwork'):null;
  const checkNotice=bellwork?msg():null;
  const retry=bellwork?button('Retry Bellwork check',()=>void load(true)):null;
  const panelSlot=bellwork?document.createComment('Bellwork position'):null;
  let checkedDay='',sessionKey='',checkedAt=0;
  if(dialog){
    dialog.className='bellwork-first';
    modalTitle.id='bellwork-first-title';
    modalTitle.tabIndex=-1;
    dialog.setAttribute('aria-labelledby',modalTitle.id);
    dialog.addEventListener('cancel',event=>event.preventDefault());
    dialog.append(modalTitle,checkNotice,retry);
    panel.before(panelSlot,dialog);
  }
  function setGate(mode){
    if(!dialog)return;
    const required=mode==='required';
    dateField.hidden=required;
    panel.firstElementChild.hidden=required;
    if(required){
      if(!dialog.contains(panel))dialog.append(panel);
      panel.open=true;
    }else if(dialog.contains(panel)){
      panelSlot.after(panel);
      panel.open=false;
    }
    checkNotice.textContent=mode==='checking'?'Checking for today’s Bellwork…':
      mode==='error'?'Could not check today’s Bellwork. Try again.':'';
    checkNotice.hidden=required;
    retry.hidden=mode!=='error';
    const wasOpen=dialog.open;
    if(mode&&!wasOpen)dialog.showModal();
    if(!mode&&wasOpen)dialog.close();
    const root=document.documentElement;
    if(root.hasAttribute('data-bellwork-first')!==Boolean(mode)){
      root.toggleAttribute('data-bellwork-first',Boolean(mode));
      document.dispatchEvent(new Event('classroom-bellwork-gate'));
    }
    if(mode&&!wasOpen)modalTitle.focus();
    if(required&&document.activeElement===modalTitle&&!start.hidden)start.focus();
  }
  const frozen=()=>Boolean(state?.response?.frozen||state?.activity?.paused||left);
  const active=()=>Boolean(reachable&&state?.response&&!state.response.submitted_at&&!frozen());
  const canPlay=()=>active()&&video&&wanted&&gate===null&&panel.open&&!document.hidden&&!finished;
  function resume(){if(player&&canPlay())void player.play();}
  function resetMedia(){
    player?.destroy();player=null;media.replaceChildren();mediaFor='';mediaFailed=false;
    if(questionObject){URL.revokeObjectURL(questionObject);questionObject=null;}
    wanted=false;needsTap=false;gate=null;appliedStart=false;finished=false;pausedByPolicy=false;
    play.textContent='Start video';play.hidden=true;videoStatus.textContent='';
  }
  const run=(action,data={},keepalive=false)=>api(scope,action,kind,day.value,headers,data,keepalive);
  function setFields(choices,text){
    const next=JSON.stringify([state?.activity?.id,gate,choices,text]);
    if(next===signature)return;
    signature=next;form.reset();const multi=!video&&state.activity.selectTwo;
    question.textContent=multi?'Select two answers':text;
    answers.replaceChildren(...choices.map((answer,index)=>{
      const option=input(multi?'checkbox':'radio',{name:'choice',value:index,required:!multi});
      const label=el('label',state?.activity?.singleQuestion?letter(index):letter(index)+'. '+answer);
      label.className='daily-choice';label.prepend(option);
      return label;
    }));
    if(!video&&state?.response){
      const saved=state.response;
      for(const option of answers.querySelectorAll('input'))
        option.checked=[saved.choice,saved.secondChoice].includes(Number(option.value));
      explanation.value=saved.explanation||'';
      lastDraft=JSON.stringify([saved.choice??null,saved.secondChoice??null,explanation.value.trim()]);
    }
  }
  function showCheckpoint(index){
    const item=state.activity.checkpoints[index];
    if(!item)return;
    gate=index;
    player.pause();
    if(Math.abs(player.time()-item.time)>.22)player.seek(item.time);
    setFields(item.choices,item.prompt);
    videoStatus.textContent='Paused at '+duration(item.time)+'. Answer to continue.';
    paint();
  }
  function checkTime(){
    if(!canPlay()||!player)return;
    const next=state.response.next;
    const item=state.activity.checkpoints[next];
    if(item&&player.time()>=item.time)showCheckpoint(next);
  }
  async function ended(){
    if(!active()||finished||!panel.open||document.hidden)return;
    if(state.activity.checkpoints[state.response.next]){
      showCheckpoint(state.response.next);
      return;
    }
    finished=true;
    await change('finish_video');
    if(!state?.response?.submitted_at)finished=false;
  }
  async function ensureMedia(){
    const activity=state?.activity;
    if(!active()||!activity?.hasMedia||mediaFor===activity.id||loadingMedia||mediaFailed)return;
    const id=activity.id;
    loadingMedia=true;
    try{
      const source=await run('media',{id});
      if(id!==state?.activity?.id||!active())return;
      if(video){
        const {createLessonPlayer}=await videoTools();
        const made=await createLessonPlayer(media,source,{
          onEnded:()=>void ended(),
          onPlay:()=>{if(!canPlay())player?.pause();else {needsTap=false;play.hidden=true;checkTime();}},
          onPause:()=>{if(canPlay())setTimeout(resume,150);},
          onBlocked:()=>{needsTap=true;play.textContent='Resume video';play.hidden=false;},
          onError:message=>{mediaFailed=true;notice.textContent=message;}
        });
        if(id!==state?.activity?.id){made.destroy();return;}
        player=made;
        if(state.response.next>0&&!appliedStart){
          player.seek(state.activity.checkpoints[state.response.next-1].time);
        }
        appliedStart=true;
        play.hidden=false;
      }else {
        if(source.pdf){questionObject=questionUrl(source.pdf);source.url=questionObject;}
        mediaLabel(media,source);
      }
      mediaFor=id;
    }catch(error){if(id===state?.activity?.id){mediaFailed=true;notice.textContent=error.message;}}
    finally{loadingMedia=false;}
  }
  function updatePace(){
    const limit=state?.activity?.timeLimitSeconds;
    const started=Date.parse(state?.response?.startedAt);
    pace.hidden=!limit||!Number.isFinite(started)||!active();
    if(pace.hidden)return;
    const seconds=Math.max(0,limit-Math.max(0,Math.floor((Date.now()-started)/1000)));
    pace.textContent=seconds?duration(seconds)+' left':'Time is up. Submit when ready.';
  }
  if(!video)setInterval(updatePace,1000);
  function paint(){
    updatePace();
    const {activity,response}=state||{};
    title.textContent=activity?.title||label;
    standard.textContent=activity?.standard?'Standard '+activity.standard:'';
    const blocked=frozen(), done=Boolean(response?.submitted_at);
    start.hidden=!activity||Boolean(response)||blocked;start.disabled=busy;
    content.hidden=!activity||!response||done||blocked;
    const policyMessage=!activity?'Nothing posted for this date.':response?.lockedByTeacher?'Your teacher locked in your answer.':done?'Submitted. Your teacher can review your work.':
      left?'Checking your Lockstep status…':response?.frozen?'Your work is frozen. Ask your teacher to unfreeze it.':
      activity.paused?'Your teacher paused this activity.':'';
    if(policyMessage||!mediaFailed)notice.textContent=policyMessage;
    if(content.hidden){
      if(player){if(wanted)pausedByPolicy=true;player.pause();}
      return;
    }
    prompt.textContent=activity.prompt||(activity.singleQuestion?'Read the question and choose A, B, C, or D in the order shown.':'');
    media.hidden=!activity.hasMedia;
    questions.disabled=busy;
    play.hidden=!video||!player||gate!==null||wanted&&!needsTap;
    if(video){
      form.hidden=gate===null;
      if(pausedByPolicy){pausedByPolicy=false;resume();}
    }else{
      form.hidden=false;play.hidden=true;
      setFields(activity.choices,'Choose an answer');
    }
    void ensureMedia();
  }
  async function load(force=false){
    panel.hidden=!eligible();
    if(panel.hidden){
      if(state){state=null;resetMedia();}
      if(bellwork&&sessionKey){
        request++;polling=false;checkedDay='';sessionKey='';setGate('');
      }
      return;
    }
    const today=localDay();
    if(bellwork){
      const identity=headers().Authorization||'';
      if(sessionKey!==identity||checkedDay&&checkedDay!==today){
        request++;polling=false;checkedDay='';sessionKey=identity;
        state=null;signature='';lastDraft='';resetMedia();
        day.value=today;
      }
      day.max=today;
    }
    if(polling&&!force||!bellwork&&!panel.open)return;
    if(bellwork&&!force&&!panel.open&&!dialog.open&&checkedDay===today&&Date.now()-checkedAt<12000)return;
    const version=++request;
    polling=true;
    if(bellwork&&checkedDay!==today)setGate('checking');
    try{
      let data;
      if(bellwork){
        const todaysWork=await api(scope,'status',kind,today,headers);
        if(version!==request)return;
        checkedDay=today;checkedAt=Date.now();
        const required=Boolean(todaysWork.activity&&!todaysWork.response?.submitted_at);
        if(required)day.value=today;
        if(day.value===today)data=todaysWork;
        if(!required&&dialog.contains(panel))apply(todaysWork);
        if(!required)setGate('');
        if(required){
          apply(todaysWork);
          setGate('required');
          return;
        }
      }
      if(panel.open)apply(data||await run('status'));
    }catch(error){
      if(version===request){
        reachable=false;pausedByPolicy=wanted;player?.pause();content.hidden=true;
        if(bellwork&&(dialog.open||checkedDay!==today))setGate('error');
        notice.textContent=error.message;
      }
    }finally{if(version===request)polling=false;}
    function apply(data){
      if(version!==request)return;
      if(state?.activity?.id!==data.activity?.id){resetMedia();signature='';lastDraft='';}
      else if(video&&gate!==null&&data.response?.next>gate){gate=null;videoStatus.textContent='';}
      state=data;reachable=true;
      paint();
    }
  }
  async function change(action,data={}){
    if(!state?.activity||busy||!eligible())return false;
    const id=state.activity.id;
    busy=true;request++;polling=false;paint();
    try{
      await run(action,{id,...data});
      await load(true);
      return true;
    }catch(error){await load(true);notice.textContent=error.message;return false;}
    finally{busy=false;questions.disabled=!active();start.disabled=false;}
  }
  async function saveDraft(){
    if(video||!active()||busy||draftSending)return;
    const id=state.activity.id;
    const picked=[...form.querySelectorAll('input[name="choice"]:checked')].map(option=>Number(option.value));
    if(picked.length>2)return;
    const draft={choice:picked[0]??null,secondChoice:picked[1]??null,explanation:explanation.value.trim()};
    const signature=JSON.stringify([draft.choice,draft.secondChoice,draft.explanation]);
    if(signature===lastDraft)return;
    draftSending=true;
    try{
      await run('draft',{id,...draft});
      if(id===state?.activity?.id)lastDraft=signature;
    }catch(error){
      if(id===state?.activity?.id&&active())notice.textContent=error.message;
      return;
    }finally{draftSending=false;}
    if(id===state?.activity?.id)void saveDraft();
  }
  if(!video){
    answers.addEventListener('change',()=>void saveDraft());
    explanation.addEventListener('input',()=>{
      clearTimeout(draftTimer);
      draftTimer=setTimeout(saveDraft,550);
    });
    explanation.addEventListener('change',()=>void saveDraft());
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(!active()||busy||video&&gate===null)return;
    const data=new FormData(form),picked=data.getAll('choice').map(Number);
    if(picked.length!==(state.activity.selectTwo?2:1)){
      notice.textContent=state.activity.selectTwo?'Select exactly two choices.':'Select one choice.';return;
    }
    if(!video&&!data.get('explanation').trim()){notice.textContent='Explain your answer before submitting.';return;}
    const answer={choice:picked[0],secondChoice:picked[1]??null,explanation:data.get('explanation')};
    void change(video?'checkpoint':'submit',video?{...answer,index:gate}:answer).then(saved=>{
      if(saved&&video){
        gate=null;videoStatus.textContent='';paint();resume();
      }
    });
  });
  async function departure(){
    const activity=state?.activity,response=state?.response;
    if(!panel.open||!activity?.focus||!response||response.submitted_at||response.frozen||departing)return;
    departing=true;left=true;player?.pause();paint();
    try{await run('away',{id:activity.id,revision:response.revision},true);}
    catch(error){notice.textContent=error.message;}
    finally{departing=false;left=false;void load(true);}
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){player?.pause();void departure();}
    else void load(true).then(resume);
  });
  day.addEventListener('change',()=>{request++;polling=false;state=null;resetMedia();void load(true);});
  panel.addEventListener('toggle',()=>{
    if(panel.open&&!dialog?.open)void load(true).then(resume);
    else if(!panel.open)player?.pause();
  });
  if(bellwork){
    document.addEventListener('classroom-student-session',()=>void load(true));
    window.addEventListener('online',()=>void load(true));
  }
  setInterval(()=>{if(!document.hidden)void load();},3000);
  if(video)setInterval(checkTime,180);
  void load();
}
window.initStudentDailyWork=options=>{
  if(!options.anchor||!options.scope)return;
  for(const [kind,label] of definitions)studentPanel({kind,label,...options});
  guidedNotes(options);
  agenda(options);
};

const algebraAnchor=document.getElementById('student-tests');
if(algebraAnchor&&window.tomcatStudent){
  const account=window.tomcatStudent;
  const block=new URLSearchParams(location.search).get('block');
  if(['1','3','4','5'].includes(block))void account.ready.then(()=>{
    window.initStudentDailyWork({scope:'a:'+block,headers:()=>account.sessionHeaders()||{},
      eligible:()=>Boolean(account.account()),anchor:algebraAnchor});
  });
}
})();
