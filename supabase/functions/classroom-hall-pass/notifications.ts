export const topics:Record<string,{title:string;body:string;target:string}>={
  hall_wait:{title:"Hall Pass",body:"A student joined the waitlist.",target:"teacher-hall-pass"},
  hall_overdue:{title:"Hall Pass",body:"A hall pass is overdue.",target:"teacher-hall-pass"},
  student_message:{title:"Student messages",body:"A student sent a private message.",target:"dashboard"},
  bellwork:{title:"Bellwork",body:"A bellwork response was submitted.",target:"dashboard"},
  exit_ticket:{title:"Exit Tickets",body:"An exit ticket was submitted.",target:"dashboard"},
  video:{title:"Video Lessons",body:"A video lesson was completed.",target:"dashboard"},
  test:{title:"Tests",body:"A test was submitted.",target:"dashboard-tests"},
  worksheet:{title:"Worksheets",body:"A worksheet was submitted.",target:"dashboard-results"},
  administrator:{title:"Administrator view",body:"A shared administrator link was opened for the first time.",target:"dashboard"},
};

const devices="owner_notification_devices";

export async function notificationRequest({db,body,request,action,digest,take,ok,fail,pushKeys,validSubscription,webPush,teacherFor}:any){
  const send=async(subscription:any,payload:any,key:any)=>webPush.sendNotification(subscription,JSON.stringify(payload),{
    TTL:300,timeout:4000,vapidDetails:{subject:"https://www.theteachersdashboard.com/",publicKey:key.public_key,privateKey:key.private_key}
  });
  if(action==="notify_dispatch"){
    const candidate=request.headers.get("x-notification-dispatch")||"";
    if(!/^[a-f0-9]{64}$/.test(candidate))return fail("Forbidden.",403);
    const config=take(await db.from("owner_notification_dispatch_config").select("secret_hash").eq("id",true).maybeSingle());
    if(!config||await digest(candidate)!==config.secret_hash)return fail("Forbidden.",403);
    const batches=take(await db.rpc("owner_notification_batches"));
    if(!batches.length)return ok({sent:0});
    const key=await pushKeys();
    const deliveries=await Promise.allSettled(batches.map(async(device:any)=>{
      if(!validSubscription(device.subscription))return false;
      const latest=take(await db.from(devices).select("enabled,topics").eq("endpoint",device.endpoint).maybeSingle());
      if(!latest?.enabled)return false;
      const alerts=Object.entries(device.topics).filter(([name])=>Object.hasOwn(topics,name)&&latest.topics.includes(name));
      if(!alerts.length)return false;
      const [name,count]=alerts[0];
      const info=topics[name];
      const total=alerts.reduce((n,[,hits])=>n+Number(hits),0);
      const details=alerts.length>1?{title:"Classroom alerts",body:total+" updates for "+alerts.map(([topic])=>topics[topic].title).join(", ")+".",target:"dashboard"}:
        {title:info.title,body:Number(count)>1?count+" new updates. Open the dashboard to view them.":info.body,target:info.target};
      try{await send(device.subscription,{...details,path:"teacher.html"},key);return true;}
      catch(error){
        if([404,410].includes((error as {statusCode?:number}).statusCode||0))
          await db.from(devices).update({enabled:false}).eq("endpoint",device.endpoint);
        return false;
      }
    }));
    return ok({sent:deliveries.filter(result=>result.status==="fulfilled"&&result.value).length});
  }

  if(!["notify_get","notify_key","notify_save","notify_test"].includes(action))return fail("Choose a notification action.");
  const token=request.headers.get("x-teacher-browser")||"";
  const teacher=/^[a-f0-9]{64}$/.test(token)&&await teacherFor("a:1",await digest(token));
  if(!teacher?.owner)return fail("Sign in as Ms. Young to manage phone notifications.",403);
  if(action==="notify_key")return ok({publicKey:(await pushKeys()).public_key});
  const endpoint=typeof body.endpoint==="string"&&body.endpoint.length<=2048?body.endpoint:"";
  if(action==="notify_get"){
    const device=endpoint&&take(await db.from(devices).select("enabled,topics").eq("endpoint",endpoint).maybeSingle());
    return ok({settings:device||null});
  }
  if(action==="notify_save"){
    if(!validSubscription(body.subscription)||typeof body.enabled!=="boolean"||!Array.isArray(body.topics)||
      body.topics.length>Object.keys(topics).length||body.topics.some((name:unknown)=>typeof name!=="string"||!Object.hasOwn(topics,name)))
      return fail("Choose notification preferences for this device.");
    const {endpoint,keys}=body.subscription;
    take(await db.from(devices).upsert({endpoint,subscription:{endpoint,keys},enabled:body.enabled,
      topics:[...new Set(body.topics)],enabled_at:new Date().toISOString()},{onConflict:"endpoint"}));
    return ok({saved:true});
  }
  const device=endpoint&&take(await db.from(devices).select("enabled,subscription").eq("endpoint",endpoint).maybeSingle());
  if(!device?.enabled||!validSubscription(device.subscription))return fail("Enable notifications on this device first.");
  try{
    await send(device.subscription,{title:"The Teachers Dashboard",body:"Your classroom alerts are working.",path:"teacher.html",target:"dashboard"},await pushKeys());
    return ok({sent:true});
  }catch{return fail("This device did not accept the test notification.",409);}
}
