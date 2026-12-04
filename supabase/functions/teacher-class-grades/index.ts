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
        return [{name:item.name,day:submitted,category:"classwork",activity:"test:"+item.id,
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

Deno.serve(async request=>{
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST"||(request.headers.has("origin")&&request.headers.get("origin")!==origin))
    return error(405,"Request unavailable.");
  try{
    const raw=await request.text();
    if(raw.length>1000)return error(413,"Choose one class and a date range.");
    let body;try{body=JSON.parse(raw);}catch{return error(400,"Invalid request.");}
    const {scope,from,to}=body||{};
    if(typeof scope!=="string"||!(/^a:[1345]$/.test(scope)||(scope.startsWith("b:")&&uuid.test(scope.slice(2)))))
      return error(400,"Choose a class.");
    if(!await teacher(request,scope))return error(401,"Sign in to the teacher dashboard to view grades.");
    if(!validDate(from)||!validDate(to)||from>to||Date.parse(to)-Date.parse(from)>6*86400000)
      return error(400,"Choose a single day or week.");
    const result=read(await db.rpc("teacher_class_grade_records",{p_scope:scope,p_from:from,p_to:to}));
    const tests=await testResults(result.tests,Number(scope.slice(2)),request.headers.get("x-teacher-browser")||"",from,to);
    return reply(200,{roster:result.roster,records:[...result.records,...tests.grades],testsIncomplete:tests.incomplete});
  }catch(error){
    console.error("Teacher grades request failed",error instanceof Error?error.message:"Database error");
    return reply(503,{error:"Grades could not connect. Try again."});
  }
});
