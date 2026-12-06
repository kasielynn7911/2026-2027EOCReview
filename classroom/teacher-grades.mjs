import {printReport} from './print-report.mjs';
import {homeworkPlayback} from './homework-playback.mjs?v=1';
import {homeworkReview} from './homework-review.mjs?v=1';
import {algebraWorkReview} from './algebra-work-review.mjs?v=2';
const endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/teacher-class-grades';
const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'});
const dateLabel=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'});
const node=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const normalize=name=>String(name||'').normalize('NFC').trim().toLowerCase();
const weights={assessment:45,classwork:30,participation:15,bellwork:5,homework:5};
const categories={assessment:'Assessments',classwork:'Classwork',participation:'Participation',bellwork:'Bellwork',homework:'Homework'};
const blank=()=>({scores:new Map(),games:new Set()});
const dateOnly=value=>value.toISOString().slice(0,10);

export function summarize(roster,records) {
  const students=new Map(), names=new Map();
  for(const person of roster){
    const key=normalize(person.name);
    if(!names.has(key))names.set(key,[]);
    names.get(key).push(person.id);
    students.set(person.id,{id:person.id,name:person.name,username:person.username,days:new Map()});
  }
  let ambiguous=0;
  const participationDays=new Set();
  for(const row of records){
    if(row.category==='participation')participationDays.add(row.day);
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
      const category=row.activity?.startsWith('test:')?'assessment':row.category;
      if(!Object.hasOwn(weights,category))continue;
      const points=day.scores.get(category)??{earned:0,possible:0,baseEarned:0};
      points.earned+=Number(row.earned);
      points.baseEarned+=Number(row.baseEarned??row.earned);
      points.possible+=Number(row.possible);
      day.scores.set(category,points);
    }
  }
  for(const person of students.values()){
    if((names.get(normalize(person.name))||[]).length>1&&person.username)person.name+=' · '+person.username;
    if(person.legacy)person.name+=' · name-only record';
  }
  return {students:[...students.values()].sort((a,b)=>a.name.localeCompare(b.name)),ambiguous,participationDays};
}
export function weeklyGrade(days,participationDays) {
  const summaries={};
  let weighted=0,coverage=0;
  for(const [category,weight] of Object.entries(weights)){
    let earned=0,possible=0;
    if(category==='participation'){
      earned=[...participationDays].filter(date=>days.get(date)?.games.size>0).length;
      possible=participationDays.size;
    }else{
      for(const day of days.values()){
        const score=day.scores.get(category);
        if(!score)continue;
        if(category==='classwork'){
          earned+=score.earned/score.possible;
          possible++;
        }else{
          earned+=score.earned;
          possible+=score.possible;
        }
      }
    }
    const fraction=possible?earned/possible:null;
    summaries[category]={fraction,earned,possible};
    if(fraction!==null){
      weighted+=weight*fraction;
      coverage+=weight;
    }
  }
  return {summaries,coverage,overall:coverage?weighted/coverage:null};
}
function label(text,input){
  const wrapper=node('label',text);wrapper.append(input);return wrapper;
}
function score(summary){
  return summary?.possible?percent(summary.earned/summary.possible)+' · '+summary.earned+'/'+summary.possible:'—';
}
function percent(value){
  return value===null?'—':Math.round(100*value)+'%';
}
function today(){
  const parts=dateFormat.formatToParts();
  return ['year','month','day'].map(type=>parts.find(part=>part.type===type).value).join('-');
}
export function datesFor(date,period){
  if(period==='daily')return [date];
  const time=new Date(date+'T12:00:00Z');
  time.setUTCDate(time.getUTCDate()-(time.getUTCDay()+6)%7);
  return Array.from({length:5},(_,i)=>dateOnly(new Date(time.valueOf()+i*86400000)));
}
export function assignmentName(date,category){
  return date+' '+categories[category];
}
function gradeTable(students,dates,participationDays){
  const wrap=node('div');
  wrap.className='teacher-grades-table';
  const table=node('table'),head=node('thead'),row=node('tr'),body=node('tbody');
  const weekly=dates.length>1;
  const captions=['Student'];
  if(weekly)captions.push('Weekly grade');
  captions.push(...Object.entries(categories).map(([key,label])=>weekly?label+' · '+weights[key]+'%':(['bellwork','homework'].includes(key)?assignmentName(dates[0],key):label)));
  if(weekly)captions.push(...dates.map(day=>dateLabel.format(new Date(day+'T12:00:00Z'))));
  for(const caption of captions)row.append(Object.assign(node('th',caption),{scope:'col'}));
  head.append(row);
  for(const person of students){
    const entry=node('tr');
    entry.append(Object.assign(node('th',person.name),{scope:'row'}));
    if(weekly){
      const {overall,coverage,summaries}=weeklyGrade(person.days,participationDays);
      const total=percent(overall)+(coverage&&coverage<100?' provisional · '+coverage+'% of weights':'');
      entry.append(node('td',total));
      for(const [key,{fraction,earned,possible}] of Object.entries(summaries)){
        const activity=key==='participation'&&possible?' · '+earned+'/'+possible+' days':'';
        entry.append(node('td',percent(fraction)+activity));
      }
    }else{
      const day=person.days.get(dates[0]);
      for(const key of Object.keys(categories)){
        entry.append(node('td',key==='participation'
          ?(participationDays.has(dates[0])?(day?.games.size?'1/1':'0/1'):'—'):score(day?.scores.get(key))));
      }
    }
    if(weekly)for(const date of dates){
      const cell=node('td'),data=person.days.get(date);
      for(const [key,points] of data?.scores??[])cell.append(node('div',(['bellwork','homework'].includes(key)?assignmentName(date,key):categories[key])+' · '+score(points)));
      if(participationDays.has(date))cell.append(node('div','Participation '+(data?.games.size?'1/1':'0/1')));
      if(!cell.children.length)cell.textContent='—';
      entry.append(cell);
    }
    body.append(entry);
  }
  table.append(head,body);wrap.append(table);return wrap;
}

function tctReportView(data,onMatch) {
  const root=node('section');
  const display=value=>value===null?'—':(value*100).toFixed(1)+'% · '+value.toFixed(3);
  const range=data.from+' to '+data.to;
  root.append(node('h3','TCT two-week report'),node('p',range+' · '+(data.closed?'Completed period':'In progress')),
    node('p','TCT earns up to 10 percentage points on the lowest scored regular-class assignment in this period. Credit is applied after the reporting period closes, up to 100%.'));
  if(data.testsIncomplete)root.append(node('p','Some test scores are temporarily unavailable. Credit waits for complete records.'));
  const summary=rows=>rows.map(row=>row.standard+' ('+display(row.earned/row.possible)+')').join(', ')||'—';
  for(const person of data.students) {
    const item=node('details');
    item.append(node('summary',person.name+(person.username?' · '+person.username:'')+' · '+display(person.fraction)));
    item.append(node('p',person.total+' recorded work items · '+person.submissions+' submitted assignments · '+person.earned+'/'+person.possible+' scored points'));
    if(person.work.length){
      const list=node('ul');
      for(const [name,count] of person.work)list.append(node('li',name+' · '+count));
      item.append(list);
    }
    item.append(node('p','Standards practiced · '+summary(person.standards)),
      node('p','Highest · '+summary(person.best)),node('p','Lowest · '+summary(person.lowest)),
      node('p','TCT extra credit · '+(person.points===null?'—':person.points+' percentage points')),
      node('p',person.target?'Regular class · Block '+person.target.scope.slice(2)+' · '+person.target.name:
        person.ambiguous?'More than one TCT student has this name. This work needs an identity match.':'No regular-class match.'));
    if(person.id){
      const choose=node('select');
      choose.append(new Option('Choose the regular class and student',''),...data.targets.map(target=>
        new Option('Block '+target.scope.slice(2)+' · '+target.name+(target.username?' · '+target.username:''),target.scope+'|'+target.id)));
      if(person.target)choose.value=person.target.scope+'|'+person.target.id;
      const save=Object.assign(node('button','Save match'),{type:'button'});
      const status=node('p');status.setAttribute('role','status');
      save.addEventListener('click',async()=>{
        if(!choose.value){status.textContent='Choose a regular-class student.';return;}
        const [regularScope,regularStudent]=choose.value.split('|');
        save.disabled=true;
        try{await onMatch({tctStudent:person.id,regularScope,regularStudent});}
        catch(error){status.textContent=error.message;}
        finally{save.disabled=false;}
      });
      item.append(label('Regular class and student',choose),save,status);
    }
    root.append(item);
  }
  const exportButton=Object.assign(node('button','Download TCT report (CSV)'),{type:'button'});
  exportButton.onclick=()=>{
    const cell=value=>{
      const raw=String(value??'');
      return '"'+(/^[=+@-]/.test(raw)?"'":"")+raw.replaceAll('"','""')+'"';
    };
    const table=[['Period','Student','Activities and counts','Work items','Submissions','Standards practiced','Highest standard','Lowest standard','Percentage','Decimal','Extra credit points','Regular class']];
    for(const person of data.students)table.push([range,person.name,person.work.map(([name,count])=>name+' ('+count+')').join(' | '),
      person.total,person.submissions,summary(person.standards),summary(person.best),summary(person.lowest),
      person.fraction===null?'':(person.fraction*100).toFixed(1)+'%',person.fraction?.toFixed(3),person.points,person.target?.scope]);
    const url=URL.createObjectURL(new Blob([table.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const link=node('a');link.href=url;link.download='TCT-'+data.from+'-through-'+data.to+'.csv';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const print=Object.assign(node('button','Print TCT grades and extra credit'),{type:'button'});
  print.onclick=()=>{
    const page=node('article');
    page.append(node('h1','TCT grades and extra credit'),node('p',range+' · '+(data.closed?'Completed period':'In progress — provisional')));
    if(data.testsIncomplete)page.append(node('p','Some test scores were unavailable. Extra credit is pending.'));
    const table=node('table'),head=table.createTHead().insertRow(),body=table.createTBody();
    for(const label of ['Student','TCT score','Extra credit','Regular class'])head.append(node('th',label));
    for(const person of data.students){
      const row=body.insertRow();
      const points=person.points==null?'—':person.points+' percentage points';
      for(const value of [person.name,display(person.fraction),points,person.target?'Block '+person.target.scope.slice(2):'Needs match'])row.append(node('td',value));
    }
    page.append(table);
    printReport(page,'TCT grades and extra credit');
  };
  root.prepend(print,exportButton);
  return root;
}
export function initTeacherGrades({anchor,container,classes,scopeFor,headers,signedIn,showAlgebraReview=false}){
  if(!anchor||!classes)return;
  const panel=node('details');panel.className='panel teacher-grades';panel.id='teacher-grades';
  const date=Object.assign(node('input'),{type:'date',value:today(),required:true});
  const period=node('select');
  period.append(new Option('Daily grades','daily'),new Option('Weekly grades (Mon–Fri)','weekly',true,true));
  const classList=node('select'),refresh=Object.assign(node('button','Refresh grades'),{type:'button'});
  const filters=node('div');filters.className='teacher-grades-filters';
  if(!container)filters.append(label('Class',classList));
  filters.append(label('Date',date),label('View',period),refresh);
  const info=node('p');
  const status=node('p');status.setAttribute('role','status');
  const result=node('div');
  const names=node('details');
  const namesList=node('ul');
  names.append(node('summary','Bellwork and Homework assignment names'),namesList);
  const editor=node('details');
  editor.hidden=true;
  const form=node('form');form.className='teacher-grades-filters';
  const student=node('select'),category=node('select');
  category.append(new Option('Bellwork','bellwork'),new Option('Homework','homework'));
  const points=Object.assign(node('input'),{type:'number',min:'0',max:'100',step:'.01',required:true});
  const save=Object.assign(node('button','Save score'),{type:'submit'});
  const remove=Object.assign(node('button','Clear score'),{type:'submit',formNoValidate:true});
  const assignment=node('p');
  const editorNotice=node('p');editorNotice.setAttribute('role','status');
  form.append(label('Student',student),label('Category',category),label('Score (%)',points),save,remove);
  editor.append(node('summary','Enter Bellwork or Homework'),assignment,form,editorNotice);
  const reviews=[homeworkReview({signedIn})];
  if(showAlgebraReview)reviews.push(algebraWorkReview({signedIn}),homeworkPlayback({signedIn}));
  for(const review of reviews)review.hidden=!signedIn();
  panel.append(node('summary','Daily and weekly grades'),filters,info,names,editor,...reviews,status,result);
  if(container)container.append(panel);else anchor.after(panel);
  function fillClasses(){
    const selected=classList.value;
    const options=[...classes.options].filter(option=>option.value&&option.value!=='all'&&option.value!=='0');
    window.ClassTargets.populate(classList,options,selected||classes.value);
  }
  let pending,roster=[],saving=false;
  function savedScore(){
    return roster.find(person=>person.selection===student.value)?.days.get(date.value)?.scores.get(category.value);
  }
  function updateEditor(){
    const score=savedScore();
    assignment.textContent=date.value?'Assignment: '+assignmentName(date.value,category.value)+'.':'Choose a date to name this assignment.';
    points.value=score?String(score.baseEarned??score.earned):'';
    remove.disabled=!score;
  }
  student.addEventListener('change',updateEditor);
  category.addEventListener('change',updateEditor);
  async function requestGrades(body,signal){
    const response=await fetch(endpoint,{method:'POST',cache:'no-store',signal,
      headers:{'Content-Type':'application/json',...headers()},body:JSON.stringify(body)});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'Grades could not load.');
    return data;
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(saving||!signedIn()||editor.hidden||!student.value||!date.value)return;
    const selectedClass=classList.value, selectedDay=date.value;
    const clear=event.submitter===remove;
    saving=true;
    for(const element of form.elements)element.disabled=true;
    editorNotice.textContent='Saving…';
    try{
      const person=roster.find(row=>row.selection===student.value);
      if(!person)throw Error('Choose a student.');
      await requestGrades({action:'save_daily_grade',scope:person.scope,student:person.id,
        day:selectedDay,category:category.value,percent:clear?null:points.valueAsNumber},AbortSignal.timeout(12000));
      if(classList.value===selectedClass&&date.value===selectedDay){
        editorNotice.textContent=clear?'Score cleared.':'Score saved.';
        await load();
      }
    }catch(error){editorNotice.textContent=error.message;}
    finally{
      saving=false;
      for(const element of form.elements)element.disabled=false;
      remove.disabled=!savedScore();
    }
  });
  async function load(){
    pending?.abort();
    result.replaceChildren();
    namesList.replaceChildren();
    editor.hidden=true;
    for(const review of reviews)review.hidden=!signedIn();
    info.textContent=period.value==='weekly'
      ? 'Weekly grades cover Monday through Friday. Each scored classwork day counts equally. Participation earns one credit on days a student submits an answer or work in a participation activity. Days with no participation submissions for the class are omitted. While categories have no scores, the provisional weekly grade uses the relative weights of the categories with grades.'
      : 'Participation requires a submitted answer or work in a participation activity. A dash means no grade was recorded.';
    if(!panel.open||!signedIn())return;
    if(!classList.value||!date.value){status.textContent='Choose a class and date.';return;}
    const scope=scopeFor(classList.value);
    const tct=scope==='a:5';
    period.disabled=tct;
    names.hidden=tct;
    if(tct){
      info.textContent='Choose a date to open its two-week TCT reporting period.';
      for(const review of reviews)review.hidden=true;
      if(!showAlgebraReview){status.textContent='TCT is extra credit. Open the owner dashboard for TCT reports.';return;}
      const request=new AbortController();pending=request;
      status.textContent='Loading TCT report…';
      try{
        const data=await requestGrades({scope,action:'tct_report',day:date.value},
          AbortSignal.any([request.signal,AbortSignal.timeout(30000)]));
        if(request.signal.aborted)return;
        status.textContent='';
        result.append(tctReportView(data,async match=>{
          await requestGrades({scope,action:'tct_match',...match},AbortSignal.timeout(12000));
          if(scopeFor(classList.value)===scope)await load();
        }));
      }catch(error){if(!request.signal.aborted)status.textContent=error.message;}
      return;
    }
    const dates=datesFor(date.value,period.value);
    for(const day of dates)namesList.append(node('li',assignmentName(day,'bellwork')+' · '+assignmentName(day,'homework')));
    const request=new AbortController();pending=request;
    status.textContent='Loading grades…';
    try{
      const selectedStudent=student.value, all=classList.value==='all';
      const signal=AbortSignal.any([request.signal,AbortSignal.timeout(30000)]);
      const views=await Promise.all(window.ClassTargets.targets(classList).map(async option=>{
        const scope=scopeFor(option.value);
        try{
          if(scope==='a:5'){
            const data=showAlgebraReview?await requestGrades({scope,action:'tct_report',day:date.value},signal):null;
            return {label:option.text,scope,tct:true,data};
          }
          return {label:option.text,scope,data:await requestGrades({scope,from:dates[0],to:dates.at(-1)},signal)};
        }catch(error){return {label:option.text,scope,error:error.message};}
      }));
      if(request.signal.aborted)return;
      roster=[];
      const messages=[];
      for(const {label,scope,tct,data,error} of views){
        if(all)result.append(node('h3',label));
        if(error){result.append(node('p',error));continue;}
        if(tct){
          if(data)result.append(tctReportView(data,async match=>{
            await requestGrades({scope,action:'tct_match',...match},AbortSignal.timeout(12000));
            if(classList.value==='all')await load();
          }));
          else result.append(node('p','Open the owner dashboard for TCT reports.'));
          continue;
        }
        const {students,ambiguous,participationDays}=summarize(data.roster,data.records);
        roster.push(...students.filter(person=>person.id).map(person=>({...person,scope,selection:scope+'|'+person.id,
          label:all?person.name+' · '+label:person.name})));
        result.append(students.length?gradeTable(students,dates,participationDays):node('p','No students or grades for this date range.'));
        if(ambiguous)messages.push(label+' · '+ambiguous+' records need a student match.');
        if(data.testsIncomplete)messages.push(label+' · Some test scores are temporarily unavailable.');
        if(data.tctPending)messages.push(label+' · TCT extra credit is waiting for scores.');
        if(data.tctCredits?.length){
          const creditList=node('details');creditList.append(node('summary','TCT extra credit applied'));
          const list=node('ul');
          for(const credit of data.tctCredits)list.append(node('li',credit.student+' · '+credit.day+' · '+credit.activity+
            ' · '+(credit.before*100).toFixed(1)+'% → '+(credit.after*100).toFixed(1)+'%'));
          creditList.append(list);result.append(creditList);
        }
      }
      student.replaceChildren(...roster.map(person=>new Option(person.label,person.selection)));
      if(roster.some(person=>person.selection===selectedStudent))student.value=selectedStudent;
      editor.hidden=!roster.length||!dates.includes(date.value);
      updateEditor();
      status.textContent=[dates.length===1?'Daily grades for '+dates[0]+'.':'Weekly grades for '+dates[0]+' through '+dates.at(-1)+'.',...messages].join(' ');
    }catch(error){if(!request.signal.aborted)status.textContent=error.message;}
  }
  fillClasses();
  new MutationObserver(()=>{fillClasses();if(panel.open)void load();}).observe(classes,{childList:true,subtree:true});
  if(container)classes.addEventListener('roster-class-changed',()=>{
    if(![...classList.options].some(option=>option.value===classes.value))return;
    classList.value=classes.value;
    if(panel.open)void load();
  });
  if(container&&location.hash==='#teacher-grades')panel.open=true;
  for(const control of [classList,period,date])control.addEventListener('change',()=>void load());
  refresh.addEventListener('click',()=>void load());
  panel.addEventListener('toggle',()=>{if(panel.open){fillClasses();void load();}else{pending?.abort();for(const review of reviews)review.open=false;}});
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
