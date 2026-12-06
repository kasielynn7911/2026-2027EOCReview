const room=/^a:[1345]$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const letter=(value:unknown)=>Number.isInteger(value)&&Number(value)>=0&&Number(value)<4;
const clean=(text:unknown,limit:number)=>typeof text==="string"?text.trim().slice(0,limit):"";

export async function quickRequest({db,scope,action,body,forTeacher,person,read,reply}:any){
  const fail=(status:number,error:string)=>reply(status,{error});
  const command=action.slice("quick_".length);
  if(!room.test(scope))return fail(400,"Choose a specific block.");
  if(!(forTeacher?["status","post","start","close","next","end_set"]:["status","join","answer"]).includes(command))
    return fail(403,"This action isn't available for your role.");
  if(!["status","post"].includes(command)&&!uuid.test(body.id||""))return fail(400,"Choose a round.");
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
  const state=read(await db.rpc("quick_challenge",{p_scope:scope,p_action:command,p_student:forTeacher?null:person.id,
    p_name:forTeacher?null:person.name,p_round:body.id||null,p_data:data}));
  return state.error?fail(409,state.error):reply(200,state);
}
