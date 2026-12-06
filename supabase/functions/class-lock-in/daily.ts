import {a1Packets} from "./daily-a1.ts";
import {PDFDocument} from "npm:pdf-lib@1.17.1";

const attachmentTypes:Record<string,string>={
  pdf:"application/pdf",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",
  webp:"image/webp",gif:"image/gif",avif:"image/avif",bmp:"image/bmp",
  tiff:"image/tiff",tif:"image/tiff",heic:"image/heic",heif:"image/heif"
};
const genericType="application/octet-stream";
const downloadTypes=new Set([genericType,"image/tiff","image/heic","image/heif"]);
const packetById=new Map(a1Packets.map(packet=>[packet.id,packet]));
const typeFor=(extension:string,video:boolean)=>{
  const types=video?videoTypes:attachmentTypes;
  return Object.hasOwn(types,extension)?types[extension]:video?null:genericType;
};
const videoTypes:Record<string,string>={mp4:"video/mp4",webm:"video/webm"};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const assetName=/^[a-f0-9-]{36}\.[a-z0-9]+$/i;
const today=()=>{
  const date=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"});
  const parts=Object.fromEntries(date.formatToParts(new Date()).map(part=>[part.type,part.value]));
  return parts.year+"-"+parts.month+"-"+parts.day;
};
const text=(value:unknown,max:number)=>typeof value==="string"?value.trim().slice(0,max):"";
const answerIndex=(value:unknown,count=4):value is number=>Number.isInteger(value)&&Number(value)>=0&&Number(value)<count;
const teacherActions=new Set(["daily_status","daily_list","daily_upload","daily_publish","daily_delete","daily_focus","daily_freeze","daily_pause","daily_media","daily_catalog","daily_packet","daily_items","daily_item","daily_lock_answer"]);
const studentActions=new Set(["daily_status","daily_start","daily_submit","daily_away","daily_media","daily_checkpoint","daily_finish_video","daily_draft"]);
const checks="classroom_daily_checks", responses="classroom_daily_responses";

function assetInfo(value:any,scope:string,kind:string,isVideo:boolean) {
  if(!value||typeof value.path!=="string")return null;
  const [directory,category,file,...extra]=value.path.split("/");
  const extension=file?.split(".").at(-1)||"";
  const type=!isVideo&&extension==="bin"?genericType:typeFor(extension,isVideo);
  if((!isVideo&&type===genericType&&extension!=="bin")||directory!==scope.replace(":","-")||category!==kind||!assetName.test(file||"")||extra.length||!type)return null;
  return {path:value.path,type,name:text(value.name,160)};
}
function choices(value:unknown,flexible=false){
  if(!Array.isArray(value)||(flexible?(value.length<2||value.length>8):value.length!==4))return null;
  const options=value.map(option=>text(option,500));
  return options.every(Boolean)&&new Set(options).size===options.length?options:null;
}
async function storedAsset(bucket:any,path:string){
  const parts=path.split("/");
  const filename=parts.pop();
  const {data,error}=await bucket.list(parts.join("/"),{search:filename,limit:10});
  return !error&&data.some((entry:any)=>entry.name===filename);
}
async function dailyPlan(db:any,scope:string,kind:string,body:any){
  const title=text(body.title,120),standard=text(body.standard,120),prompt=text(body.prompt,2500);
  if(!title||!standard||typeof body.focus!=="boolean")return null;
  if(kind==="video"){
    const checkpointList=body.checkpoints;
    if(!Array.isArray(checkpointList)||checkpointList.length<1||checkpointList.length>20)return null;
    const checkpoints=checkpointList.map(q=>({
      time:q?.time,prompt:text(q?.prompt,1000),choices:choices(q?.choices),answer:q?.answer
    }));
    if(checkpoints.some((q,i)=>!Number.isInteger(q.time)||q.time<1||q.time>21600||
      (i>0&&q.time<=checkpoints[i-1].time)||!q.prompt||!q.choices||!answerIndex(q.answer)))return null;
    const youtube=text(body.video?.youtube,30);
    if(youtube&& !/^[A-Za-z0-9_-]{11}$/.test(youtube))return null;
    const file=youtube?null:assetInfo(body.video?.file,scope,kind,true);
    if(!youtube&&(!file||!await storedAsset(db.storage.from("classroom-lesson-videos"),file.path)))return null;
    return {title,standard,prompt,focus:body.focus,choices:[],answer:null,asset:null,video:youtube?{youtube}:{file},checkpoints};
  }
  const timeLimitSeconds=body.timeLimitSeconds??(kind==="exit-ticket"?180:null);
  if(timeLimitSeconds!==null&&(!Number.isInteger(timeLimitSeconds)||timeLimitSeconds<60||timeLimitSeconds>(kind==="exit-ticket"?180:420)||timeLimitSeconds%60!==0))return null;
  const options=choices(body.choices,true);
  const packet=scope.startsWith("a:")&&typeof body.asset?.packet==="string"?packetById.get(body.asset.packet):null;
  if(body.asset?.number!=null){
    const item=packet&&await findItem(db,packet.id,body.asset.number);
    if(!packet||!item)return null;
    const name=packet.standard+" · Question "+item.number;
    return {title,standard:packet.standard,prompt,choices:["A","B","C","D"],answer:item.answer,
      asset:{packet:packet.id,number:item.number,type:"application/pdf",name},focus:body.focus,timeLimitSeconds};
  }
  const asset=packet?{packet:packet.id,type:"application/pdf",name:packet.name}:assetInfo(body.asset,scope,kind,false);
  if(body.asset&&!packet&&(!asset||!("path" in asset)||!await storedAsset(db.storage.from("daily-check-files"),asset.path)))return null;
  if(!options||!answerIndex(body.answer,options.length)||(!prompt&&!asset))return null;
  const secondAnswer=body.secondAnswer??null;
  if(secondAnswer!==null&&(!answerIndex(secondAnswer,options.length)||secondAnswer===body.answer))return null;
  return {title,standard,prompt,choices:options,answer:body.answer,secondAnswer,asset,focus:body.focus,timeLimitSeconds};
}

type PacketItem={number:number;answer:number;summary:string;pages:number[]};
async function packetItems(db:any,packet:string):Promise<PacketItem[]>{
  const {data,error}=await db.from("classroom_daily_question_bank").select("items").eq("packet",packet).maybeSingle();
  if(error)throw error;
  return data?.items??[];
}
async function findItem(db:any,packet:string,number:unknown){
  return (await packetItems(db,packet)).find(item=>item.number===number);
}


async function agendaRequest({db,read,reply,scope,action,body,forTeacher}:any){
  const fail=(status:number,message:string)=>reply(status,{error:message});
  if(!(forTeacher?["daily_status","daily_upload","daily_publish","daily_delete","daily_media"]:["daily_status","daily_media"]).includes(action))
    return fail(400,"Choose an announcement or agenda action.");
  const {day}=body;
  const category="agenda-"+day;
  const pathFor=scope.replace(":","-")+"/"+category+"/";
  const storage=db.storage.from("classroom-agenda-files");
  const table=()=>db.from("classroom_agenda");
  const selected=()=>table().select("title,prompt,assets").eq("scope",scope).eq("day",day).maybeSingle();
  if(action==="daily_upload"){
    const name=text(body.name,160).replace(/[\u0000-\u001f\u007f]/g,"");
    const size=Number(body.size);
    if(!name||!Number.isInteger(size)||size<1||size>50*1024*1024)
      return fail(400,"Choose a nonempty attachment up to 50 MB.");
    const extension=name.split(".").at(-1)?.toLowerCase()||"";
    const type=Object.hasOwn(videoTypes,extension)?videoTypes[extension]:genericType;
    const path=pathFor+crypto.randomUUID()+"."+(type===genericType?"bin":extension);
    const signed=read(await storage.createSignedUploadUrl(path));
    return reply(200,{url:signed.signedUrl,asset:{path,name,type}});
  }
  if(action==="daily_publish"){
    const title=text(body.title,120),prompt=text(body.prompt,12000);
    if(!title||!Array.isArray(body.assets)||body.assets.length>10||(!prompt&&!body.assets.length))
      return fail(400,"Add a title and agenda text or attach up to 10 files.");
    const assets=body.assets.map((file:any)=>{
      const video=/\.(mp4|webm)$/.test(file?.path||"");
      return assetInfo(file,scope,category,video);
    });
    if(assets.some((asset:any)=>!asset?.name)||new Set(assets.map((asset:any)=>asset.path)).size!==assets.length||
      !(await Promise.all(assets.map((asset:any)=>storedAsset(storage,asset.path)))).every(Boolean))
      return fail(400,"One or more attachments did not finish uploading. Try again.");
    read(await table().upsert({scope,day,title,prompt,assets}));
    return reply(200,{saved:true});
  }
  if(action==="daily_delete"){
    read(await table().delete().eq("scope",scope).eq("day",day));
    return reply(200,{removed:true});
  }
  const activity=read(await selected());
  if(action==="daily_status")return reply(200,{activity});
  const file=activity?.assets.find((asset:any)=>asset.path===body.path);
  if(!file)return fail(404,"That agenda attachment is unavailable.");
  const preview=body.preview===true&&Object.values(videoTypes).includes(file.type);
  const signed=read(await storage.createSignedUrl(file.path,3600,preview?undefined:{download:file.name}));
  return reply(200,{url:signed.signedUrl});
}

export async function dailyRequest({db,read,reply,scope,action,body,forTeacher,person}:any){
  const fail=(status:number,message:string)=>reply(status,{error:message});
  if(!(forTeacher?teacherActions:studentActions).has(action))return fail(400,"Choose an activity action.");
  const {kind,day}=body;
  if(!["bellwork","exit-ticket","video","guided-notes","agenda"].includes(kind)||typeof day!=="string"||
    !/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||
    new Date(day+"T00:00:00Z").toISOString().slice(0,10)!==day)return fail(400,"Choose an activity and date.");
  if(!forTeacher&&day>today())return reply(200,{activity:null,response:null});

  const isVideo=kind==="video";
  if(kind==="agenda")return await agendaRequest({db,read,reply,scope,action,body,forTeacher});
  const notes=kind==="guided-notes";
  if(notes&&!(forTeacher?["daily_status","daily_upload","daily_publish","daily_delete","daily_media"]:["daily_status","daily_media"]).includes(action))
    return fail(400,"Choose a Guided Notes action.");
  const packetMedia=async(packet:{id:string,name:string},teacher:boolean)=>{
    const path=packet.id+(teacher?"-teacher.pdf":"-student.pdf");
    const result=read(await db.storage.from("daily-a1-packets").createSignedUrl(path,3600));
    return reply(200,{url:result.signedUrl,type:"application/pdf",name:packet.name,download:false});
  };
  const itemMedia=async(packet:{id:string,standard:string},number:unknown)=>{
    const item=await findItem(db,packet.id,number);
    if(!item)return fail(404,"This question is unavailable.");
    const source=read(await db.storage.from("daily-a1-packets").download(packet.id+"-items.pdf"));
    const original=await PDFDocument.load(await source.arrayBuffer());
    const question=await PDFDocument.create();
    for(const page of await question.copyPages(original,item.pages))question.addPage(page);
    return reply(200,{pdf:await question.saveAsBase64(),type:"application/pdf",name:packet.standard+" · Question "+item.number});
  };
  if(["daily_catalog","daily_packet","daily_items","daily_item"].includes(action)){
    if(isVideo||!scope.startsWith("a:"))return fail(404,"This class does not have an Additional A1 library.");
    if(action==="daily_catalog")return reply(200,{packets:a1Packets});
    const packet=packetById.get(body.packet);
    if(!packet)return fail(404,"Choose an Algebra I standard.");
    if(action==="daily_items")return reply(200,{items:(await packetItems(db,packet.id)).map(({number,answer,summary})=>({number,answer,summary}))});
    if(action==="daily_item")return await itemMedia(packet,body.number);
    return await packetMedia(packet,true);
  }
  const storage=db.storage.from(isVideo?"classroom-lesson-videos":"daily-check-files");
  if(action==="daily_upload"){
    const name=text(body.name,160).replace(/[\u0000-\u001f\u007f]/g,""),extension=name.includes(".")?name.split(".").at(-1)?.toLowerCase()||"":"";
    const type=typeFor(extension,isVideo);
    if(!name||!type)return fail(400,isVideo?"Choose an MP4 or WebM video.":"Choose an attachment.");
    const size=Number(body.size);
    if(!Number.isInteger(size)||size<1||size>(isVideo?50:15)*1024*1024)
      return fail(400,isVideo?"Choose a video up to 50 MB.":"Choose a file up to 15 MB.");
    const path=scope.replace(":","-")+"/"+kind+"/"+crypto.randomUUID()+"."+(type===genericType?"bin":extension);
    const signed=read(await storage.createSignedUploadUrl(path));
    return reply(200,{url:signed.signedUrl,asset:{path,name,type}});
  }
  if(notes){
    const table=()=>db.from("classroom_guided_notes");
    const selected=()=>table().select("title,prompt,asset").eq("scope",scope).eq("day",day).maybeSingle();
    if(action==="daily_status")return reply(200,{activity:read(await selected())});
    if(action==="daily_publish"){
      const title=text(body.title,120),prompt=text(body.prompt,12000);
      const asset=assetInfo(body.asset,scope,kind,false);
      if(!title||(!prompt&&!asset)||body.asset&&(!asset||!await storedAsset(storage,asset.path)))
        return fail(400,"Add a title and enter notes or attach a file.");
      read(await table().upsert({scope,day,title,prompt,asset}));
      return reply(200,{saved:true});
    }
    if(action==="daily_delete"){
      read(await table().delete().eq("scope",scope).eq("day",day));
      return reply(200,{removed:true});
    }
    const file=read(await selected())?.asset;
    if(!file)return fail(404,"No attachment is available for this date.");
    const download=downloadTypes.has(file.type);
    const signed=read(await storage.createSignedUrl(file.path,3600,download?{download:file.name}:undefined));
    return reply(200,{url:signed.signedUrl,type:file.type,name:file.name,download});
  }
  if(action==="daily_publish"){
    const plan=await dailyPlan(db,scope,kind,body);
    if(!plan)return fail(400,isVideo?"Add a valid YouTube link or upload a video and complete the checkpoint questions.":"Enter a standard, question or uploaded file, 2 to 8 different choices, and the correct answer.");
    const id=read(await db.rpc("classroom_daily_publish",{p_scope:scope,p_kind:kind,p_day:day,p_content:plan}));
    return id?reply(200,{id}):fail(409,"Students have already started this activity. Choose another date to post a new one.");
  }
  if(action==="daily_list"){
    const posts=read(await db.from(checks).select("day,title")
      .eq("scope",scope).eq("kind",kind).is("archived_at",null).order("day",{ascending:false}).limit(100));
    return reply(200,{posts});
  }
  const activity=read(await db.from(checks).select("*").eq("scope",scope).eq("kind",kind).eq("day",day).maybeSingle());
  if(!activity||(!forTeacher&&activity.archived_at)){
    return action==="daily_status"?reply(200,{activity:null,response:null}):fail(409,"Open an available activity first.");
  }
  const status=async()=>{
    if(forTeacher){
      const classResponses=read(await db.from(responses).select("student,name,frozen,choice,second_choice,explanation,checkpoint_answers,submitted_at,draft_version,locked_by_teacher")
        .eq("activity",activity.id).order("name").limit(300));
      return reply(200,{activity,responses:classResponses});
    }
    const response=read(await db.from(responses).select("frozen,revision,submitted_at,checkpoint_answers,started_at,choice,second_choice,explanation,locked_by_teacher")
      .eq("activity",activity.id).eq("student",person.id).maybeSingle());
    const current=response&&!response.frozen&&!response.submitted_at&&!activity.paused;
    const next=response?.checkpoint_answers?.length||0;
    return reply(200,{
      activity:{id:activity.id,title:activity.title,standard:activity.standard,focus:activity.focus,paused:activity.paused,
        selectTwo:activity.second_answer!=null,singleQuestion:Boolean(activity.asset?.number),timeLimitSeconds:activity.time_limit_seconds,
        hasMedia:Boolean(activity.video||activity.asset),mediaKind:activity.video?.youtube?"youtube":activity.video?.file?"video":activity.asset?.type,
        checkpoints:current&&isVideo?activity.checkpoints.map(({time,prompt,choices}:any)=>({time,prompt,choices})):[],
        prompt:current?activity.prompt:"",choices:current?activity.choices:[]},
      response:response?{frozen:response.frozen,revision:response.revision,submitted_at:response.submitted_at,startedAt:response.started_at,choice:response.choice,secondChoice:response.second_choice,explanation:response.explanation,lockedByTeacher:response.locked_by_teacher,next}:null
    });
  };
  if(action==="daily_status")return await status();
  if(body.id!==activity.id)return fail(409,"This activity changed. Reopen it before continuing.");
  if(action==="daily_delete"){
    const removed=read(await db.rpc("classroom_daily_delete_unstarted",{
      p_scope:scope,p_kind:kind,p_day:day,p_activity:activity.id
    }));
    return removed?reply(200,{removed:true}):fail(409,"This activity changed or students have already started. Their work was kept.");
  }
  if(action==="daily_media"){
    if(!forTeacher){
      const response=read(await db.from(responses).select("frozen,submitted_at").eq("activity",activity.id).eq("student",person.id).maybeSingle());
      if(!response||response.frozen||response.submitted_at||activity.paused)return fail(403,"Your teacher must release this activity first.");
    }
    if(activity.video?.youtube)return reply(200,{youtube:activity.video.youtube});
    const file=activity.video?.file||activity.asset;
    if(!file)return fail(404,"This activity does not have an attachment.");
    if(file.packet){
      const packet=packetById.get(file.packet);
      if(!packet)return fail(404,"This packet is unavailable.");
      return file.number?await itemMedia(packet,file.number):await packetMedia(packet,forTeacher);
    }
    const download=downloadTypes.has(file.type);
    const result=read(await storage.createSignedUrl(file.path,isVideo?14400:3600,download?{download:file.name}:undefined));
    return reply(200,{url:result.signedUrl,type:file.type,name:file.name,download});
  }
  const command=action.slice(6);
  if(["focus","pause","freeze"].includes(command)&&typeof body.value!=="boolean")return fail(400,"Choose a Lockstep control.");
  if(["freeze","lock_answer"].includes(command)&&!uuid.test(body.player||""))return fail(400,"Choose a student to freeze.");
  if(command==="away"&&(!Number.isInteger(body.revision)||body.revision<0))return fail(400,"Refresh the activity.");
  if(command==="lock_answer"&&(!Number.isInteger(body.draftVersion)||body.draftVersion<1))return fail(400,"Choose a saved student answer.");
  if(command==="draft"&&body.choice!==null&&!answerIndex(body.choice,activity.choices.length))return fail(400,"Choose a valid answer.");
  const secondChoice=body.secondChoice??null;
  if((command==="draft"||command==="submit")&&(
    (secondChoice!==null&&(activity.second_answer==null||!answerIndex(secondChoice,activity.choices.length)||
       body.choice==null||secondChoice===body.choice))||
    (command==="submit"&&activity.second_answer!=null&&secondChoice===null)))
    return fail(400,"Select exactly two choices for this question.");
  const explanation=text(body.explanation,4000);
  if(command==="submit"&&(!answerIndex(body.choice,activity.choices.length)||!explanation))return fail(400,"Choose an answer and explain your reasoning.");
  if(command==="checkpoint"&&(!answerIndex(body.choice)||!Number.isInteger(body.index)||body.index<0))
    return fail(400,"Choose an answer for this checkpoint.");
  const ok=read(await db.rpc("classroom_daily_event",{
    p_scope:scope,p_kind:kind,p_day:day,p_activity:activity.id,p_action:command,
    p_student:forTeacher?(body.player||null):person.id,p_name:person?.name||null,
    p_data:{value:body.value,revision:body.revision,choice:body.choice,secondChoice,explanation,index:body.index,draftVersion:body.draftVersion}
  }));
  if(!ok&&command==="lock_answer")return fail(409,"The student's saved answer changed. Review the latest draft and try again.");
  return ok?reply(200,{ok:true}):fail(409,"Your work is paused, frozen, or the activity changed. Check the status and try again.");
}
