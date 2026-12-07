import {printReport} from './print-report.mjs';
import {formatClassroomTime} from './semester-time.mjs?v=2';

const endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/teacher-class-grades';
const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const field=(text,input)=>{const label=el('label',text+' ');label.append(input);return label;};
const button=text=>Object.assign(el('button',text),{type:'button'});
const dateLabel=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const dateKey='ttd-conference-appearance-v1';

export function mountConference({host,headers,classes,scopeFor=value=>'a:'+value,visible=()=>location.hash==='#dashboard-conferences'}){
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago'}).format(new Date());
  const block=el('select'),student=el('select'),end=Object.assign(el('input'),{type:'date',value:day,max:day});
  const sync=()=>window.ClassTargets.populate(block,classes?.options||[['1','Block 1'],['3','Block 3'],['4','Block 4'],['5','TCT']]
    .map(([id,name])=>new Option(name,id)),block.value||classes?.value);
  sync();
  if(classes)new MutationObserver(()=>{sync();open();}).observe(classes,{childList:true,subtree:true});
  const controls=el('div');controls.className='conference-controls';
  const appearance=el('details');appearance.append(el('summary','Customize conference page'));
  const title=Object.assign(el('input'),{maxLength:80,value:'Parent Teacher Conference'});
  const accent=Object.assign(el('input'),{type:'color',value:'#ff72bb'});
  try {
    const saved=JSON.parse(localStorage.getItem((classes?dateKey+':'+scopeFor(''):dateKey))||'{}');
    if(saved.title)title.value=saved.title;
    if(saved.accent)accent.value=saved.accent;
  } catch {}
  appearance.append(field('Report title',title),field('Neon accent color',accent));
  const status=el('p');status.setAttribute('role','status');
  const report=el('article'),print=button('Print student report');
  report.className='conference-report';print.disabled=true;
  controls.append(field('Class',block),field('Student',student),field('Week ending',end),print);
  host.append(appearance,controls,status,report);
  let revision=0,current=null;
  function draw(){
    host.style.setProperty('--conference-accent',accent.value);
    report.replaceChildren();
    if(!current)return;
    report.append(el('h1',title.value.trim()||'Parent Teacher Conference'),
      el('p',current.name+' · '+current.classLabel+' · '+current.from+' to '+current.to));
    if(current.semesterTime){
      const {label,from,through,seconds}=current.semesterTime;
      report.append(el('h2','Semester time on the website'),
        el('p',label+' · '+formatClassroomTime(seconds)+' · '+from+' to '+through),
        el('p','Estimated active time in this class from recorded website activity.'));
    }
    const table=el('table'),head=table.createTHead().insertRow();
    for(const cell of ['Category','Recorded score'])head.append(el('th',cell));
    const categories={assessment:'Assessments',classwork:'Classwork',bellwork:'Bellwork',homework:'Homework'};
    for(const [key,label] of Object.entries(categories)){
      const points=current.scores[key],row=table.insertRow();
      row.append(el('td',label),el('td',points?.possible?Math.round(100*points.earned/points.possible)+'% ('+points.earned+'/'+points.possible+')':'No score recorded'));
    }
    report.append(el('h2','Classroom performance'),table,
      el('p',current.activities+' recorded gradebook entries · '+current.participationDates.length+' days with recorded participation'),
      el('p',current.participationDates.length?'Participation dates: '+current.participationDates.join(', '):'No participation recorded in this range.'));
    if(current.testsIncomplete)report.append(el('p','Some test scores were unavailable when this report was generated.'));
    if(current.classValue==='5')report.append(el('p','TCT credit is calculated separately in the two-week TCT grade report.'));
    const visits=el('ul');
    for(const visit of current.visits){
      const duration=visit.returned_at?Math.max(0,Math.round((Date.parse(visit.returned_at)-Date.parse(visit.left_at))/60000)):null;
      visits.append(el('li',dateLabel.format(new Date(visit.left_at))+' · '+visit.destination+' · '+(duration===null?'No return recorded':duration+' min')));
    }
    report.append(el('h2','Hall Pass'),el('p',current.visitCount?current.visitCount+' trips recorded. Showing up to 8 recent trips.':'No trips recorded in this range.'));
    if(visits.children.length)report.append(visits);
    report.append(el('h2','Idle history'),el('p','Idle time is not tracked in this report.'));
  }
  async function send(action,fields,signal,classValue=block.value){
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',...headers()},
      body:JSON.stringify({scope:scopeFor(classValue),action,...fields}),cache:'no-store',signal});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'The report is unavailable.');
    return data;
  }
  let pending;
  async function load(roster){
    pending?.abort();
    const controller=new AbortController();pending=controller;
    const version=++revision;
    current=null;print.disabled=true;draw();status.textContent='';
    const previous=student.value;
    if(roster)student.replaceChildren(new Option('Choose a student',''));
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(30000)]);
    try{
      if(roster){
        const rosters=await Promise.all(window.ClassTargets.targets(block).map(async option=>{
          const data=await send('conference_roster',{through:end.value||day},signal,option.value);
          return data.roster.map(person=>{
            const choice=new Option(person.label+(block.value==='all'?' · '+option.text:''),person.id);
            choice.dataset.classValue=option.value;choice.dataset.classLabel=option.text;
            return choice;
          });
        }));
        if(version!==revision)return;
        const choices=rosters.flat();
        student.replaceChildren(new Option('Choose a student',''),...choices);
        if(!choices.length)status.textContent='No students on this roster.';
        if(previous&&choices.some(choice=>choice.value===previous)){
          student.value=previous;void load(false);
        }
        return;
      }
      if(!student.value||!end.value)return;
      status.textContent='Preparing report…';
      const start=new Date(Date.parse(end.value)-6*86400000).toISOString().slice(0,10);
      const {classValue,classLabel}=student.selectedOptions[0].dataset;
      const data=await send('conference_report',{student:student.value,from:start,to:end.value},signal,classValue);
      if(version!==revision)return;
      current={...data,classValue,classLabel};draw();print.disabled=false;status.textContent='';
    }catch(error){if(version===revision&&!controller.signal.aborted)status.textContent=error.message;}
  }
  block.onchange=()=>void load(true);
  student.onchange=()=>void load(false);
  end.onchange=()=>void load(true);
  function saveAppearance(){
    try{localStorage.setItem((classes?dateKey+':'+scopeFor(''):dateKey),JSON.stringify({title:title.value,accent:accent.value}));}catch{}
    draw();
  }
  title.oninput=accent.oninput=saveAppearance;
  print.onclick=()=>printReport(report,title.value,accent.value);
  const open=()=>{if(!host.closest('#app').hidden&&visible())void load(true);else{
    pending?.abort();revision++;current=null;student.replaceChildren();print.disabled=true;draw();
  }};
  new MutationObserver(open).observe(host.closest('#app'),{attributes:true,attributeFilter:['hidden']});
  window.addEventListener('hashchange',open);
  host.closest('details')?.addEventListener('toggle',open);
  open();
}
