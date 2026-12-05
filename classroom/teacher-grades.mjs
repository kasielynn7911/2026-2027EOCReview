const endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/teacher-class-grades';
const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'});
const dateLabel=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'});
const node=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const normalize=name=>String(name||'').normalize('NFC').trim().toLowerCase();
const blank=()=>({earned:0,possible:0,games:new Set()});
const dateOnly=value=>value.toISOString().slice(0,10);

export function summarize(roster,records) {
  const students=new Map(), names=new Map();
  for(const person of roster){
    const key=normalize(person.name);
    if(!names.has(key))names.set(key,[]);
    names.get(key).push(person.id);
    students.set(person.id,{name:person.name,username:person.username,days:new Map()});
  }
  let ambiguous=0;
  for(const row of records){
    let id=students.has(row.student)?row.student:null;
    const key=normalize(row.name);
    if(!key)continue;
    const matches=names.get(key)||[];
    if(!id&&matches.length>1){ambiguous++;continue;}
    id??=matches[0]||'legacy:'+key;
    if(!students.has(id))students.set(id,{name:row.name,legacy:true,days:new Map()});
    const person=students.get(id);
    if(!person.days.has(row.day))person.days.set(row.day,blank());
    const day=person.days.get(row.day);
    if(row.category==='participation')day.games.add(row.activity);
    else if(Number(row.possible)>0){
      day.earned+=Number(row.earned);
      day.possible+=Number(row.possible);
    }
  }
  for(const person of students.values()){
    if((names.get(normalize(person.name))||[]).length>1&&person.username)person.name+=' · '+person.username;
    if(person.legacy)person.name+=' · name-only record';
    person.total=[...person.days.values()].reduce((sum,day)=>({
      earned:sum.earned+day.earned,possible:sum.possible+day.possible,participation:sum.participation+day.games.size
    }),{earned:0,possible:0,participation:0});
  }
  return {students:[...students.values()].sort((a,b)=>a.name.localeCompare(b.name)),ambiguous};
}
function label(text,input){
  const wrapper=node('label',text);wrapper.append(input);return wrapper;
}
function score(summary){
  return summary.possible?Math.round(100*summary.earned/summary.possible)+'% · '+summary.earned+'/'+summary.possible:'—';
}
function count(value){
  return value?value+' '+(value===1?'pt':'pts'):'—';
}
function today(){
  const parts=dateFormat.formatToParts();
  return ['year','month','day'].map(type=>parts.find(part=>part.type===type).value).join('-');
}
function datesFor(date,period){
  if(period==='daily')return [date];
  const time=new Date(date+'T12:00:00Z');
  time.setUTCDate(time.getUTCDate()-(time.getUTCDay()+6)%7);
  return Array.from({length:7},(_,i)=>dateOnly(new Date(time.valueOf()+i*86400000)));
}
function gradeTable(students,dates){
  const wrap=node('div');
  wrap.className='teacher-grades-table';
  const table=node('table'),head=node('thead'),row=node('tr'),body=node('tbody');
  const weekly=dates.length>1;
  const captions=['Student',weekly?'Weekly classwork':'Daily classwork',weekly?'Weekly participation':'Daily participation'];
  if(weekly)captions.push(...dates.map(day=>dateLabel.format(new Date(day+'T12:00:00Z'))));
  for(const caption of captions)row.append(Object.assign(node('th',caption),{scope:'col'}));
  head.append(row);
  for(const person of students){
    const entry=node('tr');
    entry.append(Object.assign(node('th',person.name),{scope:'row'}),node('td',score(person.total)),node('td',count(person.total.participation)));
    if(weekly)for(const day of dates){
      const cell=node('td'),data=person.days.get(day);
      if(data)cell.append(node('div','Classwork '+score(data)),node('div','Participation '+count(data.games.size)));
      else cell.textContent='—';
      entry.append(cell);
    }
    body.append(entry);
  }
  table.append(head,body);wrap.append(table);return wrap;
}

export function initTeacherGrades({anchor,classes,scopeFor,headers,signedIn}){
  if(!anchor||!classes)return;
  const panel=node('details');panel.className='panel teacher-grades';panel.id='teacher-grades';
  const date=Object.assign(node('input'),{type:'date',value:today(),required:true});
  const period=node('select');
  period.append(new Option('Daily grades','daily'),new Option('Weekly grades','weekly',true,true));
  const classList=node('select'),refresh=Object.assign(node('button','Refresh grades'),{type:'button'});
  const filters=node('div');filters.className='teacher-grades-filters';
  filters.append(label('Class',classList),label('Date',date),label('View',period),refresh);
  const info=node('p','Classwork uses scored worksheets, submitted tests, timed races, Fact Relay answers, and teacher-led Class Lock-In answers. Participation earns one point per game with submitted work on each day. A blank means no graded work was recorded.');
  const status=node('p');status.setAttribute('role','status');
  const result=node('div');
  panel.append(node('summary','Daily and weekly grades'),filters,info,status,result);
  anchor.after(panel);
  function fillClasses(){
    const selected=classList.value;
    const options=[...classes.options].filter(option=>option.value&&option.value!=='all'&&option.value!=='0');
    classList.replaceChildren(...options.map(option=>new Option(option.textContent,option.value)));
    if(options.some(option=>option.value===selected))classList.value=selected;
    else if(options.some(option=>option.value===classes.value))classList.value=classes.value;
  }
  let pending;
  async function load(){
    pending?.abort();
    result.replaceChildren();
    if(!panel.open||!signedIn())return;
    if(!classList.value||!date.value){status.textContent='Choose a class and date.';return;}
    const dates=datesFor(date.value,period.value);
    const request=new AbortController();pending=request;
    status.textContent='Loading grades…';
    try{
      const response=await fetch(endpoint,{method:'POST',cache:'no-store',
        signal:AbortSignal.any([request.signal,AbortSignal.timeout(30000)]),
        headers:{'Content-Type':'application/json',...headers()},
        body:JSON.stringify({scope:scopeFor(classList.value),from:dates[0],to:dates.at(-1)})});
      const data=await response.json();
      if(request.signal.aborted)return;
      if(!response.ok)throw Error(data.error||'Grades could not load.');
      const {students,ambiguous}=summarize(data.roster,data.records);
      if(!students.length)status.textContent='No students or grades found for this class and date range.';
      else{
        status.textContent=[dates.length===1?'Daily grades for '+dates[0]+'.':'Week of '+dates[0]+'.',
          ambiguous?ambiguous+' '+(ambiguous===1?'record with a shared first name needs':'records with shared first names need')+' a student match.':'',
          data.testsIncomplete?'Some test scores are temporarily unavailable. Classwork shown may be incomplete.':''].filter(Boolean).join(' ');
        result.append(gradeTable(students,dates));
      }
    }catch(error){if(!request.signal.aborted)status.textContent=error.message;}
  }
  fillClasses();
  new MutationObserver(()=>{fillClasses();if(panel.open)void load();}).observe(classes,{childList:true,subtree:true});
  for(const control of [classList,period,date])control.addEventListener('change',()=>void load());
  refresh.addEventListener('click',()=>void load());
  panel.addEventListener('toggle',()=>{if(panel.open){fillClasses();void load();}else pending?.abort();});
  const button=document.querySelector('[data-open-teacher-grades]');
  button?.addEventListener('click',()=>{
    if(!signedIn())return;
    panel.open=true;panel.scrollIntoView({block:'start'});panel.querySelector('summary').focus({preventScroll:true});
  });
  if(button){
    const app=anchor.closest('#app');
    const show=()=>{button.hidden=!signedIn()||Boolean(app?.hidden);};
    if(app)new MutationObserver(show).observe(app,{attributes:true,attributeFilter:['hidden']});
    show();
  }
}
