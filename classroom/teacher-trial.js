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
  const classes=document.createElement('select');classes.add(new Option('Sample class','sample'));
  const policy={only:null,games:{}},student={player:'sample',name:'Sample Avery',correct:4,answered:5,review:0,frozen:false,touched:new Date().toISOString()};
  window.ClassroomGames.teacher({classes,signedIn:()=>true,scopeFor:()=> 'sample',anchor:document.getElementById('sample-control'),
    request:async (action,data)=>{
      if(action==='catalog')return {games:[['formulas','Formula Forge'],['obby','Skyline Obby']]};
      if(action==='policy')return policy;
      if(action==='control'){
        policy.games[data.game]??={};
        if(data.control==='only'){
          policy.only=data.value?data.game:null;
          if(data.value)policy.games[data.game].locked=false;
        }else policy.games[data.game][data.control]=data.value;
        return policy;
      }
      if(action==='freeze')student.frozen=data.value;
      return {policy,scores:[student],latest:[]};
    }});
  document.querySelector('#teacher-game-builder').open=true;
})();
