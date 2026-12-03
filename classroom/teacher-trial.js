'use strict';
(() => {
  const key='tomcat-teacher-trial-v1';
  let demo={name:'',games:[]};
  try{demo=JSON.parse(localStorage.getItem(key)||'null')||demo;}catch{}
  function persist(){try{localStorage.setItem(key,JSON.stringify(demo));}catch{}}
  window.initTeacherBuilder({signedIn:()=>true,demoRequest:async (action,body)=>{
    if(action==='library')return {...demo,ai:false,archive:false};
    if(action==='profile'){demo.name=body.name.trim();persist();return {name:demo.name};}
    if(action==='save'){
      if(!body.game.title.trim()||!body.game.questions.length)throw Error('Add a title and at least one question.');
      const id=body.id||crypto.randomUUID();
      demo.games=[{...body.game,id,block:null,standards:body.standards},...demo.games.filter(game=>game.id!==id)];
      persist();
      return {id};
    }
    throw Error('Only sample data is available in the trial.');
  }});
  window.initTeacherSettings();
  document.querySelector('#teacher-game-builder').open=true;
})();
