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
    const roster=details('Rosters','teacher-rosters');
    const body=el('div');body.className='dashboard-tool-content';
    const make=details('Upload and assign make-up work','teacher-makeup-upload');
    const makeupBody=el('div');makeupBody.className='dashboard-tool-content';
    const rosterClass=el('select'),makeupClass=el('select');
    const name=input('text',{maxLength:40,required:true,autocomplete:'off'});
    const add=el('form');
    add.append(field('First name or classroom nickname',name),submit('Add student'));
    const rosterStatus=status(),makeStatus=status(),codeArea=el('div'),names=el('ul');
    codeArea.className='roster-link-code';codeArea.hidden=true;
    const grades=el('div');grades.id='roster-grades';
    body.append(field('Roster class',rosterClass),add,
      el('p','Use a first name or nickname. Add a last initial if two students use the same name.'),rosterStatus,codeArea,names,grades);
    roster.append(body);rosterMount.append(roster);

    const upload=el('form');
    const title=input('text',{name:'title',maxLength:100,required:true});
    const date=input('date',{name:'date',value:localDay(),required:true});
    const directions=Object.assign(el('textarea'),{name:'directions',maxLength:2000,rows:2});
    const file=input('file',{name:'file',required:true});
    const selectedStudents=el('fieldset');
    selectedStudents.append(el('legend','Assign to students'));
    const recipients=el('div');recipients.className='makeup-recipients';
    const toggle=button('Select all',()=>selectAll());
    selectedStudents.append(toggle,recipients);
    const assign=submit('Assign make-up work');
    assign.disabled=true;
    upload.append(field('Assignment title',title),field('Date of missed work',date),field('Directions (optional)',directions),
      field('Choose a file',file),el('p','PDF, Excel, CSV, Word, images, or other files up to 15 MB.'),selectedStudents,assign,makeStatus);
    const history=details('Assigned files','teacher-makeup-history');
    const posts=el('ul');history.append(posts);
    makeupBody.append(field('Make-up work class',makeupClass),upload,history);
    make.append(makeupBody);
    const makeupHeading=makeupMount.querySelector(':scope > h2');
    if(makeupHeading)makeupHeading.after(make);else makeupMount.append(make);
    let selectedClass='',version=0,readVersion=0,working=false,attempt=null,pupils=[];
    const marks=()=>[...recipients.querySelectorAll('input[type=checkbox]')];
    const scope=()=>scopeFor(selectedClass);
    const refreshAbility=()=>{assign.disabled=working||!marks().some(mark=>mark.checked);toggle.disabled=working||!marks().length;};
    function selectAll(){
      const checked=marks().some(mark=>!mark.checked);
      for(const mark of marks())mark.checked=checked;
      attempt=null;refreshAbility();
    }
    function fillMenus(){
      const choices=[...classes.options].filter(option=>option.value&&option.value!=='all'&&option.value!=='0');
      const desired=choices.some(option=>option.value===selectedClass)?selectedClass:
        choices.some(option=>option.value===classes.value)?classes.value:choices[0]?.value||'';
      for(const menu of [rosterClass,makeupClass]){
        menu.replaceChildren(...choices.map(option=>new Option(option.text,option.value)));
        menu.value=desired;
      }
      if(desired!==selectedClass)choose(desired);
    }
    function choose(value){
      selectedClass=value;version++;rosterClass.value=makeupClass.value=value;
      attempt=null;pupils=[];codeArea.hidden=true;codeArea.replaceChildren();names.replaceChildren();posts.replaceChildren();
      recipients.replaceChildren();rosterStatus.textContent=makeStatus.textContent='';refreshAbility();
      rosterClass.dispatchEvent(new Event('roster-class-changed'));
      if(roster.open||make.open)void load();
    }
    function render(data){
      pupils=data.roster;
      const keep=new Set(marks().filter(mark=>mark.checked).map(mark=>mark.value));
      names.replaceChildren(...pupils.map(person=>{
        const row=el('li');
        row.append(el('strong',person.name),el('span',person.linked?'Linked':'Not linked'));
        const rename=button('Rename',()=>editName(person,row));
        rename.setAttribute('aria-label','Rename '+person.name);
        row.append(rename);
        if(!person.linked){
          const link=button('Get link code',()=>void linkCode(person));
          link.setAttribute('aria-label','Get link code for '+person.name);
          row.append(link);
        }
        return row;
      }));
      if(!pupils.length)names.append(el('li','Add the first student for this class.'));
      recipients.replaceChildren(...pupils.map(person=>field(person.name+(person.linked?'':' (awaiting student link)'),
        input('checkbox',{name:'recipient',value:person.id,checked:keep.has(person.id)}))));
      if(!pupils.length)recipients.append(el('p','Add names in Rosters before assigning a file.'));
      refreshAbility();
      posts.replaceChildren(...data.assignments.map(item=>{
        const post=el('li');
        post.append(el('strong',item.title),el('p',item.missed_on+' · '+item.filename+' · '+item.studentNames.join(', ')));
        return post;
      }));
      if(!data.assignments.length)posts.append(el('li','No files assigned to this roster yet.'));
    }
    async function load(){
      if(!signedIn()||!selectedClass)return;
      const read=++readVersion, target=version;
      try{
        const data=await request(headers,scope(),'teacher');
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
          await request(headers,target,'rename',{id:person.id,name:nameField.value});
          if(current()){rosterStatus.textContent='Roster name saved.';await load();}
        });
      };
      row.querySelector('form')?.remove();row.append(edit);nameField.focus();
    }
    async function linkCode(person){
      await change('Creating a link code…',rosterStatus,async(target,current)=>{
        const {code}=await request(headers,target,'issue_link',{id:person.id});
        if(!current())return;
        const codeText=input('text',{value:code,readOnly:true});
        codeArea.replaceChildren(el('strong',person.name+' · one-time link code'),field('Link code',codeText),
          button('Copy code',async()=>{try{await navigator.clipboard.writeText(code);rosterStatus.textContent='Link code copied.';}
            catch{codeText.select();}}),
          el('p','Give this code privately to the student. They enter it under Make-up work in their signed-in class page. It expires after 48 hours.'));
        codeArea.hidden=false;rosterStatus.textContent='Link code ready.';
      });
    }
    add.onsubmit=event=>{
      event.preventDefault();
      void change('Adding student…',rosterStatus,async(target,current)=>{
        const data=await request(headers,target,'add',{name:name.value});
        if(current()){name.value='';rosterStatus.textContent=data.entry.name+' added to the roster.';await load();}
      });
    };
    upload.addEventListener('input',()=>{attempt=null;refreshAbility();});
    upload.addEventListener('change',()=>{attempt=null;refreshAbility();});
    upload.onsubmit=event=>{
      event.preventDefault();
      if(!file.files[0]?.size||file.files[0].size>15*1024*1024){
        makeStatus.textContent='Choose a nonempty file up to 15 MB.';return;
      }
      const payload=new FormData(upload);
      const checked=marks().filter(mark=>mark.checked);
      const pending=pupils.filter(person=>!person.linked&&checked.some(mark=>mark.value===person.id)).length;
      payload.set('id',attempt??=crypto.randomUUID());
      void change('Uploading and assigning…',makeStatus,async(target,current)=>{
        await request(headers,target,'upload',payload);
        if(current()){
          upload.reset();date.value=localDay();attempt=null;
          for(const mark of marks())mark.checked=false;
          makeStatus.textContent='File assigned to '+checked.length+(checked.length===1?' student.':' students.')+
            (pending?' '+pending+' can open it after linking their student account.':'');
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
    if(app)new MutationObserver(()=>{if(!app.hidden&&(roster.open||make.open))void load();}).observe(app,{attributes:true,attributeFilter:['hidden']});
    fillMenus();
    return {panel:roster,makeup:make,classes:rosterClass,grades};
  };

  window.mountStudentMakeup=({mount,scope,headers,eligible})=>{
    const root=details('Assigned to me','student-assigned-makeup');
    const body=el('div');body.className='dashboard-tool-content';
    const form=el('form');
    const code=input('text',{required:true,maxLength:24,autocomplete:'off',spellcheck:false});
    const message=status(),list=el('ul');
    form.append(field('One-time link code from your teacher',code),submit('Link my account'));
    form.hidden=true;
    body.append(form,message,list);root.append(body);root.hidden=true;
    const heading=mount.querySelector(':scope > h2');
    if(heading)heading.after(root);else mount.append(root);
    let busy=false;
    function render(data){
      form.hidden=data.linked;
      list.replaceChildren(...data.assignments.map(file=>{
        const row=el('li');
        const download=button('Download '+file.filename,async()=>{
          download.disabled=true;
          try{
            const {url}=await request(headers,scope,'download',{id:file.id});
            const link=el('a');link.href=url;link.rel='noopener';link.download=file.filename;
            body.append(link);link.click();link.remove();
          }catch(error){message.textContent=error.message;}
          finally{download.disabled=false;}
        });
        row.append(el('strong',file.title),el('p',file.missed_on));
        if(file.directions)row.append(el('p',file.directions));
        row.append(download);
        return row;
      }));
      if(data.linked&&!data.assignments.length)list.append(el('li','No make-up files assigned to you yet.'));
    }
    async function load(){
      root.hidden=!eligible();
      if(root.hidden){list.replaceChildren();message.textContent='';return;}
      if(!root.open||busy)return;
      busy=true;
      try{const data=await request(headers,scope,'student');if(eligible())render(data);}
      catch(error){message.textContent=error.message;}
      finally{busy=false;}
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      if(!eligible()||busy)return;
      busy=true;
      try{
        await request(headers,scope,'link',{code:code.value});
        form.reset();form.hidden=true;message.textContent='Account linked.';
      }catch(error){message.textContent=error.message;}
      finally{busy=false;void load();}
    };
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
