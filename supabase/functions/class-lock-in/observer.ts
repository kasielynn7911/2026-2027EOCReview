const links="classroom_observer_links";
const linkFields="id,label,blocks,expires_at";
const blockChoices=[1,3,4,5];
const validKey=/^[0-9a-f]{64}$/;
const validId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function observerRequest({db,request,body,action,hash,read,reply}:any){
  const fail=(status:number,error:string)=>reply(status,{error});
  const now=new Date();
  if(action==="observer_view"){
    if(!validKey.test(body.key||""))return fail(404,"This administrator link is unavailable.");
    const key_hash=await hash(body.key);
    const report=read(await db.rpc("classroom_observer_report",{p_hash:key_hash}));
    if(report)read(await db.from(links).update({first_viewed_at:now.toISOString()})
      .eq("key_hash",key_hash).is("first_viewed_at",null).is("revoked_at",null).gt("expires_at",now.toISOString()));
    return report?reply(200,report):fail(404,"This administrator link expired or was revoked.");
  }
  if(!["observer_list","observer_create","observer_revoke"].includes(action))return fail(400,"Choose an administrator sharing action.");
  const token=request.headers.get("x-teacher-browser")||"";
  const owner=validKey.test(token)&&read(await db.from("tomcat_eoc_teacher_browser_access").select("focus_owner")
    .eq("token_hash",await hash(token)).eq("kind","browser").eq("focus_owner",true)
    .gt("expires_at",now.toISOString()).maybeSingle());
  if(!owner)return fail(403,"Sign in as the classroom owner to manage administrator sharing.");

  if(action==="observer_list"){
    const shares=read(await db.from(links).select(linkFields)
      .gt("expires_at",now.toISOString()).is("revoked_at",null).order("created_at",{ascending:false}));
    return reply(200,{shares});
  }
  if(action==="observer_revoke"){
    if(!validId.test(body.id||""))return fail(400,"Choose an active administrator link.");
    read(await db.from(links).update({revoked_at:now.toISOString()}).eq("id",body.id).is("revoked_at",null));
    return reply(200,{ok:true});
  }
  const label=typeof body.label==="string"?body.label.trim():"";
  const blocks=Array.isArray(body.blocks)?[...new Set<number>(body.blocks)]:[];
  if(!label||label.length>80||!blocks.length||blocks.some(b=>!blockChoices.includes(b))||![1,7,30].includes(body.days))
    return fail(400,"Enter a link label, choose at least one class, and select an expiration.");
  const key=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");
  const expires_at=new Date(now.getTime()+body.days*86400000).toISOString();
  const share=read(await db.from(links).insert({key_hash:await hash(key),label,blocks,expires_at}).select(linkFields).single());
  return reply(201,{key,share});
}
