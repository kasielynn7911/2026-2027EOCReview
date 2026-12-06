'use strict';
window.initTeacherSettings=({openHallPass,adminSharing,notifications}={})=>{
  const create=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
  const modal=create('dialog');
  modal.id='teacher-settings';
  modal.setAttribute('aria-labelledby','teacher-settings-title');
  const header=create('div');
  header.className='teacher-settings-head';
  const heading=create('h2','Teacher Settings');
  heading.id='teacher-settings-title';
  const close=Object.assign(create('button','Close'),{type:'button',onclick:()=>modal.close()});
  header.append(heading,close);
  modal.append(header);
  for(const id of ['teacher-display-name','dashboard-appearance','student-accounts','teacher-class-archive']){
    const panel=document.getElementById(id);
    if(panel)modal.append(panel);
  }
  const share=create('details');
  share.className='panel';
  const label=create('label','Teacher trial address ');
  const url=Object.assign(create('input'),{type:'url',readOnly:true,value:new URL('teacher-trial.html',location.href).href});
  label.append(url);
  const copy=Object.assign(create('button','Copy teacher trial link'),{type:'button'});
  const status=create('p');
  status.setAttribute('role','status');
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(url.value);status.textContent='Teacher trial link copied.';}
    catch{url.select();status.textContent='Copy the selected address.';}
  };
  share.append(create('summary','Share with a teacher'),create('p','The trial uses sample data and its own browser-only game library.'),label,copy,status);
  modal.append(share);
  if(adminSharing)modal.append(adminSharing);
  if(notifications)modal.append(notifications);
  if(openHallPass){
    const hall=Object.assign(create('button','Open Hall Pass settings'),{type:'button',onclick:()=>{
      modal.close();
      if(location.hash!=='#teacher-hall-pass')location.hash='teacher-hall-pass';
      openHallPass();
    }});
    modal.append(hall);
  }
  document.body.append(modal);
  const trigger=document.getElementById('teacher-settings-toggle');
  const open=()=>{if(!modal.open)modal.showModal();};
  trigger.addEventListener('click',open);
  document.getElementById('teacher-builder-toggle')?.addEventListener('click',()=>{
    const builder=document.getElementById('teacher-game-builder');
    if(!builder||document.getElementById('app').hidden){
      document.getElementById('access')?.scrollIntoView({block:'nearest'});
      return;
    }
    builder.open=true;
    builder.scrollIntoView({block:'start'});
    builder.querySelector('summary').focus({preventScroll:true});
  });
  const target=document.getElementById(location.hash.slice(1));
  if(target&&modal.contains(target)){
    const activate=()=>{
      if(!document.getElementById('app').hidden){
        observer.disconnect();
        open();
        if(target.tagName==='DETAILS')target.open=true;
      }
    };
    const observer=new MutationObserver(activate);
    observer.observe(document.getElementById('app'),{attributes:true,attributeFilter:['hidden']});
    activate();
  }
};
