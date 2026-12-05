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

const assignmentFields="id,title,directions,missed_on,filename,posted_at";
function rosterName(input:unknown){
  return typeof input==="string"?input.trim().normalize("NFC").replace(/\s+/g," "):"";
}
function publicRoster(row:any){return {id:row.id,name:row.name,linked:Boolean(row.student)};}
async function teacherList(scope:string){
  const [names,recent]=await Promise.all([
    db.from(roster).select("id,name,student").eq("scope",scope).is("archived_at",null).order("name").then(take),
    db.from(assignments).select(assignmentFields+",classroom_makeup_recipients(roster)")
      .eq("scope",scope).order("posted_at",{ascending:false}).limit(100).then(take)
  ]);
  const current=new Map(names.map((row:any)=>[row.id,row.name]));
  const files=recent.flatMap((file:any)=>{
    const studentNames=file.classroom_makeup_recipients.flatMap(({roster}:any)=>current.has(roster)?[current.get(roster)]:[]);
    if(!studentNames.length)return [];
    const {classroom_makeup_recipients:_,...metadata}=file;
    return [{...metadata,studentNames}];
  });
  return reply({roster:names.map(publicRoster),assignments:files});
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
async function issueLink(scope:string,id:string){
  const code=hex(crypto.getRandomValues(new Uint8Array(8))).toUpperCase();
  const row=take(await db.from(roster).update({link_digest:await digest(code),link_expires:new Date(Date.now()+48*3600000).toISOString()})
    .eq("scope",scope).eq("id",id).is("student",null).is("archived_at",null).select("id").maybeSingle());
  return row?reply({code:code.match(/.{4}/g)!.join("-")}):fail("This entry is already linked or no longer active.",409);
}
async function linkStudent(scope:string,student:string,input:unknown){
  const code=typeof input==="string"?input.toUpperCase().replace(/[\s-]/g,""):"";
  if(!/^[A-F0-9]{16}$/.test(code))return fail("Enter the one-time code your teacher gave you.");
  const result=await db.from(roster).update({student,link_digest:null,link_expires:null})
    .eq("scope",scope).eq("link_digest",await digest(code)).gt("link_expires",now())
    .is("student",null).is("archived_at",null).select("id").maybeSingle();
  if(result.error?.code==="23505")return fail("Your account is already linked to a roster entry.",409);
  return take(result)?reply({linked:true}):fail("This code is invalid, expired, or already used.",404);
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
  if(!row)return fail("This file is unavailable.",404);
  const link=take(await bucket().createSignedUrl(row.object_path,60,{download:row.filename}));
  return reply({url:link.signedUrl});
}

async function upload(scope:string,req:Request){
  const size=Number(req.headers.get("content-length"));
  if(size>maximum+65536)return fail("Choose a file up to 15 MB.",413);
  let form;
  try{form=await req.formData();}catch{return fail("Choose a file and try the upload again.");}
  const file=form.get("file"),id=form.get("id"),title=String(form.get("title")||"").trim();
  const directions=String(form.get("directions")||"").trim(),date=String(form.get("date")||"");
  const day=Date.parse(date+"T00:00:00Z");
  const students=[...new Set(form.getAll("recipient"))];
  if(typeof id!=="string"||!uuid.test(id)||!title||title.length>100||directions.length>2000||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==date){
    return fail("Enter a title, a date, and up to 2,000 characters of directions.");
  }
  if(!students.length||students.length>100||students.some(student=>typeof student!=="string"||!uuid.test(student))){
    return fail("Select between 1 and 100 students from the roster.");
  }
  if(!(file instanceof File)||!file.size||file.size>maximum)return fail("Choose a nonempty file up to 15 MB.",413);
  const already=await db.from(assignments).select("id").eq("scope",scope).eq("id",id).maybeSingle().then(take);
  if(already)return reply({assigned:true});
  const people=take(await db.from(roster).select("id").eq("scope",scope).is("archived_at",null).in("id",students));
  if(people.length!==students.length)return fail("Choose active students in this class.",409);
  const filename=file.name.replace(/[/\\\u0000-\u001f\u007f"<>]/g,"_").slice(0,160)||"make-up-work";
  const bytes=new Uint8Array(await file.arrayBuffer());
  const folder=scope.replace(":","_")+"/"+id;
  const object=hex(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)));
  const path=folder+"/"+object;
  const stored=await bucket().upload(path,bytes,{contentType:"application/octet-stream",upsert:false});
  if(stored.error){
    const prior=take(await bucket().list(folder,{search:object,limit:10}));
    if(!prior.some((item:any)=>item.name===object))throw stored.error;
  }
  const result=await db.rpc("classroom_publish_makeup",{p_scope:scope,p_id:id,p_title:title,p_directions:directions,
    p_missed_on:date,p_filename:filename,p_path:path,p_recipients:students});
  if(result.error?.code==="22023"){
    // This rejection happens before either the assignment or its recipients is written.
    await bucket().remove([path]);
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
    if(!validScope(scope))return fail("Choose a class.");
    const teacher=["teacher","add","rename","issue_link","upload"].includes(action);
    if(!teacher&&!["student","link","download"].includes(action))return fail("Choose a roster or make-up work action.");
    const token=teacher&&!isBio(scope)?req.headers.get("x-teacher-browser")||"":req.headers.get("authorization")?.replace(/^Bearer /i,"")||"";
    if(!tokenPattern.test(token))return fail("Sign in to continue.",401);
    const hash=await digest(token);
    if(teacher){
      if(!await teacherFor(scope,hash))return fail("Sign in to your teacher dashboard.",401);
      if(isBio(scope)&&!take(await db.from("biology_classes").select("id").eq("id",scope.slice(2)).maybeSingle()))return fail("Choose an existing Biology class.",404);
      if(action==="teacher")return await teacherList(scope);
      if(action==="add")return await writeName(scope,body.name);
      if(action==="rename"&&typeof id==="string"&&uuid.test(id))return await writeName(scope,body.name,id);
      if(action==="rename")return fail("Choose a roster name to rename.");
      if(action==="upload")return await upload(scope,req);
      if(typeof id!=="string"||!uuid.test(id))return fail("Choose a roster student.");
      return await issueLink(scope,id);
    }
    const student=await studentFor(scope,hash);
    if(!student)return fail("Sign in to your class to open make-up work.",401);
    if(action==="link")return await linkStudent(scope,student.id,body.code);
    if(action==="download"&&(typeof id!=="string"||!uuid.test(id)))return fail("Choose an assigned file.");
    return await studentFile(scope,student.id,action==="download"?id:undefined);
  }catch(error){
    console.error("Classroom roster request failed",(error as {code?:string}).code||"request");
    return fail("Rosters and make-up work are temporarily unavailable. Try again in a moment.",503);
  }
});
