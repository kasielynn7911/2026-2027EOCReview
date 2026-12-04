import {env,pipeline} from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
import {bankQuestion,mathSkill,skillNames} from './local-game-math.mjs';

env.allowLocalModels=false;
env.backends.onnx.wasm.numThreads=1;
const model='onnx-community/Qwen2.5-0.5B-Instruct';
const revision='22942cb7d7ba4cc81bb4673549ca4d4614469b5e';
const styles={
  sprint:/quiz sprint/, treasure:/treasure/, checkpoint:/checkpoint/, tower:/tower|stack (?:blocks|floors)/,
  reactor:/reactor/, hoops:/hoops|basketball/, escape:/escape room|unlock (?:a|the|each) (?:door|lock)/, memory:/memory match|matching game|matching pairs|match (?:the |a )?pairs|flip cards/
};
let generator;
let lastProgress=-1;

function progress(event){
  if(event.status==='progress'&&event.file?.endsWith('.onnx')){
    const percent=Math.floor(event.progress);
    if(Number.isFinite(percent)&&percent!==lastProgress){
      lastProgress=percent;
      postMessage({status:'download',percent});
    }
  }
  if(event.status==='ready')postMessage({status:'ready'});
}

const clean=(value,size)=>typeof value==='string'?value.trim().slice(0,size):'';

async function generate(system,user,maxTokens){
  const result=await generator([{role:'system',content:system},{role:'user',content:user}],
    {max_new_tokens:maxTokens,do_sample:false,return_full_text:false});
  const output=result[0]?.generated_text;
  return typeof output==='string'?output:output?.at(-1)?.content||'';
}

function parseObject(output){
  try{return JSON.parse(output.slice(output.indexOf('{'),output.lastIndexOf('}')+1));}
  catch{return {};}
}

function questionCount(instruction){
  const names=['one','two','three','four','five','six','seven','eight'];
  const number=(instruction.match(/\b(?:create|make|write|generate|draft|add|give me)\s+(\d{1,3}|one|two|three|four|five|six|seven|eight)\b[^.!?\n]{0,70}\bquestions?\b/i)||
    instruction.match(/\b(\d{1,3}|one|two|three|four|five|six|seven|eight)\s*(?:[- ]question(?:s|\b)| more\b)/i))?.[1]?.toLowerCase();
  return Math.min(8,Math.max(1,Number(number)||names.indexOf(number)+1||4));
}

async function draftGame(settings){
  const {previous}=settings;
  const instruction=settings.instruction.slice(0,1800);
  const standard=clean(settings.standards,65);
  const count=questionCount(instruction);
  const selectedStyle=Object.keys(styles).find(style=>settings.themes.includes(style)&&styles[style].test(instruction.toLowerCase()));
  const requestedTitle=instruction.match(/\b(?:rename(?: (?:it|the game))? to|call (?:it|the game))\s+([^.!?\n]+)/i)?.[1];
  const quotedTitle=instruction.match(/\b(?:name|title|call|rename)\b[^"“\n]{0,25}["“]([^"”\n]+)["”]/i)?.[1];
  const priorNotes=(settings.context||[]).join(' / ').slice(-850);
  const sample=previous?.questions?.slice(0,2).map(question=>question.prompt).join(' | ')||'';
  const inferredSkill=settings.subject==='Biology'?'':mathSkill(instruction)||mathSkill(settings.standards)||mathSkill(priorNotes)||mathSkill(sample)||
    (/^Solve\s+[-−\d(][^|]*x[^|]*=/i.test(sample)?'equation':'');
  const asksForMore=/\b(?:append|add)\b[^.!?\n]{0,70}\b(?:questions?|more)\b|\bmore questions?\b/i.test(instruction);
  const changesDifficulty=/\b(?:harder|easier|more challenging|less challenging|simplify)\b/i.test(instruction);
  const preserve=/\b(?:keep|leave|retain|same|don['’]t change|do not change)\b[^.!?\n]{0,45}\bquestions?\b/i.test(instruction)&&!asksForMore;
  const shouldGenerate=!previous?.questions.length||(!preserve&&(asksForMore||changesDifficulty||
    /\b(?:replace|new|write|generate|change|switch)\b[^.!?\n]{0,70}\b(?:questions?|practice)\b/i.test(instruction)));
  const append=previous?.questions.length&&asksForMore;
  const context=(settings.subject?'Subject: '+settings.subject+'\n':'')+'Latest request: '+instruction+'\nStandards: '+settings.standards.slice(0,500)+
    (previous?'\nCurrent title: '+previous.title+'\nCurrent questions: '+sample:'')+
    (priorNotes?'\nEarlier directions for context only: '+priorNotes:'');
  const requestedStyle=/\b(?:style|gameplay|format|turn it into|instead)\b/i.test(instruction);
  const plan=parseObject(await generate(
    'Design a short classroom game. Reply with one JSON object with string fields title, theme, skill. Choose theme from '+settings.themes.join(', ')+
    '. For skill use one of '+Object.keys(skillNames).join(', ')+' for Algebra 1, or other. No questions or explanations.',
    context,85));
  const theme=selectedStyle||((!previous||requestedStyle)&&settings.themes.includes(plan.theme)?plan.theme:settings.theme);
  const looksLikeAlgebra=settings.subject!=='Biology'&&/\balgebra\b|\bA1[.-]/i.test(instruction+' '+settings.standards);
  const skill=inferredSkill||(looksLikeAlgebra&&Object.hasOwn(skillNames,plan.skill)?plan.skill:'');
  const title=clean(quotedTitle||requestedTitle||previous?.title||plan.title,85)||skillNames[skill]||'New practice game';
  if(!shouldGenerate)return {title,theme,questions:previous.questions};

  const questions=append?[...previous.questions]:[];
  const known=new Set(questions.map(question=>question.prompt));
  const target=Math.min(60,questions.length+(changesDifficulty&&previous?.questions.length?previous.questions.length:count));
  if(skill){
    const hard=!/easier|less challenging|simplify/i.test(instruction)&&/challeng|advanced|multi.step|\bhard(?:er)?\b|dok\s*[23]/i.test(instruction);
    let seed=crypto.getRandomValues(new Uint16Array(1))[0];
    for(let attempt=0;attempt<400&&questions.length<target;attempt++){
      const question=bankQuestion(skill,seed++,hard,standard);
      if(!known.has(question.prompt)){known.add(question.prompt);questions.push(question);}
    }
  }else{
    for(let attempt=0;attempt<Math.min(10,target+2)&&questions.length<target;attempt++){
      const raw=parseObject(await generate(
        'Write one multiple choice question using four different choices and the correct answer letter. Output a single compact JSON object only, like {"q":"How many days are in a week?","a":["5","6","7","8"],"c":"C"}.',
        context+'\nUse a new question. Avoid these: '+[...known].slice(-5).join(' | '),135));
      const prompt=clean(raw.q,500);
      const choices=Array.isArray(raw.a)?raw.a.map(choice=>clean(choice,250)):[];
      const answer=['A','B','C','D'].indexOf(clean(raw.c,5).toUpperCase());
      if(!prompt||known.has(prompt)||choices.length!==4||choices.some(choice=>!choice)||new Set(choices).size!==4||answer<0)continue;
      known.add(prompt);
      questions.push({prompt,choices,answer,standard,explanation:''});
    }
  }
  if(questions.length===target)return {title,theme,questions};
  if(questions.length>(append?previous.questions.length:0))return {title,theme,questions};
  throw Error('The local model could not draft complete questions for that topic. Try an Algebra 1 skill or import your questions and ask AI to design the game around them.');
}

self.onmessage=async ({data:settings})=>{
  try{
    postMessage({status:generator?'writing':'loading'});
    generator??=await pipeline('text-generation',model,{revision,device:'wasm',dtype:'q8',progress_callback:progress});
    postMessage({status:'writing'});
    postMessage({status:'complete',draft:await draftGame(settings)});
  }catch(error){
    postMessage({status:'error',message:clean(error.message,230)||'The local model could not finish.'});
  }
};
