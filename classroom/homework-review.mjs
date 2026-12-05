const limit=20000;
const phrases=[
  'as an ai language model',
  'as an ai assistant',
  'i am an ai language model',
  'i do not have personal experiences or opinions'
];

function words(text){
  return Array.from(text.matchAll(/[\p{L}\p{N}]+/gu),match=>({value:match[0].toLowerCase(),start:match.index,end:match.index+match[0].length}));
}

export function inspectHomework(homework,reference=''){
  const writing=homework.slice(0,limit);
  const tokens=words(writing);
  const references=words(reference.slice(0,limit));
  const matches=[];
  const width=8;
  const startPositions=new Map();
  for(let start=0;start+width<=references.length;start++){
    const key=references.slice(start,start+width).map(word=>word.value).join(' ');
    if(!startPositions.has(key))startPositions.set(key,start);
  }
  for(let i=0;i+width<=tokens.length && matches.length<8;i++){
    const key=tokens.slice(i,i+width).map(word=>word.value).join(' ');
    const match=startPositions.get(key);
    if(match===undefined)continue;
    let length=width;
    while(tokens[i+length]&&references[match+length]?.value===tokens[i+length].value)length++;
    matches.push(writing.slice(tokens[i].start,tokens[i+length-1].end));
    i+=length-1;
  }
  const normalized=tokens.map(word=>word.value).join(' ');
  const markers=phrases.filter(phrase=>(' '+normalized+' ').includes(' '+phrase+' '));
  return {wordCount:tokens.length,matches,markers};
}

export function homeworkReview({signedIn}){
  const node=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
  const panel=node('details');
  const form=node('form');
  form.className='homework-review-form';
  const file=Object.assign(node('input'),{type:'file',accept:'.txt,.md,text/plain,text/markdown'});
  const homework=Object.assign(node('textarea'),{rows:6,maxLength:limit,required:true});
  const reference=Object.assign(node('textarea'),{rows:4,maxLength:limit});
  const results=node('div');
  const status=node('p');
  status.setAttribute('role','status');
  function label(text,input){
    const wrapper=node('label',text);
    wrapper.append(input);
    return wrapper;
  }
  const review=Object.assign(node('button','Review homework'),{type:'submit'});
  const clear=Object.assign(node('button','Clear text'),{type:'reset'});
  form.append(label('Homework text',homework),label('Or open a text file (.txt or .md)',file),
    label('Comparison text, such as a source or the assignment prompt (optional)',reference),review,clear);
  panel.append(node('summary','Homework writing review'),
    node('p','Check for explicit chatbot wording and compare homework to a source you provide. These checks cannot determine who wrote the work. Text stays in this browser.'),
    form,status,results);
  let generation=0;
  const reset=()=>{generation++;results.replaceChildren();status.textContent='';};
  form.addEventListener('reset',reset);
  for(const field of [homework,reference])field.addEventListener('input',reset);
  panel.addEventListener('toggle',()=>{if(!panel.open)form.reset();});
  file.addEventListener('change',async()=>{
    reset();
    const selected=file.files[0], request=generation;
    if(!selected||!signedIn())return;
    if(!/\.(txt|md)$/i.test(selected.name)||selected.size>limit*4){
      file.value='';
      status.textContent='Choose a text file under 80 KB or paste the relevant passage.';
      return;
    }
    try{
      const input=await selected.text();
      if(request!==generation||!panel.open||!signedIn())return;
      homework.value=input.slice(0,limit);
      status.textContent=input.length>limit?'Loaded the first 20,000 characters.':'Homework text loaded.';
    }catch{if(request===generation)status.textContent='The file could not be read. Paste the text instead.';}
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(!signedIn()||!panel.open)return;
    const result=inspectHomework(homework.value,reference.value);
    if(!result.wordCount){status.textContent='Enter a passage to review.';results.replaceChildren();return;}
    status.textContent='Reviewed '+result.wordCount+' words.';
    const summary=node('ul');
    for(const marker of result.markers)summary.append(node('li','Phrase for context review: “'+marker+'”'));
    for(const match of result.matches)summary.append(node('li','Shared passage: “'+match+'”'));
    const notes=[];
    if(!result.markers.length)notes.push(node('p','No explicit chatbot phrases from the checklist were found.'));
    if(!reference.value.trim())notes.push(node('p','Add comparison text to check for shared passages.'));
    else if(!result.matches.length)notes.push(node('p','No matching passage of eight or more consecutive words was found.'));
    results.replaceChildren(...notes,summary);
  });
  return panel;
}
