// Staging Edge Function. Deploy to a NEW, standalone Supabase project only.
// Reads TOMCAT_ALLOWED_ORIGIN and Supabase-provided secrets at runtime.
// Public write endpoint by design; no read operations and no student names.
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
const allowedOrigin=Deno.env.get("TOMCAT_ALLOWED_ORIGIN")||"https://kasielynn7911.github.io";
const jsonHeaders={"Content-Type":"application/json","Access-Control-Allow-Origin":allowedOrigin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type"};
function respond(code:number,body:unknown){return new Response(JSON.stringify(body),{status:code,headers:jsonHeaders})}
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:jsonHeaders});
  if(req.method!=="POST")return respond(405,{error:"Method not allowed"});
  if(req.headers.get("origin")!==allowedOrigin)return respond(403,{error:"Origin not allowed"});
  if(Number(req.headers.get("content-length")||0)>15000)return respond(413,{error:"Payload too large"});
  try{
    const b=await req.json();
    const code=String(b.studentCode||"");
    const block=Number(b.block),day=Number(b.day),total=Number(b.total),score=Number(b.score),leaves=Number(b.leaves);
    const answers=b.answers,standards=b.standards||[];
    if(!/^[A-Z0-9-]{4,24}$/.test(code)||![1,3,4].includes(block)||!Number.isInteger(day)||day<1||day>5||
       !Array.isArray(answers)||answers.length!==total||total<1||total>100||!answers.every((x:unknown)=>Number.isInteger(x)&&Number(x)>=0&&Number(x)<4)||
       !Number.isInteger(score)||score<0||score>total||!Number.isInteger(leaves)||leaves<0||leaves>10000||
       !Array.isArray(standards)||standards.length>25||!standards.every((x:unknown)=>typeof x==="string"&&x.length<=40)||
       !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/.test(String(b.submissionId||"")))
      return respond(400,{error:"Invalid submission"});
    const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if(!url||!serviceKey)return respond(503,{error:"Collector not configured"});
    const client=createClient(url,serviceKey,{auth:{persistSession:false}});
    const {error}=await client.schema("tomcat_private").from("submissions").upsert({
      submission_id:b.submissionId,student_code:code,block,review_day:day,
      answers,score,total,screen_departures:leaves,standards,
      client_submitted_at:Number.isFinite(Date.parse(b.submittedAt))?b.submittedAt:null
    },{onConflict:"submission_id",ignoreDuplicates:true});
    if(error){console.error("Tomcat insert failed",error.code);return respond(503,{error:"Submission unavailable"})}
    return respond(200,{ok:true,submissionId:b.submissionId});
  }catch{return respond(400,{error:"Invalid request"})}
});
