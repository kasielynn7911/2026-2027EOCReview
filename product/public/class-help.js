'use strict';

(() => {
  const api = '/api/help';
  const blocks = {1:'Block 1',3:'Block 3',4:'Block 4',5:'TCT'};
  const script = document.currentScript;
  const make = (tag, text) => Object.assign(document.createElement(tag), {textContent:text});
  async function request(payload, headers = {}) {
    const response = await fetch(api, {
      method:'POST', cache:'no-store', signal:AbortSignal.timeout(7000),
      headers:{'Content-Type':'application/x-www-form-urlencoded',...headers}, body:new URLSearchParams(payload),
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Message could not be delivered.');
    return data;
  }
  function frame(parent, title, buttonLabel) {
    const help = document.createElement('div');
    help.className = 'class-help';
    help.innerHTML = '<button class="help-launch" type="button" aria-expanded="false"></button>' +
      '<section class="help-popover" hidden><header><h2></h2><button type="button" class="help-close" aria-label="Close chat">×</button></header>' +
      '<div class="help-content"></div></section>';
    const launch = help.querySelector('.help-launch'), panel = help.querySelector('section');
    const heading = help.querySelector('h2');
    heading.textContent = title;
    heading.id = 'class-help-title';
    panel.id = 'class-help-popover';
    panel.setAttribute('aria-labelledby', heading.id);
    panel.setAttribute('role','region');
    launch.setAttribute('aria-controls',panel.id);
    launch.textContent = buttonLabel;
    parent.append(help);
    function show(open) {
      panel.hidden=!open;
      launch.setAttribute('aria-expanded',String(open));
    }
    launch.addEventListener('click',()=>show(panel.hidden));
    help.querySelector('.help-close').addEventListener('click',()=>{
      show(false);
      launch.focus();
    });
    return { launch, panel, content:panel.querySelector('.help-content'), show };
  }

  function messages(target, items) {
    const signature = JSON.stringify(items);
    if (target.dataset.signature===signature) return;
    target.dataset.signature=signature;
    const previous=target.querySelectorAll('li').length;
    const nearBottom=target.scrollHeight-target.scrollTop-target.clientHeight<45;
    target.replaceChildren(...items.map(message=>{
      const row=make('li','');
      row.className=message.kind==='teacher'?'help-teacher':'help-student';
      row.append(make('strong', message.kind==='teacher'?'Teacher':'Student'),make('p',message.text));
      return row;
    }));
    if (!previous||nearBottom) target.scrollTop=target.scrollHeight;
  }

  function initStudent() {
    const selected=Number(new URLSearchParams(location.search).get('block'));
    const block=blocks[selected]?selected:script.dataset.studentHelp==='race'?5:1;
    const classToken = location.pathname.split('/')[2];
    const tokenKey='level-up-lab-help:'+classToken;
    let chatToken;
    try {
      chatToken=sessionStorage.getItem(tokenKey) || crypto.randomUUID();
      sessionStorage.setItem(tokenKey,chatToken);
    } catch { chatToken=crypto.randomUUID(); }
    const box=frame(document.body,'Ask your teacher privately','Ask privately');
    box.content.innerHTML='<p>Send a question without speaking up. Your teacher can reply here.</p>' +
      '<ol class="help-messages" aria-live="polite" aria-label="Private conversation"></ol>' +
      '<form><label>Nickname (optional) <input name="nickname" maxlength="36" autocomplete="off"></label>' +
      '<label>Your question <textarea name="message" maxlength="600" required rows="3"></textarea></label>' +
      '<button>Send privately</button></form><p class="help-status" role="status"></p>';
    const thread=box.content.querySelector('ol'), form=box.content.querySelector('form');
    const notice=box.content.querySelector('.help-status');
    let getting=false, sending=false;
    let teacherAt='';
    let started=false;
    try { started=sessionStorage.getItem(tokenKey+':started')==='1'; } catch {}
    try { teacherAt=sessionStorage.getItem(tokenKey+':seen')||''; } catch {}
    function display(items) {
      messages(thread,items);
      const latest=items.findLast(message=>message.kind==='teacher');
      if (!latest) return;
      if (box.panel.hidden && latest.at!==teacherAt) box.launch.textContent='Ask privately · New reply';
      else if (!box.panel.hidden) {
        teacherAt=latest.at;
        box.launch.textContent='Ask privately';
        try { sessionStorage.setItem(tokenKey+':seen',teacherAt); } catch {}
      }
    }
    async function refresh() {
      if (getting||sending||document.hidden||(!started&&box.panel.hidden)) return;
      getting=true;
      try {
        const data=await request({action:'help_thread',classToken,chatToken});
        if (!sending) display(data.messages);
      } catch (error) { if (!box.panel.hidden) notice.textContent=error.message; }
      finally { getting=false; }
    }
    box.launch.addEventListener('click',refresh);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (sending||!form.elements.message.value.trim()) return;
      sending=true;
      const button=form.querySelector('button');
      button.disabled=true;
      try {
        const data=await request({action:'help_send',classToken,chatToken,
          nickname:form.elements.nickname.value,message:form.elements.message.value});
        display(data.messages);
        started=true;
        try { sessionStorage.setItem(tokenKey+':started','1'); } catch {}
        form.elements.message.value='';
        notice.textContent='Sent privately to your teacher.';
      } catch (error) { notice.textContent=error.message; }
      finally { sending=false;button.disabled=false; }
    });
    setInterval(refresh,4500);
    refresh();
  }

  window.initTeacherClassHelp = ({headers,signedIn}) => {
    const box=frame(document.querySelector('main'),'Student questions','Student questions');
    box.content.innerHTML='<label>Conversation <select data-inbox><option value="">Choose a conversation</option></select></label>' +
      '<ol class="help-messages" aria-live="polite" aria-label="Private conversation"></ol>' +
      '<form hidden><label>Private reply <textarea name="message" maxlength="600" required rows="3"></textarea></label>' +
      '<button>Send reply</button></form><p class="help-status" role="status"></p>';
    const picker=box.content.querySelector('select'), thread=box.content.querySelector('ol');
    const notice=box.content.querySelector('.help-status'), form=box.content.querySelector('form');
    let items=[], getting=false, sending=false;
    let inboxSignature='';
    let seen={};
    try { seen=JSON.parse(sessionStorage.getItem('level-up-lab-teacher-help-seen')||'{}'); } catch {}
    function showUnread() {
      const unread=items.filter(item=>item.lastStudentAt&&seen[item.id]!==item.lastStudentAt).length;
      box.launch.textContent=unread ? 'Student questions · '+unread+' new' : 'Student questions';
    }
    async function conversation() {
      const item=items.find(item=>item.id===picker.value);
      form.hidden=!item;
      if (!item) { messages(thread,[]);return; }
      try {
        const data=await request({action:'teacher_help_thread',block:item.block,threadId:item.id},headers());
        if (picker.value!==item.id||sending) return;
        messages(thread,data.messages);
        if (!box.panel.hidden) {
          const latest=data.messages.findLast(message=>message.kind==='student');
          if (latest) {
            seen[item.id]=latest.at;
            try { sessionStorage.setItem('level-up-lab-teacher-help-seen',JSON.stringify(seen)); } catch {}
          }
          showUnread();
        }
      } catch (error) { notice.textContent=error.message; }
    }
    async function refresh() {
      if (!signedIn()||getting||sending||document.hidden) return;
      getting=true;
      try {
        const {threads}=await request({action:'teacher_help_list',block:1},headers());
        const arrivals=threads.filter(item=>item.lastStudentAt&&seen[item.id]!==item.lastStudentAt);
        const newArrival=arrivals.find(item=>!items.some(old=>old.id===item.id&&old.lastStudentAt===item.lastStudentAt));
        items=threads;
        const signature=JSON.stringify(threads);
        if (signature!==inboxSignature) {
          const chosen=picker.value;
          picker.replaceChildren(new Option('Choose a conversation',''),...threads.map(item=>
            new Option(item.className+' · '+item.nickname+' · '+item.preview.slice(0,36),item.id)));
          if (threads.some(item=>item.id===chosen)) picker.value=chosen;
          inboxSignature=signature;
        }
        if (newArrival) {
          box.show(true);
          if (!picker.value) picker.value=newArrival.id;
        }
        showUnread();
        if (!box.panel.hidden) await conversation();
      } catch (error) { if (!box.panel.hidden) notice.textContent=error.message; }
      finally { getting=false; }
    }
    picker.addEventListener('change',()=>{form.elements.message.value='';conversation();});
    box.launch.addEventListener('click',refresh);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      const item=items.find(item=>item.id===picker.value);
      if (!item||sending||!form.elements.message.value.trim()) return;
      sending=true;
      const button=form.querySelector('button');
      button.disabled=true;
      try {
        const data=await request({action:'teacher_help_send',block:item.block,threadId:item.id,message:form.elements.message.value},headers());
        if (picker.value===item.id) {
          messages(thread,data.messages);
          form.elements.message.value='';
          notice.textContent='Reply sent.';
        }
      } catch (error) { notice.textContent=error.message; }
      finally { sending=false;button.disabled=false; }
    });
    setInterval(refresh,3500);
    refresh();
  };

  if (script.hasAttribute('data-student-help')) initStudent();
})();
