'use strict';
(() => {
  const route=new URL('levels/',document.currentScript.src);
  const here=new URL(location.href),params=here.searchParams;
  window.classroomLevelLink=(game,block,biology)=>{
    const url=new URL(route);
    url.searchParams.set('game',game);
    if(biology)url.searchParams.set('class',biology);
    else url.searchParams.set('block',block);
    return Object.assign(document.createElement('a'),{href:url.href,className:'campaign-link',textContent:'Play levels 1–200'});
  };
  const declared=document.currentScript.dataset.campaignGame;
  if(!declared)return;
  const game=declared==='winter'?(params.get('game')==='rescue'?'rescue':'court'):
    declared==='mission'?(params.get('game')||'flag'):
    declared==='custom'?'custom:'+params.get('game'):declared;
  const classId=params.get('class');
  const block=params.get('block')||document.currentScript.dataset.defaultBlock;
  const main=document.querySelector('main');
  if(main&&(block||classId)){
    const bar=document.createElement('nav');
    bar.className='campaign-entry';
    bar.setAttribute('aria-label','Game levels');
    bar.append(window.classroomLevelLink(game,block,classId));
    main.prepend(bar);
  }
})();
