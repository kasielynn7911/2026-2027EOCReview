import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const origin = "https://kasielynn7911.github.io";
const headers = { "Access-Control-Allow-Origin":origin, "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Access-Control-Allow-Headers":"content-type, authorization, x-teacher-browser", "Cache-Control":"no-store", "Content-Type":"application/json" };
const send = (status:number,data:unknown) => new Response(JSON.stringify(data),{status,headers});
const hex = (bytes:Uint8Array) => Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
const random = (n:number) => hex(crypto.getRandomValues(new Uint8Array(n)));
const encoder = new TextEncoder();
const hash = async (value:string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(value))));
async function derive(password:string,salt:string) {
  const key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:encoder.encode(salt),iterations:600000},key,256);
  return hex(new Uint8Array(bits));
}
function matches(a:string,b:string) {
  let difference=a.length^b.length;
  for(let i=0;i<a.length;i++) difference|=a.charCodeAt(i)^(b.charCodeAt(i)||0);
  return difference===0;
}
const first=/^\p{L}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*$/u;
const usernamePattern=/^[a-z0-9_.-]{3,24}$/;
const digestPattern=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const slots=/^(custom:[0-9a-f-]{36}|skyline|facts|chess|coaster|race|winter:(court|rescue)|worksheet:[1-7]|test|mission:(flag|escape|rally|case|battleship|vault|patient))$/;
const validPassword=(v:unknown):v is string=>typeof v==="string"&&v.length>=10&&v.length<=128;
const publicAccount=({id,block,username,first_name,temporary_until}:any)=>({id,block,username,firstName:first_name,needsPassword:Boolean(temporary_until)});
const accounts="tomcat_student_accounts", sessions="tomcat_student_sessions", progress="tomcat_student_progress";
const fields="id,block,username,first_name,salt,password_hash,temporary_until,credential_version";
const invalid=()=>send(401,{error:"Check your block, username, and password."});
const utc=(hours:number)=>new Date(Date.now()+hours*3600000).toISOString();

async function owner(req:Request) {
  const token=req.headers.get("x-teacher-browser")||"";
  if(!digestPattern.test(token))return false;
  const {data,error}=await db.from("tomcat_eoc_teacher_browser_access").select("kind")
    .eq("token_hash",await hash(token)).eq("kind","browser").eq("focus_owner",true).gt("expires_at",utc(0)).maybeSingle();
  if(error)throw error;
  return Boolean(data);
}
async function permitted(key:string,limit:number) {
  const {data,error}=await db.rpc("tomcat_student_count",{p_key:await hash(key),p_cap:limit});
  if(error)throw error;
  return data===true;
}
async function issue(account:any,status=200) {
  const token=random(32);
  const {error}=await db.from(sessions).insert({digest:await hash(token),account_id:account.id,
    credential_version:account.credential_version,expires_at:utc(account.temporary_until?1:24*14)});
  if(error)throw error;
  return send(status,{account:publicAccount(account),token});
}
async function authenticate(req:Request,block:number) {
  const token=req.headers.get("authorization")?.replace(/^Bearer /,"")||"";
  if(!digestPattern.test(token))return null;
  const digest=await hash(token);
  const {data,error}=await db.from(sessions).select("credential_version,tomcat_student_accounts("+fields+")")
    .eq("digest",digest).gt("expires_at",utc(0)).maybeSingle();
  if(error)throw error;
  const account=data?.tomcat_student_accounts as any;
  if(!account||account.block!==block||data?.credential_version!==account.credential_version)return null;
  if(account.temporary_until&&Date.parse(account.temporary_until)<=Date.now())return null;
  return {account,digest};
}
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST"||(req.headers.has("origin")&&req.headers.get("origin")!==origin))return send(405,{error:"Request not available."});
  try {
    const raw=await req.text();
    if(raw.length>125000)return send(413,{error:"This save is too large."});
    let body;
    try{body=JSON.parse(raw)}catch{return send(400,{error:"Invalid request."})}
    const {block,action}=body||{};
    if(![1,3,4,5].includes(block))return send(400,{error:"Open your class link first."});
    if(action==="teacher_list"||action==="teacher_reset"){
      if(!await owner(req))return send(403,{error:"Open your private owner sign-in to manage student accounts."});
      if(action==="teacher_list"){
        const {data,error}=await db.from(accounts).select("id,block,username,first_name").eq("block",block).order("username");
        if(error)throw error;
        return send(200,{students:data.map(publicAccount)});
      }
      if(typeof body.id!=="string"||!uuid.test(body.id))return send(400,{error:"Choose a student."});
      const {data:current,error}=await db.from(accounts).select(fields).eq("block",block).eq("id",body.id).maybeSingle();
      if(error)throw error;
      if(!current)return send(404,{error:"Student account not found."});
      const salt=random(16),password=random(9);
      const {data:updated,error:writeError}=await db.from(accounts).update({salt,password_hash:await derive(password,salt),
        temporary_until:utc(24),credential_version:current.credential_version+1})
        .eq("id",current.id).eq("credential_version",current.credential_version).select("id").maybeSingle();
      if(writeError)throw writeError;
      if(!updated)return send(409,{error:"This account changed. Try again."});
      return send(200,{temporaryPassword:password});
    }
    if(action==="register"||action==="login"){
      const username=typeof body.username==="string"?body.username.trim().toLowerCase():"";
      if(!usernamePattern.test(username)||!validPassword(body.password))return invalid();
      const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";
      if(!await permitted("student-ip:"+ip,80)||!await permitted("student-user:"+block+":"+username,12))
        return send(429,{error:"Too many attempts. Wait a few minutes and try again."});
      if(action==="register"){
        const name=typeof body.firstName==="string"?body.firstName.trim().normalize("NFC"):"";
        if(!first.test(name)||name.length>40)return send(400,{error:"Enter your first name only."});
        const salt=random(16);
        const {data,error}=await db.from(accounts).insert({block,username,first_name:name,salt,
          password_hash:await derive(body.password,salt)}).select(fields).single();
        if(error?.code==="23505")return send(409,{error:"That username is already in use in this block."});
        if(error)throw error;
        return issue(data,201);
      }
      const {data:account,error}=await db.from(accounts).select(fields).eq("username",username).eq("block",block).maybeSingle();
      if(error)throw error;
      const derived=await derive(body.password,account?.salt||"0".repeat(32));
      if(!account||!matches(derived,account.password_hash)||(account.temporary_until&&Date.parse(account.temporary_until)<=Date.now()))return invalid();
      return issue(account);
    }
    const auth=await authenticate(req,block);
    if(!auth)return send(401,{error:"Sign in again to access saved work."});
    const {account,digest}=auth;
    if(action==="logout"){
      await db.from(sessions).delete().eq("digest",digest).throwOnError();
      return send(200,{ok:true});
    }
    if(action==="change_password"){
      if(!validPassword(body.password))return send(400,{error:"Use 10 to 128 characters."});
      const salt=random(16);
      const {data,error}=await db.from(accounts).update({salt,password_hash:await derive(body.password,salt),
        temporary_until:null,credential_version:account.credential_version+1})
        .eq("id",account.id).eq("credential_version",account.credential_version).select(fields).maybeSingle();
      if(error)throw error;
      return data?issue(data):send(409,{error:"Sign in again to change your password."});
    }
    if(action==="load"){
      if(account.temporary_until)return send(200,{account:publicAccount(account),items:[]});
      const {data,error}=await db.from(progress).select("slot,value,revision").eq("account_id",account.id);
      if(error)throw error;
      return send(200,{account:publicAccount(account),items:data});
    }
    if(account.temporary_until)return send(403,{error:"Choose a new password first."});
    if(action==="activity_tick"){
      await db.rpc("record_classroom_student_time",{p_scope:"a:"+block,p_student:account.id,p_name:account.first_name}).throwOnError();
      return send(200,{ok:true});
    }
    if(action==="save"){
      const {slot,value,revision}=body;
      if(typeof slot!=="string"||!slots.test(slot)||!Number.isSafeInteger(revision)||revision<0||
        !(value===null||(typeof value==="string"&&value.length<=48000)))return send(400,{error:"This activity could not be saved."});
      const {data,error}=await db.rpc("tomcat_student_save",{p_id:account.id,p_credential:account.credential_version,p_slot:slot,p_revision:revision,p_value:value});
      if(error)throw error;
      if(data.length)return send(200,{revision:data[0].revision});
      return send(409,{error:"Another device saved this activity. Reopen it to load the latest work."});
    }
    return send(400,{error:"Unknown request."});
  }catch{
    return send(503,{error:"Student accounts are temporarily unavailable. Try again."});
  }
});
