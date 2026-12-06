'use strict';
window.initTeacherStudentAccounts = ({headers, signedIn}) => {
  const api='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-student-account';
  const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
  const panel=el('details');
  panel.className='panel dashboard-dropdown';
  panel.id='student-accounts';
  const title=el('summary','Student usernames and password resets');
  const label=el('label','Class ');
  const block=el('select');
  for(const [value,name] of [[1,'Block 1'],[3,'Block 3'],[4,'Block 4'],[5,'TCT']])block.add(new Option(name,value));
  block.add(new Option('All classes','all'));
  label.append(block);
  const status=el('p');
  status.setAttribute('role','status');
  const refresh=el('button','Refresh usernames');
  refresh.type='button';
  const studentLink=el('a','Open student sign-in');
  studentLink.target='_blank';studentLink.rel='noopener';
  const result=el('div');
  const roster=el('ul');
  panel.append(title,el('p','Students create their own accounts. Find their username here or issue a temporary password if they forget theirs.'),label,refresh,studentLink,status,result,roster);
  document.getElementById('app').append(panel);
  panel.open=location.hash==='#student-accounts';
  let version=0, resetting=false,requesting=false,signature='';
  async function request(action,target,fields={}) {
    const response=await fetch(api,{method:'POST',cache:'no-store',headers:headers(),
      signal:AbortSignal.timeout(9000),body:JSON.stringify({action,block:Number(target),...fields})});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'Student accounts are unavailable.');
    return data;
  }
  function draw(students,target) {
    roster.replaceChildren();
    if(!students.length){roster.append(el('li','No one in this block has created a username and password yet. Students can choose Create an account from their class link.'));return;}
    for(const student of students){
      const row=el('li');
      row.className='row';
      const reset=el('button','Reset password');
      reset.type='button';
      reset.setAttribute('aria-label','Reset password for '+student.username);
      reset.addEventListener('click',async()=>{
        if(resetting||!confirm('Issue a temporary password for '+student.username+'? Their existing sign-ins will end.'))return;
        const current=version;
        resetting=true;reset.disabled=true;result.replaceChildren();
        try{
          const data=await request('teacher_reset',student.block||target,{id:student.id});
          if(current!==version||!signedIn()||!panel.open)return;
          const code=el('input');
          code.type='text';
          code.readOnly=true;
          code.value=data.temporaryPassword;
          code.setAttribute('aria-label','Temporary password for '+student.username);
          const hide=el('button','Hide password');
          hide.type='button';
          hide.onclick=()=>result.replaceChildren();
          result.append(el('p','Give this temporary password to '+student.firstName+' ('+student.username+'). It expires in 24 hours.'),code,hide);
          code.select();
        }catch(error){if(current===version)status.textContent=error.message;}
        finally{resetting=false;reset.disabled=false;}
      });
      row.append(el('span',student.firstName+' · '+student.username+(student.classLabel?' · '+student.classLabel:'')),reset);
      roster.append(row);
    }
  }
  async function load(manual=false){
    if(requesting||!panel.open||!signedIn())return;
    const current=version,target=block.value;
    requesting=true;refresh.disabled=true;
    if(manual||!signature)status.textContent='Checking for student accounts…';
    try{
      const listings=await Promise.all(window.ClassTargets.targets(block).map(async option=>{
        const data=await request('teacher_list',option.value);
        return data.students.map(student=>({...student,block:option.value,classLabel:target==='all'?option.text:''}));
      }));
      const data={students:listings.flat()};
      if(current!==version||!signedIn()||!panel.open)return;
      const next=JSON.stringify(data.students);
      if(next!==signature){draw(data.students,target);signature=next;}
      status.textContent=data.students.length?
        data.students.length+' registered '+(data.students.length===1?'student':'students')+'.':'';
    }catch(error){if(current===version)status.textContent=error.message;}
    finally{
      requesting=false;refresh.disabled=false;
      if(current!==version&&panel.open)void load(true);
    }
  }
  function resetView(){
    version++;signature='';
    result.replaceChildren();roster.replaceChildren();status.textContent='';
    studentLink.hidden=block.value==='all';
    if(!studentLink.hidden)studentLink.href='classroom/?block='+block.value;
    if(panel.open)void load(true);
  }
  studentLink.href='classroom/?block='+block.value;
  block.addEventListener('change',resetView);
  panel.addEventListener('toggle',resetView);
  refresh.addEventListener('click',()=>void load(true));
  setInterval(()=>{
    if(!document.hidden&&panel.getClientRects().length)void load();
  },5000);
  document.getElementById('lock')?.addEventListener('click',()=>{
    version++;panel.open=false;result.replaceChildren();roster.replaceChildren();
  });
  // Direct links may open before the dashboard restores the remembered browser.
  if(panel.open){
    const observer=new MutationObserver(()=>{
      if(signedIn()){observer.disconnect();void load();}
    });
    observer.observe(document.getElementById('app'),{attributes:true,attributeFilter:['hidden']});
    void load();
  }
};
