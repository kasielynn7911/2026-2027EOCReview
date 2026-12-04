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
