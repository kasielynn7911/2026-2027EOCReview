const room=/^(?:a:[1345]|b:[a-f0-9-]{36})$/i;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
function selections(value:unknown,limit:number):number[]|null {
  if(!Array.isArray(value)||value.length<1||value.length>limit||new Set(value).size!==value.length
    ||value.some(i=>!Number.isInteger(i)||i<0||i>=limit))return null;
  return [...value].sort((a,b)=>a-b);
}
const clean=(text:unknown,limit:number)=>typeof text==="string"?text.trim().slice(0,limit):"";

export async function quickRequest({db,scope,action,body,forTeacher,person,read,reply}:any){
  const fail=(status:number,error:string)=>reply(status,{error});
  const command=action.slice("quick_".length);
  if(!room.test(scope))return fail(400,"Choose a specific block.");
  if(command.startsWith("draft_")){
    if(!forTeacher||!scope.startsWith("b:"))return fail(403,"Sign in to the Biology teacher dashboard.");
    const table=()=>db.from("biology_quick_drafts");
    if(command==="draft_list")return reply(200,{drafts:read(await table().select("title").eq("scope",scope).order("title"))});
    const title=clean(body.title,100);
    if(!title)return fail(400,"Name your draft.");
    if(command==="draft_load"){
      const draft=read(await table().select("title,questions,seconds").eq("scope",scope).eq("title",title).maybeSingle());
      return draft?reply(200,{draft}):fail(404,"This draft is unavailable.");
    }
    if(command!=="draft_save")return fail(400,"Choose a draft action.");
    const {questions,seconds}=body;
    if(!Number.isInteger(seconds)||seconds<10||seconds>59||!Array.isArray(questions)||!questions.length||questions.length>20||
      questions.some(q=>!q||typeof q.question!=="string"||q.question.length>1600||
        !Array.isArray(q.choices)||q.choices.length<2||q.choices.length>8||
        q.choices.some((choice:unknown)=>typeof choice!=="string"||choice.length>400)||
        !Array.isArray(q.answers)||q.answers.length>q.choices.length||new Set(q.answers).size!==q.answers.length||
        q.answers.some((answer:unknown)=>!Number.isInteger(answer)||Number(answer)<0||Number(answer)>=q.choices.length)))
      return fail(400,"Check the questions, choices, and timer.");
    if(!questions.some(q=>q.question.trim()||q.choices.some((choice:string)=>choice.trim())))
      return fail(400,"Start writing a question before saving a draft.");
    const payload={scope,title,questions,seconds};
    const result=body.replace===true?await table().upsert(payload):await table().insert(payload);
    if(result.error?.code==="23505")return fail(409,"A draft with that name already exists.");
    read(result);
    return reply(200,{saved:true});
  }
  if(!(forTeacher?["status","post","start","close","next","end_set","reset","history","review"]:["status","join","answer","explain"]).includes(command))
    return fail(403,"This action isn't available for your role.");
  if(!["status","post","history"].includes(command)&&!uuid.test(body.id||""))return fail(400,"Choose a round.");
  if(command==="history"||command==="review"){
    const now=new Date().toISOString();
    const completed=db.from("quick_challenge_rounds")
      .select("id,question,choices,answer,answer_set,question_number,starts_at,created_at")
      .eq("scope",scope)
      .or("phase.eq.reveal,and(phase.eq.live,reset_at.is.null,deadline.lte."+now+",or(reasoning_until.is.null,reasoning_until.lte."+now+"))");
    if(command==="history"){
      const offset=body.offset??0;
      if(!Number.isSafeInteger(offset)||offset<0)return fail(400,"Choose a results page.");
      const rounds=read(await completed.order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+24));
      return reply(200,{rounds:rounds.map((r:any)=>({id:r.id,question:r.question,
        questionNumber:r.question_number,createdAt:r.created_at})),hasMore:rounds.length===25});
    }
    const round=read(await completed.eq("id",body.id).maybeSingle());
    if(!round)return fail(404,"That completed question is unavailable for this block.");
    const correctChoices=round.answer_set??[round.answer];
    const distribution=round.choices.map(()=>0);
    const rows=read(await db.from("quick_challenge_players").select("name,choice,choice_set,locked_at,reasoning")
      .eq("round_id",round.id).limit(300));
    const standings=rows.map((r:any)=>{
      const choices=r.choice_set??(r.choice===null?[]:[r.choice]);
      for(const index of choices)distribution[index]++;
      return {name:r.name,choice:r.choice,choices,reasoning:r.reasoning,correct:choices.length===correctChoices.length&&choices.every((v:number,i:number)=>v===correctChoices[i]),
        timeMs:r.locked_at&&round.starts_at?Date.parse(r.locked_at)-Date.parse(round.starts_at):null};
    }).sort((a:any,b:any)=>Number(b.correct)-Number(a.correct)||(a.timeMs??Infinity)-(b.timeMs??Infinity)||
      a.name.localeCompare(b.name));
    return reply(200,{phase:"reveal",question:round.question,choices:round.choices,correctChoice:round.answer,correctChoices,distribution,standings});
  }
  let data:Record<string,unknown>={};
  if(command==="post"){
    const questions=body.questions??[body];
    if(!Array.isArray(questions)||questions.length<1||questions.length>20||
      !Number.isInteger(body.seconds)||body.seconds<10||body.seconds>59)
      return fail(400,"Add 1 to 20 questions and set the timer from 10 to 59 seconds.");
    const checked=questions.map(q=>{
      const choices=Array.isArray(q?.choices)?q.choices.map((c:unknown)=>clean(c,400)):[];
      const answers=selections(q?.answers??[q?.answer],choices.length);
      return {question:clean(q?.question,1600),choices,answers,answer:answers?.[0]};
    });
    if(checked.some(q=>!q.question||q.choices.length<2||q.choices.length>8||q.choices.some((c:string)=>!c)||
      new Set(q.choices).size!==q.choices.length||!q.answers))
      return fail(400,"Each question needs 2 to 8 different choices and at least one correct answer.");
    data={questions:checked,seconds:body.seconds};
  }else if(command==="answer"){
    const choices=selections(body.choices??[body.choice],8);
    if(!choices)return fail(400,"Choose a valid answer.");
    data={choices};
  }
  else if(command==="explain"){
    const reasoning=typeof body.reasoning==="string"?body.reasoning.trim():"";
    if(!reasoning||reasoning.length>2000)return fail(400,"Enter an explanation (1 to 2,000 characters).");
    data={reasoning};
  }
  const state=read(await db.rpc("quick_challenge",{p_scope:scope,p_action:command,p_student:forTeacher?null:person.id,
    p_name:forTeacher?null:person.name,p_round:body.id||null,p_data:data}));
  return state.error?fail(409,state.error):reply(200,state);
}
