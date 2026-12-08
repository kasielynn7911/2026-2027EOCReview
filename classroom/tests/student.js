'use strict';
(async () => {
  await window.tomcatStudent?.ready;
  if(window.tomcatStudent?.signInRequired())return;
  const $=id=>document.getElementById(id);
  const api=document.body.dataset.assessmentApi;
  const input=new URLSearchParams(location.search);
  const block=Number(input.get('block'));
  const classToken=document.body.dataset.classToken;
  if(!classToken&&![1,3,4,5].includes(block)){
    $('availability').textContent='Open Tests from your class page.';
    return;
  }
  if(!classToken)$('class-link').href='../?block='+block;
  const scope=classToken?{classToken}:{block};
  const storeKey='assessment-attempt:'+String(classToken||block);
  const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
  let room=null,token='',view=null,questions=[],answers={},position=0,flags=new Set(),blocked=false;
  const pending=new Map();
  let availabilityBusy=false,networkBusy=false,showingReport=false,moving=false,attentionAway=false;
  let departure='', focusName='', partTarget=-1;
  async function send(action,fields={}){
    const reply=await fetch(api,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(7000),
      headers:{'Content-Type':'application/json',...window.tomcatStudent?.sessionHeaders?.()},body:JSON.stringify({action,...scope,room:room?.id,token,...fields})});
    const data=await reply.json();
    if(!reply.ok)throw Object.assign(Error(data.error||'Could not sync.'),{status:reply.status});
    return data;
  }
  function saved(){
    try{return JSON.parse((window.tomcatStudent?window.tomcatStudent.get('test',localStorage,storeKey):localStorage.getItem(storeKey))||'null');}catch{return null;}
  }
  function persist(){
    try{
      const value=JSON.stringify({room:room?.id,token,flags:[...flags],focusName});
      if(window.tomcatStudent)window.tomcatStudent.set('test',localStorage,storeKey,value);
      else localStorage.setItem(storeKey,value);
    }catch{}
  }
  function clearSaved(){
    try{if(window.tomcatStudent)window.tomcatStudent.set('test',localStorage,storeKey,null);else localStorage.removeItem(storeKey);}catch{}
    room=null;token='';flags.clear();
  }
  function table(rows){
    const element=node('table');element.className='assessment-data';
    for(const [index,row] of rows.entries()){
      const tr=element.insertRow();
      for(const value of row){
        const cell=node(index?'td':'th',value);
        if(!index)cell.scope='col';
        tr.append(cell);
      }
    }
    return element;
  }
  const completed=(q,a)=>q.type==='multi'?Boolean(a?.choices?.length):q.type==='numeric'?Boolean(a?.value):Number.isInteger(a?.choice)&&(!q.reasons||Number.isInteger(a?.reason));
  const renderAnswer=(q,value,selected)=>q.type==='numeric'?String(value??'No answer'):q.type==='multi'?(selected?.map(i=>q.choices[i]).join('; ')||'No answer'):(q.choices[value]||'No answer');
  const rehearsal=()=>Boolean(room?.sections?.length);
  function queue(index,response){
    answers[index]=response;pending.set(index,response);drawNav();void pump();
  }
  function numeric(index){
    const label=node('label','Enter a number. You may use a decimal or a fraction. ');
    const field=node('input');field.type='text';field.maxLength=40;field.autocomplete='off';field.setAttribute('aria-label','Numeric answer');
    field.value=answers[index]?.value||'';
    field.addEventListener('input',()=>{
      const value=field.value.trim().replaceAll('−','-');
      const valid=!value||/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:\/[+-]?(?:\d+(?:\.\d*)?|\.\d+))?$/.test(value);
      field.setAttribute('aria-invalid',String(!valid));
      queue(index,{value:valid?value:''});
    });
    label.append(field);return label;
  }
  function answerOptions(label,name,options,recalled,index,multi=false){
    const group=node('fieldset');
    group.append(node('legend',label));
    for(const [value,text] of options.entries()){
      const option=node('label');option.className='assessment-choice';
      const element=node('input');element.type=multi?'checkbox':'radio';element.name=name;element.value=value;element.checked=multi?(recalled||[]).includes(value):value===recalled;
      element.addEventListener('change',()=>{
        const next=multi?[...group.querySelectorAll('input:checked')].map(el=>Number(el.value)):value;
        queue(index,{...answers[index],[name]:next});
      });
      option.append(element,node('span',text));group.append(option);
    }
    return group;
  }
  function drawNav(){
    const buttons=new Map([...$('question-list').querySelectorAll('button')].map(button=>[Number(button.dataset.index),button]));
    const numbers=questions.map((question,index)=>{
      let button=buttons.get(index);
      if(!button){
        button=node('button',String(index+1));button.type='button';button.dataset.index=index;
        button.addEventListener('click',()=>move(index));
      }
      const done=completed(question,answers[index]);
      button.hidden=rehearsal()&&question.subpart!==questions[position]?.subpart;
      button.dataset.complete=String(done);
      button.setAttribute('aria-label','Question '+(index+1)+(done?', answered':'')+(flags.has(index)?', marked for review':''));
      button.setAttribute('aria-current',index===position?'step':'false');
      button.textContent=(index+1)+(flags.has(index)?' ⚑':'');
      return button;
    });
    $('question-list').replaceChildren(...numbers);
    const visible=questions.map((q,i)=>({q,i})).filter(({q})=>!rehearsal()||q.subpart===questions[position]?.subpart);
    $('answered-count').textContent=visible.filter(({q,i})=>completed(q,answers[i])).length+' of '+visible.length+' answered';
    $('check-submit').textContent=rehearsal()&&questions[position]?.subpart<3?'Finish this subpart':'Review and submit';
  }
  function drawQuestion(){
    const q=questions[position];
    if(!q)return;
    $('question-heading').textContent='Question '+(position+1)+' of '+questions.length;
    const section=room.sections?.[q.subpart-1];
    if(section)$('question-heading').textContent=section.name+' · '+(section.calculator?'Calculator allowed':'No calculator')+' · '+section.minutes+' minutes (teacher timed) · Question '+(position+1)+' of '+questions.length;
    const content=$('question-content');
    content.replaceChildren(node('h2',q.prompt));
    if(q.table)content.append(table(q.table));
    if(q.type==='numeric')content.append(numeric(position));
    else if(q.type==='multi')content.append(answerOptions('Select all correct answers','choices',q.choices,answers[position]?.choices,position,true));
    else content.append(answerOptions('Choose your answer','choice',q.choices,answers[position]?.choice,position));
    if(q.reasons)content.append(answerOptions(q.reasonPrompt,'reason',q.reasons,answers[position]?.reason,position));
    $('previous').disabled=position===0||(rehearsal()&&questions[position-1]?.subpart!==q.subpart);
    $('next').textContent=position===questions.length-1?'Review and submit':rehearsal()&&questions[position+1].subpart!==q.subpart?'Finish this subpart':'Next question';
    $('flag').checked=flags.has(position);
    drawNav();
  }
  function showReport(){
    if(showingReport)return;
    showingReport=true;
    $('test-result').hidden=false;
    const {right,total}=view.score;
    $('final-score').textContent='Score '+right+' / '+total+' · '+Math.round(right/total*100)+'%';
    for(const [index,q] of (view.report||[]).entries()){
      const details=node('details');
      details.open=q.correct!==true;
      details.append(node('summary','Question '+(index+1)+' · '+(q.correct===true?'Correct':q.correct===false?'Incorrect':'Incomplete')),
        node('p',q.prompt),node('p','Your answer: '+renderAnswer(q,q.type==='numeric'?q.response.value:q.response.choice,q.response.choices)),
        node('p','Correct answer: '+renderAnswer(q,q.key,q.key)));
      if(q.table)details.append(table(q.table));
      if(q.reasons)details.append(node('p','Your reasoning: '+(q.reasons[q.response.reason]||'No answer')),
        node('p','Correct reasoning: '+q.reasons[q.reasonKey]));
      details.append(node('p',q.explanation));$('feedback').append(details);
    }
  }
  function displayStatus(){
    blocked=Boolean(view.frozen||view.room.paused||view.room.closed_at||view.submitted_at||attentionAway);
    $('test-work').hidden=blocked;
    $('test-hold').hidden=!blocked||Boolean(view.submitted_at);
    $('hold-detail').textContent=view.room.closed_at?'Your teacher closed this test.':
      view.room.paused?'Your teacher paused this test for the class.':'Wait for your teacher to release your test.';
    if(blocked&&$('submit-dialog').open)$('submit-dialog').close();
    if(view.submitted_at)showReport();
  }
  function setState(data,initial=false){
    view=data;room=data.room;
    focusName ||= data.first_name || data.name || '';
    if(data.submitted_at||room.closed_at)window.tomcatFocus?.finish();
    else if(focusName){
      window.tomcatFocus?.setAutomatic(room.focus!==false);
      window.tomcatFocus?.start(focusName,block,room.title||'Test');
    }
    if(initial){
      questions=data.questions||[];
      answers=data.answers||{};
      position=data.position||0;
      $('test-heading').textContent=room.title;
      $('test-join').hidden=true;
      $('test-room').hidden=false;
      drawQuestion();
    }
    if(data.frozen||!room.focus)attentionAway=false;
    displayStatus();
  }
  async function pump(){
    if(!view||networkBusy||document.hidden||view.submitted_at)return;
    networkBusy=true;
    try{
      if(!blocked){
        for(const [index,response] of pending){
          const data=await send('save',{position:index,response});
          setState(data);
          if(blocked)break;
          if(pending.get(index)===response)pending.delete(index);
        }
        if(moving&&!blocked){
          const current=position;
          setState(await send('save',{position:current}));
          if(current===position)moving=false;
        }
      }
      if(!view.submitted_at)setState(await send('state'));
      $('sync-status').textContent=pending.size?'Saving answers…':'Answers are saved automatically.';
    }catch{$('sync-status').textContent='Connection interrupted. Reconnecting…';}
    finally{networkBusy=false;}
  }
  function move(index){
    if(blocked||!questions[index]||(rehearsal()&&questions[index].subpart!==questions[position].subpart))return;
    position=index;moving=true;drawQuestion();void pump();
  }
  async function available(){
    if(view||availabilityBusy||document.hidden)return;
    availabilityBusy=true;
    try{
      const previous=saved();
      focusName=previous?.focusName||'';
      const {room:open,bellwork}=await send('available');
      if(bellwork){
        $('sign-in').hidden=true;$('test-title').textContent='Complete Bellwork first';
        $('availability').textContent='Return to Class activities, submit Bellwork, and then open Tests again.';
        return;
      }
      if(previous?.room&&previous.token&&(!open||open.id===previous.room)){
        room={id:previous.room};token=previous.token;flags=new Set(previous.flags||[]);
        try{
          const resumed=await send('state',{includeQuestions:true});
          if(!resumed.room.closed_at||resumed.submitted_at){setState(resumed,true);return;}
        }catch(error){
          if(error.status!==404)throw error;
        }
        clearSaved();
      }
      room=open;
      $('sign-in').hidden=!room;
      $('test-title').textContent=room?.title||'Class test';
      $('availability').textContent=room?(rehearsal()?'One assessment, three subparts. Do not use a calculator for Subpart 1. Your teacher will time each subpart.':'Enter your first name to begin.'):'Your teacher hasn’t opened a test yet.';
    }catch{$('availability').textContent='Could not reach your class test. Retrying…';}
    finally{availabilityBusy=false;}
  }
  if(window.tomcatStudent?.account()){
    $('first-name').value=window.tomcatStudent.account().firstName;
    $('first-name').readOnly=true;
  }
  $('sign-in').addEventListener('submit',async event=>{
    event.preventDefault();
    if(!room||availabilityBusy)return;
    availabilityBusy=true;
    token=crypto.randomUUID();
    try{
      // Persist the token before requesting an attempt so a retry can resume it.
      persist();
      focusName=$('first-name').value.trim();
      const data=await send('join',{name:focusName});
      persist();
      setState(data,true);
    }catch(error){
      if(error.status&&error.status<500)clearSaved();
      $('availability').textContent=error.message;
    }finally{availabilityBusy=false;}
  });
  $('previous').addEventListener('click',()=>move(position-1));
  $('next').addEventListener('click',()=>position===questions.length-1||rehearsal()&&questions[position+1].subpart!==questions[position].subpart?showSubmit():move(position+1));
  $('check-submit').addEventListener('click',showSubmit);
  $('flag').addEventListener('change',event=>{
    if(event.target.checked)flags.add(position);else flags.delete(position);
    persist();drawNav();$('flag').focus();
  });
  function showSubmit(){
    if(blocked)return;
    const part=questions[position]?.subpart;
    partTarget=rehearsal()&&part<3?questions.findIndex(q=>q.subpart===part+1):-1;
    const count=questions.filter((q,i)=>!completed(q,answers[i])&&(partTarget<0||q.subpart===part)).length;
    $('submit-heading').textContent=partTarget<0?'Submit your test?':'Finish Subpart '+part+'?';
    $('submit-test').textContent=partTarget<0?'Submit test':'Go to Subpart '+(part+1);
    if(partTarget>=0){
      $('submit-summary').textContent=(count?count+' unanswered in this subpart. ':'')+'Once you continue, you cannot return to this subpart. Wait for your teacher’s directions.';
      $('submit-dialog').showModal();return;
    }
    $('submit-summary').textContent=count?count+' question'+(count===1?' is':'s are')+' incomplete. You can return to finish or submit now.':'All questions are answered. Submitting locks your responses.';
    $('submit-dialog').showModal();
  }
  $('return').addEventListener('click',()=>$('submit-dialog').close());
  $('submit-test').addEventListener('click',async()=>{
    if(blocked||networkBusy)return;
    await pump();
    if(blocked||pending.size||networkBusy)return;
    networkBusy=true;$('submit-test').disabled=true;
    try{
      if(partTarget>=0){
        const next=await send('save',{position:partTarget});
        if(next.position!==partTarget){setState(next);return;}
        position=partTarget;moving=false;setState(next);drawQuestion();
      }else setState(await send('submit'));
      $('submit-dialog').close();
    }
    catch{$('submit-summary').textContent='Could not submit. Please try again.';}
    finally{networkBusy=false;$('submit-test').disabled=false;}
  });
  function away(){
    if(window.tomcatFocus?.active())return;
    if(!view?.room.focus||view.submitted_at||view.room.closed_at||attentionAway)return;
    attentionAway=true;displayStatus();
    departure=crypto.randomUUID();
    const message=JSON.stringify({action:'away',...scope,room:room.id,token,departure});
    if(!navigator.sendBeacon?.(api,message)){
      fetch(api,{method:'POST',keepalive:true,headers:{'Content-Type':'text/plain'},body:message}).catch(()=>{});
    }
    // When this document stays open, confirm delivery before letting the student continue.
    void syncAway();
  }
  function syncAway(){
    return send('away',{departure}).then(data=>{attentionAway=false;setState(data);}).catch(()=>{});
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)away();
    else if(attentionAway){void syncAway();}
    else void pump();
  });
  window.addEventListener('pagehide',away);
  setInterval(()=>view?pump():available(),1800);
  void available();
})();
