const endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/teacher-class-grades';
const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const centralDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago'}).format(new Date());

export function formatClassroomTime(seconds){
  if(!seconds)return 'No time recorded';
  const minutes=Math.floor(seconds/60);
  if(!minutes)return 'Less than 1 minute';
  const hours=Math.floor(minutes/60),remaining=minutes%60;
  return [hours?hours+'h':'',remaining?remaining+'m':''].filter(Boolean).join(' ');
}

export function mountSemesterTime({host,headers,signedIn,classes,scopeFor=value=>'a:'+value}){
  const groups=window.ClassTargets, panel=el('details'), controls=el('div');
  panel.id='teacher-semester-time';
  panel.className='panel';
  controls.className='dashboard-tool-content';
  const classroom=el('select'), semester=el('select');
  function label(name,input){
    const node=el('label',name+' ');
    node.append(input);
    return node;
  }
  const today=centralDay(),year=Number(today.slice(0,4));
  const previous=[];
  for(let offset=0;offset<3;offset++){
    const y=year-offset;
    previous.push([y+'-12-31','Fall '+y],[y+'-06-30','Spring '+y]);
  }
  const springStart=year===2027?'2027-01-03':year+'-01-01';
  const current=today>=year+'-07-01'?'Fall '+year:today>=springStart?'Spring '+year:'Fall '+(year-1);
  semester.append(new Option(current+' (current)',today),...previous.filter(([date,title])=>date<today&&title!==current)
    .map(([date,title])=>new Option(title,date)));
  const notice=el('p'), result=el('div'), refresh=el('button','Refresh totals');
  refresh.type='button';notice.setAttribute('role','status');
  panel.append(el('summary','Semester Time'),controls);
  controls.append(label('Class',classroom),label('Semester',semester),refresh,
    el('p','Estimated active time in this class on the website. Background and extended idle time are excluded. Earlier activity cannot be backfilled.'),notice,result);
  host.append(panel);
  function sync(){
    groups.populate(classroom,classes.options,classroom.value||classes.value);
  }
  sync();
  new MutationObserver(sync).observe(classes,{childList:true,subtree:true});
  let pending;
  async function load(){
    pending?.abort();
    if(!panel.open||!signedIn()||!classroom.value)return;
    const request=new AbortController();
    pending=request;
    const scope=groups.targets(classroom),through=semester.value;
    notice.textContent='Loading time totals…';result.replaceChildren();
    const responses=await Promise.all(scope.map(async option=>{
      try{
        const response=await fetch(endpoint,{method:'POST',cache:'no-store',
          signal:AbortSignal.any([request.signal,AbortSignal.timeout(12000)]),
          headers:{'Content-Type':'application/json',...headers()},
          body:JSON.stringify({action:'semester_time',scope:scopeFor(option.value),through})});
        const data=await response.json();
        if(!response.ok)throw Error(data.error||'Time totals could not be loaded.');
        return {label:option.text,data};
      }catch(error){return {label:option.text,error:error.message};}
    }));
    if(request.signal.aborted)return;
    notice.textContent='';
    for(const {label,data,error} of responses){
      result.append(el('h3',label));
      if(error){result.append(el('p',error));continue;}
      result.append(el('p',data.semester.label+' · '+data.semester.from+' to '+data.semester.through));
      const table=el('table'), head=table.createTHead().insertRow();
      for(const heading of ['Student','Total active time']){
        const cell=el('th',heading);cell.scope='col';head.append(cell);
      }
      const body=table.createTBody();
      for(const student of data.students.sort((a,b)=>a.label.localeCompare(b.label)))
        body.insertRow().append(el('td',student.label),el('td',formatClassroomTime(student.seconds)));
      result.append(data.students.length?table:el('p','No students on this roster.'));
    }
  }
  panel.addEventListener('toggle',()=>{
    if(panel.open){
      for(const other of host.querySelectorAll(':scope > details[open]'))if(other!==panel)other.open=false;
      void load();
    }else{
      pending?.abort();
      result.replaceChildren();
    }
  });
  for(const menu of [classroom,semester])menu.addEventListener('change',()=>void load());
  refresh.addEventListener('click',()=>void load());
}
