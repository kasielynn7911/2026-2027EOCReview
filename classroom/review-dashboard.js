'use strict';

(() => {
  const endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/';
  const labels={1:'Block 1',3:'Block 3',4:'Block 4',5:'TCT'};
  const create=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
  const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const liveClock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit',second:'2-digit'});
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
  function standardSummary(metrics){
    if(!metrics.length)return {highest:'No scored standards yet',lowest:'—'};
    const ranked=[...metrics].sort((a,b)=>b.correct/b.total-a.correct/a.total);
    const format=items=>items.map(item=>item.code+' · '+item.value+'% ('+item.correct+'/'+item.total+')').join(', ');
    const tied=(a,b)=>a.correct*b.total===b.correct*a.total;
    const top=ranked[0], bottom=ranked.at(-1);
    const highest=format(ranked.filter(item=>tied(item,top)));
    if(ranked.length===1)return {highest,lowest:'Only one standard scored'};
    const lowest=tied(top,bottom)?'All scored standards are tied':format(ranked.filter(item=>tied(item,bottom)));
    return {highest,lowest};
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
  function name(report){return report.first_name||'Student';}
  function worksheetName(day){return ({6:'Anchor chart packet',7:'Deliberate practice'})[day]||'Day '+day+' review';}
  function showWorksheet(region,worksheet,block,responseText){
    region.replaceChildren();
    if(!worksheet)return;
    const {review_day:day,answers,grades}=worksheet;
    const questions=window.reviewWorksheetQuestions(day,block);
    const results=table(['Question','Standard','Answer so far','Outcome']);
    const sections=day===7?window.DeliberatePacket.sections:day===6?window.EOCPacket.sections:null;
    for(const [i,entry] of answers.entries()){
      const work=entry?.work;
      const answer=responseText(entry,i,day);
      if(!answer&&!work)continue;
      const question=questions?.[i];
      const section=sections&&Object.keys(sections).map(Number).filter(start=>start<=i).at(-1);
      const row=create('tr');
      cell(row,(i+1)+'. '+(question?.prompt||question?.[1]||'Question'));
      cell(row,question?.standard||sections?.[section]?.[1]||question?.[0]||'—');
      const response=cell(row,answer||work);
      if(work&&answer&&work!==answer)response.append(create('p',work));
      cell(row,grades[i]===true?'Correct':grades[i]===false?'Missed':'Pending review');
      results.body.append(row);
    }
    region.append(create('h3',(worksheet.first_name||'Student')+' · '+worksheetName(day)));
    region.append(results.body.childElementCount?results.scroll:create('p','Waiting for an answer.'));
  }
  const guideBank = new URL('obby/algebra-bank.mjs',document.currentScript.src);
  async function printSkylineGuide(metrics){
    const {stageByCode,practiceQuestion}=await import(guideBank.href);
    const focused=metrics.filter(row=>row.total>row.correct).sort((a,b)=>
      (b.total-b.correct)-(a.total-a.correct)||a.value-b.value).slice(0,4);
    const ready=focused.filter(row=>stageByCode[row.code]);
    if(!ready.length)throw Error('There are no missed Skyline Obby standards with practice available in this session.');
    const frame=create('iframe');
    frame.title='Printable Skyline Obby study guide';
    Object.assign(frame.style,{position:'fixed',width:'1px',height:'1px',right:'0',bottom:'0',border:'0'});
    document.body.append(frame);
    const view=frame.contentDocument;
    view.title='Skyline Obby Study Guide';
    view.body.style.cssText='font: 15px/1.5 system-ui; color: #172033; margin: 36px';
    function put(tag,text,root=view.body){
      const node=view.createElement(tag);node.textContent=text;root.append(node);return node;
    }
    put('h1','Skyline Obby Study Guide');
    put('p','Name ____________________________ Date __________________');
    const answers=[];
    for(const row of ready){
      const unit=stageByCode[row.code];
      const section=put('section','');
      section.style.breakInside='avoid';
      put('h2',row.code+' · '+unit.title,section);
      for(let i=0;i<3;i++){
        const item=practiceQuestion(unit,1,47+i+ready.indexOf(row)*5);
        const correct=item.options[0];
        const offset=(answers.length+1)%4;
        const choices=[...item.options.slice(offset),...item.options.slice(0,offset)];
        const number=answers.length+1;
        put('p',number+'. '+item.prompt,section);
        put('p',choices.map((x,index)=>'ABCD'[index]+'. '+x).join('    '),section);
        answers.push(number+'. '+'ABCD'[choices.indexOf(correct)]+'. '+correct+' · '+item.explanation);
      }
    }
    const key=put('h2','Teacher answer key');key.style.breakBefore='page';
    for(const answer of answers)put('p',answer);
    frame.contentWindow.addEventListener('afterprint',()=>frame.remove(),{once:true});
    frame.contentWindow.focus();frame.contentWindow.print();
  }

  function showEvidence(region,report){
    region.replaceChildren();
    if(!report)return;
    const metrics=skills(report.events);
    const strength=metrics.filter(row=>row.total>=2&&row.value>=80);
    const revisit=metrics.filter(row=>row.total>=2&&row.value<70);
    const ranked=standardSummary(metrics);
    const score=totals(report);
    const lead=report.status==='Active'?'Results so far':'Session summary';
    const heading=create('h3',lead+' · '+name(report)+' · '+(labels[report.block]||'Class'));
    const activity=[...new Set(report.events.map(event=>event.activity))];
    const summary=(list,empty)=>list.length?list.map(row=>row.code+' ('+row.correct+'/'+row.total+')').join(', '):empty;
    region.append(heading,create('p','Status: '+report.status),
      create('p','Overall score: '+(score.total?score.correct+'/'+score.total+' · '+percent(score.correct,score.total)+'%':'No scored answers yet.')),
      ...(report.status==='Active'?[]:[
        create('p','Highest standard score: '+ranked.highest),
        create('p','Lowest standard score: '+ranked.lowest)
      ]),
      create('p','Activities: '+(activity.join(', ')||'No answers yet.')),
      create('p','Strengths: '+summary(strength,'Gather more evidence.')),
      create('p','Needs practice: '+summary(revisit,'No pattern below 70% on two or more distinct questions.')));
    const skyline=skills(report.events.filter(event=>event.activity==='Skyline Obby'));
    if(skyline.length){
      const standings=standardSummary(skyline);
      const missed=[...skyline].filter(row=>row.correct<row.total).sort((a,b)=>(b.total-b.correct)-(a.total-a.correct));
      const worst=missed[0]&&missed.filter(row=>row.total-row.correct===missed[0].total-missed[0].correct);
      region.append(create('h3','Skyline Obby summary'),
        create('p','Best standards · '+standings.highest),
        create('p','Most missed · '+(worst?worst.map(row=>row.code+' ('+(row.total-row.correct)+' missed)').join(', '):'No missed questions')));
      if(missed.length){
        const createGuide=create('button','Make study guide'),notice=create('p','');
        notice.setAttribute('role','status');
        createGuide.type='button';
        createGuide.addEventListener('click',async()=>{
          createGuide.disabled=true;
          try{await printSkylineGuide(skyline);}
          catch(error){notice.textContent=error.message;}
          finally{createGuide.disabled=false;}
        });
        region.append(createGuide,notice);
      }
    }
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

  window.initReviewDashboard=({headers,signedIn,responseText,activityShelf})=>{
    const panel=create('details');
    panel.className='panel review-dashboard';
    panel.open=true;
    panel.append(create('summary','Live results and session summaries'));
    const toolbar=create('div');
    toolbar.className='review-toolbar';
    const choose=create('label','Class ');
    const block=activityShelf?.block || create('select');
    if(!activityShelf){
      block.setAttribute('aria-label','Class');
      block.append(new Option('All classes','all'),...Object.entries(labels).map(([id,label])=>new Option(label,id)));
      choose.append(block);
    }
    const current=create('label','Show ');
    const filter=create('select');
    filter.setAttribute('aria-label','Show sessions');
    filter.append(new Option('Live and completed','all'),new Option('Active sessions','active'),new Option('Completed sessions','complete'));
    current.append(filter);
    const status=create('span');
    status.className='review-status';
    status.setAttribute('role','status');
    if(!activityShelf)toolbar.append(choose);
    toolbar.append(current,status);
    const overview=table(['Student','Class','Session','Overall score','Highest standard score','Lowest standard score','Latest activity','Latest answer']);
    const evidence=create('div');
    evidence.className='review-evidence';
    const worksheets=table(['Student','Class','Worksheet','Progress','Score so far','Last answer update']);
    const worksheetEvidence=create('div');
    worksheetEvidence.className='review-evidence';
    const worksheetStatus=create('p');
    worksheetStatus.className='review-status';
    worksheetStatus.setAttribute('role','status');
    const testRoster=table(['Student','Class','Test','On question','Responses','Status']);
    const testStatus=create('p');
    testStatus.className='review-status';
    const sessions=create('details');
    sessions.append(create('summary','Full session reports'),overview.scroll,evidence);
    panel.append(toolbar,create('h3','Tests in progress'),testStatus,testRoster.scroll,sessions,
      create('h3','Worksheets in progress'),worksheetStatus,worksheets.scroll,worksheetEvidence);
    if(activityShelf)activityShelf.controls.after(panel);
    else document.querySelector('#app').prepend(panel);
    let rows=[], selected='', signature='', revision=0;
    let drafts=[], selectedDraft='', draftSignature='', liveTests=[], testSignature='';
    let busy=false;
    const gamePanels=activityShelf?.progressPanels || new Map();
    const activityKeys=new Map(Object.entries(window.tomcatGameCards?.cards || {})
      .map(([key,card])=>[card.title.toLowerCase(),key]));
    for(const name of ['Timed Packet Race','Packet Race','TCT Formula Race'])activityKeys.set(name.toLowerCase(),'races');
    const gameSelections=new Map();
    const gameSignatures=new Map();
    let gameRows=new Map();
    for(const [key,panel] of gamePanels){
      panel.details.addEventListener('toggle',()=>{
        if(panel.details.open)drawGame(key);
        else{
          panel.content.replaceChildren();
          gameSignatures.delete(key);
        }
      });
    }
    function drawGame(key){
      const panel=gamePanels.get(key);
      const reports=gameRows.get(key)||[];
      panel.summary.textContent='Student progress'+(reports.length?' · '+reports.length:'');
      if(!panel.details.open)return;
      const selected=gameSelections.get(key);
      const previous=gameSignatures.get(key);
      const next=JSON.stringify([reports,selected]);
      if(previous===next)return;
      gameSignatures.set(key,next);
      const selection=reports.find(report=>report.id===selected);
      if(!reports.length){
        panel.content.replaceChildren(create('p','No game responses for this block yet.'));
        return;
      }
      const list=table(['Student','Session','Score','Latest standard']);
      for(const report of reports){
        const row=create('tr');
        const button=create('button',name(report));
        button.type='button';
        button.className='review-select secondary';
        button.dataset.gameSession=report.id;
        button.setAttribute('aria-pressed',String(selected===report.id));
        button.addEventListener('click',()=>{
          gameSelections.set(key,report.id);
          drawGame(key);
        });
        cell(row).append(button);
        cell(row,report.status);
        const score=totals(report);
        bar(cell(row),score.correct,score.total);
        cell(row,report.events.at(-1)?.standard||'—');
        list.body.append(row);
      }
      const detail=create('div');
      detail.className='review-evidence';
      const focusId=document.activeElement?.dataset.gameSession;
      panel.content.replaceChildren(list.scroll,detail);
      showEvidence(detail,selection);
      if(focusId)for(const button of list.body.querySelectorAll('button')){
        if(button.dataset.gameSession===focusId)button.focus({preventScroll:true});
      }
    }
    function drawGames(reports){
      gameRows=new Map();
      for(const report of reports){
        const eventsByGame=new Map();
        for(const event of report.events){
          const key=activityKeys.get(event.activity?.trim().toLowerCase());
          if(!key)continue;
          if(!eventsByGame.has(key))eventsByGame.set(key,[]);
          eventsByGame.get(key).push(event);
        }
        for(const [key,events] of eventsByGame){
          if(!gameRows.has(key))gameRows.set(key,[]);
          gameRows.get(key).push({
            id:report.id,first_name:report.first_name,block:report.block,status:report.status,events
          });
        }
      }
      for(const key of gamePanels.keys())drawGame(key);
    }

    function drawTests(){
      const rows=liveTests.map(attempt=>{
        const row=create('tr'), inspect=create('button',attempt.name||'Student');
        inspect.type='button';inspect.className='review-select secondary';
        inspect.addEventListener('click',()=>document.dispatchEvent(new CustomEvent('assessment-live-select',{
          detail:{block:attempt.block,room:attempt.room,attempt:attempt.id}
        })));
        cell(row).append(inspect);
        cell(row,labels[attempt.block]);
        cell(row,attempt.title);
        cell(row,String(attempt.position+1));
        cell(row,attempt.score.answered+'/'+attempt.score.total);
        cell(row,attempt.frozen?'Frozen':attempt.paused?'Paused':'Testing');
        return row;
      });
      if(!rows.length){
        const row=create('tr');cell(row,'No tests in progress for this selection.').colSpan=6;rows.push(row);
      }
      testRoster.body.replaceChildren(...rows);
    }
    function drawWorksheets(){
      const id=worksheet=>worksheet.block+':'+worksheet.student_code+':'+worksheet.review_day;
      const buttons=new Map([...worksheets.body.querySelectorAll('button')].map(button=>[button.dataset.worksheet,button]));
      const items=[];
      for(const worksheet of drafts){
        const key=id(worksheet);
        const row=create('tr');
        let button=buttons.get(key);
        if(!button){
          button=create('button',worksheet.first_name||'Student');
          button.type='button';
          button.className='review-select secondary';
          button.dataset.worksheet=key;
          button.addEventListener('click',()=>{selectedDraft=key;drawWorksheets();});
        }
        button.setAttribute('aria-pressed',String(selectedDraft===key));
        cell(row).append(button);
        cell(row,labels[worksheet.block]);
        cell(row,worksheetName(worksheet.review_day));
        cell(row,(worksheet.paused?'Paused · ':'')+worksheet.questions_answered+'/'+worksheet.total+' answered');
        const graded=worksheet.grades.filter(value=>typeof value==='boolean');
        const score=cell(row);
        if(graded.length)bar(score,graded.filter(Boolean).length,graded.length);
        else score.textContent='—';
        cell(row,worksheet.draft_updated_at?clock.format(new Date(worksheet.draft_updated_at)):'Waiting for answers');
        items.push(row);
      }
      if(!items.length){
        const empty=create('tr');
        cell(empty,'No worksheets in progress for this selection.').colSpan=6;
        items.push(empty);
      }
      worksheets.body.replaceChildren(...items);
      const inspected=drafts.find(worksheet=>id(worksheet)===selectedDraft);
      showWorksheet(worksheetEvidence,inspected,inspected?.block,responseText);
    }
    function draw(){
      const visible=rows.filter(row=>filter.value==='all'||(filter.value==='active')===(row.status==='Active'))
        .sort((first,second)=>Number(second.status==='Active')-Number(first.status==='Active'));
      drawGames(visible);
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
        cell(row,labels[report.block]);
        cell(row,report.status+' · '+clock.format(new Date(report.finished_at||report.last_seen_at)));
        const score=totals(report);bar(cell(row),score.correct,score.total);
        const ranked=report.status==='Active'?null:standardSummary(skills(report.events));
        cell(row,ranked?.highest||'Available when session closes');
        cell(row,ranked?.lowest||'—');
        cell(row,event?event.activity+(event.standard?' · '+event.standard:''):'Checked in');
        cell(row,event?.correct===null?'Teacher review':event?.correct===undefined?'—':event.correct?'Correct':'Missed');
        items.push(row);
      }
      if(!items.length){const empty=create('tr');const text=cell(empty,'No matching review sessions.');text.colSpan=8;items.push(empty);}
      overview.body.replaceChildren(...items);
      showEvidence(evidence,visible.find(report=>report.id===selected));
    }
    async function refresh(){
      if(!signedIn()||busy||!panel.open||document.hidden)return;
      busy=true;
      const confirmed=revision;
      const request=async (api,action)=>{
        const response=await fetch(endpoint+api,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(7500),headers:headers(),
          body:JSON.stringify({action,block:block.value==='all'?'all':Number(block.value)})});
        if(!response.ok)throw Error();
        return response.json();
      };
      try{
        await Promise.allSettled([
          request('tomcat-review-api','teacher_sessions').then(data=>{
            if(confirmed!==revision)return;
            const changed=JSON.stringify(data.sessions);
            if(changed!==signature){rows=data.sessions;signature=changed;draw();}
            status.textContent='Live · Updated '+liveClock.format(new Date());
          }).catch(()=>{if(confirmed===revision)status.textContent='Game results are reconnecting…';}),
          request('tomcat-eoc-api','live_worksheets').then(data=>{
            if(confirmed!==revision)return;
            const changed=JSON.stringify(data.worksheets);
            if(changed!==draftSignature){drafts=data.worksheets;draftSignature=changed;drawWorksheets();}
            worksheetStatus.textContent='Live · Scores update as answers are saved.';
          }).catch(()=>{if(confirmed===revision)worksheetStatus.textContent='Worksheet results are reconnecting…';}),
          request('tomcat-assessment-api','teacher_active').then(data=>{
            if(confirmed!==revision)return;
            const changed=JSON.stringify(data.tests);
            if(changed!==testSignature){liveTests=data.tests;testSignature=changed;drawTests();}
            testStatus.textContent=liveTests.length?'Select a student to see their live responses.':'';
          }).catch(()=>{if(confirmed===revision)testStatus.textContent='Test results are reconnecting…';})
        ]);
      }finally{busy=false;if(confirmed!==revision)refresh();}
    }
    panel.addEventListener('toggle',refresh);
    document.addEventListener('visibilitychange',refresh);
    filter.addEventListener('change',draw);
    block.addEventListener('change',()=>{
      gameSelections.clear();
      revision++;rows=[];signature='';selected='';drafts=[];draftSignature='';selectedDraft='';
      liveTests=[];testSignature='';testStatus.textContent='Loading tests…';
      status.textContent='Loading class…';worksheetStatus.textContent='Loading class…';
      draw();drawWorksheets();drawTests();refresh();
    });
    setInterval(refresh,2000);
    draw();
    drawWorksheets();
    drawTests();
  };
})();
