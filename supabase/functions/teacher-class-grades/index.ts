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
function semesterBounds(through:string){
  const year=Number(through.slice(0,4));
  const spring=year===2027?"2027-01-03":year+"-01-01";
  const fall=year+"-07-01";
  if(through>=fall)return {label:"Fall "+year,from:fall,through};
  if(through>=spring)return {label:"Spring "+year,from:spring,through};
  return {label:"Fall "+(year-1),from:(year-1)+"-07-01",through};
}
async function semesterTime(scope:string,date:string,student?:string){
  const semester=semesterBounds(date);
  const rows=read(await db.rpc("classroom_semester_time",{
    p_scope:scope,p_from:semester.from,p_through:semester.through,p_student:student??null
  }));
  return {semester,totals:new Map<string,number>(rows.map((row:any)=>[row.student,Number(row.seconds)])),rows};
}
function includeArchived(roster:any[],rows:any[]){
  const current=new Set(roster.map(person=>person.id));
  return [...roster,...rows.filter(row=>!current.has(row.student)).map(row=>({id:row.student,name:row.name,archived:true}))];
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
    if(action==="semester_time"){
      if(!scope.startsWith("a:"))return error(400,"Choose an Algebra I class.");
      if(!validDate(body.through)||body.through>day(new Date().toISOString()))
        return error(400,"Choose a current or past semester.");
      const [current,{semester,totals,rows}]=await Promise.all([activeRoster(scope),semesterTime(scope,body.through)]);
      const roster=includeArchived(current,rows);
      const students=roster.map((person:any)=>({name:person.name,seconds:totals.get(person.id)??0,
        label:person.name+(person.archived?" · Archived account":roster.filter((row:any)=>row.name===person.name).length>1&&person.username?" · "+person.username:"")}));
      return reply(200,{semester,students});
    }
    if(action==="conference_roster"||action==="conference_report"){
      if(role!==2||!scope.startsWith("a:"))return error(403,"Open the owner dashboard to view conference reports.");
      const through=action==="conference_roster"?body.through??day(new Date().toISOString()):to;
      if(!validDate(through)||through>day(new Date().toISOString()))return error(400,"Choose a current or past report date.");
      const [current,time]=await Promise.all([activeRoster(scope),semesterTime(scope,through)]);
      const roster=includeArchived(current,time.rows);
      if(action==="conference_roster")return reply(200,{roster:roster.map((person:any)=>({
        id:person.id,label:person.name+(person.archived?" · Archived account":roster.filter((p:any)=>p.name===person.name).length>1&&person.username?" · "+person.username:"")
      })).sort((a:any,b:any)=>a.label.localeCompare(b.label))});
      const person=roster.find((row:any)=>row.id===body.student);
      if(!person)return error(404,"Choose a student on this class roster.");
      if(!validDate(from)||!validDate(to)||from>to||Date.parse(to)-Date.parse(from)>6*86400000)
        return error(400,"Choose a valid seven-day reporting window.");
      const end=new Date(Date.parse(to)+2*86400000).toISOString();
      const [grades,rawVisits]=await Promise.all([
        recordsFor(request,scope,from,to),
        db.from("classroom_hall_pass_visits").select("destination,left_at,returned_at")
          .eq("scope",scope).eq("student",person.id).gte("left_at",from+"T00:00:00Z")
          .lt("left_at",end).order("left_at",{ascending:false}).then(read)
      ]);
      const visits=rawVisits.filter((visit:any)=>{
        const date=day(visit.left_at);
        return date>=from&&date<=to;
      });
      const normalize=(name:unknown)=>String(name??"").normalize("NFC").trim().toLowerCase();
      const personName=normalize(person.name);
      const unique=roster.filter((row:any)=>normalize(row.name)===personName).length===1;
      const records=grades.records.filter((row:any)=>row.student===person.id||(!row.student&&unique&&normalize(row.name)===personName));
      const scores:Record<string,{earned:number,possible:number}>={};
      const participation=new Set<string>();
      for(const row of records){
        if(row.category==="participation")participation.add(row.day);
        else if(["assessment","classwork","bellwork","homework"].includes(row.category)&&Number(row.possible)>0){
          const score=scores[row.category]??={earned:0,possible:0};
          score.earned+=Number(row.earned);
          score.possible+=Number(row.possible);
        }
      }
      return reply(200,{name:person.name,from,to,scores,activities:records.length,participationDates:[...participation].sort(),
        visits:visits.slice(0,8),visitCount:visits.length,testsIncomplete:grades.testsIncomplete,
        semesterTime:{...time.semester,seconds:time.totals.get(person.id)??0}});
    }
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
