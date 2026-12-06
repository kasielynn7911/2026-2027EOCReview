import {createClient} from "npm:@supabase/supabase-js@2.49.1";
import webPush from "npm:web-push@3.6.7";
import {notificationRequest} from "./notifications.ts";

const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const headers={
  "Content-Type":"application/json",
  "Cache-Control":"no-store",
  "Access-Control-Allow-Origin":"https://kasielynn7911.github.io",
  "Access-Control-Allow-Headers":"content-type, authorization, x-teacher-browser",
  "Access-Control-Allow-Methods":"POST, OPTIONS"
};
const settings="classroom_hall_pass_settings",visits="classroom_hall_pass_visits";
const subscriptions="classroom_hall_pass_push_subscriptions",keys="classroom_hall_pass_push_keys";
const destinations=["Bathroom","Office","Water"];
const uuidPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const tokenPattern=/^[a-f0-9]{64}$/;
const now=()=>new Date().toISOString();
const weekday=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",weekday:"short"});
const dayFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"});
function localDate(date:Date){
  const parts=Object.fromEntries(dayFormat.formatToParts(date).map(part=>[part.type,part.value]));
  return parts.year+"-"+parts.month+"-"+parts.day;
}
const localClock=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Chicago",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const minutes=(value:string)=>Number(value.slice(0,2))*60+Number(value.slice(3,5));
const ok=(data:unknown,status=200)=>new Response(JSON.stringify(data),{headers,status});
const fail=(error:string,status=400)=>ok({error},status);
const isBio=(scope:string)=>scope.startsWith("b:");
const digest=async (token:string)=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)))]
  .map(n=>n.toString(16).padStart(2,"0")).join("");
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
function enrollment(data:any,scope:string){
  const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if(!data||typeof data.starts!=="string"||typeof data.ends!=="string"||!clock.test(data.starts)||!clock.test(data.ends)){
    return {error:"Enter a class start and end time."};
  }
  if(minutes(data.ends)<=minutes(data.starts))return {error:"Class end time must be later than class start time."};
  const limits={
    first_minutes:[0,60,"Minutes blocked after class starts"],
    last_minutes:[0,60,"Minutes blocked before dismissal"],
    daily_limit:[1,20,"Daily pass limit"],
    weekly_limit:[1,50,"Weekly pass limit"],
    overdue_minutes:[1,60,"Overdue alert time"],
    capacity:[1,10,"Maximum students out"]
  } as const;
  for(const [key,[min,max,label]] of Object.entries(limits)){
    if(!Number.isInteger(data[key])||data[key]<min||data[key]>max){
      return {error:label+" must be a whole number from "+min+" to "+max+"."};
    }
  }
  if(!Array.isArray(data.destinations)||!data.destinations.length||
    !data.destinations.every((choice:unknown)=>destinations.includes(choice as string))){
    return {error:"Select at least one Hall Pass destination."};
  }
  return {row:{scope,starts:data.starts,ends:data.ends,enabled:data.enabled===true,delegate:!isBio(scope)&&data.delegate===true,
    remind:data.remind===true,destinations:[...new Set(data.destinations)],
    ...Object.fromEntries(Object.keys(limits).map(key=>[key,data[key]]))}};
}
function noPassWindow(config:any){
  return minutes(config.ends)-minutes(config.starts)<=config.first_minutes+config.last_minutes;
}
async function teacherView(scope:string,config:any,owner:boolean){
  const recent=new Date(Date.now()-40*86400000).toISOString();
  const query=db.from(visits).select("id,name,destination,status,requested_at,left_at,returned_at").eq("scope",scope);
  const [running,past]=await Promise.all([
    query.or('status.eq.out,and(status.eq.waiting,requested_at.gte.'+localDate(new Date())+'T00:00:00)').order("requested_at"),
    db.from(visits).select("id,name,destination,status,left_at,returned_at").eq("scope",scope)
      .eq("status","returned").gte("left_at",recent).order("left_at",{ascending:false}).limit(250)
  ]);
  const date=new Date(),clock=minutes(localClock.format(date));
  const bell=Boolean(config&&(noPassWindow(config)||['Sat','Sun'].includes(weekday.format(date))||clock<minutes(config.starts)+config.first_minutes||
    clock>=minutes(config.ends)-config.last_minutes));
  const active=take(running).filter((visit:any)=>visit.status==='out'||localDate(new Date(visit.requested_at))===localDate(date));
  return {config,owner,active,history:take(past),bell};
}
async function studentView(scope:string,config:any,student:string){
  const date=localDate(new Date());
  const rows=take(await db.from(visits).select("id,destination,status,requested_at,left_at").eq("scope",scope).eq("student",student)
    .in("status",["waiting","out"]).order("requested_at",{ascending:false}).limit(1));
  const visit=rows.find((entry:any)=>entry.status==='out'||localDate(new Date(entry.requested_at))===date);
  let position=0,reminder=false;
  if(visit?.status==='waiting'){
    const today=new Date();
    const queue=take(await db.from(visits).select("requested_at").eq("scope",scope).eq("status","waiting")
      .lt("requested_at",visit.requested_at).gte("requested_at",new Date(Date.now()-86400000).toISOString()));
    position=queue.filter((entry:any)=>localDate(new Date(entry.requested_at))===localDate(today)).length+1;
  }
  if(config?.remind&&!visit){
    const recent=take(await db.from(visits).select("left_at").eq("scope",scope).eq("student",student)
      .gte("left_at",new Date(Date.now()-49*3600000).toISOString()));
    const yesterday=new Date(Date.parse(date+"T12:00:00Z")-86400000);
    reminder=recent.some((row:any)=>localDate(new Date(row.left_at))===localDate(yesterday));
  }
  return {enabled:config?.enabled===true,options:config?.destinations||[],visit:visit||null,position,reminder,overdue:config?.overdue_minutes||10};
}
async function pushKeys(){
  const prior=take(await db.from(keys).select("public_key,private_key").eq("id",true).maybeSingle());
  if(prior)return prior;
  const material=webPush.generateVAPIDKeys();
  take(await db.from(keys).upsert({id:true,public_key:material.publicKey,private_key:material.privateKey},{onConflict:"id",ignoreDuplicates:true}));
  return take(await db.from(keys).select("public_key,private_key").eq("id",true).single());
}
function validSubscription(value:any){
  if(!value||typeof value.endpoint!=="string"||value.endpoint.length>2048||
    !/^[\w-]{87}$/.test(value.keys?.p256dh)||!/^[\w-]{22}$/.test(value.keys?.auth))return false;
  try{
    const url=new URL(value.endpoint);
    return url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&
      ["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"].some(host=>url.hostname===host||url.hostname.endsWith("."+host))||
      url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&url.hostname.endsWith(".notify.windows.com");
  }catch{return false;}
}
async function pushWaitlist(scope:string,delegated:boolean){
  const list=take(await db.from(subscriptions).select("teacher_hash,endpoint,subscription,owner_device").eq("scope",scope).gt("expires_at",now()).limit(40));
  if(!list.length)return;
  const key=await pushKeys();
  const managed=new Set(!isBio(scope)?take(await db.from("owner_notification_devices").select("endpoint")
    .in("endpoint",list.map((device:any)=>device.endpoint))).map((row:any)=>row.endpoint):[]);
  await Promise.all(list.map(async (device:any)=>{
    if(managed.has(device.endpoint))return;
    const teacher=device.owner_device&&!isBio(scope)?{owner:true}:await teacherFor(scope,device.teacher_hash);
    if(!teacher||!teacher.owner&&!delegated){
      await db.from(subscriptions).delete().eq("scope",scope).eq("endpoint",device.endpoint);
      return;
    }
    try{
      const path=isBio(scope)?"biology/teacher.html":teacher.owner?"teacher.html":"wright.html";
      await webPush.sendNotification(device.subscription,JSON.stringify({path}),{
        TTL:180,timeout:4000,vapidDetails:{subject:"https://kasielynn7911.github.io/2026-2027EOCReview/",publicKey:key.public_key,privateKey:key.private_key}
      });
    }catch(error){
      if([404,410].includes((error as {statusCode?:number}).statusCode||0)){
        await db.from(subscriptions).delete().eq("scope",scope).eq("endpoint",device.endpoint);
      }else console.warn("Hall Pass notification not delivered");
    }
  }));
}
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return fail("Use POST.",405);
  try{
    const body=await req.json();
    const {scope,action}=body;
    if(typeof action==="string"&&action.startsWith("notify_"))
      return await notificationRequest({db,body,request:req,action,digest,take,ok,fail,pushKeys,validSubscription,webPush,teacherFor});
    if(typeof scope!=="string"||!(/^a:(1|3|4|5)$/.test(scope)||isBio(scope)&&uuidPattern.test(scope.slice(2))))return fail("Choose a class.");
    const teacherAction=["teacher","save","approve","remove","push_key","subscribe","unsubscribe"].includes(action);
    if(!teacherAction&&!["student","request","cancel","return"].includes(action))return fail("Choose a Hall Pass action.");
    const token=teacherAction&&!isBio(scope)?req.headers.get("x-teacher-browser")||"":req.headers.get("authorization")?.replace(/^Bearer /i,"")||"";
    if(!tokenPattern.test(token))return fail("Sign in to use Hall Pass.",401);
    const hash=await digest(token);
    const config=take(await db.from(settings).select("*").eq("scope",scope).maybeSingle());
    if(teacherAction){
      const teacher=await teacherFor(scope,hash);
      if(!teacher)return fail("Sign in to the teacher dashboard.",401);
      if(!teacher.owner&&!config?.delegate)return fail("The dashboard owner has not shared Hall Pass for this class.",403);
      if(action==="teacher")return ok(await teacherView(scope,config,teacher.owner));
      if(action==="save"){
        if(!teacher.owner)return fail("Only the dashboard owner can edit Hall Pass settings.",403);
        const {row,error}=enrollment(body.settings,scope);
        if(!row)return fail(error||"Check the Hall Pass settings and try again.");
        const saved=take(await db.from(settings).upsert(row).select("*").single());
        try{
          return ok({...await teacherView(scope,saved,teacher.owner),saved:true});
        }catch{
          // A visit-list error cannot undo a confirmed settings write.
          return ok({config:saved,owner:teacher.owner,active:[],history:[],bell:true,saved:true,viewPending:true});
        }
      }
      if(action==="push_key")return ok({publicKey:(await pushKeys()).public_key});
      if(action==="subscribe"){
        if(!config?.enabled)return fail("Enable Hall Pass for this class before turning on push alerts.");
        if(!validSubscription(body.subscription))return fail("This browser push subscription could not be verified.");
        const {endpoint,keys:deviceKeys}=body.subscription;
        const owner_device=teacher.owner&&!isBio(scope);
        const expires_at=owner_device?new Date(Date.now()+30*86400000).toISOString():teacher.expires;
        take(await db.from(subscriptions).upsert({scope,endpoint,subscription:{endpoint,keys:deviceKeys},
          teacher_hash:hash,expires_at,owner_device},{onConflict:"scope,endpoint"}));
        return ok({subscribed:true});
      }
      if(action==="unsubscribe"){
        const removal=db.from(subscriptions).delete().eq("scope",scope).eq("endpoint",body.endpoint||"");
        if(teacher.owner&&!isBio(scope))removal.or("owner_device.eq.true,teacher_hash.eq."+hash);
        else removal.eq("teacher_hash",hash);
        take(await removal);
        return ok({subscribed:false});
      }
      if(typeof body.visit!=="string"||!uuidPattern.test(body.visit))return fail("Select an active request.");
      const result=take(await db.rpc("classroom_hall_pass_change",{p_scope:scope,p_action:action==="remove"?"cancel":"approve",
        p_student:null,p_name:null,p_visit:body.visit,p_destination:null}));
      return result.error?fail(result.error,409):ok(await teacherView(scope,config,teacher.owner));
    }
    const student=await studentFor(scope,hash);
    if(!student)return fail("Sign in to your class to use Hall Pass.",401);
    if(action==="student")return ok(await studentView(scope,config,student.id));
    if(action!=="request"&&(typeof body.visit!=="string"||!uuidPattern.test(body.visit)))return fail("Choose your active pass.");
    const result=take(await db.rpc("classroom_hall_pass_change",{p_scope:scope,p_action:action,p_student:student.id,p_name:student.name,
      p_visit:action==="request"?null:body.visit,p_destination:action==="request"&&destinations.includes(body.destination)?body.destination:null}));
    if(result.error)return fail(result.error,409);
    if(action==="request"&&result.changed){
      const task=pushWaitlist(scope,Boolean(config?.delegate)).catch(()=>console.warn("Hall Pass push unavailable"));
      const runtime=(globalThis as any).EdgeRuntime;
      if(runtime?.waitUntil)runtime.waitUntil(task);else await task;
    }
    return ok(await studentView(scope,config,student.id));
  }catch(error){
    console.error("Hall Pass request failed",(error as {code?:string}).code||"request");
    return fail("Hall Pass is temporarily unavailable. Try again shortly.",503);
  }
});
