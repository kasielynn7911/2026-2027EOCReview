'use strict';

// Students, notes and file copies are stored only on this browser.
window.initTeacherMakeupLog = (target, selector) => {
  const root = document.createElement('details');
  root.className = 'makeup-log';
  root.innerHTML = '<summary>Private student make-up log</summary>' +
    '<p class="muted">Names, notes, and file copies are saved in this browser only.</p>' +
    '<form data-student class="row"><label>Student name or initials <input name="student" maxlength="70" required></label><button>Add student</button></form>' +
    '<form data-entry hidden><label>Student <select name="student" required></select></label>' +
    '<label>Date of missed work <input type="date" name="date" required></label>' +
    '<label>Teacher note <textarea name="note" maxlength="2000"></textarea></label>' +
    '<label>Copy of classwork <input name="file" type="file"></label>' +
    '<label>Or add a link to the classwork <input name="link" type="url" placeholder="https://"></label>' +
    '<button>Save make-up entry</button></form><p data-status role="status"></p><div data-records></div>';
  target.append(root);
  const studentForm = root.querySelector('[data-student]');
  const entryForm = root.querySelector('[data-entry]');
  const notice = root.querySelector('[data-status]');
  const list = root.querySelector('[data-records]');
  const fixedBucket = typeof selector === 'string';
  const bucket = () => (fixedBucket ? selector : location.pathname + ':' + selector.value);
  const all=()=>!fixedBucket&&selector.value==='all';
  const targetBuckets=()=>all()?window.ClassTargets.targets(selector).map(option=>({
    key:location.pathname+':'+option.value,label:option.text})): [{key:bucket(),label:''}];
  const date = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  entryForm.elements.date.value = date;
  let opened;
  let revision = 0;

  function database() {
    opened ||= new Promise((resolve, reject) => {
      const request = indexedDB.open('teacher-makeup-log', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('records', { keyPath: 'id' }).createIndex('bucket','bucket');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return opened;
  }

  async function read(key) {
    const db = await database();
    return new Promise((resolve,reject) => {
      const request = db.transaction('records').objectStore('records').index('bucket').getAll(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function write(record) {
    const db = await database();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('records','readwrite');
      tx.objectStore('records').add(record);
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
  }

  const el = (tag,text) => Object.assign(document.createElement(tag),{textContent:text});
  function appendNote(parent,note) {
    const row = el('article','');
    row.append(el('strong',note.date));
    if (note.note) row.append(el('p',note.note));
    if (note.link) {
      const link = el('a','Open classwork link');
      link.href = note.link;
      link.target = '_blank';
      link.rel = 'noopener';
      row.append(link);
    }
    if (note.file) {
      const button=el('button','Download ' + note.file.name);
      button.type = 'button';
      button.className = 'secondary';
      button.addEventListener('click',()=>{
        const url = URL.createObjectURL(note.file);
        const link = document.createElement('a');
        link.href=url;
        link.download=note.file.name;
        link.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
      });
      row.append(button);
    }
    parent.append(row);
  }

  const nameOf=(row,label)=>row.kind==='student'?row.name+(label?' · '+label:''):'';
  async function refresh() {
    const request = ++revision;
    const selected = entryForm.elements.student.value;
    try {
      const batches=await Promise.all(targetBuckets().map(async({key,label})=>(await read(key))
        .map(row=>({...row,label:nameOf(row,label)}))));
      const records=batches.flat();
      if (request!==revision) return;
      const students = records.filter(row=>row.kind==='student').sort((a,b)=>a.name.localeCompare(b.name));
      entryForm.elements.student.replaceChildren(...students.map(student=>new Option(student.label,student.id)));
      if (students.some(student=>student.id===selected)) entryForm.elements.student.value=selected;
      entryForm.hidden = !students.length;
      list.replaceChildren();
      for (const student of students) {
        const details = el('details','');
        details.append(el('summary',student.label));
        const notes = records.filter(row=>row.student===student.id).sort((a,b)=>b.date.localeCompare(a.date)||b.created-a.created);
        if (!notes.length) details.append(el('p','No entries yet.'));
        for (const note of notes) appendNote(details,note);
        list.append(details);
      }
    } catch {
      if (request===revision) notice.textContent='This browser could not open the private make-up log.';
    }
  }

  studentForm.addEventListener('submit',async event=>{
    event.preventDefault();
    const name=studentForm.elements.student.value.trim();
    if (!name) return;
    const key=bucket();
    try {
      if(all()){
        const result=await window.ClassTargets.apply(selector,async value=>{
          const target=location.pathname+':'+value;
          const existing=await read(target);
          if(!existing.some(row=>row.kind==='student'&&row.name.toLowerCase()===name.toLowerCase()))
            await write({id:crypto.randomUUID(),bucket:target,kind:'student',name});
        });
        if(key===bucket()){notice.textContent=window.ClassTargets.summary(result,'Saved to');studentForm.reset();refresh();}
        return;
      }
      const existing=await read(key);
      if (existing.some(row=>row.kind==='student'&&row.name.toLowerCase()===name.toLowerCase())) {
        notice.textContent='That student is already in this class log.';
        return;
      }
      await write({id:crypto.randomUUID(),bucket:key,kind:'student',name});
      studentForm.reset();
      if (key===bucket()) { notice.textContent='Student added.'; refresh(); }
    } catch { notice.textContent='The student could not be saved in this browser.'; }
  });

  entryForm.addEventListener('submit',async event=>{
    event.preventDefault();
    const fields=entryForm.elements;
    const key=bucket(), student=fields.student.value, entryDate=fields.date.value;
    const note=fields.note.value.trim(), file=fields.file.files[0];
    let link=fields.link.value.trim();
    if (link) {
      try { const url = new URL(link); if (!['http:','https:'].includes(url.protocol)) throw Error(); link=url.href; }
      catch { notice.textContent='Enter an HTTP or HTTPS classwork link.'; return; }
    }
    if (!student||!entryDate||(!note&&!file&&!link)) {
      notice.textContent='Choose a student and date, then enter a note, link, or file copy.';
      return;
    }
    try {
      const records=(await Promise.all(targetBuckets().map(({key})=>read(key)))).flat();
      const selected=records.find(row=>row.kind==='student'&&row.id===student);
      if(!selected){
        notice.textContent='Select a student in this class.';
        return;
      }
      await write({id:crypto.randomUUID(),bucket:selected.bucket,kind:'note',student,date:entryDate,note,link,file,created:Date.now()});
      if (key!==bucket()) return;
      fields.note.value='';
      fields.file.value='';
      fields.link.value='';
      notice.textContent='Make-up entry saved in this browser.';
      refresh();
    } catch { notice.textContent='The make-up entry could not be saved. Check available browser storage.'; }
  });

  root.addEventListener('toggle',()=>{if(root.open)refresh();});
  if (!fixedBucket) selector.addEventListener('change',()=>{
    revision++;
    studentForm.reset();
    entryForm.reset();
    entryForm.elements.date.value=date;
    entryForm.hidden=true;
    list.replaceChildren();
    notice.textContent='';
    if (root.open) refresh();
  });
};
