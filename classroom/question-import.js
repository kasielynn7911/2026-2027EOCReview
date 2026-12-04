'use strict';
(() => {
  function encode(questions){
    const row=q=>[q.prompt,...q.choices,'ABCD'[q.answer],q.standard,q.explanation].map(v=>'"'+String(v||'').replaceAll('"','""')+'"').join(',');
    return questions.map(row).join('\n');
  }
  function parse(raw){
    if(!raw.trim())return [];
    if(raw.trimStart().startsWith('[')||raw.trimStart().startsWith('{')){
      const object=JSON.parse(raw);
      if(!Array.isArray(object)&&!Array.isArray(object.questions))throw Error('Use a JSON array of questions or a questions property.');
      return Array.isArray(object)?object:object.questions;
    }
    const separator=raw.split('\n')[0].includes('\t')?'\t':',';
    const rows=[];
    let value='', row=[], quoted=false;
    for(let i=0;i<raw.length;i++){
      const c=raw[i];
      if(c==='"'){
        if(quoted&&raw[i+1]==='"'){value+='"';i++;}
        else quoted=!quoted;
      }else if(!quoted&&c===separator){row.push(value);value='';}
      else if(!quoted&&c==='\n'){rows.push([...row,value]);row=[];value='';}
      else if(c!=='\r')value+=c;
    }
    if(quoted)throw Error('Close the quote in your question file.');
    rows.push([...row,value]);
    const entries=rows.filter(r=>r.some(v=>v.trim()));
    if(entries[0]?.[0]?.trim().toLowerCase()==='question'&&/choice|option/i.test(entries[0][1]||''))entries.shift();
    return entries.map(([prompt,a,b,c,d,answer,standard='',explanation=''],i)=>{
      const correct='ABCD'.indexOf((answer||'').trim().toUpperCase());
      if(!prompt||![a,b,c,d].every(Boolean)||correct<0||!answer||answer.trim().length!==1)
        throw Error('Question '+(i+1)+' needs four choices and an answer letter A–D.');
      return {prompt,choices:[a,b,c,d],answer:correct,standard,explanation};
    });
  }
  window.ClassroomQuestionImport = {encode, parse};
})();
