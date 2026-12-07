'use strict';
(async()=>{
  const {el,button,slot,call}=window.Biology;
  const $=id=>document.getElementById(id);
  const classId=new URLSearchParams(location.search).get('class');
  const authorization=slot('biology-student:'+classId);
  const identity=slot('biology-student-name:'+classId);
  const styles=window.TomcatGameStyles;
  const classRequest=(action,data)=>call(action,{classId,...data},authorization.get());
  const panel=$('play'),notice=$('notice');
  let creating=false,currentGame=0,activeId='', checking=false,lastPresence=0;
  const controls=window.ClassroomGames,scope='b:'+classId;
  async function policy(){
    if(checking||document.hidden)return;
    checking=true;
    try{
      const state=await controls.call('policy',{scope});
      for(const row of $('games').children)row.hidden=controls.access(state,row.dataset.game)==='game-locked';
      $('games-access').textContent=[...$('games').children].some(row=>!row.hidden)?'':'Games are locked for now.';
      if(!panel.hidden&&activeId){
        const id=activeId,announce=Date.now()-lastPresence>12000;
        const gate=await controls.call(announce?'presence':'state',{scope,game:'custom:'+id},{Authorization:'Bearer '+authorization.get()});
        if(panel.hidden||id!==activeId)return;
        if(announce)lastPresence=Date.now();
        const blocked=gate.locked||gate.paused||gate.frozen;
        panel.querySelector('.play-inputs').inert=blocked;
        if(blocked)notice.textContent=gate.frozen?'Your game is frozen.':gate.paused?'Your teacher paused this game.':'Your teacher locked this game.';
        else if(panel.dataset.blocked)notice.textContent='';
        panel.dataset.blocked=blocked?'yes':'';
      }
    }catch(failure){
      if(!panel.hidden){
        panel.querySelector('.play-inputs').inert=true;panel.dataset.blocked='yes';
        error(failure);
      }else $('games-access').textContent='Game access could not be confirmed.';
    }finally{checking=false;}
  }
  function setAccount(token,username='',message=''){
    authorization.set(token);identity.set(username);
    $('account').hidden=Boolean(token);$('catalog').hidden=!token;
    $('student-name').textContent=username?'Signed in as '+username:'';
    notice.textContent=message;
    if(!token){currentGame++;panel.hidden=true;}
    document.dispatchEvent(new Event('classroom-student-session'));
  }
  function error(error){
    if(error.status===401&&authorization.get())setAccount('','','Sign in again to continue.');
    else notice.textContent=error.message;
  }
  function mode(create){
    creating=create;
    $('account-title').textContent=creating?'Create your student account':'Student sign-in';
    $('submit').textContent=creating?'Create my account':'Sign in to class';
    $('create-choice').setAttribute('aria-pressed',String(creating));
    $('signin-choice').setAttribute('aria-pressed',String(!creating));
    $('auth').elements.password.autocomplete=creating?'new-password':'current-password';
    $('create-help').hidden=!creating;
  }
  async function openGame(id){
    const revision=++currentGame;
    notice.textContent='Loading game…';
    try{
      const game=await classRequest('play',{id});
      if(revision!==currentGame)return;
      const saved=new Map(game.answers.map(answer=>[answer.question_index,answer]));
      const run=styles.initial(game.theme,game.questions.length);
      styles.memoryBoard(run,game.questions.length);
      for(const response of game.answers)styles.answer(run,response.correct);
      let index=0,busy=false;
      while(saved.has(index))index++;
      const score=el('p'),board=el('div'),question=el('p'),choices=el('div'),feedback=el('p');
      const next=button('Next question',()=>{do{index++;}while(saved.has(index));render();});
      const back=button('Back to class games',()=>{currentGame++;activeId='';panel.hidden=true;});
      feedback.setAttribute('role','status');
      choices.className='bio-answers';
      const inputs=el('div');inputs.className='play-inputs';inputs.inert=true;
      inputs.append(board,question,choices,feedback,next);
      panel.replaceChildren(back,el('h2',game.title),score,inputs);
      panel.hidden=false;activeId=id;lastPresence=0;void policy();
      notice.textContent='';
      function drawBoard(){
        const total=saved.size;
        const correct=[...saved.values()].filter(x=>x.correct).length;
        score.textContent=correct+' correct · '+total+' / '+game.questions.length+' answered · '+styles.metric(run);
        styles.render(board,run,{active:!busy&&index<game.questions.length&&!saved.has(index),
          onChoice(choice){styles.select(run,choice);drawBoard();},
          onFlip(tile){if(styles.flip(run,tile))drawBoard();}
        });
      }
      function render(){
        window.GameCoach.clear(feedback);
        choices.replaceChildren();feedback.textContent='';next.hidden=true;
        const item=game.questions[index];
        question.textContent=item?'Question '+(index+1)+' · '+item.prompt:styles.ending(run)+' Your score is saved.';
        drawBoard();
        if(!item)return;
        const options=item.choices.map((text,choice)=>button(text,async()=>{
          if(busy)return;
          busy=true;options.forEach(option=>{option.disabled=true;});drawBoard();
          try{
            const answer=await classRequest('answer',{id,version:game.version,index,choice});
            if(revision!==currentGame)return;
            saved.set(index,answer);styles.answer(run,answer.correct);
            feedback.textContent=answer.correct?'Correct. '+answer.explanation:'Review this question before continuing.';
            if(!answer.correct)window.GameCoach.show(feedback,{
              solution:answer.explanation||'Compare the choices with the question. The correct answer is '+answer.expected+'.',
              prompt:item.prompt,choices:item.choices,answer:answer.expected,rework:true,
              blocked:()=>inputs.inert||panel.hidden
            });
            next.textContent=saved.size>=game.questions.length?'Finish game':'Next question';
            next.hidden=false;
          }catch(failure){error(failure);options.forEach(option=>{option.disabled=false;});}
          finally{busy=false;drawBoard();}
        }));
        choices.append(...options);
      }
      render();
      panel.scrollIntoView({block:'nearest'});
    }catch(failure){error(failure);}
  }
  try{
    const data=await classRequest('catalog');
    $('class-title').textContent=data.name;
    const formula=el('li');formula.dataset.game='formulas';formula.hidden=true;
    const cover=el('img');cover.alt='';cover.className='bio-thumbnail';cover.src='../classroom/thumbnails/formula-forge.webp';
    const forge=el('a','Formula Forge');forge.href='../classroom/formulas/?class='+encodeURIComponent(classId);
    formula.append(cover,' ',forge,window.classroomLevelLink('formulas',null,classId));
    $('games').replaceChildren(formula,...data.games.map(game=>{
      const row=el('li');
      row.className='bio-actions';row.dataset.game='custom:'+game.id;row.hidden=true;
      const image=el('img');
      image.alt='';
      image.loading='lazy';
      image.className='bio-thumbnail';
      image.src='../classroom/thumbnails/'+(styles.styles[game.theme]?.art||styles.styles.sprint.art);
      row.append(image,button(game.title,()=>void openGame(game.id)),window.classroomLevelLink('custom:'+game.id,null,classId));
      return row;
    }));
    window.mountStudentQuickChallenge?.({host:$('games'),studentScope:scope,
      eligible:()=>Boolean(authorization.get()),headers:()=>({Authorization:'Bearer '+authorization.get()})});
    void import('../classroom/active-time.mjs?v=1').then(({trackClassroomTime})=>{
      trackClassroomTime({eligible:()=>Boolean(authorization.get()),send:()=>classRequest('activity_tick')});
    }).catch(()=>{});
    window.initClassLockInStudent({scope:'b:'+classId,headers:()=>({Authorization:'Bearer '+authorization.get()}),
      anchor:$('games'),eligible:()=>Boolean(authorization.get())});
    window.initStudentDailyWork({scope:'b:'+classId,headers:()=>({Authorization:'Bearer '+authorization.get()}),
      anchor:$('games'),eligible:()=>Boolean(authorization.get())});
    window.mountStudentMakeup({mount:$('biology-makeup'),scope:'b:'+classId,headers:()=>({Authorization:'Bearer '+authorization.get()}),
      eligible:()=>Boolean(authorization.get()),openCustomGame:openGame});
    window.mountStudentHallPass({scope:'b:'+classId,headers:()=>({Authorization:'Bearer '+authorization.get()}),
      eligible:()=>Boolean(authorization.get()),mount:$('biology-hall-pass-slot')});
    void policy();setInterval(policy,2400);
    setAccount(authorization.get(),identity.get());
    if(!authorization.get())mode(true);
  }catch(failure){error(failure);return;}
  $('create-choice').addEventListener('click',()=>mode(true));
  $('signin-choice').addEventListener('click',()=>mode(false));
  $('auth').addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    $('submit').disabled=$('create-choice').disabled=$('signin-choice').disabled=true;
    try{
      const data=await classRequest(creating?'register':'login',Object.fromEntries(new FormData(form)));
      setAccount(data.token,data.username);
      form.reset();
      if(creating)mode(false);
    }catch(failure){error(failure);}
    finally{$('submit').disabled=$('create-choice').disabled=$('signin-choice').disabled=false;}
  });
  $('change').addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const submit=form.querySelector('button');submit.disabled=true;
    try{
      await classRequest('change_password',Object.fromEntries(new FormData(form)));
      form.reset();notice.textContent='Password changed.';
    }catch(failure){error(failure);}
    finally{submit.disabled=false;}
  });
  $('logout').addEventListener('click',async()=>{
    try{await classRequest('student_logout');setAccount('');}
    catch(failure){error(failure);}
  });
})();
