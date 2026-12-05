import {createClient} from "npm:@supabase/supabase-js@2.49.1";
import {resolveAliases} from "./aliases.mjs";
import {applyTct,mergeRoster,tctPeriod,tctSummary} from "./tct.mjs";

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
  return row?.focus_owner?2:row?.focus_delegate?1:0;
}


const testEndpoint=Deno.env.get("SUPABASE_URL")+"/functions/v1/tomcat-assessment-api";
const dateInClass=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"});
function day(value:string) {
  const chunks=dateInClass.formatToParts(new Date(value));
  return ["year","month","day"].map(type=>chunks.find(part=>part.type===type)?.value).join("-");
}
function validDate(value:unknown){
  return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&
    new Date(value).toISOString().slice(0,10)===value;
}
async function testResults(ids:string[],block:number,credential:string,from:string,to:string){
  const grades=[];
  let incomplete=false;
  for(let i=0;i<ids.length;i+=5){
    const results=await Promise.allSettled(ids.slice(i,i+5).map(async room=>{
      const response=await fetch(testEndpoint,{method:"POST",signal:AbortSignal.timeout(6500),
        headers:{"Content-Type":"application/json","x-teacher-browser":credential},
        body:JSON.stringify({action:"teacher_view",block,room})});
      if(!response.ok)throw new Error("Test scores unavailable");
      const data=await response.json();
      return (data.attempts||[]).flatMap((item:any)=>{
        if(!item.submitted_at||!Number.isInteger(item.score?.right)||!Number.isInteger(item.score?.total)||item.score.total<1)return [];
        const submitted=day(item.submitted_at);
        if(submitted<from||submitted>to)return [];
        return [{name:item.name,day:submitted,category:"assessment",activity:"test:"+item.id,
          earned:item.score.right,possible:item.score.total}];
      });
    }));
    for(const result of results){
      if(result.status==="fulfilled")grades.push(...result.value);
      else incomplete=true;
    }
  }
  return {grades,incomplete};
}

const regularScopes=["a:1","a:3","a:4"];
async function manualRoster(scope:string){
  return read(await db.from("classroom_roster_names").select("id,name,student").eq("scope",scope).is("archived_at",null));
}
async function activeRoster(scope:string){
  const bio=scope.startsWith("b:");
  const [registered,manual]=await Promise.all([
    db.from(bio?"biology_students":"tomcat_student_accounts").select(bio?"id,username":"id,username,first_name")
      .eq(bio?"class_id":"block",bio?scope.slice(2):Number(scope.slice(2))).then(read),
    manualRoster(scope)
  ]);
  return mergeRoster(registered.map((person:any)=>({id:person.id,name:person.first_name||person.username,username:person.username})),manual).enrolled;
}
async function recordsFor(request:Request,scope:string,from:string,to:string){
    const [result,daily,aliases,manual]=await Promise.all([
      db.rpc("teacher_class_grade_records",{p_scope:scope,p_from:from,p_to:to}).then(read),
      db.from("teacher_daily_grades").select("student,day,category,percent")
        .eq("scope",scope).gte("day",from).lte("day",to).then(read),
      scope.startsWith("a:") ? db.from("teacher_grade_aliases").select("alias,student,display_name").eq("block",Number(scope.slice(2))).then(read) : [],
      manualRoster(scope)
    ]);
    const {enrolled,mapping}=mergeRoster(result.roster,manual);
    const names=new Map(enrolled.map((person:any)=>[person.id,person.name]));
    const entered=daily.map((row:any)=>({...row,student:mapping.get(row.student)||row.student})).filter((row:any)=>names.has(row.student)).map((row:any)=>({
      student:row.student,name:names.get(row.student),day:row.day,category:row.category,
      activity:row.category,earned:Number(row.percent),possible:100
    }));
    const tests=await testResults(result.tests,Number(scope.slice(2)),request.headers.get("x-teacher-browser")||"",from,to);
    const grades=resolveAliases(enrolled,[...result.records,...tests.grades,...entered],aliases);
    return {...grades,testsIncomplete:tests.incomplete};
}
async function reportFor(request:Request,period:any){
  const [first,second,evidence,matches,...classes]=await Promise.all([
    recordsFor(request,"a:5",period.from,period.firstEnd),recordsFor(request,"a:5",period.middle,period.to),
    db.rpc("teacher_tct_evidence",{p_from:period.from,p_to:period.to}).then(read),
    db.from("teacher_tct_matches").select("tct_student,regular_scope,regular_student").then(read),
    ...regularScopes.map(scope=>activeRoster(scope))
  ]);
  const targets=classes.flatMap((students:any[],index:number)=>students.map(person=>({...person,scope:regularScopes[index]})));
  const scored=[...first.records,...second.records]
    .filter((item:any)=>Number(item.possible)>0&&(/^(worksheet-|test:)/.test(item.activity)||["homework","bellwork"].includes(item.category)))
    .map((item:any)=>({...item,submitted:true,work:1}));
  return {...period,closed:period.to<day(new Date().toISOString()),
    students:tctSummary(first.roster,evidence||[],scored,targets,matches),targets,testsIncomplete:first.testsIncomplete||second.testsIncomplete};
}

Deno.serve(async request=>{
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST"||(request.headers.has("origin")&&request.headers.get("origin")!==origin))
    return error(405,"Request unavailable.");
  try{
    const raw=await request.text();
    if(raw.length>1000)return error(413,"Choose one class and a date range.");
    let body;try{body=JSON.parse(raw);}catch{return error(400,"Invalid request.");}
    const {scope,from,to,action}=body||{};
    if(typeof scope!=="string"||!(/^a:[1345]$/.test(scope)||(scope.startsWith("b:")&&uuid.test(scope.slice(2)))))
      return error(400,"Choose a class.");
    const role=await teacher(request,scope);
    if(!role)return error(401,"Sign in to the teacher dashboard to view grades.");
    if(action==="tct_report"||action==="tct_match"){
      if(role!==2||scope!=="a:5")return error(403,"Open the owner dashboard to manage TCT extra credit.");
      if(action==="tct_report"){
        if(!validDate(body.day)||body.day<"2026-11-30"||body.day>day(new Date().toISOString()))return error(400,"Choose a date in a current or past TCT period.");
        return reply(200,await reportFor(request,tctPeriod(body.day)));
      }
      if(!regularScopes.includes(body.regularScope)||!uuid.test(body.tctStudent)||!uuid.test(body.regularStudent))return error(400,"Choose the TCT student and their regular-class roster entry.");
      const [tct,regular]=await Promise.all([activeRoster(scope),activeRoster(body.regularScope)]);
      if(!tct.some((person:any)=>person.id===body.tctStudent)||!regular.some((person:any)=>person.id===body.regularStudent))return error(404,"That student is no longer on the active roster.");
      const result=await db.from("teacher_tct_matches").upsert({
        tct_student:body.tctStudent,regular_scope:body.regularScope,regular_student:body.regularStudent
      },{onConflict:"tct_student"});
      if(result.error?.code==="23505")return error(409,"That regular-class student is already matched to another TCT entry.");
      read(result);
      return reply(200,{ok:true});
    }
    if(action==="save_daily_grade"){
      const {student,day,category,percent}=body;
      if(!uuid.test(student)||!validDate(day)||!["bellwork","homework"].includes(category)||
        (percent!==null&&(typeof percent!=="number"||!Number.isFinite(percent)||percent<0||percent>100)))
        return error(400,"Choose a student, day, category, and a percentage from 0 to 100.");
      const studentRow=(await activeRoster(scope)).find((person:any)=>person.id===student);
      if(!studentRow)return error(404,"Choose a student enrolled in this class.");
      const table=db.from("teacher_daily_grades");
      if(percent===null)read(await table.delete().match({scope,student,day,category}));
      else read(await table.upsert({scope,student,day,category,percent},{onConflict:"scope,student,day,category"}));
      return reply(200,{ok:true});
    }
    if(action!==undefined)return error(400,"Choose a grade action.");
    if(!validDate(from)||!validDate(to)||from>to||Date.parse(to)-Date.parse(from)>6*86400000)
      return error(400,"Choose a single day or week.");
    const grades=await recordsFor(request,scope,from,to);
    if(role!==2||!["a:1","a:3","a:4"].includes(scope))return reply(200,grades);
    const period=tctPeriod(from);
    if(period.to>=day(new Date().toISOString())||period.from<"2026-11-30"||to>period.to)return reply(200,grades);
    try{
      const [first,second,report]=await Promise.all([
        from===period.from&&to===period.firstEnd?grades:recordsFor(request,scope,period.from,period.firstEnd),
        from===period.middle&&to===period.to?grades:recordsFor(request,scope,period.middle,period.to),
        reportFor(request,period)
      ]);
      if(first.testsIncomplete||second.testsIncomplete||report.testsIncomplete)return reply(200,{...grades,tctPending:true});
      const {records,credits}=applyTct(grades.records,[...first.records,...second.records],grades.roster,report.students,scope);
      return reply(200,{...grades,records,tctCredits:credits.filter(credit=>credit.day>=from&&credit.day<=to)});
    }catch{return reply(200,{...grades,tctPending:true});}
  }catch(error){
    console.error("Teacher grades request failed",error instanceof Error?error.message:"Database error");
    return reply(503,{error:"Grades could not connect. Try again."});
  }
});
