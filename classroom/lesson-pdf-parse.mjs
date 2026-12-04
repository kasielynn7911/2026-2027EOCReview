const optionLetter = 'ABCD';
const normalize = text => text.replace(/\r/g,'').replace(/\u00a0/g,' ').replace(/[ \t]+/g,' ').trim();
const indexFor = letter => optionLetter.indexOf(letter.toUpperCase());

export function readAnswerKey(text) {
  const entries = new Map();
  const key = normalize(text);
  const pattern = /(?:^|[\s,;|])(\d{1,3})(?:[.)\]:\-–]\s*|\s+)(?:[([]\s*)?([A-D])(?=$|[\s.)\],;|:\-–])/gi;
  for (const match of key.matchAll(pattern)) {
    const number = Number(match[1]);
    entries.set(number, entries.has(number) && entries.get(number) !== indexFor(match[2]) ?
      null : indexFor(match[2]));
  }
  return entries;
}

export function readMultipleChoice(text) {
  const packet=taggedPacket(text);
  if(packet)return packet;
  const content = normalize(text);
  const keyHeading = /^\s*(?:answer\s*key|correct answers|answer sheet|answers(?: and explanations)?)\s*[:–—-]?\s*$/im;
  const keyMatch = keyHeading.exec(content);
  const key = keyMatch ? readAnswerKey(content.slice(keyMatch.index + keyMatch[0].length)) : new Map();
  const body = keyMatch ? content.slice(0, keyMatch.index) : content;
  const headers = [...body.matchAll(/^\s*(?:question\s+)?(\d{1,3})\s*[.)\]:]\s*(?=\S)/gim)];
  const questions = [];
  const skipped = [];
  for (const [index, header] of headers.entries()) {
    const number = Number(header[1]);
    const item = body.slice(header.index + header[0].length, headers[index + 1]?.index);
    const annotated = /(?:^|\n)\s*(?:correct\s+answer|answer)\s*[:–-]\s*\(?([A-D])\b[^\n]*\)?/im.exec(item);
    const rationale = /(?:^|\n)\s*(?:explanations?|rationale|solution)\s*:\s*([\s\S]+)/im.exec(item);
    const main = item.slice(0, Math.min(annotated?.index ?? Infinity, rationale?.index ?? Infinity, item.length));
    let options = [...main.matchAll(/^\s*(?:\(([A-D])\)|([A-D])[.)\]:])\s*/gim)];
    if (options.length !== 4) {
      options = [...main.matchAll(/(?:^|\s)(?:\(([A-D])\)|([A-D])[.)\]:])\s*/gi)];
    }
    const prompt = normalize(main.slice(0,options[0]?.index)).replace(/\n+/g,' ');
    const choices = options.map((option, position) =>
      normalize(main.slice(option.index+option[0].length,options[position+1]?.index)).replace(/\n+/g,' '));
    if (!prompt || choices.length!==4 || new Set(choices).size!==4 || choices.some(choice=>!choice) ||
        options.some((option, i)=>indexFor(option[1]||option[2])!==i)) {
      skipped.push(number);
      continue;
    }
    const printed=annotated?indexFor(annotated[1]):null;
    const keyed=key.get(number);
    const answer=key.has(number) ? keyed===null||(printed!==null&&printed!==keyed)?null:keyed : printed;
    const explanation=rationale?.[1]?.trim()||'';
    const choiceFeedback=['','','',''];
    const notes=[...explanation.matchAll(/^\s*([A-D])[.):]\s+/gim)];
    for(const [i,note] of notes.entries()){
      choiceFeedback[indexFor(note[1])]=explanation.slice(note.index+note[0].length,notes[i+1]?.index).trim();
    }
    questions.push({number,prompt,choices,answer,choiceFeedback,
      explanation:notes.length?explanation.slice(0,notes[0].index).trim():explanation});
  }
  return {questions,skipped};
}

function packetLines(text) {
  return text.replace(/\r/g,'').replace(/\u00a0/g,' ')
    .replace(/^[ \t]*ALGEBRA I\s*\/\s*(?:STUDENT PRACTICE|TEACHER KEY|STUDENT REVIEW|STUDY GUIDE)[ \t]+\d+[ \t]*$/gim,'')
    .replace(/^[ \t]*Algebra I EOC Teacher Key[ \t]*$/gim,'')
    .replace(/^[ \t]*Part[ \t]+\d[^\n]*$/gim,'')
    .replace(/^[ \t]*(?:No calculator|Calculator allowed)[^\n]*$/gim,'');
}

export function readAnswerDetails(text) {
  const content=packetLines(text);
  const headers=[...content.matchAll(/^[ \t]*(\d{1,3})\.?[ \t]+([^\n•]+?)\s*•[^\n]*$/gm)];
  if(!headers.length)return new Map([...readAnswerKey(text)].map(([number,answer])=>[number,{answer,explanation:''}]));
  const entries=new Map();
  for(const [index,header] of headers.entries()){
    const printed=header[2].trim();
    if(!/^[A-D]$/i.test(printed))continue;
    const number=Number(header[1]);
    const answer=indexFor(printed);
    const explanation=content.slice(header.index+header[0].length,headers[index+1]?.index).trim()
      .replace(/\s+/g,' ');
    if(entries.has(number)&&entries.get(number).answer!==answer)entries.set(number,{answer:null,explanation:''});
    else entries.set(number,{answer,explanation});
  }
  return entries;
}

function taggedPacket(text) {
  const content=packetLines(text);
  const tags='CHOOSE ONE|SELECT MULTIPLE|WRITE AN ANSWER|MARK EACH ROW';
  const header=new RegExp('^[ \\t]*(?:(\\d{1,3})[.)]?[ \\t]*(?:\\n[ \\t]*)?('+tags+')[ \\t]*$|('+tags+')[ \\t]*\\n[ \\t]*(\\d{1,3})[.)]?[ \\t]+)','gim');
  const headers=[...content.matchAll(header)];
  if(!headers.length)return null;
  const questions=[],skipped=[];
  for(const [index,item] of headers.entries()){
    const number=Number(item[1]||item[4]);
    const kind=(item[2]||item[3]).toUpperCase();
    const body=content.slice(item.index+item[0].length,headers[index+1]?.index);
    if(kind!=='CHOOSE ONE'||/^[ \t]*(?:Graph|Figure|Diagram)[ \t]+\d+[ \t]*[•:]/im.test(body)){
      skipped.push(number);continue;
    }
    const candidates=[...body.matchAll(/(?:^|\t+| {2,})[ \t]*([A-D])[.)]?[ \t]+(?=\S)/gm)];
    let labels=candidates.slice(-4);
    if(labels.length!==4||labels.some((label,i)=>indexFor(label[1])!==i)){
      const loose=[...body.matchAll(/(?:^|[ \t]+)([A-D])[.)]?[ \t]+(?=\S)/gm)].slice(-4);
      if(loose.length===4&&loose.every((label,i)=>indexFor(label[1])===i)&&
        [loose[0],loose[2]].every(label=>!body.slice(body.lastIndexOf('\n',label.index-1)+1,label.index).trim()))labels=loose;
    }
    if(labels.length!==4||labels.some((label,i)=>indexFor(label[1])!==i)){
      skipped.push(number);continue;
    }
    const prompt=body.slice(0,labels[0].index).trim().replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n');
    const choices=labels.map((label,i)=>body.slice(label.index+label[0].length,labels[i+1]?.index)
      .trim().replace(/\s+/g,' '));
    if(!prompt||choices.some(choice=>!choice)||new Set(choices).size!==4){
      skipped.push(number);continue;
    }
    questions.push({number,prompt,choices,answer:null,explanation:''});
  }
  return {questions,skipped,tagged:true};
}
