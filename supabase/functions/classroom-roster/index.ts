import {createClient} from "npm:@supabase/supabase-js@2.49.1";
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const origin="https://kasielynn7911.github.io";
const headers={
  "Content-Type":"application/json",
  "Cache-Control":"no-store",
  "Access-Control-Allow-Origin":origin,
  "Access-Control-Allow-Headers":"content-type, authorization, x-teacher-browser",
  "Access-Control-Allow-Methods":"POST, OPTIONS"
};
const roster="classroom_roster_names",assignments="classroom_makeup_files",recipients="classroom_makeup_recipients";
const bucket=()=>db.storage.from("classroom-makeup");
const maximum=15*1024*1024;
const tokenPattern=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const namePattern=/^[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*(?: [\p{L}]\.?)?$/u;
const now=()=>new Date().toISOString();
const hex=(bytes:Uint8Array)=>Array.from(bytes,n=>n.toString(16).padStart(2,"0")).join("");
const digest=async(token:string)=>hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))));
const isBio=(scope:string)=>scope.startsWith("b:");
const validScope=(scope:unknown):scope is string=>typeof scope==="string"&&(/^a:[1345]$/.test(scope)||isBio(scope)&&uuid.test(scope.slice(2)));
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{headers,status});
const fail=(error:string,status=400)=>reply({error},status);
function take(result:any){
  if(result.error)throw result.error;
  return result.data;
}
async function springIsActive(){
  return Boolean(take(await db.from("classroom_spring_cutover").select("term_start")
    .eq("term_start","2027-01-04").maybeSingle()));
}
async function teacherFor(scope:string,hash:string){
  if(isBio(scope)){
    const session=take(await db.from("biology_teacher_sessions").select("expires_at").eq("token_hash",hash)
      .gt("expires_at",now()).maybeSingle());
    return session?{owner:true,expires:session.expires_at,hash}:null;
  }
  const session=take(await db.from("tomcat_eoc_teacher_browser_access").select("focus_owner,focus_delegate,expires_at")
    .eq("token_hash",hash).eq("kind","browser").gt("expires_at",now()).maybeSingle());
  return session?.focus_owner||session?.focus_delegate?{owner:Boolean(session.focus_owner),expires:session.expires_at,hash}:null;
}
async function studentFor(scope:string,hash:string){
  if(isBio(scope)){
    const session=take(await db.from("biology_student_sessions").select("biology_students(id,class_id,username)")
      .eq("token_hash",hash).gt("expires_at",now()).maybeSingle());
    const student=session?.biology_students;
    return student?.class_id===scope.slice(2)?{id:student.id,name:student.username}:null;
  }
  const session=take(await db.from("tomcat_student_sessions")
    .select("credential_version,tomcat_student_accounts(id,first_name,block,credential_version,temporary_until)")
    .eq("digest",hash).gt("expires_at",now()).maybeSingle());
  const student=session?.tomcat_student_accounts;
  return student&&student.block===Number(scope.slice(2))&&student.credential_version===session.credential_version&&
    !(student.temporary_until&&Date.parse(student.temporary_until)<=Date.now())?{id:student.id,name:student.first_name}:null;
}

const assignmentFields="id,title,directions,missed_on,filename,posted_at,digital_url,game_key";
const algebraGames=new Set(["facts","formulas","court","rescue","chess","obby","midnight-coaster",
  "coaster","flag","escape","rally","case","battleship","vault","patient"]);
async function customGames(scope:string,id?:string){
  const bio=isBio(scope);
  let query=db.from(bio?"biology_games":"tomcat_teacher_games").select("id,title")
    .eq(bio?"class_id":"block",bio?scope.slice(2):Number(scope.slice(2)));
  if(id)query=query.eq("id",id);
  return take(await query.order("title"));
}
function secureLink(input:string){
  if(!input||input.length>2048)return null;
  try{
    const url=new URL(input);
    return url.protocol==="https:"&&url.hostname&&!url.username&&!url.password?url.href:null;
  }catch{return null;}
}
function rosterName(input:unknown){
  return typeof input==="string"?input.trim().normalize("NFC").replace(/\s+/g," "):"";
}
function publicRoster(row:any){return {id:row.id,name:row.name,linked:Boolean(row.student)};}
async function classAccounts(scope:string){
  const bio=isBio(scope);
  const accounts=take(await db.from(bio?"biology_students":"tomcat_student_accounts")
    .select(bio?"id,username":"id,first_name,username").eq(bio?"class_id":"block",bio?scope.slice(2):Number(scope.slice(2))).limit(1000));
  const counts=new Map();
  for(const account of accounts){
    const name=account.first_name||account.username;
    counts.set(name.toLowerCase(),(counts.get(name.toLowerCase())||0)+1);
  }
  return accounts.map((account:any)=>{
    const name=account.first_name||account.username;
    return {id:account.id,name,label:counts.get(name.toLowerCase())>1?name+" ("+account.username+")":name};
  }).sort((a:any,b:any)=>a.label.localeCompare(b.label));
}
async function rosterForAccount(scope:string,account:any){
  const existing=await db.from(roster).select("id").eq("scope",scope).eq("student",account.id).is("archived_at",null).maybeSingle().then(take);
  if(existing)return existing.id;
  const insert=await db.from(roster).insert({scope,student:account.id,name:account.name,name_key:"account:"+account.id}).select("id").single();
  if(insert.error?.code==="23505"){
    const concurrent=take(await db.from(roster).select("id").eq("scope",scope).eq("student",account.id).is("archived_at",null).maybeSingle());
    if(concurrent)return concurrent.id;
  }
  return take(insert).id;
}
async function connect(scope:string,id:unknown,account:unknown){
  if(typeof id!=="string"||!uuid.test(id)||typeof account!=="string"||!uuid.test(account))return fail("Choose a roster entry and an existing class account.");
  if(!(await classAccounts(scope)).some((person:any)=>person.id===account))return fail("Choose an account in this class.");
  const result=await db.from(roster).update({student:account,link_digest:null,link_expires:null})
    .eq("scope",scope).eq("id",id).is("archived_at",null).is("student",null).select("id").maybeSingle();
  if(result.error?.code==="23505")return fail("This account is already on the roster.",409);
  return take(result)?reply({linked:true}):fail("This entry has already been linked or archived.",409);
}
async function teacherList(scope:string,showSpring:boolean){
  const [names,recent,accounts,games]=await Promise.all([
    db.from(roster).select("id,name,student").eq("scope",scope).is("archived_at",null).order("name").then(take),
    db.from(assignments).select(assignmentFields+",classroom_makeup_recipients(roster)")
      .eq("scope",scope).order("posted_at",{ascending:false}).limit(100).then(take),
    classAccounts(scope),
    customGames(scope)
  ]);
  const current=new Map(names.map((row:any)=>[row.id,row.name]));
  const files=recent.flatMap((file:any)=>{
    const studentNames=file.classroom_makeup_recipients.flatMap(({roster}:any)=>current.has(roster)?[current.get(roster)]:[]);
    if(!studentNames.length)return [];
    const {classroom_makeup_recipients:_,...metadata}=file;
    return [{...metadata,studentNames}];
  });
  const linked=new Set(names.flatMap((row:any)=>row.student?[row.student]:[]));
  const labels=new Map(accounts.map((account:any)=>[account.id,account.label]));
  const spring=showSpring&&!await springIsActive()?await db.from("classroom_spring_roster").select("name")
    .eq("scope",scope).eq("start_on","2027-01-04").order("position").then(take):undefined;
  return reply({roster:names.map((row:any)=>({...publicRoster(row),label:labels.get(row.student)||row.name})),
    accounts:accounts.filter((account:any)=>!linked.has(account.id)),assignments:files,spring,games});
}
async function writeName(scope:string,input:unknown,id?:unknown){
  const name=rosterName(input);
  if(name.length>40||!namePattern.test(name))return fail("Enter a first name or nickname. You can add one last initial.");
  const fields={name,name_key:name.toLowerCase().replace(/\.$/,"")};
  const query=typeof id==="string"&&uuid.test(id)?
    db.from(roster).update(fields).eq("scope",scope).eq("id",id).is("archived_at",null):
    id===undefined?db.from(roster).insert({scope,...fields}):null;
  if(!query)return fail("Choose a roster name to rename.");
  const result=await query.select("id,name,student").maybeSingle();
  if(result.error?.code==="23505")return fail("That name is already on this roster. Use a different nickname or last initial.",409);
  const row=take(result);
  return row?reply({entry:publicRoster(row)}):fail("This roster entry is no longer active.",404);
}
async function studentFile(scope:string,student:string,id?:string){
  const person=take(await db.from(roster).select("id").eq("scope",scope).eq("student",student).is("archived_at",null).maybeSingle());
  if(!person)return id?fail("This file is unavailable.",404):reply({linked:false,assignments:[]});
  if(!id){
    const rows=take(await db.from(assignments).select(assignmentFields+",classroom_makeup_recipients!inner(roster)")
      .eq("scope",scope).eq("classroom_makeup_recipients.roster",person.id)
      .order("posted_at",{ascending:false}).limit(100));
    return reply({linked:true,assignments:rows.map(({classroom_makeup_recipients:_,...metadata}:any)=>metadata)});
  }
  const row=take(await db.from(recipients).select("classroom_makeup_files!inner(filename,object_path)")
    .eq("scope",scope).eq("roster",person.id).eq("assignment",id).maybeSingle())?.classroom_makeup_files;
  if(!row?.object_path||!row.filename)return fail("This file is unavailable.",404);
  const link=take(await bucket().createSignedUrl(row.object_path,60,{download:row.filename}));
  return reply({url:link.signedUrl});
}

async function upload(scope:string,req:Request){
  const size=Number(req.headers.get("content-length"));
  if(size>maximum+65536)return fail("Choose a file up to 15 MB.",413);
  let form;
  try{form=await req.formData();}catch{return fail("Choose a file and try the upload again.");}
  const file=form.get("file"),id=form.get("id"),title=String(form.get("title")||"").trim();
  const kind=String(form.get("kind")||"file");
  const digitalUrl=kind==="link"?secureLink(String(form.get("digital_url")||"").trim()):null;
  let gameKey=kind==="game"?String(form.get("game_key")||""):null;
  const directions=String(form.get("directions")||"").trim(),date=String(form.get("date")||"");
  const day=Date.parse(date+"T00:00:00Z");
  const students=[...new Set(form.getAll("recipient"))];
  const accounts=[...new Set(form.getAll("account"))];
  if(typeof id!=="string"||!uuid.test(id)||!title||title.length>100||directions.length>2000||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==date){
    return fail("Enter a title, a date, and up to 2,000 characters of directions.");
  }
  if(!students.length&&!accounts.length||students.length+accounts.length>100||[...students,...accounts].some(student=>typeof student!=="string"||!uuid.test(student))){
    return fail("Select between 1 and 100 students from the roster.");
  }
  if(!["file","link","game"].includes(kind))return fail("Choose a file, a digital assignment link, or a game.");
  if(kind==="file"&&(!(file instanceof File)||!file.size||file.size>maximum))return fail("Choose a nonempty file up to 15 MB.",413);
  if(kind==="link"&&!digitalUrl)return fail("Enter a valid HTTPS link students can open.");
  const already=await db.from(assignments).select("id").eq("scope",scope).eq("id",id).maybeSingle().then(take);
  if(already)return reply({assigned:true});
  if(gameKey==="races"&&!isBio(scope)){
    const code=String(form.get("race_code")||"").trim().toUpperCase();
    const block=Number(scope.slice(2));
    if(!/^[A-F0-9]{8}$/.test(code)||!take(await db.from("tomcat_race_rooms").select("code")
      .eq("block",block===5?0:block).eq("code",code).maybeSingle())){
      return fail("Enter a race room code for this class.");
    }
    gameKey="races:"+code;
  }else if(gameKey!==null){
    const customId=gameKey.startsWith("custom:")?gameKey.slice(7):"";
    const available=customId?uuid.test(customId)&&(await customGames(scope,customId)).length===1:
      isBio(scope)?gameKey==="formulas":algebraGames.has(gameKey);
    if(!available)return fail("Choose a game available in this class.");
  }
  const people=students.length?take(await db.from(roster).select("id").eq("scope",scope).is("archived_at",null).in("id",students)):[];
  if(people.length!==students.length)return fail("Choose active students in this class.",409);
  const available=accounts.length?(await classAccounts(scope)).filter((person:any)=>accounts.includes(person.id)):[];
  if(available.length!==accounts.length)return fail("Choose accounts in this class.",409);
  const linked=await Promise.all(available.map((account:any)=>rosterForAccount(scope,account)));
  const targets=[...new Set([...students,...linked])];
  let filename:string|null=null,path:string|null=null;
  if(kind==="file"&&file instanceof File){
    filename=file.name.replace(/[/\\\u0000-\u001f\u007f"<>]/g,"_").slice(0,160)||"make-up-work";
    const bytes=new Uint8Array(await file.arrayBuffer());
    const folder=scope.replace(":","_")+"/"+id;
    const object=hex(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)));
    path=folder+"/"+object;
    const stored=await bucket().upload(path,bytes,{contentType:"application/octet-stream",upsert:false});
    if(stored.error){
      const prior=take(await bucket().list(folder,{search:object,limit:10}));
      if(!prior.some((item:any)=>item.name===object))throw stored.error;
    }
  }
  const result=await db.rpc("classroom_publish_makeup_item",{p_scope:scope,p_id:id,p_title:title,p_directions:directions,
    p_missed_on:date,p_filename:filename,p_path:path,p_recipients:targets,p_url:digitalUrl,p_game:gameKey});
  if(result.error?.code==="22023"){
    // This rejection happens before either the assignment or its recipients is written.
    if(path)await bucket().remove([path]);
    return fail(result.error.message,409);
  }
  take(result);
  return reply({assigned:true});
}

Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST"||(req.headers.has("origin")&&req.headers.get("origin")!==origin))return fail("Use your Project Dashboard link.",405);
  try{
    const url=new URL(req.url);
    const sending=url.searchParams.get("action")==="upload";
    let body;
    if(sending)body={scope:url.searchParams.get("scope"),action:"upload"};
    else{
      const raw=await req.text();
      if(raw.length>14000)return fail("This request is too large.",413);
      try{body=JSON.parse(raw);}catch{return fail("Invalid request.");}
    }
    const {scope,action,id}=body||{};
    if(action==="spring_status")return reply({active:await springIsActive()});
    if(!validScope(scope))return fail("Choose a class.");
    const teacher=["teacher","add","rename","connect","upload"].includes(action);
    if(!teacher&&!["student","download"].includes(action))return fail("Choose a roster or make-up work action.");
    const token=teacher&&!isBio(scope)?req.headers.get("x-teacher-browser")||"":req.headers.get("authorization")?.replace(/^Bearer /i,"")||"";
    if(!tokenPattern.test(token))return fail("Sign in to continue.",401);
    const hash=await digest(token);
    if(teacher){
      const session=await teacherFor(scope,hash);
      if(!session)return fail("Sign in to your teacher dashboard.",401);
      if(isBio(scope)&&!take(await db.from("biology_classes").select("id").eq("id",scope.slice(2)).maybeSingle()))return fail("Choose an existing Biology class.",404);
      if(action==="teacher")return await teacherList(scope,session.owner&&!isBio(scope));
      if(action==="add")return await writeName(scope,body.name);
      if(action==="rename"&&typeof id==="string"&&uuid.test(id))return await writeName(scope,body.name,id);
      if(action==="rename")return fail("Choose a roster name to rename.");
      if(action==="upload")return await upload(scope,req);
      if(action==="connect")return await connect(scope,id,body.account);
      return fail("Choose a roster or make-up work action.");
    }
    const student=await studentFor(scope,hash);
    if(!student)return fail("Sign in to your class to open make-up work.",401);
    if(action==="download"&&(typeof id!=="string"||!uuid.test(id)))return fail("Choose an assigned file.");
    return await studentFile(scope,student.id,action==="download"?id:undefined);
  }catch(error){
    console.error("Classroom roster request failed",(error as {code?:string}).code||"request");
    return fail("Rosters and make-up work are temporarily unavailable. Try again in a moment.",503);
  }
});
