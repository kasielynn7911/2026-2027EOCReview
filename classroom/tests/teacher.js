'use strict';
(() => {
  const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
  const time=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',second:'2-digit'});
  const date=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const labels={1:'Block 1',3:'Block 3',4:'Block 4',5:'TCT'};
  const defaultApi='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-assessment-api';
  const status=(attempt,room)=>attempt.submitted_at?'Submitted':room?.closed_at?'Closed':attempt.frozen?'Frozen':room?.paused?'Paused':'Testing';
  function scoreText(attempt,room){
    const score=attempt.score;
    const final=Boolean(attempt.submitted_at||room?.closed_at);
    const denominator=final?score.total:score.answered;
    if(!denominator)return 'No scored answers';
    return score.right+'/'+denominator+' · '+Math.round(score.right/denominator*100)+'%'+(final?'':' of answered');
  }
  function button(label,listener){
    const element=node('button',label);element.type='button';element.className='secondary';
    element.addEventListener('click',listener);
    return element;
  }
  function cell(row,text){const column=node('td',text);row.append(column);return column;}
  function table(headings){
    const wrap=node('div'), element=node('table'), head=node('thead'), row=node('tr'), body=node('tbody');
    wrap.className='test-table-wrap';
    for(const label of headings){const th=node('th',label);th.scope='col';row.append(th);}
    head.append(row);element.append(head,body);wrap.append(element);
    return {wrap,body};
  }
  function showResponses(root,attempt,room){
    root.replaceChildren();
    if(!attempt)return;
    const title=node('h3',attempt.name+' · '+status(attempt,room));
    const heading=node('p',scoreText(attempt,room)+' · '+attempt.score.answered+' of '+attempt.score.total+' complete');
    root.append(title,heading);
    for(const [index,q] of attempt.report.entries()){
      const part=node('article');
      const outcome=q.correct===true?'Correct':q.correct===false?'Incorrect':'Incomplete';
      part.append(node('h4','Question '+(index+1)+' · '+outcome),
        node('p',q.standard+' · DOK '+q.dok),node('p',q.prompt));
      if(q.table){
        const element=table(q.table[0]);
        for(const data of q.table.slice(1)){const row=node('tr');for(const value of data)cell(row,value);element.body.append(row);}
        part.append(element.wrap);
      }
      part.append(node('p','Student chose: '+(q.choices[q.response.choice]||'No answer')),node('p','Answer key: '+q.choices[q.key]));
      if(q.reasons)part.append(node('p','Student chose for reasoning: '+(q.reasons[q.response.reason]||'No answer')),
        node('p','Expected reasoning: '+q.reasons[q.reasonKey]));
      root.append(part);
    }
  }

  function init({headers=()=>({}),signedIn=()=>true,classes,api=defaultApi,root=document.querySelector('#app'),answerKey=false}={}){
    if(!root||root.querySelector('.teacher-tests'))return;
    const selectedClasses=classes||Object.entries(labels).map(([id,name])=>({id,name,studentUrl:'classroom/tests/?block='+id}));
    if(!selectedClasses.length)return;
    const all=()=>classSelect.value==='all';
    const panel=node('details');panel.className='panel dashboard-dropdown teacher-tests';panel.id='assessment-controls';
    panel.append(node('summary','Tests'));
    const toolbar=node('div');toolbar.className='test-actions';
    const classLabel=node('label','Class ');
    const classSelect=node('select');classSelect.append(...selectedClasses.map(({id,name})=>new Option(name,id)));classSelect.add(new Option('All classes','all'));classLabel.append(classSelect);
    const roomLabel=node('label','Test session ');
    const roomSelect=node('select');roomLabel.append(roomSelect);
    const open=button('Open Algebra 1 Readiness Test',()=>modify('teacher_open'));
    const studentLink=node('a','Open student test');
    toolbar.append(classLabel,roomLabel,open,studentLink);
    if(answerKey){
      const dialog=node('dialog');
      dialog.setAttribute('aria-labelledby','assessment-key-heading');
      const title=node('h2','Answer key');
      title.id='assessment-key-heading';
      const keyBody=node('div');
      const close=button('Close answer key',()=>dialog.close());
      let revision=0;
      dialog.append(close,title,keyBody);
      dialog.addEventListener('close',()=>{revision++;keyBody.replaceChildren();});
      root.append(dialog);
      document.getElementById('lock')?.addEventListener('click',()=>dialog.close());
      toolbar.append(button('Answer key',async()=>{
        if(!signedIn()||dialog.open)return;
        const requested=++revision;
        title.textContent='Answer key';
        keyBody.replaceChildren(node('p','Loading answer key…'));
        dialog.showModal();
        try{
          const data=await request('teacher_key');
          if(requested!==revision||!signedIn()||!dialog.open)return;
          title.textContent=data.title+' · Answer key';
          const rows=data.questions.map((q,index)=>{
            const part=node('article');
            part.append(node('h3','Question '+(index+1)),node('p',q.standard+' · DOK '+q.dok),node('p',q.prompt));
            if(q.table){
              const values=table(q.table[0]);
              for(const line of q.table.slice(1)){
                const row=node('tr');
                for(const value of line)cell(row,value);
                values.body.append(row);
              }
              part.append(values.wrap);
            }
            part.append(node('p','Correct answer: '+q.letter+'. '+q.answer));
            if(q.reason)part.append(node('p','Correct reasoning: '+q.reason));
            if(q.explanation)part.append(node('p',q.explanation));
            return part;
          });
          keyBody.replaceChildren(node('p','Students receive the questions in shuffled order. Match the key by question text.'),...rows);
        }catch(error){
          if(requested===revision&&dialog.open)keyBody.replaceChildren(node('p',error.message));
        }
      }));
    }

    const notice=node('p');notice.setAttribute('role','status');
    const actions=node('div');actions.className='test-actions';
    const focus=button('Turn Focus off',()=>modify('teacher_focus',{value:!currentRoom.focus}));
    const pause=button('Pause class',()=>modify('teacher_pause',{value:!currentRoom.paused}));
    const release=button('Unfreeze all students',()=>modify('teacher_release_all'));
    const close=button('Close test',()=>{
      if(confirm('Close this test to further work? Student responses will stay in your dashboard.'))modify('teacher_close');
    });
    actions.append(focus,pause,release,close);
    const roster=table(['Student','Status','On question','Responses','Current score','Departures','Controls']);
    const detail=node('div');detail.className='live-test-detail';
    panel.append(toolbar,notice,actions,roster.wrap,detail);
    const live=root.querySelector('.review-dashboard');
    if(live)live.after(panel);else root.prepend(panel);
    let rooms=[], chosenRoom='', selected='', currentRoom=null, rows=[], generation=0, reading=false, writing=false;
    let rosterSignature='',detailSignature='';
    function say(text){if(notice.textContent!==text)notice.textContent=text;}
    async function request(action,fields={},classValue=all()?rooms.find(room=>room.id===chosenRoom)?.classValue:classSelect.value){
      const classroom=selectedClasses.find(item=>String(item.id)===String(classValue));
      if(!classroom)throw Error('Choose a test room.');

      const target=classes?{classId:classroom.id}:{block:Number(classroom.id)};
      const res=await fetch(api,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(7000),
        headers:{'Content-Type':'application/json',...headers()},body:JSON.stringify({action,...target,room:chosenRoom||undefined,...fields})});
      const body=await res.json();
      if(!res.ok)throw Error(body.error||'Could not reach test service.');
      return body;
    }
    function setSessions(next){
      rooms=next;
      const previous=chosenRoom;
      if(!rooms.some(room=>room.id===chosenRoom))chosenRoom=rooms.find(room=>!room.closed_at)?.id||rooms[0]?.id||'';
      roomSelect.replaceChildren(...(rooms.length?rooms.map(room=>new Option((all()?room.classLabel+' · ':'')+room.title+' · '+date.format(new Date(room.opened_at))+(room.closed_at?' · Closed':' · Open'),room.id)):[new Option('No tests yet','')]));
      roomSelect.value=chosenRoom;
      linkClass();
      if(previous!==chosenRoom){selected='';currentRoom=null;rows=[];rosterSignature='';detailSignature='';detail.replaceChildren();}
    }
    function updateButtons(){
      open.textContent=all()?'Open test for all classes':'Open Algebra 1 Readiness Test';
      open.disabled=writing||(!all()&&rooms.some(room=>!room.closed_at));
      actions.hidden=!currentRoom||Boolean(currentRoom.closed_at);
      if(!currentRoom)return;
      focus.textContent=currentRoom.focus?'Focus on · Turn off':'Focus off · Turn on';
      focus.setAttribute('aria-pressed',String(currentRoom.focus));
      pause.textContent=currentRoom.paused?'Resume class':'Pause class';
      for(const control of [focus,pause,close])control.disabled=writing;
      release.disabled=writing||!rows.some(r=>r.frozen&&!r.submitted_at);
    }
    function drawRoster(){
      const sig=JSON.stringify([rows,currentRoom?.paused,currentRoom?.closed_at,selected,writing]);
      if(sig===rosterSignature)return;
      rosterSignature=sig;
      const existing=new Map([...roster.body.querySelectorAll('[data-attempt]')].map(control=>[control.dataset.attempt,control]));
      const items=rows.map(attempt=>{
        const row=node('tr');
        let watch=existing.get(attempt.id);
        if(!watch){
          watch=button(attempt.name,()=>{selected=attempt.id;generation++;drawRoster();void refresh();});
          watch.dataset.attempt=attempt.id;
        }
        watch.setAttribute('aria-pressed',String(selected===attempt.id));
        const name=cell(row);name.append(watch,node('div','Started '+time.format(new Date(attempt.joined_at))));
        cell(row,status(attempt,currentRoom));
        cell(row,attempt.submitted_at?'—':String(attempt.position+1));
        cell(row,attempt.score.answered+'/'+attempt.score.total);
        cell(row,scoreText(attempt,currentRoom));
        cell(row,String(attempt.departures));
        const control=cell(row);
        if(currentRoom&&!currentRoom.closed_at&&!attempt.submitted_at){
          const freeze=button(attempt.frozen?'Unfreeze':'Freeze',()=>modify('teacher_freeze',{attempt:attempt.id,value:!attempt.frozen}));
          freeze.setAttribute('aria-label',(attempt.frozen?'Unfreeze ':'Freeze ')+attempt.name);
          freeze.disabled=writing;control.append(freeze);
        }
        return row;
      });
      if(!items.length){const row=node('tr');cell(row,chosenRoom?'No students have started this test.':'Open a test to let students join.').colSpan=7;items.push(row);}
      roster.body.replaceChildren(...items);
    }
    async function refresh(){
      if(!panel.open||!signedIn()||reading||writing||document.hidden)return;
      reading=true;const epoch=generation;
      try{
        if(!chosenRoom){
          const sessions=await roomList();
          if(epoch!==generation)return;
          setSessions(sessions);
        }
        if(chosenRoom){
          const data=await request('teacher_view',{attempt:selected||undefined});
          if(epoch!==generation)return;
          currentRoom=data.room;
          rooms=rooms.map(room=>room.id===data.room.id?{...room,...data.room}:room);
          rows=data.attempts;
          const sig=JSON.stringify([data.detail,currentRoom.paused,currentRoom.closed_at]);
          if(sig!==detailSignature){detailSignature=sig;showResponses(detail,data.detail,currentRoom);}
        }
        drawRoster();updateButtons();
        say(currentRoom?'Updated '+time.format(new Date()):'Choose a class and open a test.');
      }catch(error){if(epoch===generation)say(error.message);}
      finally{reading=false;if(epoch!==generation)void refresh();}
    }
    async function roomList(){
      if(!all())return (await request('teacher_list')).rooms;
      const scoped=await Promise.all(selectedClasses.map(async classroom=>{
        const {rooms}=await request('teacher_list',{room:undefined},classroom.id);
        return rooms.map(room=>({...room,classValue:String(classroom.id),classLabel:classroom.name}));
      }));
      return scoped.flat();
    }
    async function list(){
      const epoch=++generation;
      try{
        const sessions=await roomList();
        if(epoch!==generation)return;
        setSessions(sessions);updateButtons();
      }catch(error){if(epoch===generation)say(error.message);}
    }
    async function modify(action,fields={}){
      if(writing)return;
      generation++;writing=true;classSelect.disabled=true;updateButtons();drawRoster();
      try{
        if(all()&&action==='teacher_open'){
          const done=[],failed=[];
          for(const classroom of selectedClasses){
            try{
              if(rooms.some(room=>room.classValue===String(classroom.id)&&!room.closed_at))
                throw Error('A test is already open.');
              await request(action,{...fields,room:undefined},classroom.id);
              done.push(classroom.name);
            }catch(error){failed.push(classroom.name+' · '+error.message);}
          }
          await list();
          say([done.length?'Opened for '+done.join(', ')+'.':'',failed.join(' | ')].filter(Boolean).join(' '));
          return;
        }
        const data=await request(action,fields);
        if(data.room)chosenRoom=data.room.id;
        if(action==='teacher_open'||action==='teacher_close')await list();
      }catch(error){say(error.message);return;}
      finally{writing=false;classSelect.disabled=false;updateButtons();drawRoster();}
      void refresh();
    }
    function linkClass(){
      const value=all()?rooms.find(room=>room.id===chosenRoom)?.classValue:classSelect.value;
      const classroom=selectedClasses.find(item=>String(item.id)===value);
      studentLink.hidden=!classroom;
      if(classroom)studentLink.href=classroom.studentUrl;
    }
    classSelect.addEventListener('change',async()=>{
      generation++;rooms=[];chosenRoom='';selected='';currentRoom=null;rows=[];detail.replaceChildren();linkClass();
      updateButtons();drawRoster();await list();void refresh();
    });
    roomSelect.addEventListener('change',()=>{
      generation++;chosenRoom=roomSelect.value;linkClass();selected='';currentRoom=null;rows=[];detail.replaceChildren();drawRoster();updateButtons();void refresh();
    });
    if(!classes)document.addEventListener('assessment-live-select',async event=>{
      const {block,room,attempt}=event.detail||{};
      if(!Object.hasOwn(labels,block)||typeof room!=='string'||typeof attempt!=='string')return;
      generation++;
      classSelect.value=String(block);
      chosenRoom=room;
      selected=attempt;
      currentRoom=null;
      rows=[];
      detail.replaceChildren();
      detailSignature='';
      linkClass();drawRoster();updateButtons();
      panel.open=true;
      panel.scrollIntoView({block:'start'});
      await list();
      void refresh();
    });
    panel.addEventListener('toggle',()=>{if(panel.open&&!reading)void refresh();});
    document.addEventListener('visibilitychange',refresh);
    setInterval(refresh,1600);
    drawRoster();updateButtons();linkClass();
  }
  window.initAssessmentTeacher=init;
  const pilot=document.querySelector('[data-pilot-tests]');
  if(pilot)init({root:pilot,classes:JSON.parse(pilot.dataset.pilotTests),api:'/api/tests'});
})();
