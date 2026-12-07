'use strict';
(() => {
  const {el,button,field,call}=window.ClassLockIn;
  const groups=window.ClassTargets;
  const thumbnail=new URL('thumbnails/quick-challenge.webp',document.currentScript.src).href;
  const blocks=['1','3','4','5'];
  const letter=index=>'ABCDEFGH'[index];
  const keyOf=data=>data.correctChoices??(data.correctChoice==null?[]:[data.correctChoice]);
  const choicesOf=(choices,choice)=>choices??(choice==null?[]:[choice]);
  const points=(options,active)=>{
    options.forEach((choice,index)=>choice.classList.toggle('quick-right',active.includes(index)));
  };
  function chart(distribution,correct){
    const figure=el('figure');
    figure.className='quick-chart';
    figure.append(el('figcaption','Answers by choice'));
    const bars=el('ul');
    bars.style.gridTemplateColumns='repeat('+distribution.length+',minmax(0,1fr))';
    const peak=Math.max(1,...distribution);
    for(const [index,count] of distribution.entries()){
      const item=el('li');item.className='quick-bar';
      item.classList.toggle('quick-right',correct.includes(index));
      const track=el('div');track.className='quick-bar-track';track.setAttribute('aria-hidden','true');
      const fill=el('span');fill.style.height=(100*count/peak)+'%';track.append(fill);
      const countLabel=el('strong',String(count));
      const option=el('span',letter(index));option.className='quick-bar-choice';
      if(correct.includes(index))option.setAttribute('aria-label',letter(index)+' · Correct answer');
      item.append(countLabel,track,option);bars.append(item);
    }
    figure.append(bars);return figure;
  }
  function mount({host,classes,eligible,headers,studentScope,scopeFor=value=>'a:'+value,biologyDrafts=false}){
    const teacher=Boolean(classes);
    const panel=el('details');panel.className='panel quick-challenge';
    panel.id=teacher?'teacher-quick-challenge':'student-quick-challenge';
    const summary=el('summary');
    const art=Object.assign(el('img'),{className:'quick-thumbnail',src:thumbnail,alt:'',width:96,height:54});
    summary.append(art,el('strong','Quick Challenge'));
    const body=el('div');body.className='dashboard-tool-content quick-body';
    const section=el('select'),notice=el('p');notice.setAttribute('role','status');
    const stage=el('section'),bar=el('div'),stateLabel=el('p'),clock=el('time');
    stage.className='quick-stage';bar.className='quick-top';clock.className='quick-clock';
    clock.setAttribute('role','timer');clock.setAttribute('aria-label','Seconds remaining');
    bar.append(stateLabel,clock);
    const prompt=el('h3'),optionList=el('div');optionList.className='quick-options';
    const actions=el('div');actions.className='quick-actions';
    const results=el('div');
    const explain=el('form'),explanation=el('textarea'),explainClock=el('time');
    const submitExplanation=Object.assign(el('button','Submit explanation'),{type:'submit'});
    explanation.required=true;explanation.maxLength=2000;explanation.rows=4;
    explainClock.setAttribute('role','timer');
    explainClock.setAttribute('aria-label','Seconds left to explain');
    explain.append(field('Explain how you got your answer',explanation),explainClock,submitExplanation);
    explain.onsubmit=event=>{
      event.preventDefault();
      const reasoning=explanation.value.trim();
      if(reasoning&&performance.now()<explainTarget)void change('explain',{reasoning});
    };
    stage.append(bar,prompt,optionList,actions,explain);body.append(notice,stage,results);panel.append(summary,body);
    if(teacher)host.append(panel);else host.before(panel);

    let state={phase:'idle'},working=false,polling=false,request=0,target=0,explainTarget=0,previous='',previousSecond=null;
    const scope=()=>teacher?scopeFor(section.value):studentScope;
    const api=(action,data={},target=scope())=>call(target,'quick_'+action,{teacher,...data},headers());
    function closeSection(){
      panel.open=false;summary.focus();summary.scrollIntoView({block:'nearest'});
    }
    if(teacher){
      const controls=el('div');
      controls.className='quick-section-controls';
      controls.append(
        el('p','After locking in an answer, students have 60 seconds to explain their reasoning. Read their responses in Private student results or Past questions.'),
        button('Close section',closeSection)
      );
      body.prepend(controls);
    }
    const groupBox=el('section'),groupRows=el('ul'),groupActions=el('div');
    groupBox.hidden=true;groupActions.className='quick-actions';
    groupBox.append(groupRows,groupActions);
    if(teacher)body.append(groupBox);
    let groupState=new Map(),lastGroupRead=0;
    const groupAvailable={
      start:state=>state?.phase==='waiting'&&state.joined,
      close:state=>['waiting','arming','live'].includes(state?.phase),
      next:state=>state?.canAdvance,
      end_set:state=>state?.canAdvance,
      reset:state=>['waiting','arming','live','reasoning'].includes(state?.phase)||state?.canAdvance
    };
    const past=el('details');past.className='quick-history';
    const pastMenu=el('select'),pastNotice=el('p'),pastView=el('div');
    pastNotice.setAttribute('role','status');
    const older=button('Load older questions',()=>void loadHistory(true));
    older.hidden=true;
    past.append(el('summary','Past questions'),field('Completed question',pastMenu),older,pastNotice,pastView);
    if(teacher)body.append(past);
    body.append(button('Close section',closeSection));
    let pastVersion=0,historyOffset=0;
    async function loadHistory(append=false){
      if(!teacher||!past.open||!eligible()||!section.value)return;
      if(section.value==='all'){pastNotice.textContent='Choose one class to review its past questions.';pastMenu.replaceChildren();pastView.replaceChildren();older.hidden=true;return;}
      const sequence=++pastVersion;
      if(!append){
        historyOffset=0;pastView.replaceChildren();pastMenu.replaceChildren(new Option('Choose a question',''));
      }
      older.disabled=true;pastNotice.textContent='Loading completed questions…';
      try{
        const data=await api('history',{offset:historyOffset});
        if(sequence!==pastVersion)return;
        const format=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:'America/Chicago'});
        for(const round of data.rounds){
          const caption=round.question.replace(/\s+/g,' ').trim();
          const label=format.format(new Date(round.createdAt))+' · Q'+round.questionNumber+' · '+caption.slice(0,90);
          pastMenu.append(new Option(label,round.id));
        }
        historyOffset+=data.rounds.length;
        older.hidden=!data.hasMore;
        pastNotice.textContent=historyOffset?'':'No completed questions for this block yet.';
      }catch(error){if(sequence===pastVersion)pastNotice.textContent=error.message;}
      finally{older.disabled=false;}
    }
    past.addEventListener('toggle',()=>{if(past.open)void loadHistory();});
    pastMenu.addEventListener('change',async()=>{
      const id=pastMenu.value;
      pastView.replaceChildren();pastNotice.textContent='';
      if(!id)return;
      const version=pastVersion;
      try{
        const data=await api('review',{id});
        if(version!==pastVersion||id!==pastMenu.value)return;
        const options=el('ol');options.className='quick-history-choices';
        for(const [i,choice] of data.choices.entries()){
          const row=el('li',letter(i)+'. '+choice+(keyOf(data).includes(i)?' · Correct answer':''));
          if(keyOf(data).includes(i))row.className='quick-right';
          options.append(row);
        }
        pastView.append(el('h3',data.question),options);
        renderResults(pastView,data);
      }catch(error){if(version===pastVersion&&id===pastMenu.value)pastNotice.textContent=error.message;}
    });
    const form=el('form');form.className='quick-form';
    const questionList=el('div');questionList.className='quick-question-list';
    const editors=[];
    const seconds=Object.assign(el('input'),{type:'number',min:10,max:59,value:25,required:true});
    const add=button('Add another question',()=>addQuestion(true));
    let posting=false;
    const post=button('Post questions to this block',()=>{
      if(!form.reportValidity())return;
      posting=true;
      try{form.requestSubmit();}finally{posting=false;}
    });
    function updateEditors(){
      const multiple=editors.length>1;
      for(const [index,editor] of editors.entries()){
        editor.legend.textContent='Question '+(index+1);
        editor.remove.hidden=!multiple;
        editor.remove.setAttribute('aria-label','Remove question '+(index+1));
      }
      add.disabled=editors.length>=20;
    }
    function mathSymbols(prompt,answers){
      const palette=el('details');palette.className='quick-math';
      const fields=[prompt,...answers];
      const target=el('select'),symbols=el('select'),status=el('span');
      status.setAttribute('role','status');
      target.append(new Option('Question text','0'),...answers.map((_,i)=>new Option('Choice '+letter(i),String(i+1))));
      fields.forEach((input,i)=>input.addEventListener('focus',()=>{target.value=String(i);}));
      symbols.append(new Option('Choose a symbol or template',''));
      const groups=[
        ['Arithmetic','+ − ± ∓ × ⋅ · ÷ ∕ ⁄ % ‰ ∞ √ ∛ ∜ !'],
        ['Comparisons and logic','= ≠ ≈ ≃ ≅ ≡ < > ≤ ≥ ≪ ≫ ∝ ≔ ∧ ∨ ¬ ⇒ ⇔ ∴ ∵'],
        ['Powers and fractions','⁰ ¹ ² ³ ⁴ ⁵ ⁶ ⁷ ⁸ ⁹ ⁺ ⁻ ⁿ ₀ ₁ ₂ ₃ ₄ ₅ ₆ ₇ ₈ ₉ ₊ ₋ ½ ⅓ ⅔ ¼ ¾ ⅕ ⅖ ⅗ ⅘ ⅙ ⅚ ⅛ ⅜ ⅝ ⅞'],
        ['Sets, geometry and statistics','∈ ∉ ∋ ⊂ ⊆ ⊄ ⊃ ⊇ ∪ ∩ ∅ ℕ ℤ ℚ ℝ ℂ ∀ ∃ ° ∠ ∡ ⟂ ∥ △ ⌊ ⌋ ⌈ ⌉ → ↔ … ∑ ∏ ∫ ∂ ∆'],
        ['Greek letters','α β γ δ ε ζ η θ ι κ λ μ ν ξ ο π ρ σ τ υ φ χ ψ ω Γ Δ Θ Λ Ξ Π Σ Φ Ψ Ω']
      ];
      function addGroup(label,items){
        const group=el('optgroup');group.label=label;
        group.append(...items.map(([label,value])=>new Option(label,value)));symbols.append(group);
      }
      for(const [label,items] of groups)addGroup(label,items.split(' ').map(symbol=>[symbol,symbol]));
      addGroup('Expression templates',[
        ['Fraction (a)/(b)','(a)/(b)'],['Power (base)^(exponent)','(base)^(exponent)'],
        ['Square root √(x)','√(x)'],['Cube root ∛(x)','∛(x)'],['Absolute value |x|','|x|'],
        ['Interval [a, b)','[a, b)'],['Function f(x)','f(x)'],['Logarithm log(base, x)','log(base, x)']
      ]);
      const insert=button('Insert',()=>{
        const value=symbols.value;
        if(!value)return;
        const input=fields[Number(target.value)],start=input.selectionStart,end=input.selectionEnd;
        if(input.value.length-(end-start)+value.length>input.maxLength){
          status.textContent='This field is at its character limit.';return;
        }
        input.setRangeText(value,start,end,'end');
        status.textContent='';input.focus();
      });
      const controls=el('div');controls.className='quick-actions';
      controls.append(field('Insert into',target),field('Symbol or template',symbols),insert);
      palette.append(el('summary','Math symbols and templates'),controls,
        el('p','Choose a field and insert at the cursor. You can also paste Unicode math symbols directly.'),status);
      return palette;
    }
    function addQuestion(focus=false){
      if(editors.length>=20)return;
      const group=el('fieldset'),legend=el('legend');
      const prompt=Object.assign(el('textarea'),{required:true,maxLength:1600,rows:3});
      const rows=[],choices=el('div'),palette=el('div');
      choices.className='quick-editor-choices';palette.className='quick-editor-choices';
      const addChoice=button('Add answer choice',()=>appendChoice(true));
      function redraw(){
        for(const [i,row] of rows.entries()){
          row.name.textContent='Choice '+letter(i);
          row.correctLabel.textContent='Choice '+letter(i)+' is correct';
          row.remove.disabled=rows.length<=2;
          row.remove.setAttribute('aria-label','Delete choice '+letter(i));
        }
        addChoice.disabled=rows.length>=8;
        palette.replaceChildren(mathSymbols(prompt,rows.map(row=>row.answer)));
      }
      function appendChoice(focus=false){
        if(rows.length>=8)return;
        const answer=Object.assign(el('input'),{required:true,maxLength:400});
        const correct=Object.assign(el('input'),{type:'checkbox'});
        const name=el('span'),correctLabel=el('span'),wrapper=el('div');
        const answerField=el('label'),checkField=el('label');
        answerField.append(name,answer);checkField.append(correct,correctLabel);
        checkField.className='quick-key-choice';
        const remove=button('Delete choice',()=>{
          if(rows.length<=2)return;
          const index=rows.findIndex(row=>row.wrapper===wrapper);
          rows.splice(index,1);wrapper.remove();redraw();
          rows[Math.min(index,rows.length-1)].answer.focus();
        });
        rows.push({answer,correct,name,correctLabel,wrapper,remove});
        wrapper.append(answerField,checkField,remove);choices.append(wrapper);
        if(focus){redraw();answer.focus();}
      }
      for(let i=0;i<4;i++)appendChoice();
      redraw();
      const remove=button('Remove question',()=>{
        if(editors.length<2)return;
        const index=editors.findIndex(editor=>editor.group===group);
        editors.splice(index,1);group.remove();updateEditors();
        (editors[index]?.prompt||editors.at(-1)?.prompt)?.focus();
      });
      group.append(legend,field('Question text',prompt),choices,addChoice,palette,remove);
      editors.push({group,legend,prompt,rows,remove,appendChoice,redraw});
      questionList.append(group);updateEditors();
      if(focus)prompt.focus();
    }
    const formActions=el('div');formActions.className='quick-actions';
    formActions.append(add,post);
    form.append(questionList,field('Seconds per question',seconds),formActions);
    function restoreQuestionSet(draft){
      questionList.replaceChildren();editors.length=0;
      for(const question of draft.questions){
        addQuestion();
        const editor=editors.at(-1);
        while(editor.rows.length<question.choices.length)editor.appendChoice();
        while(editor.rows.length>question.choices.length)editor.rows.pop().wrapper.remove();
        editor.prompt.value=question.question;
        const key=question.answers??[question.answer];
        editor.rows.forEach((row,index)=>{
          row.answer.value=question.choices[index];
          row.correct.checked=key.includes(index);
        });
        editor.redraw();
      }
      seconds.value=String(draft.seconds);
    }
    if(teacher&&biologyDrafts){
      const drafts=el('fieldset'),menu=el('select'),name=el('input'),draftStatus=el('p');
      name.maxLength=100;draftStatus.setAttribute('role','status');
      const loadDraft=button('Load selected draft',()=>void draftTask(async()=>{
        if(!menu.value||section.value==='all')return;
        const {draft}=await api('draft_load',{title:menu.value});
        if(editors.some(editor=>editor.prompt.value||editor.rows.some(row=>row.answer.value))&&
          !window.confirm('Replace the questions currently in the editor?'))return;
        restoreQuestionSet(draft);name.value=draft.title;
        draftStatus.textContent='Draft loaded into the editor.';
      }));
      const saveDraft=button('Save as draft',()=>void draftTask(async()=>{
        const title=name.value.trim();
        if(!title)throw Error('Name your draft first.');
        const payload={title,seconds:Number(seconds.value),questions:editors.map(({prompt,rows})=>({
          question:prompt.value,choices:rows.map(row=>row.answer.value),
          answers:rows.flatMap((row,index)=>row.correct.checked?[index]:[])
        }))};
        const targets=groups.targets(section);
        const draftsByClass=await Promise.all(targets.map(async option=>({
          value:option.value,...await api('draft_list',{},scopeFor(option.value))
        })));
        const replaces=new Set(draftsByClass.filter(item=>item.drafts.some(draft=>draft.title===title)).map(item=>item.value));
        if(replaces.size&&!window.confirm('Replace the draft named “'+title+'” in '+replaces.size+' class(es)?'))return;
        const outcome=await groups.apply(section,value=>api('draft_save',{...payload,replace:replaces.has(value)},scopeFor(value)));
        await refreshDrafts(title);
        draftStatus.textContent=groups.summary(outcome,'Saved privately for');
      }));
      let draftBusy=false,draftRead=0;
      async function draftTask(task){
        if(working||draftBusy||!eligible()||!section.value)return;
        draftBusy=true;section.disabled=true;
        loadDraft.disabled=saveDraft.disabled=true;
        try{await task();}
        catch(error){draftStatus.textContent=error.message;}
        finally{draftBusy=false;section.disabled=false;saveDraft.disabled=false;loadDraft.disabled=!menu.value;}
      }
      async function refreshDrafts(selected=''){
        const version=++draftRead,target=section.value;
        menu.replaceChildren(new Option('Choose a draft',''));loadDraft.disabled=true;
        if(target==='all'){draftStatus.textContent='Save a copy to all classes, or select one class to load a draft.';return;}
        if(!target||!panel.open||!eligible())return;
        try{
          const {drafts}=await api('draft_list');
          if(version!==draftRead)return;
          menu.append(...drafts.map(draft=>new Option(draft.title,draft.title)));
          if(drafts.some(draft=>draft.title===selected))menu.value=selected;
          loadDraft.disabled=draftBusy||!menu.value;
          draftStatus.textContent=drafts.length?'':'No private drafts saved for this class.';
        }catch(error){if(version===draftRead)draftStatus.textContent=error.message;}
      }
      menu.addEventListener('change',()=>{loadDraft.disabled=draftBusy||!menu.value;});
      section.addEventListener('change',()=>void refreshDrafts());
      panel.addEventListener('toggle',()=>{if(panel.open)void refreshDrafts();});
      drafts.append(el('legend','Private drafts'),field('Saved draft',menu),field('Draft name',name),loadDraft,saveDraft,draftStatus);
      form.prepend(drafts);
    }
    if(teacher){
      body.prepend(field('Class',section),form);addQuestion();
      function classesChanged(){
        const available=[...classes.options].filter(option=>biologyDrafts?/^[a-f0-9-]{36}$/i.test(option.value):blocks.includes(option.value));
        const desired=section.value||classes.value;
        groups.populate(section,available,desired);
      }
      classesChanged();
      new MutationObserver(classesChanged).observe(classes,{childList:true,subtree:true});
      section.onchange=()=>{
        request++;pastVersion++;polling=false;groupState.clear();lastGroupRead=0;state={phase:'idle'};previous='';notice.textContent='';paint();void load();void loadHistory();
      };
      form.onsubmit=event=>{
        event.preventDefault();
        if(!posting)return;
        const questions=editors.map(({prompt,rows})=>({
          question:prompt.value,choices:rows.map(row=>row.answer.value),
          answers:rows.flatMap((row,i)=>row.correct.checked?[i]:[])
        }));
        if(questions.some(q=>!q.answers.length)){
          notice.textContent='Mark at least one correct choice for each question.';return;
        }
        void change('post',{questions,seconds:Number(seconds.value)});
      };
    }
    const join=button('Join Quick Challenge',()=>void change('join'));
    const start=button('Start countdown',()=>void change('start'));
    const close=button('End round and reveal',()=>void change('close'));
    const next=button('Next question',()=>void change('next'));
    const endSet=button('End question set',()=>{
      if(window.confirm('End this set and keep the results for completed questions?'))void change('end_set');
    });
    const resetMessage='Reset this Quick Challenge? The current round will close. Completed results will stay in Past questions.';
    const reset=button('Reset Quick Challenge',()=>{
      if(window.confirm(resetMessage))void change('reset');
    });
    const groupButtons=[
      ['start','Start countdown in ready classes'],['close','Close answer choices in all active classes'],
      ['next','Next question in all ready classes'],['end_set','End question sets in all ready classes'],
      ['reset','Reset Quick Challenge in all active classes']
    ].map(([action,label])=>[action,button(label,()=>{
      if(action==='reset'&&!window.confirm('Reset Quick Challenge in all active classes? Completed results will be kept.'))return;
      if(action==='end_set'&&!window.confirm('End the ready question sets and keep completed results?'))return;
      void change(action);
    })]);
    groupActions.append(...groupButtons.map(([,control])=>control));
    const picked=new Set();
    const options=Array.from({length:8},(_,i)=>button('',()=>{
      if(!state.multiSelect){void change('answer',{choice:i});return;}
      if(picked.has(i))picked.delete(i);else picked.add(i);
      paint();
    }));
    const lockChoices=button('Lock in selected answers',()=>void change('answer',{choices:[...picked]}));
    optionList.append(...options);
    actions.append(join,start,close,next,endSet,reset,lockChoices);
    function updateClock(){
      const explainSeconds=Math.max(0,Math.ceil((explainTarget-performance.now())/1000));
      if(!explain.hidden){
        const label=explainSeconds+' seconds to explain';
        if(explainClock.textContent!==label)explainClock.textContent=label;
        explanation.readOnly=working||explainSeconds===0;
        submitExplanation.disabled=explanation.readOnly;
      }
      const visible=state.phase==='live'||state.phase==='arming'||(teacher&&state.phase==='reasoning');
      clock.hidden=!visible;
      if(!visible){previousSecond=null;return;}
      const value=Math.max(0,Math.ceil((target-performance.now())/1000));
      if(value!==previousSecond){
        clock.textContent=String(value).padStart(2,'0');
        clock.dataset.final=state.phase==='live'&&value>0&&value<=5?String(value):'';
        previousSecond=value;
        if(value===0)void load();
      }
      if(value===0&&!teacher){options.forEach(choice=>{choice.disabled=true;});lockChoices.disabled=true;}
    }
    function renderResults(target,data){
      if(data.phase!=='reveal'||!data.distribution?.length)return;
      target.append(chart(data.distribution,keyOf(data)));
      if(!teacher){
        if(data.rank)target.append(el('p','Your finish: #'+data.rank+' among correct answers.'));
        else if(data.youJoined)target.append(el('p',data.yourChoice==null?'No answer was locked in.':'Your answer: '+choicesOf(data.yourChoices,data.yourChoice).map(letter).join(', ')+'.'));
        return;
      }
      target.append(el('h3','Private student results'));
      const table=el('table'),row=table.createTHead().insertRow(),records=table.createTBody();
      for(const title of ['Student','Answer','Result','Time','Explanation'])row.append(el('th',title));
      for(const player of data.standings){
        const entry=records.insertRow();
        const status=player.choice==null?'No answer':player.correct?'Correct':'Incorrect';
        for(const value of [player.name,player.choice==null?'—':choicesOf(player.choices,player.choice).map(letter).join(', '),status,
          player.timeMs==null?'—':(player.timeMs/1000).toFixed(2)+' s',player.reasoning??'—'])entry.append(el('td',value));
      }
      target.append(table);
    }
    function paint(){
      const phase=state.phase,waiting=phase==='waiting',live=phase==='live',arming=phase==='arming',reveal=phase==='reveal';
      const allClasses=teacher&&section.value==='all';
      groupBox.hidden=!allClasses;
      if(allClasses){
        groupRows.replaceChildren(...groups.targets(section).map(option=>{
          const value=groupState.get(option.value);
          return el('li',option.text+' · '+(value?.error||value?.phase||'Checking…')+(value?.joined?' · '+value.joined+' joined':''));
        }));
        for(const [action,control] of groupButtons)
          control.disabled=working||![...groupState.values()].some(groupAvailable[action]);
      }
      post.textContent=allClasses?'Post questions to all classes':'Post questions to this block';
      form.hidden=!teacher||!allClasses&&(waiting||live||arming||phase==='reasoning'||state.canAdvance===true);
      stage.hidden=phase==='idle';
      if(phase==='idle'&&!teacher)notice.textContent='No Quick Challenge posted for this block.';
      prompt.textContent=state.question||'';
      stateLabel.textContent=waiting?(state.youJoined?'You’re in. Waiting for your teacher.':'Waiting for students to join.'):
        arming?'Get ready':reveal?(state.distribution?.length?'Answer revealed':'This round has ended.'):
        state.reasoningSubmitted?'Explanation submitted. Waiting for the reveal.':
        !teacher&&state.yourChoice!=null&&state.reasoningRemainingMs>0?'Answer locked. Explain your reasoning below.':
        state.yourChoice!=null?'Answer locked. Waiting for the reveal.':
        phase==='reasoning'?'Waiting for explanations':
        !teacher&&!state.youJoined?'This round already started. Join the next one.':state.multiSelect?'Select all correct choices, then lock them in.':'Lock in your answer';
      if(state.questionCount>1)stateLabel.textContent='Question '+state.questionNumber+' of '+state.questionCount+' · '+stateLabel.textContent;
      if(teacher)stateLabel.textContent+=' · '+(state.joined||0)+' joined · '+(state.locked||0)+' locked';
      const showChoices=Boolean(state.choices);
      optionList.hidden=!showChoices;
      const canChoose=!teacher&&live&&state.youJoined&&state.yourChoice==null&&!working;
      const active=state.yourChoice!=null?choicesOf(state.yourChoices,state.yourChoice):[...picked];
      lockChoices.hidden=teacher||!live||!state.multiSelect||!state.youJoined||state.yourChoice!=null;
      lockChoices.disabled=!canChoose||!picked.size;
      for(const [i,choice] of options.entries()){
        choice.hidden=i>=(state.choices?.length??0);
        const text=choice.hidden?'':letter(i)+'. '+state.choices[i];
        if(choice.textContent!==text)choice.textContent=text;
        choice.disabled=!canChoose;
        choice.classList.toggle('quick-picked',!teacher&&active.includes(i));
        if(!teacher&&state.multiSelect)choice.setAttribute('aria-pressed',String(active.includes(i)));
        else choice.removeAttribute('aria-pressed');
      }
      points(options,reveal?keyOf(state):[]);
      join.hidden=teacher||!waiting||state.youJoined;
      start.hidden=!teacher||!waiting;start.disabled=working||!state.joined;
      close.hidden=!teacher||!(waiting||arming||live);
      close.textContent=waiting?'Close waiting room':'Close answer choices';
      explain.hidden=teacher||!(live||phase==='reasoning')||!(state.reasoningRemainingMs>0);
      next.hidden=endSet.hidden=!teacher||!state.canAdvance;
      next.disabled=endSet.disabled=reset.disabled=working;
      reset.hidden=!teacher||!groupAvailable.reset(state);
      close.disabled=working;join.disabled=working;post.disabled=working;
      questionList.inert=working;add.disabled=working||editors.length>=20;seconds.disabled=working;
      const signature=JSON.stringify([phase,state.id,state.distribution,state.standings,state.rank,state.yourChoice]);
      if(signature!==previous){previous=signature;results.replaceChildren();renderResults(results,state);}
      updateClock();
    }
    function receive(data,startTime){
      const completed=data.phase==='reveal'&&(state.phase!=='reveal'||state.id!==data.id);
      if(state.id!==data.id){explanation.value='';picked.clear();}
      state=data;
      explainTarget=performance.now()+Math.max(0,(Number(data.reasoningRemainingMs)||0)-(performance.now()-startTime)/2);
      if(completed&&past.open)void loadHistory();
      target=performance.now()+Math.max(0,(Number(data.remainingMs)||0)-(performance.now()-startTime)/2);
      paint();
    }
    async function load(){
      if(!teacher)panel.hidden=!eligible();
      if(!panel.open||!eligible()||!scope()||(teacher&&!section.value)||polling||working)return;
      const allClasses=teacher&&section.value==='all';
      if(allClasses&&Date.now()-lastGroupRead<5000)return;
      const sequence=++request,time=performance.now();polling=true;
      try{
        if(allClasses){
          lastGroupRead=Date.now();
          const views=await Promise.all(groups.targets(section).map(async option=>{
            try{return [option.value,await api('status',{},scopeFor(option.value))];}
            catch(error){return [option.value,{error:error.message}];}
          }));
          if(sequence===request){groupState=new Map(views);paint();}
        }else{
          const server=await api('status');
          if(sequence===request)receive(server,time);
        }
      }catch(error){if(sequence===request)notice.textContent=error.message;}
      finally{if(sequence===request)polling=false;}
    }
    async function change(action,data={}){
      if(working||!eligible())return;
      working=true;polling=false;const sequence=++request;
      const time=performance.now();
      const id=state.id;
      if(teacher)section.disabled=true;
      notice.textContent='';paint();
      try{
        if(teacher&&section.value==='all'){
          const outcome=await groups.apply(section,async value=>{
            const target=scopeFor(value);
            if(action==='post'){await api(action,data,target);return true;}
            const current=await api('status',{},target);
            if(!groupAvailable[action]?.(current))return false;
            await api(action,{id:current.id,...data},target);return true;
          });
          notice.textContent=groups.summary(outcome,action==='post'?'Posted to':action==='reset'?'Reset for':'Updated')||'No classes were ready for that action.';
          lastGroupRead=0;
          return;
        }
        const server=await api(action,{id,...data});
        if(sequence!==request)return;
        receive(server,time);
        if(action==='reset'&&server.resetDraft){
          restoreQuestionSet(server.resetDraft);
          notice.textContent='Quick Challenge reset. The questions are back in the editor.';
          void loadHistory();
        }
      }catch(error){if(sequence===request)notice.textContent=error.message;}
      finally{working=false;if(teacher)section.disabled=false;paint();if(teacher&&section.value==='all')void load();}
    }
    panel.addEventListener('toggle',()=>{if(panel.open){void load();if(past.open)void loadHistory();}});
    setInterval(()=>{if(!document.hidden)void load();},1000);
    setInterval(()=>{if(panel.open&&!document.hidden)updateClock();},100);
    if(!teacher)panel.hidden=!eligible();
    paint();
  }
  window.mountTeacherQuickChallenge=mount;
  window.mountStudentQuickChallenge=mount;
  const anchor=document.getElementById('student-tests');
  const block=new URLSearchParams(location.search).get('block'),account=window.tomcatStudent;
  if(anchor&&account&&blocks.includes(block))void account.ready.then(()=>mount({host:anchor,studentScope:'a:'+block,
    eligible:()=>Boolean(account.account()),headers:()=>account.sessionHeaders()||{}}));
})();
