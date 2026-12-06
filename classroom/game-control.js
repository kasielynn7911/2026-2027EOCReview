'use strict';
(() => {
  const endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/classroom-game-control';
  const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
  function button(label,click){
    const element=el('button',label);element.type='button';element.className='secondary';
    element.addEventListener('click',click);return element;
  }
  async function call(action,data={},headers={}){
    const response=await fetch(endpoint,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',...headers},
      body:JSON.stringify({action,...data}),keepalive:action==='record',signal:AbortSignal.timeout(7800)});
    const result=await response.json();
    if(!response.ok)throw Object.assign(Error(result.error||'Game controls are unavailable.'),{status:response.status});
    return result;
  }
  function keyFor(value){
    const url=new URL(value,location.href),path=url.pathname.replace(/\/index\.html$/,'/'),key=url.searchParams.get('game');
    if(path.endsWith('/play.html'))return key==='rescue'?'rescue':'court';
    if(path.endsWith('/missions/'))return ['flag','escape','rally','case','battleship','vault','patient'].includes(key)?key:'flag';
    if(path.endsWith('/custom/'))return key?'custom:'+key:'';
    if(path.endsWith('/tct-formula-game.html'))return 'races';
    return ['/chess/','/obby/','/coaster/','/midnight-coaster/','/formulas/','/facts/'].find(fragment=>path.endsWith(fragment))?.slice(1,-1)||'';
  }
  function access(policy,game){
    if(!policy)return 'checking';
    if(policy.games[game]?.locked||(policy.only&&policy.only!==game))return 'game-locked';
    return policy.games[game]?.paused?'paused':'open';
  }
  const game=keyFor(location.href), identities=new Map();
  const accountGame=game==='facts'||game==='midnight-coaster';
  let names=[],activeGuard;
  function student(block,name){
    const key='game-control-player:'+block+':'+name.toLowerCase();
    if(!identities.has(key)){
      let id;
      try{id=localStorage.getItem(key);}catch{}
      id||=crypto.randomUUID();identities.set(key,id);
      try{localStorage.setItem(key,id);}catch{}
    }
    return {player:identities.get(key),name};
  }
  function guard(block,notify){
    let reading=false,version=0;
    const announced=new Map();
    async function refresh(){
      if(reading||document.hidden)return;
      reading=true;const target=version, scope='a:'+block;
      try{
        if(!names.length){
          const policy=await call('policy',{scope});
          if(target===version)notify(access(policy,game));
          return;
        }
        const states=await Promise.all(names.map(async name=>{
          const announce=Date.now()-(announced.get(name)||0)>12000;
          const credentials=accountGame?window.tomcatStudent?.sessionHeaders():undefined;
          const state=await call(announce?'presence':'state',{scope,game,...student(block,name)},credentials);
          if(announce&&target===version)announced.set(name,Date.now());
          return state;
        }));
        if(target===version)notify(states.some(s=>s.locked)?'game-locked':states.some(s=>s.paused)?'paused':states.some(s=>s.frozen)?'frozen':'open');
      }catch{if(target===version)notify('unavailable');}
      finally{reading=false;if(target!==version)void refresh();}
    }
    activeGuard={refresh,setBlock(next){
      if(next!==block){block=next;version++;announced.clear();notify('checking');void refresh();}
    }};
    setInterval(refresh,2400);document.addEventListener('visibilitychange',refresh);void refresh();
    return activeGuard;
  }
  function track(block,students){
    if(!game)return;
    names=[...new Set(students.filter(Boolean))];
    activeGuard?.setBlock(block);activeGuard?.refresh();
  }
  function record(block,name,event){
    if(!game||game==='formulas'||game==='facts')return;
    void call('record',{scope:'a:'+block,game,...student(block,name),attempt:event.id,prompt:event.prompt,
      response:event.response,expected:event.expected,standard:event.standard,correct:event.correct},
      accountGame?window.tomcatStudent?.sessionHeaders():undefined).catch(()=>{});
  }
  function teacher({classes,scopeFor,headers,signedIn,anchor,request,onOnly,gameCards}){
    if(!classes||!anchor)return;
    const panel=el('details'), game=el('select'), toolbar=el('div'), notice=el('p');
    panel.className='panel';panel.id='game-controls-live';
    toolbar.className='game-control-actions';notice.setAttribute('role','status');
    const groups=window.ClassTargets;
    const all=()=>classes.value==='all';
    const picker=el('label','Game ');picker.append(game);
    const scorePanel=el('details'),feedPanel=el('details'),scores=el('div'),feed=el('div');
    scorePanel.append(el('summary','Student scoring summaries'),scores);
    feedPanel.append(el('summary','Live responses'),feed);
    scorePanel.open=feedPanel.open=true;
    let policy={only:null,games:{}},loading=false,changing=false,version=0,scoreKey='',feedKey='';
    const control=(type,next)=>mutate('control',{control:type,value:next});
    const only=button('Open only this game',()=>control('only',policy.only!==game.value));
    const pause=button('Pause game',()=>control('paused',!policy.games[game.value]?.paused));
    const timer=el('form'), timerStatus=el('p'), timerLabel=el('label','Next round timer (seconds) ');
    const seconds=el('input');
    Object.assign(seconds,{type:'number',min:15,max:600,step:1,required:true,inputMode:'numeric'});
    timerStatus.setAttribute('role','status');
    timerLabel.append(seconds);
    const saveTimer=el('button','Set time');
    saveTimer.type='submit';
    const untimed=button('Make untimed',()=>void mutate('fact_timer',{seconds:0}));
    timer.addEventListener('submit',event=>{
      event.preventDefault();
      if(timer.reportValidity())void mutate('fact_timer',{seconds:seconds.valueAsNumber});
    });
    timer.append(timerLabel,saveTimer,untimed,timerStatus);
    toolbar.append(picker,only,pause);
    panel.append(el('summary','Game controls & live tracker'),toolbar,notice,timer,scorePanel,feedPanel);
    anchor.after(panel);
    function send(action,extra={}){
      const fields={scope:scopeFor(classes.value),game:game.value,...extra};
      return request?request(action,fields):call(action,fields,headers());
    }
    const groupScopes=()=>groups.targets(classes).map(option=>({scope:scopeFor(option.value),label:option.text}));
    function commonPolicy(policies){
      const keys=new Set(policies.flatMap(item=>Object.keys(item.games)));
      const first=policies[0];
      return {only:first&&policies.every(item=>item.only===first.only)?first.only:null,games:Object.fromEntries(
        [...keys].map(key=>[key,{locked:policies.every(item=>item.games[key]?.locked),
          paused:policies.every(item=>item.games[key]?.paused),seconds:first.games[key]?.seconds}]))};
    }
    async function groupCatalog(){
      const data=await Promise.all(groupScopes().map(({scope})=>ask('catalog',scope)));
      return {games:(data[0]?.games||[]).filter(([id])=>data.every(item=>item.games.some(([key])=>key===id)))};
    }
    function show(){
      const current=policy.games[game.value];
      timer.hidden=game.value!=='facts';
      saveTimer.disabled=untimed.disabled=changing||timer.hidden;
      const setting=current?.seconds??90;
      seconds.placeholder=setting?String(setting):'90';
      timerStatus.textContent=setting?'Next round: '+setting+' seconds.':'Next round: untimed.';
      only.textContent=policy.only===game.value?'End single-game mode':'Open only this game';
      pause.textContent=current?.paused?'Unpause game':'Pause game';
      for(const action of [only,pause,...scores.querySelectorAll('button')])action.disabled=!game.value||changing;
      const restriction=Array.from(game.options).find(option=>option.value===policy.only)?.textContent;
      const state=access(policy,game.value);
      notice.textContent=(all()?'All classes are selected. ':'')+(restriction?'Only '+restriction+' is open. ':'')+(game.value?
        (state==='open'?'Selected game is open.':state==='paused'?'Selected game is paused.':'Selected game is locked.'):'Select a game.');
    }
    function draw(data){
      policy=data.policy;show();
      const scoreSignature=JSON.stringify(data.scores.map(({touched,...row})=>[row,Date.now()-Date.parse(touched)<45000]));
      if(scoreSignature!==scoreKey){
        scoreKey=scoreSignature;
        const list=el('ul');
        for(const row of data.scores){
          const item=el('li');
          const points=row.answered?row.correct+' / '+row.answered+' correct ('+Math.round(100*row.correct/row.answered)+'%)':'No answers yet';
          item.append(el('span',row.name+' · '+points+(row.review?' · '+row.review+' explanations to review':'')+
            (row.frozen?' · Frozen':Date.now()-Date.parse(row.touched)<45000?' · Active':' · Inactive')+' '),
            button((row.frozen?'Unfreeze ':'Freeze ')+row.name,()=>mutate('freeze',{player:row.player,value:!row.frozen,...(row.scope?{scope:row.scope}:{})})));
          list.append(item);
        }
        scores.replaceChildren(data.scores.length?list:el('p','No students have opened this game yet.'));
      }
      const feedSignature=JSON.stringify(data.latest);
      if(feedSignature!==feedKey){
        feedKey=feedSignature;
        const list=el('ul');
        for(const row of data.latest){
          const item=el('li');
          item.append(el('strong',row.name+' · '+(row.correct===true?'Correct':row.correct===false?'Needs correction':'Ungraded')+
            (row.standard?' · '+row.standard:'')),el('p',row.prompt),el('p','Response: '+row.response));
          if(row.correct===false&&row.expected)item.append(el('p','Expected: '+row.expected));
          if(row.explanation)item.append(el('p','Student explanation: '+row.explanation));
          list.append(item);
        }
        feed.replaceChildren(data.latest.length?list:el('p','Responses appear as students submit.'));
      }
    }
    async function refresh(){
      if(!panel.open||document.hidden||loading||changing||!signedIn()||!game.value)return;
      const target=version;loading=true;
      try{
        let data;
        if(all()){
          const feeds=await Promise.all(groupScopes().map(async({scope,label})=>{
            const view=await ask('feed',scope,{game:game.value});
            const tag=row=>({...row,scope,name:row.name+' · '+label});
            return {...view,scores:view.scores.map(tag),latest:view.latest.map(tag)};
          }));
          data={policy:commonPolicy(feeds.map(view=>view.policy)),scores:feeds.flatMap(view=>view.scores),latest:feeds.flatMap(view=>view.latest)};
        }else data=await send('feed');
        if(target===version)draw(data);
      }
      catch(error){if(target===version)notice.textContent=error.message;}
      finally{loading=false;}
    }
    async function list(preferred=game.value){
      if(!panel.open||!signedIn()||!classes.value)return;
      const target=++version;
      game.replaceChildren();show();notice.textContent='Loading games…';
      try{
        const data=all()?await groupCatalog():await send('catalog');
        if(target!==version)return;
        game.replaceChildren(...data.games.map(([id,title])=>new Option(title,id)));
        if(data.games.some(([id])=>id===preferred))game.value=preferred;
        await refresh();
      }catch(error){if(target===version)notice.textContent=error.message;}
    }
    async function mutate(action,data){
      if(changing||!game.value||!signedIn())return;
      changing=true;const target=++version, selectedClass=classes.value;show();
      let failure='';
      try{
        if(all()&&action!=='freeze'){
          const selectedGame=game.value;
          const outcome=await groups.apply(classes,async value=>{
            await ask(action,scopeFor(value),{game:selectedGame,...data});
            if(action==='control'&&data.control==='only'&&data.value)await onOnly?.(value);
          });
          failure=groups.summary(outcome,'Updated');
          if(action==='fact_timer')timer.reset();
          await loadCards();
        }else{
          const updated=await send(action,data);
          if((action==='control'||action==='fact_timer')&&target===version){
            cardPolicy=policy=updated;
            if(action==='fact_timer')timer.reset();
            paintCards();show();
          }
          if(action==='control'&&data.control==='only'&&data.value)await onOnly?.(selectedClass);
        }
      }catch(error){failure=error.message;}
      finally{changing=false;}
      await refresh();
      if(failure&&target===version)notice.textContent=failure;
    }
    function clear(){scores.replaceChildren();feed.replaceChildren();timer.reset();scoreKey=feedKey='';policy={only:null,games:{}};}
    let preferredGame='';
    panel.addEventListener('toggle',()=>{
      if(panel.open)void list(preferredGame||game.value);
      preferredGame='';
    });
    classes.addEventListener('change',()=>{clear();void list();});
    game.addEventListener('change',()=>{version++;clear();void refresh();});
    const external=Boolean(gameCards);
    if(!gameCards){
      const box=el('section');box.className='panel';
      gameCards=el('ul');gameCards.className='game-lock-grid';
      box.append(el('h2','Games'),gameCards);
      panel.before(box);
    }
    const cardStatus=el('p');cardStatus.className='game-lock-notice';cardStatus.setAttribute('role','status');
    gameCards.after(cardStatus);
    let cardPolicy,cardClass='',catalogGeneration=0,policyRead=false,lockBusy=false,needsCatalog=true;
    function ask(action,scope,fields={}){
      return request?request(action,{scope,...fields}):call(action,{scope,...fields},headers());
    }
    function paintCards(){
      for(const card of gameCards.querySelectorAll('[data-game-lock]')){
        const key=card.dataset.gameLock,title=card.dataset.gameTitle;
        let menu=card.querySelector('.game-card-lock');
        if(!menu){
          menu=el('div');menu.className='game-card-lock';
          menu.append(button('Lock game',()=>void toggleCard(key)),el('span'));
          if(key==='facts')menu.append(button('Timer & live tracker',()=>{
            if(panel.open)void list(key);
            else {preferredGame=key;panel.open=true;}
            panel.scrollIntoView({block:'start'});
          }));
          const details=card.querySelector('.game-progress');
          if(details)details.before(menu);else card.append(menu);
        }
        const [switcher,state]=menu.children;
        const individuallyLocked=Boolean(cardPolicy?.games[key]?.locked);
        switcher.textContent=individuallyLocked?'Unlock game':'Lock game';
        switcher.setAttribute('aria-label',switcher.textContent+' · '+title);
        switcher.disabled=!cardPolicy||lockBusy;
        state.textContent=!cardPolicy?'':individuallyLocked?'Locked':
          cardPolicy.only&&cardPolicy.only!==key?'Restricted by single-game mode':'';
      }
    }
    async function toggleCard(key){
      if(!cardPolicy||lockBusy||!signedIn())return;
      const target=cardClass,value=!cardPolicy.games[key]?.locked;
      lockBusy=true;catalogGeneration++;paintCards();cardStatus.textContent='';
      try{
        if(all()){
          const outcome=await groups.apply(classes,block=>ask('control',scopeFor(block),{game:key,control:'locked',value}));
          if(target===cardClass)cardStatus.textContent=groups.summary(outcome,'Updated');
          return;
        }
        const updated=await ask('control',target,{game:key,control:'locked',value});
        if(target!==cardClass)return;
        cardPolicy=updated;policy=updated;show();
        cardStatus.textContent=!value&&updated.only&&updated.only!==key?
          'Game unlocked. It stays restricted until single-game mode ends.':'';
      }catch(error){
        if(target===cardClass){cardPolicy=null;cardStatus.textContent=error.message;}
      }finally{lockBusy=false;paintCards();void loadCards();}
    }
    async function loadCards(){
      if(!signedIn()||!classes.value||document.hidden)return;
      const scope=scopeFor(classes.value);
      if(scope!==cardClass){
        cardClass=scope;catalogGeneration++;needsCatalog=true;cardPolicy=null;
        gameCards.querySelectorAll('[data-catalog-card]').forEach(card=>card.remove());
        cardStatus.textContent='';paintCards();
      }
      if(policyRead||lockBusy)return;
      policyRead=true;const target=catalogGeneration;
      try{
        if(needsCatalog){
          const {games}=all()?await groupCatalog():await ask('catalog',scope);
          if(target!==catalogGeneration)return;
          const known=new Set([...gameCards.querySelectorAll('[data-game-lock]')].map(card=>card.dataset.gameLock));
          for(const [key,title] of games){
            if(known.has(key)||external&&!key.startsWith('custom:'))continue;
            const item=el('li');item.className='listed-game-card';
            item.dataset.gameLock=key;item.dataset.gameTitle=title;item.dataset.catalogCard='';
            item.append(el('strong',title));gameCards.append(item);
          }
          needsCatalog=false;
        }
        const next=all()?commonPolicy(await Promise.all(groupScopes().map(classroom=>ask('policy',classroom.scope)))):await ask('policy',scope);
        if(target===catalogGeneration){cardPolicy=next;paintCards();}
      }catch(error){if(target===catalogGeneration){cardPolicy=null;paintCards();cardStatus.textContent=error.message;}}
      finally{policyRead=false;}
    }
    classes.addEventListener('change',()=>void loadCards());
    document.addEventListener('teacher-game-library-changed',()=>{
      needsCatalog=true;catalogGeneration++;
      gameCards.querySelectorAll('[data-catalog-card]').forEach(card=>card.remove());
      void loadCards();
    });
    paintCards();void loadCards();
    show();setInterval(()=>{void refresh();void loadCards();},2400);
  }
  window.ClassroomGames={call,keyFor,access,student,guard,track,record,teacher};
})();
