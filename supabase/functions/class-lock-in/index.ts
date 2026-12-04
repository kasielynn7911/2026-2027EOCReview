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

async function teacher(req:Request,scope:string){
  const bio=scope.startsWith("b:");
  const credential=bio?req.headers.get("authorization")?.replace(/^Bearer /i,"")||"":req.headers.get("x-teacher-browser")||"";
  if(!token.test(credential))return false;
  const digest=await hash(credential),now=new Date().toISOString();
  if(bio)return Boolean(read(await db.from("biology_teacher_sessions").select("token_hash")
      .eq("token_hash",digest).gt("expires_at",now).maybeSingle()));
  const row=read(await db.from("tomcat_eoc_teacher_browser_access").select("focus_owner,focus_delegate")
    .eq("token_hash",digest).eq("kind","browser").gt("expires_at",now).maybeSingle());
  return Boolean(row?.focus_owner||row?.focus_delegate);
}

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

function plan(body:any){
  const title=clean(body.title,120),lesson=clean(body.lesson,24000),seconds=Number(body.seconds);
  if(!title||!Number.isInteger(seconds)||seconds<10||seconds>59||!Array.isArray(body.questions)||
    body.questions.length<1||body.questions.length>40)return null;
  const questions=body.questions.map((question:any)=>{
    const prompt=clean(question?.prompt,1800),choices=question?.choices?.map?.((value:unknown)=>clean(value,1000));
    const answer=question?.answer,standard=clean(question?.standard,90),explanation=clean(question?.explanation,1500);
    if(!prompt||choices?.length!==4||choices.some((value:string)=>!value)||new Set(choices).size!==4||
      !Number.isInteger(answer)||answer<0||answer>3)return null;
    return {prompt,choices,answer,standard,explanation};
  });
  return questions.some((question:any)=>!question)?null:{title,lesson,seconds,questions};
}

Deno.serve(async request=>{
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST"||(request.headers.has("origin")&&request.headers.get("origin")!==origin))
    return error(405,"Request unavailable.");
  try{
    const raw=await request.text();
    if(raw.length>220000)return error(413,"Choose a smaller lesson or question file.");
    let body;try{body=JSON.parse(raw);}catch{return error(400,"Invalid request.");}
    const {scope,action}=body||{};
    if(typeof scope!=="string"||!(/^a:(1|3|4|5)$/.test(scope)||(scope.startsWith("b:")&&uuid.test(scope.slice(2)))))
      return error(400,"Choose a class.");
    const forTeacher=body.teacher===true||action==="evidence";
    let person=null;
    if(forTeacher){
      if(!await teacher(request,scope))return error(401,"Sign in to the teacher dashboard.");
      if(!["status","save","start","open","pause","resume","reveal","next","finish","focus","freeze","rule","evidence"].includes(action))
        return error(400,"Choose a lesson action.");
    }else{
      if(!["status","join","answer","away"].includes(action))return error(400,"Choose a student action.");
      person=await student(request,scope);
      if(!person)return error(401,"Sign in to your class dashboard.");
    }
    if(action==="evidence"){
      const evidence=read(await db.from("classroom_game_answers")
        .select("prompt,correct,standard,classroom_game_players(name)").eq("scope",scope).eq("game","lock-in")
        .order("created_at",{ascending:false}).limit(2000));
      const names=new Map<string,number>();
      if(scope.startsWith("a:")){
        const accounts=read(await db.from("tomcat_student_accounts").select("first_name").eq("block",Number(scope.slice(2))));
        for(const account of accounts){
          const name=account.first_name.trim().toLowerCase();
          names.set(name,(names.get(name)||0)+1);
        }
      }
      const ambiguousNames=[...names].filter(([,count])=>count>1).map(([name])=>name);
      return reply(200,{ambiguousNames,evidence:evidence.map((row:any)=>({prompt:row.prompt,correct:row.correct,standard:row.standard,
        name:row.classroom_game_players?.name||"",activity:"Class Lock-In"}))});
    }
    let payload=body;
    if(action==="save"){
      payload=plan(body);
      if(!payload)return error(400,"Add a title and 1–40 questions, each with four distinct choices and a correct answer.");
    }
    if(["focus","freeze","rule"].includes(action)&&typeof body.value!=="boolean")
      return error(400,"Choose a control.");
    if(action==="freeze"&&(typeof body.player!=="string"||!uuid.test(body.player)))return error(400,"Choose a student.");
    if(action==="rule"&&!["locked","only"].includes(body.control))return error(400,"Choose lock or single-game mode.");
    if(action==="answer"&&(!Number.isInteger(body.choice)||body.choice<0||body.choice>3))
      return error(400,"Choose an answer.");
    const result=read(await db.rpc("class_lock_in_event",{p_scope:scope,p_action:action,
      p_player:person?.id||null,p_name:person?.name||null,p_data:payload}));
    return reply(result.error?409:200,result);
  }catch(error){
    console.error("Class Lock-In request failed", error instanceof Error?error.message:"Database error");
    return reply(503,{error:"Class Lock-In could not connect. Try again."});
  }
});
