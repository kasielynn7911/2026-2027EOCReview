'use strict';
(() => {
  const endpoint='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/classroom-roster';
  const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
  const field=(label,control)=>{const wrapper=el('label',label+' ');wrapper.append(control);return wrapper;};
  const input=(type,attrs={})=>Object.assign(el('input'),{type,...attrs});
  const button=(label,callback)=>Object.assign(el('button',label),{type:'button',onclick:callback});
  const submit=label=>Object.assign(el('button',label),{type:'submit'});
  const status=()=>{const p=el('p');p.setAttribute('role','status');return p;};
  function details(label,id,className='classroom-roster'){
    const box=el('details');box.id=id;box.className=className;box.append(el('summary',label));return box;
  }
  function localDay(){
    const values=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'})
      .formatToParts(new Date()).map(part=>[part.type,part.value]));
    return values.year+'-'+values.month+'-'+values.day;
  }
  async function request(headers,scope,action,fields={}){
    const multipart=fields instanceof FormData;
    const url=new URL(endpoint);
    if(multipart){url.searchParams.set('scope',scope);url.searchParams.set('action',action);}
    const response=await fetch(url,{method:'POST',headers:multipart?headers():{'Content-Type':'application/json',...headers()},
      cache:'no-store',body:multipart?fields:JSON.stringify({action,scope,...fields}),
      signal:AbortSignal.timeout(multipart?90000:12000)});
    let data;
    try{data=await response.json();}catch{throw Error(response.status===413?'Choose a file up to 15 MB.':'The server could not confirm this request. Try again.');}
    if(!response.ok)throw Error(data.error||'The server could not confirm this request. Try again.');
    return data;
  }

  window.mountClassroomRoster=({classes,scopeFor,headers,signedIn,rosterMount,makeupMount})=>{
    const groups=window.ClassTargets;
    const roster=details('Rosters','teacher-rosters');
    const body=el('div');body.className='dashboard-tool-content';
    const make=details('Assign make-up work','teacher-makeup-upload');
    const makeupBody=el('div');makeupBody.className='dashboard-tool-content';
    const rosterClass=el('select'),makeupClass=el('select');
    const name=input('text',{maxLength:40,required:true,autocomplete:'off'});
    const add=el('form');
    add.append(field('First name or classroom nickname',name),submit('Add student'));
    const rosterStatus=status(),makeStatus=status(),names=el('ul');
    const spring=details('Spring 2027 roster','teacher-spring-roster');
    const springNames=el('ul');
    spring.hidden=true;
    spring.append(el('p','Switches automatically on January 3, 2027, Central Time.'),springNames);
    const grades=el('div');grades.id='roster-grades';
    body.append(field('Roster class',rosterClass),add,
      el('p','Use a first name or nickname. Add a last initial if two students use the same name.'),rosterStatus,names,spring,grades);
    roster.append(body);rosterMount.append(roster);

    const upload=el('form');
    const title=input('text',{name:'title',maxLength:100,required:true});
    const date=input('date',{name:'date',value:localDay(),required:true});
    const directions=Object.assign(el('textarea'),{name:'directions',maxLength:2000,rows:2});
    const file=input('file',{name:'file',required:true});
    const digital=input('url',{name:'digital_url',maxLength:2048,placeholder:'https://'});
    const game=el('select');game.name='game_key';
    const race=input('text',{name:'race_code',maxLength:8,pattern:'[A-Fa-f0-9]{8}',placeholder:'8-character room code'});
    const kind=el('select');kind.name='kind';
    kind.append(new Option('Upload a file','file'),new Option('Digital assignment link','link'),new Option('Existing game','game'));
    const fileField=field('Assignment file (up to 15 MB)',file);
    const digitalField=field('Student-facing link',digital);
    const gameField=field('Class game',game);
    const raceField=field('Race room code',race);
    const help=el('p');
    const selectedStudents=el('fieldset');
    selectedStudents.append(el('legend','Choose students in this class'));
    const recipients=el('div');recipients.className='makeup-recipients';
    const toggle=button('Select all',()=>selectAll());
    selectedStudents.append(toggle,recipients);
    const assign=submit('Assign make-up work');
    assign.disabled=true;
    upload.append(field('Assignment type',kind),field('Assignment title',title),field('Date of missed work',date),
      fileField,digitalField,gameField,raceField,field('Directions (optional)',directions),help,selectedStudents,assign,makeStatus);
    const history=details('Assigned work','teacher-makeup-history');
    const posts=el('ul');history.append(posts);
    makeupBody.append(field('Make-up work class',makeupClass),upload,history);
    make.append(makeupBody);
    const makeupHeading=makeupMount.querySelector(':scope > h2');
    if(makeupHeading)makeupHeading.after(make);else makeupMount.append(make);
    let selectedClass='',version=0,readVersion=0,working=false,attempt=null,groupIds=null,accounts=[];
    const multi=()=>selectedClass==='all';
    const marks=()=>[...recipients.querySelectorAll('input[type=checkbox]')];
    const scope=()=>scopeFor(selectedClass);
    const commonScope=()=>scopeFor(groups.targets(rosterClass)[0]?.value||'');
    const refreshAbility=()=>{assign.disabled=working||!marks().some(mark=>mark.checked);toggle.disabled=working||!marks().length;};
    function showType(){
      for(const [control,wrapper,visible] of [
        [file,fileField,kind.value==='file'],[digital,digitalField,kind.value==='link'],
        [game,gameField,kind.value==='game'],[race,raceField,kind.value==='game'&&game.value==='races']
      ]){
        wrapper.hidden=!visible;control.disabled=!visible;control.required=visible;
      }
      help.textContent={
        file:'PDF, Excel, CSV, Word, images, or other files.',
        link:'Use the student link from Google Forms, Docs, or another assignment site. Check its sharing permissions.',
        game:game.value==='races'?'Use a race room that is open for make-up play.':
          'The game opens from Assigned to me. Your regular game locks still apply.'
      }[kind.value];
    }
    function fillGames(custom=[]){
      const current=game.value;
      const cards=commonScope().startsWith('b:')?[['formulas',{title:'Formula Forge'}]]:Object.entries(window.tomcatGameCards?.cards||{});
      game.replaceChildren(new Option('Choose a game',''),...cards.map(([key,card])=>new Option(card.title,key)),
        ...custom.map(item=>new Option(item.title,'custom:'+item.id)));
      if([...game.options].some(option=>option.value===current))game.value=current;
      showType();
    }
    function selectAll(){
      const checked=marks().some(mark=>!mark.checked);
      for(const mark of marks())mark.checked=checked;
      attempt=groupIds=null;refreshAbility();
    }
    function fillMenus(){
      const choices=[...classes.options].filter(option=>option.value&&option.value!=='all'&&option.value!=='0');
      const desired=selectedClass||classes.value||choices[0]?.value||'';
      for(const menu of [rosterClass,makeupClass])groups.populate(menu,choices,desired);
      if(desired!==selectedClass)choose(desired);
    }
    function choose(value){
      selectedClass=value;version++;rosterClass.value=makeupClass.value=value;
      attempt=groupIds=null;accounts=[];names.replaceChildren();posts.replaceChildren();
      game.value='';race.value='';fillGames();
      spring.hidden=true;springNames.replaceChildren();
      recipients.replaceChildren();rosterStatus.textContent=makeStatus.textContent='';refreshAbility();
      rosterClass.dispatchEvent(new Event('roster-class-changed'));
      if(roster.open||make.open)void load();
    }
    function render(data){
      const pupils=data.roster;
      fillGames(data.games);
      const springRoster=data.spring||[];
      spring.hidden=!springRoster.length;
      spring.querySelector('summary').textContent='Spring 2027 roster · '+springRoster.length+' students';
      springNames.replaceChildren(...springRoster.map(person=>el('li',person.name)));
      accounts=data.accounts||[];
      const keep=new Set(marks().filter(mark=>mark.checked).map(mark=>mark.value));
      names.replaceChildren(...pupils.map(person=>{
        const row=el('li');
        row.append(el('strong',person.name+(person.classLabel?' · '+person.classLabel:'')),el('span',person.linked?'Class account':'Manual entry'));
        const rename=button('Rename',()=>editName(person,row));
        rename.setAttribute('aria-label','Rename '+person.name);
        row.append(rename);
        if(!person.linked&&accounts.some(account=>account.classValue===person.classValue))row.append(button('Match existing account',()=>connectAccount(person,row)));
        return row;
      }));
      for(const account of accounts){
        const row=el('li');row.append(el('strong',account.label+(account.classLabel?' · '+account.classLabel:'')),el('span','Class account'));names.append(row);
      }
      if(!pupils.length&&!accounts.length)names.append(el('li','Add the first student for this class.'));
      const selectable=pupils.filter(person=>person.linked).map(person=>({...person,kind:'recipient'}))
        .concat(accounts.map(person=>({...person,kind:'account'})));
      recipients.replaceChildren(...selectable.map(person=>field((person.label||person.name)+(person.classLabel?' · '+person.classLabel:''),
        input('checkbox',{name:person.kind,value:person.id,checked:keep.has(person.id)}))));
      [...recipients.querySelectorAll('input')].forEach((mark,index)=>{mark.dataset.classValue=selectable[index].classValue||'';});
      if(multi()){
        game.querySelector('option[value="races"]')?.remove();
        showType();
      }
      if(!selectable.length)recipients.append(el('p','Once students create accounts on this class page, you can select them here.'));
      refreshAbility();
      posts.replaceChildren(...data.assignments.map(item=>{
        const post=el('li');
        const type=item.filename||(item.game_key?'Class game':'Digital assignment');
        post.append(el('strong',item.title),el('p',(item.classLabel?item.classLabel+' · ':'')+item.missed_on+' · '+type+' · '+item.studentNames.join(', ')));
        return post;
      }));
      if(!data.assignments.length)posts.append(el('li','No make-up work assigned to this roster yet.'));
    }
    async function load(){
      if(!signedIn()||!selectedClass)return;
      const read=++readVersion, target=version;
      try{
        let data;
        if(multi()){
          const views=await Promise.all(groups.targets(rosterClass).map(async option=>{
            const view=await request(headers,scopeFor(option.value),'teacher');
            const tag=item=>({...item,classLabel:option.text,classValue:option.value});
            return {roster:view.roster.map(tag),accounts:(view.accounts||[]).map(tag),assignments:view.assignments.map(tag),
              spring:(view.spring||[]).map(person=>({...person,name:option.text+' · '+person.name}))};
          }));
          data=Object.fromEntries(['roster','accounts','assignments','spring'].map(key=>[key,views.flatMap(view=>view[key])]));
        }else data=await request(headers,scope(),'teacher');
        if(read===readVersion&&target===version)render(data);
      }catch(error){if(read===readVersion&&target===version)rosterStatus.textContent=makeStatus.textContent=error.message;}
    }
    async function change(message,notice,action){
      if(!signedIn()||!selectedClass||working)return;
      const target=version;
      working=true;refreshAbility();notice.textContent=message;
      rosterClass.disabled=makeupClass.disabled=true;
      try{await action(scope(),()=>target===version);}
      catch(error){if(target===version)notice.textContent=error.message;}
      finally{working=false;rosterClass.disabled=makeupClass.disabled=false;refreshAbility();}
    }
    function editName(person,row){
      if(working)return;
      const edit=el('form'),nameField=input('text',{required:true,maxLength:40,value:person.name,autocomplete:'off'});
      edit.append(field('Roster name',nameField),submit('Save name'),button('Cancel',()=>{edit.remove();}));
      edit.onsubmit=event=>{
        event.preventDefault();
        void change('Saving name…',rosterStatus,async (target,current)=>{
          await request(headers,person.classValue?scopeFor(person.classValue):target,'rename',{id:person.id,name:nameField.value});
          if(current()){rosterStatus.textContent='Roster name saved.';await load();}
        });
      };
      row.querySelector('form')?.remove();row.append(edit);nameField.focus();
    }
    function connectAccount(person,row){
      if(working)return;
      const form=el('form'),choose=el('select');
      choose.required=true;
      choose.append(new Option('Choose a student account',''),...accounts.filter(account=>account.classValue===person.classValue).map(account=>new Option(account.label,account.id)));
      form.append(field('Account to connect',choose),submit('Connect account'),button('Cancel',()=>form.remove()));
      form.onsubmit=event=>{
        event.preventDefault();
        void change('Connecting student…',rosterStatus,async(target,current)=>{
          await request(headers,person.classValue?scopeFor(person.classValue):target,'connect',{id:person.id,account:choose.value});
          if(current()){rosterStatus.textContent=person.name+' is connected.';await load();}
        });
      };
      row.querySelector('form')?.remove();
      row.append(form);choose.focus();
    }
    add.onsubmit=event=>{
      event.preventDefault();
      void change('Adding student…',rosterStatus,async(target,current)=>{
        if(multi()){
          const outcome=await groups.apply(rosterClass,value=>request(headers,scopeFor(value),'add',{name:name.value}));
          rosterStatus.textContent=groups.summary(outcome,'Added to');
          if(!outcome.failed.length)name.value='';
          await load();return;
        }
        const data=await request(headers,target,'add',{name:name.value});
        if(current()){name.value='';rosterStatus.textContent=data.entry.name+' added to the roster.';await load();}
      });
    };
    upload.addEventListener('input',()=>{attempt=groupIds=null;refreshAbility();});
    upload.addEventListener('change',()=>{attempt=groupIds=null;refreshAbility();});
    kind.onchange=showType;
    game.onchange=()=>{
      if(!title.value.trim()&&game.value)title.value=game.selectedOptions[0].text.slice(0,100);
      showType();
    };
    showType();
    upload.onsubmit=event=>{
      event.preventDefault();
      if(kind.value==='file'&&(!file.files[0]?.size||file.files[0].size>15*1024*1024)){
        makeStatus.textContent='Choose a nonempty file up to 15 MB.';return;
      }
      const payload=new FormData(upload);
      const checked=marks().filter(mark=>mark.checked);
      payload.set('id',attempt??=crypto.randomUUID());
      void change('Assigning make-up work…',makeStatus,async(target,current)=>{
        if(multi()){
          const failures=[],assigned=[];
          const byClass=groups.targets(makeupClass).filter(option=>checked.some(mark=>mark.dataset.classValue===option.value));
          for(const option of byClass){
            const requestBody=new FormData();
            for(const [key,value] of payload)if(key!=='recipient'&&key!=='account')requestBody.append(key,value);
            const ids=groupIds??=new Map();
            if(!ids.has(option.value))ids.set(option.value,crypto.randomUUID());
            requestBody.set('id',ids.get(option.value));
            const recipients=checked.filter(mark=>mark.dataset.classValue===option.value);
            for(const mark of recipients)requestBody.append(mark.name,mark.value);
            try{
              await request(headers,scopeFor(option.value),'upload',requestBody);
              recipients.forEach(mark=>mark.checked=false);
              assigned.push(option.text);
            }catch(error){failures.push(option.text+' · '+error.message);}
          }
          makeStatus.textContent=groups.summary({done:assigned,failed:failures},'Assigned to');
          await load();return;
        }
        await request(headers,target,'upload',payload);
        if(current()){
          upload.reset();date.value=localDay();attempt=groupIds=null;showType();
          for(const mark of marks())mark.checked=false;
          makeStatus.textContent='Make-up work assigned to '+checked.length+(checked.length===1?' student.':' students.');
          await load();
        }
      });
    };
    rosterClass.onchange=()=>choose(rosterClass.value);
    makeupClass.onchange=()=>choose(makeupClass.value);
    classes.addEventListener('change',()=>{if(!working&&[...rosterClass.options].some(option=>option.value===classes.value))choose(classes.value);});
    new MutationObserver(fillMenus).observe(classes,{childList:true,subtree:true});
    for(const node of [roster,make])node.addEventListener('toggle',()=>{if(node.open)void load();});
    const app=rosterMount.closest('#app');
    if(app)new MutationObserver(()=>{
      if(app.hidden){readVersion++;spring.hidden=true;springNames.replaceChildren();}
      else if(roster.open||make.open)void load();
    }).observe(app,{attributes:true,attributeFilter:['hidden']});
    fillMenus();
    return {panel:roster,makeup:make,classes:rosterClass,grades};
  };

  window.mountStudentMakeup=({mount,scope,headers,eligible,openCustomGame})=>{
    const root=details('Assigned to me','student-assigned-makeup');
    const body=el('div');body.className='dashboard-tool-content';
    const message=status(),list=el('ul');
    body.append(message,list);root.append(body);root.hidden=true;
    const heading=mount.querySelector(':scope > h2');
    if(heading)heading.after(root);else mount.append(root);
    let busy=false,session='',shown='';
    const auth=()=>JSON.stringify(headers());
    function openLink(label,href){
      return Object.assign(el('a',label),{href,target:'_blank',rel:'noopener noreferrer',referrerPolicy:'no-referrer'});
    }
    function gameAction(key){
      const id=scope.slice(2);
      if(scope.startsWith('b:')){
        if(key.startsWith('custom:')&&openCustomGame)return button('Open game',()=>openCustomGame(key.slice(7)));
        if(key==='formulas')return openLink('Open game','../classroom/formulas/?class='+encodeURIComponent(id));
        return el('span','This game is unavailable.');
      }
      if(key.startsWith('custom:')){
        const url=new URL('custom/',location.href);
        url.searchParams.set('block',id);url.searchParams.set('game',key.slice(7));
        return openLink('Open game',url.href);
      }
      const catalog=window.tomcatGameCards;
      const [game,room]=key.split(':');
      if(!catalog||!Object.hasOwn(catalog.cards,game))return el('span','This game is unavailable.');
      const url=new URL(catalog.linkFor(game,id));
      if(game==='races'&&room)url.searchParams.set('room',room);
      return openLink('Open game',url.href);
    }
    function render(data){
      const next=JSON.stringify(data.assignments);
      if(next===shown)return;
      shown=next;
      list.replaceChildren(...data.assignments.map(item=>{
        const row=el('li');
        row.append(el('strong',item.title),el('p',item.missed_on));
        if(item.directions)row.append(el('p',item.directions));
        if(item.digital_url){
          row.append(openLink('Open digital assignment',item.digital_url));
        }else if(item.game_key){
          row.append(gameAction(item.game_key));
        }else{
          const download=button('Download '+item.filename,async()=>{
            download.disabled=true;
            try{
              const {url}=await request(headers,scope,'download',{id:item.id});
              if(!eligible()||!row.isConnected||auth()!==session)return;
              const link=el('a');link.href=url;link.rel='noopener';link.download=item.filename;
              body.append(link);link.click();link.remove();
            }catch(error){message.textContent=error.message;}
            finally{download.disabled=false;}
          });
          row.append(download);
        }
        return row;
      }));
      if(!data.assignments.length)list.append(el('li','No make-up work assigned to you yet.'));
    }
    async function load(){
      root.hidden=!eligible();
      const current=root.hidden?'':auth();
      if(current!==session){session=current;shown='';list.replaceChildren();message.textContent='';}
      if(root.hidden)return;
      if(!root.open||busy)return;
      busy=true;
      try{
        const data=await request(headers,scope,'student');
        if(eligible()&&auth()===current){message.textContent='';render(data);}
      }catch(error){if(eligible()&&auth()===current)message.textContent=error.message;}
      finally{busy=false;}
    }
    root.addEventListener('toggle',()=>void load());
    setInterval(()=>{if(!document.hidden)void load();},5000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)void load();});
    void load();
  };

  const mount=document.getElementById('makeup');
  const block=new URLSearchParams(location.search).get('block');
  if(mount&&['1','3','4','5'].includes(block)&&window.tomcatStudent){
    void window.tomcatStudent.ready.then(()=>window.mountStudentMakeup({mount,scope:'a:'+block,
      headers:()=>window.tomcatStudent.sessionHeaders()||{},eligible:()=>Boolean(window.tomcatStudent.account())}));
  }
})();
