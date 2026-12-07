'use strict';
(async()=>{
  const {el,button,slot,call}=window.Biology;
  const $=id=>document.getElementById(id);
  const app=$('app'), status=$('page-status');
  const authorization=slot('biology-warren-teacher-v1');
  const request=(action,data)=>call(action,data,authorization.get());
  const groups=window.ClassTargets;
  const classSelect=$('class-results'),controlClass=$('control-class');
  function showError(error){status.textContent=error.message;}
  function studentLink(id){
    const url=new URL('./index.html',location.href);
    url.searchParams.set('class',id);
    return url.href;
  }
  function renderClasses(classes){
    for(const select of [classSelect,controlClass]){
      const previous=select.value;
      groups.populate(select,classes.map(item=>new Option(item.name,item.id)),previous);
    }
    $('class-links').replaceChildren(...classes.map(item=>{
      const line=el('li');
      line.className='bio-actions';
      const student=el('a','Open '+item.name+' student page');
      student.href=studentLink(item.id);
      const copy=button('Copy student link',async()=>{
        try{await navigator.clipboard.writeText(student.href);status.textContent='Student link copied.';}
        catch{status.textContent='Open the student page and copy its address.';}
      });
      line.append(student,copy);
      return line;
    }));
  }
  let builder;
  try{
    const setup=location.hash.slice(1);
    if(setup){
      const data=await call('activate',{setup});
      authorization.set(data.token);
      history.replaceState(null,'',location.pathname+location.search);
    }
    if(!authorization.get()){
      status.textContent='Open your private teacher setup link to activate this browser.';
      return;
    }
    const library=await request('library');
    renderClasses(library.classes);
    builder=window.initTeacherBuilder({subject:'Biology',saveStandards:true,signedIn:()=>Boolean(authorization.get()),
      workspaceRequest:request});
    window.ClassroomGames.teacher({headers:()=>({Authorization:'Bearer '+authorization.get()}),signedIn:()=>Boolean(authorization.get()),
      classes:controlClass,scopeFor:value=>'b:'+value,anchor:$('biology-class-links')});
    window.initClassLockInTeacher({headers:()=>({Authorization:'Bearer '+authorization.get()}),
      signedIn:()=>Boolean(authorization.get()),classes:controlClass,scopeFor:value=>'b:'+value,
      anchor:$('biology-class-links')});
    const tools=$('dashboard-tools');
    window.initTeacherDailyWork({headers:()=>({Authorization:'Bearer '+authorization.get()}),
      signedIn:()=>Boolean(authorization.get()),classes:controlClass,scopeFor:value=>'b:'+value,
      mount:tools,subject:'biology',standards:library.standards});
    const toolsOptions={headers:()=>({Authorization:'Bearer '+authorization.get()}),
      signedIn:()=>Boolean(authorization.get()),classes:controlClass,scopeFor:value=>'b:'+value};
    window.mountTeacherQuickChallenge?.({host:tools,eligible:toolsOptions.signedIn,biologyDrafts:true,...toolsOptions});
    void import('../classroom/semester-time.mjs?v=2').then(({mountSemesterTime})=>
      mountSemesterTime({host:tools,...toolsOptions})).catch(showError);
    const conferences=el('details');conferences.className='panel';conferences.id='teacher-conference';
    const report=el('div');report.className='dashboard-tool-content';
    conferences.append(el('summary','Parent Teacher Conference'),report);tools.append(conferences);
    void import('../classroom/conference.mjs?v=4').then(({mountConference})=>
      mountConference({host:report,visible:()=>conferences.open,...toolsOptions})).catch(showError);
    const makeupPanel=el('details'),makeup=el('div');
    makeupPanel.id='teacher-makeup';makeupPanel.className='panel';makeup.className='dashboard-tool-content';
    makeupPanel.append(el('summary','Make-up work'),makeup);tools.append(makeupPanel);
    makeupPanel.addEventListener('toggle',()=>{
      const upload=makeup.querySelector('#teacher-makeup-upload');
      if(makeupPanel.open&&upload)upload.open=true;
    });
    const rosters=window.mountClassroomRoster({headers:()=>({Authorization:'Bearer '+authorization.get()}),
      signedIn:()=>Boolean(authorization.get()),classes:controlClass,scopeFor:value=>'b:'+value,rosterMount:tools,makeupMount:makeup});
    void import('../classroom/teacher-grades.mjs?v=11').then(({initTeacherGrades})=>initTeacherGrades({
      headers:()=>({Authorization:'Bearer '+authorization.get()}),signedIn:()=>Boolean(authorization.get()),
      classes:rosters.classes,container:rosters.grades,scopeFor:value=>'b:'+value,anchor:$('biology-class-links')
    }));
    window.mountTeacherHallPass({headers:()=>({Authorization:'Bearer '+authorization.get()}),
      signedIn:()=>Boolean(authorization.get()),classes:controlClass,scopeFor:value=>'b:'+value,mount:tools});
    for(const id of ['teacher-lesson','teacher-game-builder','teacher-hall-pass']){
      const panel=$(id);
      if(panel){panel.open=false;tools.append(panel);}
    }
    for(const tool of tools.querySelectorAll('details'))tool.addEventListener('toggle',()=>{
      if(tool.open)for(const other of tools.querySelectorAll(':scope > details[open]'))if(other!==tool)other.open=false;
    });
    const appearance=el('div');
    tools.after(appearance);
    window.mountDashboardBoxColors({tools,settings:appearance});
    const standardsPanel=window.mountTennesseeStandards(app);
    appearance.after(standardsPanel);
    app.hidden=false;
    $('teacher-lesson-shortcut').hidden=false;
    const gradesShortcut=$('teacher-grades-shortcut');
    gradesShortcut.hidden=false;
    gradesShortcut.addEventListener('click',()=>{
      rosters.panel.open=true;
      const grades=$('teacher-grades');
      if(grades){grades.open=true;grades.scrollIntoView({block:'start'});}
    });
    status.textContent='';
  }catch(error){showError(error);return;}

  $('class-form').addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const submit=form.querySelector('button');
    submit.disabled=true;
    try{
      await request('create_class',{name:new FormData(form).get('name')});
      renderClasses((await request('library')).classes);
      await builder.refresh();
      form.reset();
      status.textContent='Class created. Its student link is ready to copy.';
    }catch(error){showError(error);}
    finally{submit.disabled=false;}
  });
  let reading=0;
  async function results(){
    const revision=++reading;
    $('results').textContent='Loading results…';
    $('students').replaceChildren();
    try{
      const outcomes=await Promise.all(groups.targets(classSelect).map(async option=>{
        try{return {...await request('results',{classId:option.value}),classId:option.value,label:option.text};}
        catch(error){return {error:option.text+' · '+error.message,results:[],students:[]};}
      }));
      const data={results:outcomes.flatMap(group=>group.results.map(item=>({...item,label:group.label}))),
        students:outcomes.flatMap(group=>group.students.map(item=>({...item,classId:group.classId,label:group.label})))};
      const failures=outcomes.map(group=>group.error).filter(Boolean);
      if(revision!==reading)return;
      if(!data.results.length)$('results').textContent='No scores yet.';
      else{
        const table=el('table'),head=el('thead'),row=el('tr'),body=el('tbody');
        for(const label of ['Class','Username','Game','Answered','Correct']){
          const cell=el('th',label);cell.scope='col';row.append(cell);
        }
        head.append(row);table.append(head,body);
        for(const item of data.results){
          const entry=el('tr');
          for(const value of [item.label,item.username,item.game,item.answered+' / '+item.total,item.correct])entry.append(el('td',value));
          body.append(entry);
        }
        $('results').replaceChildren(table);
      }
      if(failures.length)$('results').append(el('p',failures.join(' | ')));
      $('students').replaceChildren(...data.students.map(student=>{
        const row=el('li');
        row.className='bio-actions';
        row.append(el('span',student.username+' · '+student.label),button('Reset password',async event=>{
          const control=event.currentTarget;
          if(!confirm('Reset the password for '+student.username+' and sign out their old sessions?'))return;
          control.disabled=true;
          try{
            const {password}=await request('reset_password',{classId:student.classId,id:student.id});
            $('password-text').textContent=student.username+' · '+password;
            $('password-result').showModal();
          }catch(error){showError(error);}
          finally{control.disabled=false;}
        }));
        return row;
      }));
    }catch(error){if(revision===reading)$('results').textContent=error.message;}
  }
  $('password-result').addEventListener('close',()=>{$('password-text').textContent='';});
  $('student-results').addEventListener('toggle',()=>{if($('student-results').open)void results();});
  $('refresh-results').addEventListener('click',results);
  classSelect.addEventListener('change',results);
  $('setup').addEventListener('click',async()=>{
    try{
      const {setup}=await request('new_setup');
      const url=new URL(location.origin+location.pathname);
      url.hash=setup;
      const link=el('a','Open one-time setup link');
      link.href=url.href;
      const copy=button('Copy private setup link',()=>navigator.clipboard.writeText(url.href).catch(showError));
      $('setup-link').replaceChildren(link,' ',copy);
    }catch(error){showError(error);}
  });
  $('sign-out').addEventListener('click',async()=>{
    try{
      await request('teacher_logout');authorization.set('');location.reload();
    }catch(error){showError(error);}
  });
})();
