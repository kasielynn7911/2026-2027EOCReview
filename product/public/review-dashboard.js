'use strict';

(() => {
  const endpoint='/api/review';

  const create=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
  const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const percent=(right,total)=>total?Math.round(100*right/total):null;

  function skills(events){
    const map=new Map();
    for(const event of events){
      if(!event.standard||event.correct===null)continue;
      if(!map.has(event.standard))map.set(event.standard,new Map());
      const questions=map.get(event.standard);
      const fingerprint=event.prompt.toLowerCase().replace(/\s+/g,' ').trim();
      if(!questions.has(fingerprint))questions.set(fingerprint,event);
    }
    return [...map].map(([code,items])=>{
      const scores=[...items.values()];
      const correct=scores.filter(item=>item.correct).length;
      return {code,correct,total:scores.length,value:percent(correct,scores.length)};
    }).sort((a,b)=>a.code.localeCompare(b.code));
  }
  function totals(report){
    const graded=report.events.filter(e=>e.correct!==null);
    return {correct:graded.filter(e=>e.correct).length,total:graded.length};
  }
  function table(headers){
    const scroll=create('div');
    scroll.className='review-scroller';
    const table=create('table'), head=create('thead'), row=create('tr'), body=create('tbody');
    for(const label of headers){const th=create('th',label);th.scope='col';row.append(th);}
    head.append(row);table.append(head,body);scroll.append(table);
    return {scroll,body};
  }
  function cell(row,text){const item=create('td',text);row.append(item);return item;}
  function bar(target,right,total){
    const value=percent(right,total);
    target.append(create('span',right+'/'+total+(value===null?'':' · '+value+'%')));
    if(value===null)return;
    const meter=create('meter');
    meter.min=0;meter.max=100;meter.low=65;meter.high=80;meter.optimum=100;meter.value=value;
    meter.setAttribute('aria-label',value+' percent correct');
    target.append(meter);
  }
  function name(report){return (report.first_name||'Student')+' · '+report.id.slice(-4).toUpperCase();}
  function showEvidence(region,report){
    region.replaceChildren();
    if(!report)return;
    const metrics=skills(report.events);
    const strength=metrics.filter(row=>row.total>=2&&row.value>=80);
    const revisit=metrics.filter(row=>row.total>=2&&row.value<70);
    const lead=report.status==='Active'?'Results so far':'Session summary';
    const heading=create('h3',lead+' · '+name(report));
    const activity=[...new Set(report.events.map(event=>event.activity))];
    const summary=(list,empty)=>list.length?list.map(row=>row.code+' ('+row.correct+'/'+row.total+')').join(', '):empty;
    region.append(heading,create('p','Status: '+report.status),
      create('p','Activities: '+(activity.join(', ')||'No answers yet.')),
      create('p','Strengths: '+summary(strength,'Gather more evidence.')),
      create('p','Needs practice: '+summary(revisit,'No pattern below 70% on two or more distinct questions.')));
    if(metrics.length){
      const matrix=table(['Standard','First tries on distinct questions','Evidence']);
      for(const item of metrics){
        const row=create('tr');cell(row,item.code);bar(cell(row),item.correct,item.total);
        cell(row,item.total<2?'One question so far':item.value>=80?'Strength':item.value<70?'Needs practice':'Developing');
        matrix.body.append(row);
      }
      region.append(matrix.scroll);
    }
    const recent=table(['Activity','Standard','Question and response','Outcome']);
    for(const event of [...report.events].reverse()){
      const row=create('tr');cell(row,event.activity);
      cell(row,(event.standard||'Unmapped')+(event.dok?' · DOK '+event.dok:''));
      const detail=cell(row);
      detail.append(create('strong',event.prompt),create('p','Student answer: '+(event.response||'—')));
      if(event.correct===false&&event.expected)detail.append(create('p','Expected / feedback: '+event.expected));
      cell(row,event.correct===null?'Teacher review':event.correct?'Correct':'Missed');
      recent.body.append(row);
    }
    if(report.events.length)region.append(create('h3','Answer history'),recent.scroll);
  }

  window.initReviewDashboard=({headers,signedIn})=>{
    const panel=create('details');
    panel.className='panel review-dashboard';
    panel.append(create('summary','Live results and session summaries'));
    const toolbar=create('div');
    toolbar.className='review-toolbar';
    const choose=create('label','Class ');
    const block=create('select');
    const classes=[...document.querySelectorAll('.class-card[data-class]')];
    if(!classes.length)return;
    block.append(...classes.map(item=>new Option(item.querySelector('h3').textContent,item.dataset.class)));
    choose.append(block);
    const current=create('label','Show ');
    const filter=create('select');
    filter.append(new Option('All recent sessions','all'),new Option('Active sessions','active'),new Option('Completed sessions','complete'));
    current.append(filter);
    const status=create('span');
    status.className='review-status';
    status.setAttribute('role','status');
    toolbar.append(choose,current,status);
    const overview=table(['Student','Session','Scored answers','Latest activity','Latest answer']);
    const evidence=create('div');
    evidence.className='review-evidence';
    panel.append(toolbar,overview.scroll,evidence);
    document.querySelector('main').prepend(panel);
    let rows=[], selected='', signature='', revision=0;
    let busy=false;
    function draw(){
      const visible=rows.filter(row=>filter.value==='all'||(filter.value==='active')===(row.status==='Active'));
      const controls=new Map([...overview.body.querySelectorAll('button')].map(button=>[button.dataset.session,button]));
      const items=[];
      for(const report of visible){
        const event=report.events.at(-1);
        const row=create('tr');
        let button=controls.get(report.id);
        if(!button){
          button=create('button',name(report));button.type='button';button.dataset.session=report.id;button.className='review-select secondary';
          button.addEventListener('click',()=>{
            selected=report.id;
            for(const current of overview.body.querySelectorAll('button'))current.setAttribute('aria-pressed',String(current.dataset.session===selected));
            showEvidence(evidence,rows.find(item=>item.id===selected));
          });
        }
        button.setAttribute('aria-pressed',String(report.id===selected));
        cell(row).append(button);
        cell(row,report.status+' · '+clock.format(new Date(report.last_seen_at)));
        const score=totals(report);bar(cell(row),score.correct,score.total);
        cell(row,event?event.activity+(event.standard?' · '+event.standard:''):'Checked in');
        cell(row,event?.correct===null?'Teacher review':event?.correct===undefined?'—':event.correct?'Correct':'Missed');
        items.push(row);
      }
      if(!items.length){const empty=create('tr');const text=cell(empty,'No matching review sessions.');text.colSpan=5;items.push(empty);}
      overview.body.replaceChildren(...items);
      showEvidence(evidence,visible.find(report=>report.id===selected));
    }
    async function refresh(){
      if(!signedIn()||busy||!panel.open||document.hidden)return;
      busy=true;
      const confirmed=revision;
      try{
        const response=await fetch(endpoint,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(7500),headers:headers(),
          body:new URLSearchParams({action:'teacher_sessions',classId:block.value})});
        if(!response.ok)throw Error();
        const data=await response.json();
        if(confirmed!==revision)return;
        const changed=JSON.stringify(data.sessions);
        if(changed!==signature){rows=data.sessions;signature=changed;draw();}
        status.textContent='Updated '+clock.format(new Date());
      }catch{if(confirmed===revision)status.textContent='Results are reconnecting…';}
      finally{busy=false;if(confirmed!==revision)refresh();}
    }
    panel.addEventListener('toggle',refresh);
    filter.addEventListener('change',draw);
    block.addEventListener('change',()=>{
      revision++;rows=[];signature='';selected='';draw();refresh();
    });
    setInterval(refresh,3500);
    draw();
  };
  window.initReviewDashboard({headers:()=>({'Content-Type':'application/x-www-form-urlencoded'}),signedIn:()=>true});
})();
