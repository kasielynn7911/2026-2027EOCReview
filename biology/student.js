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
  let creating=false,currentGame=0;
  function setAccount(token,username='',message=''){
    authorization.set(token);identity.set(username);
    $('account').hidden=Boolean(token);$('catalog').hidden=!token;
    $('student-name').textContent=username?'Signed in as '+username:'';
    notice.textContent=message;
    if(!token){currentGame++;panel.hidden=true;}
  }
  function error(error){
    if(error.status===401&&authorization.get())setAccount('','','Sign in again to continue.');
    else notice.textContent=error.message;
  }
  function mode(){
    creating=!creating;
    $('account-title').textContent=creating?'Create a student account':'Student account';
    $('submit').textContent=creating?'Create account':'Sign in';
    $('toggle').textContent=creating?'Back to sign in':'Create an account';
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
      const back=button('Back to class games',()=>{currentGame++;panel.hidden=true;});
      feedback.setAttribute('role','status');
      choices.className='bio-answers';
      panel.replaceChildren(back,el('h2',game.title),score,board,question,choices,feedback,next);
      panel.hidden=false;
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
            feedback.textContent=(answer.correct?'Correct.':'Correct answer: '+answer.expected+'.')+' '+answer.explanation;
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
    $('games').replaceChildren(...data.games.map(game=>{
      const row=el('li');
      row.className='bio-actions';
      const image=el('img');
      image.alt='';
      image.loading='lazy';
      image.className='bio-thumbnail';
      image.src='../classroom/thumbnails/'+(styles.styles[game.theme]?.art||styles.styles.sprint.art);
      row.append(image,button(game.title,()=>void openGame(game.id)));
      return row;
    }));
    if(!data.games.length)$('games').append(el('li','No games have been posted yet.'));
    setAccount(authorization.get(),identity.get());
  }catch(failure){error(failure);return;}
  $('toggle').addEventListener('click',mode);
  $('auth').addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    $('submit').disabled=$('toggle').disabled=true;
    try{
      const data=await classRequest(creating?'register':'login',Object.fromEntries(new FormData(form)));
      setAccount(data.token,data.username);
      form.reset();
      if(creating)mode();
    }catch(failure){error(failure);}
    finally{$('submit').disabled=$('toggle').disabled=false;}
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
