import {createClient} from "npm:@supabase/supabase-js@2.49.1";

const db=createClient(Deno.env.get("SUPABASE_URL") || "",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "");
const origin="https://kasielynn7911.github.io";
const headers={"Content-Type":"application/json","Access-Control-Allow-Origin":origin,
  "Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type,authorization","Cache-Control":"no-store"};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
const fail=(status:number,error:string)=>reply(status,{error});
const text=(value:unknown,max:number)=>typeof value==="string"?value.trim().slice(0,max):"";
const uuid=(value:unknown)=>typeof value==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const themes=["sprint","treasure","checkpoint","tower","reactor","hoops","escape","memory"];
const encode=(a:ArrayBuffer|Uint8Array)=>Array.from(new Uint8Array(a),b=>b.toString(16).padStart(2,"0")).join("");
const random=(size:number)=>encode(crypto.getRandomValues(new Uint8Array(size)));
const utf8=new TextEncoder();
const digest=async (value:string)=>encode(await crypto.subtle.digest("SHA-256",utf8.encode(value)));
const validToken=(value:unknown):value is string=>typeof value==="string"&&/^[a-f0-9]{64}$/.test(value);
const bearer=(req:Request)=>req.headers.get("authorization")?.replace(/^Bearer /i,"")||"";
const date=()=>new Date().toISOString();
function checked(result:any){
  if(result.error)throw result.error;
  return result.data;
}
async function auth(req:Request,teacher=false){
  const token=bearer(req);
  if(!validToken(token))return null;
  return checked(await db.from(teacher?"biology_teacher_sessions":"biology_student_sessions")
    .select(teacher?"token_hash":"student_id,biology_students(id, username, class_id)").eq("token_hash",await digest(token))
    .gt("expires_at",date()).maybeSingle());
}
async function passwordHash(password:string,salt:string){
  const key=await crypto.subtle.importKey("raw",utf8.encode(password),"PBKDF2",false,["deriveBits"]);
  return encode(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:utf8.encode(salt),iterations:600000},key,256));
}
function equals(a:string,b:string){
  let diff=a.length^b.length;
  for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
function draft(game:any){
  const title=text(game?.title,85),theme=themes.includes(game?.theme)?game.theme:"sprint";
  if(!title||!Array.isArray(game?.questions)||!game.questions.length||game.questions.length>60)return null;
  const questions=game.questions.map((item:any)=>{
    const prompt=text(item?.prompt,500), choices=Array.isArray(item?.choices)?item.choices.map((c:unknown)=>text(c,250)):[];
    if(!prompt||choices.length!==4||choices.some((c:string)=>!c)||new Set(choices).size!==4||
      !Number.isInteger(item.answer)||item.answer<0||item.answer>3)return null;
    return {prompt,choices,answer:item.answer,standard:text(item.standard,65),explanation:text(item.explanation,550)};
  });
  return questions.every(Boolean)?{title,theme,questions}:null;
}
const classes=()=>db.from("biology_classes").select("id,name").order("name");
const publicActions=new Set(["catalog","register","login","play","answer","student_logout","change_password","activity_tick"]);

Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST"||(req.headers.has("origin")&&req.headers.get("origin")!==origin))return fail(405,"Request unavailable.");
  try{
    const raw=await req.text();
    if(raw.length>180000)return fail(413,"This request is too large.");
    let body;
    try{body=JSON.parse(raw);}catch{return fail(400,"Invalid request.");}
    const {action,classId,id}=body||{};
    if(action==="activate"){
      if(!validToken(body.setup))return fail(400,"Use your private teacher setup link.");
      const token=random(32);
      const success=checked(await db.rpc("biology_redeem",{p_setup_hash:await digest(body.setup),p_session_hash:await digest(token)}));
      return success?reply(200,{token}):fail(403,"This private setup link is expired or has already been used.");
    }
    if(publicActions.has(action)){
      if(!uuid(classId))return fail(404,"Open your Biology class link.");
      if(action==="catalog"){
        const classroom=checked(await db.from("biology_classes").select("name").eq("id",classId).maybeSingle());
        if(!classroom)return fail(404,"This Biology class is unavailable.");
        const games=checked(await db.from("biology_games").select("id,title,theme").eq("class_id",classId).order("updated_at",{ascending:false}));
        return reply(200,{name:classroom.name,games});
      }
      if(action==="register"||action==="login"){
        const username=text(body.username,25).toLowerCase();
        const password=typeof body.password==="string"?body.password:"";
        if(!/^[a-z0-9_.-]{3,24}$/.test(username)||password.length<10||password.length>128)
          return fail(400,"Use a username with 3–24 letters, numbers, periods, underscores or hyphens, and a password with 10–128 characters.");
        const rate=await db.rpc("tomcat_student_count",{p_key:await digest("biology:"+classId+":"+username),p_cap:12});
        if(!checked(rate))return fail(429,"Too many attempts. Try again in a few minutes.");
        const existing=checked(await db.from("biology_students").select("id,password_hash,salt").eq("class_id",classId).eq("username",username).maybeSingle());
        let studentId=existing?.id;
        if(action==="register"){
          if(existing)return fail(409,"That username is taken in this class.");
          const salt=random(24);
          const result=await db.from("biology_students").insert({class_id:classId,username,salt,password_hash:await passwordHash(password,salt)}).select("id").single();
          if(result.error?.code==="23505")return fail(409,"That username is taken in this class.");
          studentId=checked(result).id;
        }else{
          const hash=await passwordHash(password,existing?.salt||"unknown-student-salt");
          if(!existing||!equals(hash,existing.password_hash))return fail(401,"That username and password did not match.");
        }
        const token=random(32);
        checked(await db.from("biology_student_sessions").insert({token_hash:await digest(token),student_id:studentId}));
        return reply(200,{token,username});
      }
      const session=await auth(req);
      const student=session?.biology_students;
      if(!student||student.class_id!==classId)return fail(401,"Sign in to your account for this class.");
      if(action==="activity_tick"){
        checked(await db.rpc("record_classroom_student_time",{p_scope:"b:"+classId,p_student:student.id,p_name:student.username}));
        return reply(200,{ok:true});
      }
      if(action==="student_logout"){
        checked(await db.from("biology_student_sessions").delete().eq("token_hash",await digest(bearer(req))));
        return reply(200,{ok:true});
      }
      if(action==="change_password"){
        const password=typeof body.password==="string"?body.password:"";
        if(password.length<10||password.length>128)return fail(400,"Choose a password with 10–128 characters.");
        const current=typeof body.current==="string"?body.current:"";
        if(!current||current.length>128)return fail(400,"Enter your current password.");
        const account=checked(await db.from("biology_students").select("salt,password_hash").eq("id",student.id).single());
        if(!equals(await passwordHash(current,account.salt),account.password_hash))return fail(403,"Your current password did not match.");
        const salt=random(24);
        checked(await db.from("biology_students").update({salt,password_hash:await passwordHash(password,salt)}).eq("id",student.id));
        checked(await db.from("biology_student_sessions").delete().eq("student_id",student.id).neq("token_hash",await digest(bearer(req))));
        return reply(200,{ok:true});
      }
      if(!uuid(id))return fail(404,"Choose a game.");
      const game=checked(await db.from("biology_games").select("id,title,theme,questions,updated_at").eq("id",id).eq("class_id",classId).maybeSingle());
      if(!game)return fail(404,"This game is unavailable in your class.");
      const scope="b:"+classId, gameKey="custom:"+id;
      const [gameRules,freeze]=await Promise.all([
        db.from("classroom_game_rules").select("game,locked,paused,only_game").eq("scope",scope).in("game",["*",gameKey]),
        db.from("classroom_game_players").select("frozen").eq("scope",scope).eq("game",gameKey).eq("player",student.id).maybeSingle()
      ]);
      const policies=checked(gameRules), own=policies.find((row:any)=>row.game===gameKey);
      const only=policies.find((row:any)=>row.game==="*")?.only_game;
      if(own?.locked||own?.paused||(only&&only!==gameKey)||checked(freeze)?.frozen)
        return fail(423,"Your teacher has paused or locked this game.");
      checked(await db.from("classroom_game_players").upsert({scope,game:gameKey,player:student.id,name:student.username,touched:date()},
        {onConflict:"scope,game,player"}));
      const rowFilter=(query:any)=>query.eq("student_id",student.id).eq("game_id",id).eq("game_version",game.updated_at);
      if(action==="play"){
        const answers=checked(await rowFilter(db.from("biology_answers").select("question_index,choice,correct")).order("question_index"));
        return reply(200,{title:game.title,theme:game.theme,version:game.updated_at,username:student.username,answers,
          questions:game.questions.map(({prompt,choices}:any)=>({prompt,choices}))});
      }
      if(body.version!==game.updated_at)return fail(409,"Your teacher updated the game. Reopen it for the latest version.");
      const {index,choice}=body;
      if(!Number.isInteger(index)||index<0||index>=game.questions.length||!Number.isInteger(choice)||choice<0||choice>3)
        return fail(400,"Choose a valid answer.");
      const question=game.questions[index];
      checked(await db.from("biology_answers").upsert({student_id:student.id,game_id:id,game_version:game.updated_at,
        question_index:index,choice,correct:question.answer===choice},{onConflict:"student_id,game_id,game_version,question_index",ignoreDuplicates:true}));
      const saved=checked(await rowFilter(db.from("biology_answers").select("choice,correct")).eq("question_index",index).single());
      checked(await db.from("classroom_game_answers").upsert({
        scope,game:gameKey,player:student.id,attempt:game.updated_at+":"+index,prompt:question.prompt,
        response:question.choices[saved.choice],expected:question.choices[question.answer],standard:question.standard,correct:saved.correct
      },{onConflict:"scope,game,player,attempt",ignoreDuplicates:true}));
      return reply(200,{choice:saved.choice,correct:saved.correct,expected:question.choices[question.answer],explanation:question.explanation});
    }
    if(!await auth(req,true))return fail(401,"Open your private Biology teacher dashboard.");
    if(action==="new_setup"){
      const setup=random(32);
      checked(await db.from("biology_teacher").update({setup_hash:await digest(setup),setup_expires:new Date(Date.now()+86400000).toISOString()}).eq("id",true));
      return reply(200,{setup});
    }
    if(action==="teacher_logout"){
      checked(await db.from("biology_teacher_sessions").delete().eq("token_hash",await digest(bearer(req))));
      return reply(200,{ok:true});
    }
    if(action==="library"){
      const [profile,roster,games]=await Promise.all([db.from("biology_teacher").select("name,standards").single(),classes(),
        db.from("biology_games").select("id,title,theme,questions,standards,class_id").order("updated_at",{ascending:false}).limit(100)]);
      const config=checked(profile);
      return reply(200,{name:config.name,standards:config.standards,classes:checked(roster),ai:false,archive:false,
        games:checked(games).map(({class_id,...game}:any)=>({...game,block:class_id}))});
    }
    if(action==="profile"||action==="standards"){
      const name=text(body.name,60);
      if(action==="profile"&&!name)return fail(400,"Enter a display name.");
      const values=action==="profile"?{name}:{standards:text(body.standards,12000)};
      checked(await db.from("biology_teacher").update(values).eq("id",true));
      return reply(200,values);
    }
    if(action==="create_class"){
      const name=text(body.name,60);
      if(!name)return fail(400,"Enter a class name.");
      const result=await db.from("biology_classes").insert({name}).select("id,name").single();
      if(result.error?.code==="23505")return fail(409,"A class already uses that name.");
      return reply(200,{classroom:checked(result)});
    }
    if(action==="save"){
      const game=draft(body.game);
      if(!game||!(body.block===null||uuid(body.block)))return fail(400,"Enter a game title and at least one complete question.");
      const fields={...game,class_id:body.block,standards:text(body.standards,12000)};
      if(uuid(id)){
        const prior=checked(await db.from("biology_games").select("questions,updated_at").eq("id",id).maybeSingle());
        if(!prior)return fail(404,"Game not found.");
        const changed=prior.questions.length!==game.questions.length||game.questions.some((q:any,i:number)=>{
          const p=prior.questions[i];
          return q.prompt!==p.prompt||q.answer!==p.answer||JSON.stringify(q.choices)!==JSON.stringify(p.choices);
        });
        return reply(200,checked(await db.from("biology_games").update({...fields,updated_at:changed?date():prior.updated_at}).eq("id",id).select("id").single()));
      }
      return reply(200,checked(await db.from("biology_games").insert(fields).select("id").single()));
    }
    if((action==="results"||action==="reset_password")&&!uuid(classId))return fail(400,"Select a Biology class.");
    if(action==="results"){
      const [roster,assigned]=await Promise.all([
        db.from("biology_students").select("id,username").eq("class_id",classId).order("username"),
        db.from("biology_games").select("id,title,questions,updated_at").eq("class_id",classId)
      ]);
      const students=checked(roster), games=checked(assigned);
      const totals=new Map(games.map((g:any)=>[g.id,g]));
      const results=new Map();
      for(let offset=0;games.length;offset+=500){
        const rows=checked(await db.from("biology_answers").select("game_id,student_id,game_version,question_index,correct,biology_students!inner(username,class_id)")
          .eq("biology_students.class_id",classId).order("student_id").order("game_id").order("game_version").order("question_index").range(offset,offset+499));
        for(const row of rows){
          const game:any=totals.get(row.game_id);
          if(!game||game.updated_at!==row.game_version)continue;
          const key=row.student_id+":"+row.game_id;
          const summary=results.get(key)||{username:row.biology_students.username,game:game.title,answered:0,correct:0,total:game.questions.length};
          summary.answered++;if(row.correct)summary.correct++;
          results.set(key,summary);
        }
        if(rows.length<500)break;
      }
      return reply(200,{students,results:[...results.values()]});
    }
    if(action==="reset_password"){
      if(!uuid(id))return fail(400,"Choose a student account.");
      const temporary=random(10),salt=random(24);
      const result=checked(await db.from("biology_students").update({salt,password_hash:await passwordHash(temporary,salt)})
        .eq("id",id).eq("class_id",classId).select("id").maybeSingle());
      if(!result)return fail(404,"Student account not found.");
      checked(await db.from("biology_student_sessions").delete().eq("student_id",id));
      return reply(200,{password:temporary});
    }
    return fail(400,"Unknown request.");
  }catch{
    return fail(503,"Biology Classroom could not complete that request. Try again.");
  }
});
