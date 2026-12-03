'use strict';
(() => {
  const styles = {
    sprint: {label:'Quiz Sprint', art:'snowcourt.webp', hint:'Earn points for correct answers.'},
    treasure: {label:'Treasure Hunt', art:'mission-vault.webp', hint:'Earn a treasure token for each correct answer.'},
    checkpoint: {label:'Checkpoint Challenge', art:'skyline.webp', hint:'Clear a checkpoint with each correct answer.'},
    tower: {label:'Tower Builder', art:'coaster.webp', hint:'Choose to stack a floor or reinforce your tower. A miss costs stability.'},
    reactor: {label:'Reactor Rescue', art:'whiteout.webp', hint:'Build a charge or spend it to repair the reactor. Streaks make charging faster.'},
    hoops: {label:'Hoops Challenge', art:'snowcourt.webp', hint:'Take a layup for two points or try a three-pointer. A missed three costs one point.'},
    escape: {label:'Escape Room', art:'mission-escape.webp', hint:'Choose a lock. Answer correctly to turn its key.'},
    memory: {label:'Memory Match', art:'mission-case.webp', hint:'Earn a pair of flips with each correct answer. Remember the symbols and match them.'},
  };
  const symbols=['◆','●','★','▲','■','✿','☀','♥'];
  const initial=(theme,total,points=0)=>({
    theme,points,correct:points,streak:0,choice:'',floors:0,stability:3,
    energy:3,charge:0,repairs:0,locks:Array(Math.min(4,total)).fill(false),
    faces:[],matched:[],open:[],flips:0
  });
  const choices={
    tower:[['stack','Stack a floor'],['brace','Reinforce']],
    reactor:[['charge','Charge reactor'],['repair','Repair reactor']],
    hoops:[['two','Layup · 2 points'],['three','Three-pointer · 3 points']],
  };
  function actions(run){
    if(run.theme==='escape')return run.locks.flatMap((open,i)=>open?[]:[[String(i),'Lock '+(i+1)]]);
    return choices[run.theme]||[];
  }
  function select(run,value) {
    if(actions(run).some(([id])=>id===value))run.choice=value;
  }
  function defaultAction(run){
    const list=actions(run);
    if(!list.some(([key])=>key===run.choice))run.choice=list[0]?.[0]||'';
  }
  function shuffledFaces(size){
    const deck=[...symbols.slice(0,size),...symbols.slice(0,size)];
    for(let i=deck.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [deck[i],deck[j]]=[deck[j],deck[i]];
    }
    return deck;
  }
  function memoryBoard(run,total){
    if(run.theme==='memory'&&!run.faces.length)run.faces=shuffledFaces(Math.max(1,Math.min(total,symbols.length)));
  }
  function answer(run,right){
    if(right){run.correct++;run.streak++;}
    else run.streak=0;
    defaultAction(run);
    const choice=run.choice;
    switch(run.theme){
      case 'tower':
        if(right&&choice==='brace')run.stability=Math.min(5,run.stability+2);
        else if(right)run.floors++;
        else if(run.stability>0)run.stability--;
        else run.floors=Math.max(0,run.floors-1);
        break;
      case 'reactor':
        if(!right)run.energy=Math.max(0,run.energy-1);
        else if(choice==='repair'&&run.charge>=2){
          run.charge-=2;run.repairs++;run.energy=Math.min(5,run.energy+2);
        }else run.charge+=run.streak%3===0?2:1;
        break;
      case 'hoops':
        if(right)run.points+=choice==='three'?3:2;
        else if(choice==='three')run.points=Math.max(0,run.points-1);
        break;
      case 'escape':
        if(right&&choice!=='')run.locks[Number(choice)]=true;
        break;
      case 'memory':
        if(right)run.flips++;
        break;
      default:
        if(right)run.points++;
    }
    defaultAction(run);
  }
  function flip(run,index){
    if(!Number.isInteger(index)||index<0||index>=run.faces.length||!run.flips||run.matched.includes(index))return false;
    if(run.open.length===2)run.open=[];
    if(run.open.includes(index))return false;
    run.open.push(index);
    if(run.open.length===2){
      run.flips--;
      const [a,b]=run.open;
      if(run.faces[a]===run.faces[b])run.matched.push(a,b);
    }
    return true;
  }
  function metric(run) {
    switch(run.theme){
      case 'tower':return run.floors+(run.floors===1?' floor':' floors')+' · Stability '+run.stability+'/5';
      case 'reactor':return 'Reactor energy '+run.energy+'/5 · '+run.charge+' charge · '+run.repairs+' repairs';
      case 'hoops':return run.points+' points · '+run.streak+' in a row';
      case 'escape':return run.locks.filter(Boolean).length+' / '+run.locks.length+' locks opened';
      case 'memory':return run.matched.length/2+' / '+run.faces.length/2+' pairs · '+run.flips+' turns available';
      case 'treasure':return run.points+' treasure tokens';
      case 'checkpoint':return run.points+' checkpoints';
      default:return run.points+' points';
    }
  }
  function ending(run) {
    if(run.theme==='escape')return run.locks.every(Boolean)?'Door open. You escaped!':'Run complete. Some locks are still closed.';
    if(run.theme==='tower')return 'Tower complete. You built '+run.floors+(run.floors===1?' floor.':' floors.');
    if(run.theme==='reactor')return run.energy>0&&run.repairs>0?'Reactor rescued.':'Mission complete. Check your energy and repairs.';
    if(run.theme==='memory')return run.matched.length===run.faces.length?'Every pair matched!':'All questions answered. Use any flips you still have.';
    if(run.theme==='hoops')return 'Final score: '+run.points+' points.';
    return 'Game complete.';
  }
  function render(target,run,{active=false,onChoice,onFlip}={}){
    const create=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
    const current=document.activeElement?.dataset.styleControl;
    target.className='custom-style-board';
    target.dataset.theme=run.theme;
    target.replaceChildren();
    if(run.theme==='tower'){
      const tower=create('div');
      tower.className='custom-tower';
      tower.setAttribute('role','img');
      tower.setAttribute('aria-label',run.floors+' floors built');
      for(let i=0;i<Math.min(run.floors,14);i++)tower.append(create('span',String(Math.min(14,run.floors)-i)));
      tower.append(create('strong','Base'));
      target.append(tower);
    }
    if(run.theme==='reactor'){
      const energy=create('progress');
      energy.max=5;energy.value=run.energy;
      energy.setAttribute('aria-label','Reactor energy');
      target.append(energy);
    }
    if(run.theme==='escape'){
      const list=create('ul');
      list.className='custom-locks';
      for(const [i,open] of run.locks.entries())list.append(create('li','Lock '+(i+1)+(open?' · Open':' · Locked')));
      target.append(list);
    }
    const buttons=create('div');
    buttons.className='custom-style-actions';
    if(run.theme==='memory'){
      buttons.classList.add('custom-memory');
      for(const [index,face] of run.faces.entries()){
        const matched=run.matched.includes(index);
        const revealed=matched||run.open.includes(index);
        const button=create('button',revealed?face:'?');
        button.type='button';button.disabled=!run.flips||matched;
        // A completed pair stays visible until the next flip opportunity.
        button.setAttribute('aria-label','Tile '+(index+1)+(revealed?' '+face:' hidden')+(matched?' matched':''));
        button.dataset.styleControl='tile'+index;
        button.classList.toggle('matched',matched);
        button.onclick=()=>onFlip?.(index);
        buttons.append(button);
      }
    }else if(active){
      defaultAction(run);
      for(const [id,label] of actions(run)){
        const control=create('button',label);
        control.type='button';
        control.dataset.styleControl=id;
        control.setAttribute('aria-pressed',String(run.choice===id));
        if(run.theme==='reactor'&&id==='repair'&&run.charge<2)control.disabled=true;
        control.onclick=()=>onChoice?.(id);
        buttons.append(control);
      }
    }
    if(buttons.children.length)target.append(buttons);
    target.hidden=!target.children.length;
    if(current)for(const button of buttons.querySelectorAll('button')){
      if(button.dataset.styleControl===current&&!button.disabled)button.focus({preventScroll:true});
    }
  }
  globalThis.TomcatGameStyles={styles,initial,select,answer,metric,flip,memoryBoard,render,ending};
})();
