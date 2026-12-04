import {createClient} from "npm:@supabase/supabase-js@2.49.1";

const db=createClient(Deno.env.get("SUPABASE_URL")||"",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"");
const origin="https://kasielynn7911.github.io";
const headers={"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":origin,
  "Access-Control-Allow-Headers":"content-type,x-teacher-browser,authorization","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
const error=(status:number,message:string)=>reply(status,{error:message});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const token=/^[a-f0-9]{64}$/;
const clean=(v:unknown,n:number)=>typeof v==="string"?v.trim().slice(0,n):"";
const hash=async (v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),
  b=>b.toString(16).padStart(2,"0")).join("");
function read({data,error}:any){if(error)throw error;return data;}

import {biologyGame,customGame,games,levelFor,maxLevel} from "./levels.mjs";

async function student(req:Request,scope:string){
  const credential=req.headers.get("authorization")?.replace(/^Bearer /i,"")||"";
  if(!token.test(credential))return null;
  const digest=await hash(credential),now=new Date().toISOString();
  if(scope.startsWith("b:")){
    const session=read(await db.from("biology_student_sessions").select("biology_students(id,class_id,username)")
      .eq("token_hash",digest).gt("expires_at",now).maybeSingle());
    const person=session?.biology_students;
    return person?.class_id===scope.slice(2)?{id:person.id,name:person.username}:null;
  }
  const session=read(await db.from("tomcat_student_sessions")
    .select("credential_version,tomcat_student_accounts(id,block,first_name,temporary_until,credential_version)")
    .eq("digest",digest).gt("expires_at",now).maybeSingle());
  const person=session?.tomcat_student_accounts;
  return person?.block===Number(scope.slice(2))&&!person.temporary_until&&person.credential_version===session.credential_version
    ?{id:person.id,name:person.first_name}:null;
}

async function designFor(scope:string,game:string){
  const biology=scope.startsWith("b:");
  if(Object.hasOwn(games,game)&&(!biology||game==="formulas"||game==="lock-in")){
    return biology?biologyGame(games[game]):games[game];
  }
  const id=game.startsWith("custom:")?game.slice(7):"";
  if(!uuid.test(id))return null;
  const query=db.from(biology?"biology_games":"tomcat_teacher_games").select("title,theme").eq("id",id);
  const custom=read(await query.eq(biology?"class_id":"block",biology?scope.slice(2):Number(scope.slice(2))).maybeSingle());
  return custom?customGame(custom.title,custom.theme,biology):null;
}

Deno.serve(async request=>{
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST"||(request.headers.has("origin")&&request.headers.get("origin")!==origin))
    return error(405,"Request unavailable.");
  try{
    const raw=await request.text();
    if(raw.length>9000)return error(413,"The submission is too long.");
    let body;try{body=JSON.parse(raw);}catch{return error(400,"Invalid request.");}
    const {scope,action,game}=body||{};
    if(typeof scope!=="string"||!(/^a:(1|3|4|5)$/.test(scope)||(scope.startsWith("b:")&&uuid.test(scope.slice(2))))||
       typeof game!=="string"||!["level","submit"].includes(action))
      return error(400,"Choose a class and game.");
    const person=await student(request,scope);
    if(!person)return error(401,"Sign in to your class before starting levels.");
    const design=await designFor(scope,game);
    if(!design)return error(404,"This game is unavailable for your class.");
    const state=(op:string,level=0,data={})=>db.rpc("classroom_campaign_step",{
      p_scope:scope,p_game:game,p_player:person.id,p_name:person.name,p_action:op,p_level:level,p_data:data
    }).then(read);
    const current=await state("read");
    if(current.blocked)return error(423,"Your teacher has paused or locked this game.");
    const level=body.level??Math.min(maxLevel,current.completed+1);
    if(!Number.isInteger(level)||level<1||level>maxLevel||level>current.completed+1)
      return error(409,"Finish the previous level first.");
    const {answers,hint,...task}=levelFor(design,level,scope.startsWith("b:"));
    if(action==="level")return reply(200,{task,completed:current.completed});
    if(current.completed>=level)return reply(200,{completed:current.completed,alreadyCleared:true});
    if(!Array.isArray(body.responses)||body.responses.length!==answers.length||
      body.responses.some((value:any)=>typeof value!=="string"||!value.trim()||value.length>60))
      return error(400,"Complete each response before submitting.");
    const wrong=answers.flatMap((answer:any,index:number)=>{
      const response=body.responses[index].trim();
      const correct=typeof answer==="number"?/^[+-]?\d+$/.test(response)&&Number(response)===answer:response===answer;
      return correct?[]:[index];
    });
    if(wrong.length)return reply(200,{completed:current.completed,wrong,hint});
    const written=task.written?(Array.isArray(body.written)?body.written.map((v:unknown)=>clean(v,1000)):[]):[];
    if(task.written&&(written.length!==task.written.length||written.some((entry:string)=>!entry)))
      return error(400,"Complete both explanations before submitting the project.");
    const result=await state("complete",level,{
      prompt:"Level "+level+" · "+task.zone+" · "+task.prompt,
      response:task.fields.map((field:any,index:number)=>field.label+": "+body.responses[index]).join("\n"),
      expected:answers.join(" · "),
      explanation:written.map((answer:string,index:number)=>task.written[index]+"\n"+answer).join("\n\n"),
      standard:task.standard
    });
    if(result.blocked)return error(423,"Your teacher has paused or locked this game.");
    return reply(200,{completed:result.completed,submittedForReview:!!task.written});
  }catch(error){
    console.error("Classroom campaign request failed",error instanceof Error?error.message:"Database error");
    return error(503,"Levels could not connect. Try again.");
  }
});
