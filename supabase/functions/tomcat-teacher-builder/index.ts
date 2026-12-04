import {createClient} from "npm:@supabase/supabase-js@2.49.1";

const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const openAI=Deno.env.get("DASHBOARD_OPENAI_API_KEY")||Deno.env.get("OPENAI_API_KEY");
const origin="https://kasielynn7911.github.io";
const headers={"Content-Type":"application/json","Access-Control-Allow-Origin":origin,
  "Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type,x-teacher-browser","Cache-Control":"no-store"};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
const blocks=[1,3,4,5];
const themes=["sprint","treasure","checkpoint","tower","reactor","hoops","escape","memory"];
const games="tomcat_teacher_games", profiles="tomcat_teacher_profiles";
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const clean=(v:unknown,n:number)=>typeof v==="string"?v.trim().slice(0,n):"";
const digest=async (v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),
  b=>b.toString(16).padStart(2,"0")).join("");
async function teacher(request:Request){
  const token=request.headers.get("x-teacher-browser")||"";
  if(!/^[a-f0-9]{64}$/.test(token))return null;
  const hash=await digest(token);
  const r=await db.from("tomcat_eoc_teacher_browser_access").select("focus_owner,focus_delegate").eq("token_hash",hash)
    .eq("kind","browser").gt("expires_at",new Date().toISOString()).maybeSingle();
  if(r.error)throw r.error;
  if(!r.data)return null;
  return r.data.focus_owner?"owner":r.data.focus_delegate?"wright":"browser:"+hash;
}
function requireQuestion(raw:any){
  const prompt=clean(raw?.prompt,500), standard=clean(raw?.standard,65);
  const choices=Array.isArray(raw?.choices)?raw.choices.map((v:unknown)=>clean(v,250)):[];
  const answer=raw?.answer;
  if(!prompt||choices.length!==4||choices.some(v=>!v)||new Set(choices).size!==4||
    !Number.isInteger(answer)||answer<0||answer>=4)return null;
  return {prompt,standard,choices,answer,explanation:clean(raw.explanation,550)};
}
function draft(raw:any){
  const title=clean(raw?.title,85);
  const theme=themes.includes(raw?.theme)?raw.theme:"sprint";
  const questions=Array.isArray(raw?.questions)?raw.questions.map(requireQuestion):[];
  return title&&questions.length>=1&&questions.length<=60&&questions.every(Boolean)?{title,theme,questions}:null;
}
const schema={type:"object",additionalProperties:false,required:["title","theme","questions"],properties:{
  title:{type:"string"},theme:{type:"string",enum:themes},questions:{type:"array",items:{type:"object",
    additionalProperties:false,required:["prompt","standard","choices","answer","explanation"],properties:{
      prompt:{type:"string"},standard:{type:"string"},choices:{type:"array",items:{type:"string"}},answer:{type:"integer"},explanation:{type:"string"}
    }}}
}};

Deno.serve(async request=>{
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST"||(request.headers.get("origin")&&request.headers.get("origin")!==origin))return reply(405,{error:"Request unavailable."});
  try{
    const raw=await request.text();
    if(raw.length>180000)return reply(413,{error:"This activity is too large."});
    let body;
    try{body=JSON.parse(raw);}catch{return reply(400,{error:"Invalid request."});}
    const {action,block,id}=body||{};
    if(["catalog","play","answer"].includes(action)){
      if(!blocks.includes(block))return reply(400,{error:"Open your class page first."});
      if(action==="catalog"){
        const r=await db.from(games).select("id,title,theme").eq("block",block).order("updated_at",{ascending:false});
        if(r.error)throw r.error;
        return reply(200,{games:r.data});
      }
      const lock=await db.from("tomcat_winter_classes").select("state").eq("block",block).single();
      if(lock.error)throw lock.error;
      if(lock.data?.state?.gamesLocked)return reply(423,{error:"Games are locked for this class."});
      if(typeof id!=="string"||!uuid.test(id))return reply(404,{error:"This game is unavailable."});
      const gameKey="custom:"+id;
      const control=await db.from("classroom_game_rules").select("game,locked,paused,only_game").eq("scope","a:"+block).in("game",["*",gameKey]);
      if(control.error)throw control.error;
      const individual=control.data.find(row=>row.game===gameKey);
      const single=control.data.find(row=>row.game==="*")?.only_game;
      if(individual?.locked||individual?.paused||(single&&single!==gameKey))
        return reply(423,{error:"Your teacher has paused or locked this game."});
      const r=await db.from(games).select("id,title,theme,questions").eq("block",block).eq("id",id).maybeSingle();
      if(r.error)throw r.error;
      if(!r.data)return reply(404,{error:"This game is unavailable for this block."});
      const data=r.data;
      if(action==="play")return reply(200,{id:data.id,title:data.title,theme:data.theme,total:data.questions.length,
        questions:data.questions.map(({prompt,choices,standard}:any)=>({prompt,choices,standard}))});
      if(!Number.isInteger(body.index)||body.index<0||body.index>=data.questions.length)
        return reply(400,{error:"Choose a question."});
      const item=data.questions[body.index];
      const right=item.answer;
      if(!Number.isInteger(body.choice)||body.choice<0||body.choice>3)return reply(400,{error:"Choose an answer."});
      return reply(200,{correct:body.choice===right,expected:item.choices[right],explanation:item.explanation});
    }
    const workspace=await teacher(request);
    if(!workspace)return reply(401,{error:"Sign in to your teacher dashboard."});
    if(action==="library"){
      const [profile,list]=await Promise.all([
        db.from(profiles).select("display_name").eq("workspace",workspace).maybeSingle(),
        db.from(games).select("id,title,theme,block,questions,standards").eq("workspace",workspace).order("updated_at",{ascending:false}).limit(80)
      ]);
      if(profile.error||list.error)throw profile.error||list.error;
      return reply(200,{name:profile.data?.display_name||"",games:list.data,ai:Boolean(openAI),archive:workspace==="owner"});
    }
    if(action==="profile"){
      const display_name=clean(body.name,60);
      if(!display_name)return reply(400,{error:"Enter your display name."});
      const r=await db.from(profiles).upsert({workspace,display_name});
      if(r.error)throw r.error;
      return reply(200,{name:display_name});
    }
    if(action==="save"){
      const game=draft(body.game);
      if(!game||!(block===null||blocks.includes(block)))return reply(400,{error:"Enter a title and at least one complete question."});
      const values={...game,standards:clean(body.standards,12000),workspace,block,updated_at:new Date().toISOString()};
      const pending=typeof id==="string"&&uuid.test(id)?
        db.from(games).update(values).eq("id",id).eq("workspace",workspace):
        db.from(games).insert(values);
      const r=await pending.select("id").maybeSingle();
      if(r.error)throw r.error;
      return r.data?reply(200,r.data):reply(404,{error:"This game was not found in your library."});
    }
    if(["archives","archive","archive_download"].includes(action)){
      if(workspace!=="owner")return reply(403,{error:"Class archiving requires the owner sign-in."});
      if(action==="archives"){
        const r=await db.from("tomcat_class_archives").select("id,block,term,archived_at,counts").order("archived_at",{ascending:false}).limit(120);
        if(r.error)throw r.error;
        return reply(200,{archives:r.data});
      }
      if(action==="archive_download"){
        if(typeof id!=="string"||!uuid.test(id))return reply(400,{error:"Choose an archive."});
        const r=await db.from("tomcat_class_archives").select("*").eq("id",id).maybeSingle();
        if(r.error)throw r.error;
        return r.data?reply(200,r.data):reply(404,{error:"Archive not found."});
      }
      const term=clean(body.term,65);
      if(!blocks.includes(block)||!term||body.confirm!=="ARCHIVE")return reply(400,{error:"Choose a block, enter the semester name and confirm."});
      const r=await db.rpc("tomcat_archive_block",{p_block:block,p_term:term});
      if(r.error)throw r.error;
      return reply(200,{id:r.data});
    }
    if(action==="generate"){
      if(!openAI)return reply(503,{error:"AI generation needs a server-side OpenAI connection. You can still build or import questions."});
      const instruction=clean(body.instruction,3500), standards=clean(body.standards,1800);
      const count=Math.max(1,Math.min(20,Number(body.count)||8));
      if(!instruction)return reply(400,{error:"Describe the game you want."});
      const limited=await db.rpc("tomcat_student_count",{p_key:await digest("teacher-ai:"+workspace),p_cap:8});
      if(limited.error)throw limited.error;
      if(!limited.data)return reply(429,{error:"Try AI generation again in a few minutes."});
      const provider=await fetch("https://api.openai.com/v1/responses",{method:"POST",signal:AbortSignal.timeout(32000),
        headers:{Authorization:"Bearer "+openAI,"Content-Type":"application/json"},body:JSON.stringify({
        model:Deno.env.get("DASHBOARD_OPENAI_MODEL")||"gpt-4.1-mini",store:false,max_output_tokens:6500,
        input:[
          {role:"system",content:"Create a teacher-editable multiple-choice practice game. Use exactly four distinct choices, a zero-based correct index and a short, accurate explanation. Follow requested grade, subject, accessibility, difficulty, standards and theme. Never invent official standards codes. Return only the structured game. Do not generate or execute code."},
          {role:"user",content:JSON.stringify({instruction,standards,count,previous:draft(body.previous)})}
        ],text:{format:{type:"json_schema",name:"class_game",strict:true,schema}}
      })});
      if(!provider.ok)return reply(502,{error:"The AI connection could not generate a draft. Try again or use your uploaded questions."});
      const output=await provider.json();
      const text=output.output?.flatMap((item:any)=>item.content||[]).find((item:any)=>item.type==="output_text")?.text;
      let result;
      try{result=draft(JSON.parse(text||""));}catch{}
      return result?reply(200,{game:result}):reply(422,{error:"The assistant returned an incomplete draft. Try a more specific request."});
    }
    return reply(400,{error:"Unknown action."});
  }catch{
    return reply(503,{error:"Game Builder is temporarily unavailable."});
  }
});
