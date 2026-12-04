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
  label.append(block);
  const status=el('p');
  status.setAttribute('role','status');
  const result=el('div');
  const roster=el('ul');
  panel.append(title,el('p','Students create their own accounts. Find their username here or issue a temporary password if they forget theirs.'),label,status,result,roster);
  document.getElementById('app').append(panel);
  panel.open=location.hash==='#student-accounts';
  let version=0, resetting=false;
  async function request(action,target,fields={}) {
    const response=await fetch(api,{method:'POST',cache:'no-store',headers:headers(),
      signal:AbortSignal.timeout(9000),body:JSON.stringify({action,block:Number(target),...fields})});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'Student accounts are unavailable.');
    return data;
  }
  function draw(students,target) {
    roster.replaceChildren();
    if(!students.length){roster.append(el('li','No student accounts in this block yet.'));return;}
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
          const data=await request('teacher_reset',target,{id:student.id});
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
      row.append(el('span',student.firstName+' · '+student.username),reset);
      roster.append(row);
    }
  }
  async function load(){
    const current=++version,target=block.value;
    result.replaceChildren();roster.replaceChildren();status.textContent='';
    if(!panel.open||!signedIn())return;
    status.textContent='Loading usernames…';
    try{
      const data=await request('teacher_list',target);
      if(current!==version||!signedIn())return;
      draw(data.students,target);status.textContent='';
    }catch(error){if(current===version)status.textContent=error.message;}
  }
  block.addEventListener('change',load);
  panel.addEventListener('toggle',load);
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
