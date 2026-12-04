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
    return ['/chess/','/obby/','/coaster/','/formulas/'].find(fragment=>path.endsWith(fragment))?.slice(1,-1)||'';
  }
  function access(policy,game){
    if(!policy)return 'checking';
    if(policy.games[game]?.locked||(policy.only&&policy.only!==game))return 'game-locked';
    return policy.games[game]?.paused?'paused':'open';
  }
  const game=keyFor(location.href), identities=new Map();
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
          const state=await call(announce?'presence':'state',{scope,game,...student(block,name)});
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
    if(!game||game==='formulas')return;
    void call('record',{scope:'a:'+block,game,...student(block,name),attempt:event.id,prompt:event.prompt,
      response:event.response,expected:event.expected,standard:event.standard,correct:event.correct}).catch(()=>{});
  }
  function teacher({classes,scopeFor,headers,signedIn,anchor,request,onOnly}){
    if(!classes||!anchor)return;
    const panel=el('details'), game=el('select'), toolbar=el('div'), notice=el('p');
    panel.className='panel';panel.id='game-controls-live';
    toolbar.className='game-control-actions';notice.setAttribute('role','status');
    const picker=el('label','Game ');picker.append(game);
    const scorePanel=el('details'),feedPanel=el('details'),scores=el('div'),feed=el('div');
    scorePanel.append(el('summary','Student scoring summaries'),scores);
    feedPanel.append(el('summary','Live responses'),feed);
    scorePanel.open=feedPanel.open=true;
    let policy={only:null,games:{}},loading=false,changing=false,version=0,scoreKey='',feedKey='';
    const control=(type,next)=>mutate('control',{control:type,value:next});
    const lock=button('Lock game',()=>control('locked',!policy.games[game.value]?.locked));
    const only=button('Open only this game',()=>control('only',policy.only!==game.value));
    const pause=button('Pause game',()=>control('paused',!policy.games[game.value]?.paused));
    toolbar.append(picker,lock,only,pause);
    panel.append(el('summary','Game controls & live tracker'),toolbar,notice,scorePanel,feedPanel);
    anchor.after(panel);
    function send(action,extra={}){
      const fields={scope:scopeFor(classes.value),game:game.value,...extra};
      return request?request(action,fields):call(action,fields,headers());
    }
    function show(){
      const current=policy.games[game.value];
      lock.textContent=current?.locked?'Unlock game':'Lock game';
      only.textContent=policy.only===game.value?'End single-game mode':'Open only this game';
      pause.textContent=current?.paused?'Unpause game':'Pause game';
      for(const action of [lock,only,pause,...scores.querySelectorAll('button')])action.disabled=!game.value||changing;
      const restriction=Array.from(game.options).find(option=>option.value===policy.only)?.textContent;
      const state=access(policy,game.value);
      notice.textContent=(restriction?'Only '+restriction+' is open. ':'')+(game.value?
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
            button((row.frozen?'Unfreeze ':'Freeze ')+row.name,()=>mutate('freeze',{player:row.player,value:!row.frozen})));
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
      try{const data=await send('feed');if(target===version)draw(data);}
      catch(error){if(target===version)notice.textContent=error.message;}
      finally{loading=false;}
    }
    async function list(){
      if(!panel.open||!signedIn()||!classes.value)return;
      const target=++version,previous=game.value;
      game.replaceChildren();show();notice.textContent='Loading games…';
      try{
        const data=await send('catalog');
        if(target!==version)return;
        game.replaceChildren(...data.games.map(([id,title])=>new Option(title,id)));
        if(data.games.some(([id])=>id===previous))game.value=previous;
        await refresh();
      }catch(error){if(target===version)notice.textContent=error.message;}
    }
    async function mutate(action,data){
      if(changing||!game.value||!signedIn())return;
      changing=true;const target=++version, selectedClass=classes.value;show();
      let failure='';
      try{
        await send(action,data);
        if(action==='control'&&data.control==='only'&&data.value)await onOnly?.(selectedClass);
      }catch(error){failure=error.message;}
      finally{changing=false;}
      await refresh();
      if(failure&&target===version)notice.textContent=failure;
    }
    function clear(){scores.replaceChildren();feed.replaceChildren();scoreKey=feedKey='';policy={only:null,games:{}};}
    panel.addEventListener('toggle',()=>{if(panel.open)void list();});
    classes.addEventListener('change',()=>{clear();void list();});
    game.addEventListener('change',()=>{version++;clear();void refresh();});
    show();setInterval(refresh,2400);
  }
  window.ClassroomGames={call,keyFor,access,student,guard,track,record,teacher};
})();
