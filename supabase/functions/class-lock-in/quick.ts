const room=/^a:[1345]$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const letter=(value:unknown)=>Number.isInteger(value)&&Number(value)>=0&&Number(value)<4;
const clean=(text:unknown,limit:number)=>typeof text==="string"?text.trim().slice(0,limit):"";

export async function quickRequest({db,scope,action,body,forTeacher,person,read,reply}:any){
  const fail=(status:number,error:string)=>reply(status,{error});
  const command=action.slice("quick_".length);
  if(!room.test(scope))return fail(400,"Choose a specific block.");
  if(!(forTeacher?["status","post","start","close","next","end_set","history","review"]:["status","join","answer","explain"]).includes(command))
    return fail(403,"This action isn't available for your role.");
  if(!["status","post","history"].includes(command)&&!uuid.test(body.id||""))return fail(400,"Choose a round.");
  if(command==="history"||command==="review"){
    const now=new Date().toISOString();
    const completed=db.from("quick_challenge_rounds")
      .select("id,question,choices,answer,question_number,starts_at,created_at")
      .eq("scope",scope)
      .or("phase.eq.reveal,and(phase.eq.live,deadline.lte."+now+",or(reasoning_until.is.null,reasoning_until.lte."+now+"))");
    if(command==="history"){
      const offset=body.offset??0;
      if(!Number.isSafeInteger(offset)||offset<0)return fail(400,"Choose a results page.");
      const rounds=read(await completed.order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+24));
      return reply(200,{rounds:rounds.map((r:any)=>({id:r.id,question:r.question,
        questionNumber:r.question_number,createdAt:r.created_at})),hasMore:rounds.length===25});
    }
    const round=read(await completed.eq("id",body.id).maybeSingle());
    if(!round)return fail(404,"That completed question is unavailable for this block.");
    const distribution=[0,0,0,0];
    const rows=read(await db.from("quick_challenge_players").select("name,choice,locked_at,reasoning")
      .eq("round_id",round.id).limit(300));
    const standings=rows.map((r:any)=>{
      if(letter(r.choice))distribution[r.choice]++;
      return {name:r.name,choice:r.choice,reasoning:r.reasoning,correct:r.choice===round.answer,
        timeMs:r.locked_at&&round.starts_at?Date.parse(r.locked_at)-Date.parse(round.starts_at):null};
    }).sort((a:any,b:any)=>Number(b.correct)-Number(a.correct)||(a.timeMs??Infinity)-(b.timeMs??Infinity)||
      a.name.localeCompare(b.name));
    return reply(200,{phase:"reveal",question:round.question,choices:round.choices,correctChoice:round.answer,distribution,standings});
  }
  let data:Record<string,unknown>={};
  if(command==="post"){
    const questions=body.questions??[body];
    if(!Array.isArray(questions)||questions.length<1||questions.length>20||
      !Number.isInteger(body.seconds)||body.seconds<10||body.seconds>59)
      return fail(400,"Add 1 to 20 questions and set the timer from 10 to 59 seconds.");
    const checked=questions.map(q=>({
      question:clean(q?.question,1600),
      choices:Array.isArray(q?.choices)?q.choices.map((c:unknown)=>clean(c,400)):[],
      answer:q?.answer
    }));
    if(checked.some(q=>!q.question||q.choices.length!==4||q.choices.some((c:string)=>!c)||
      new Set(q.choices).size!==4||!letter(q.answer)))
      return fail(400,"Each question needs four different choices and one correct answer.");
    data={questions:checked,seconds:body.seconds};
  }else if(command==="answer"){
    if(!letter(body.choice))return fail(400,"Choose an answer.");
    data={choice:body.choice};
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
