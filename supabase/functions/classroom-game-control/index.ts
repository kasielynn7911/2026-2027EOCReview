import {createClient} from "npm:@supabase/supabase-js@2.49.1";
import {formulaBank} from "./formula-bank.ts";
const db=createClient(Deno.env.get("SUPABASE_URL")||"",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"");
const origin="https://kasielynn7911.github.io";
const headers={"Content-Type":"application/json","Access-Control-Allow-Origin":origin,
  "Access-Control-Allow-Headers":"content-type,x-teacher-browser,authorization","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
const respond=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
const error=(status:number,message:string)=>respond(status,{error:message});
const rules="classroom_game_rules", players="classroom_game_players", answers="classroom_game_answers";
const builtins=new Map(Object.entries({formulas:"Formula Forge",court:"Snowcourt Shootout",rescue:"Operation Whiteout",chess:"Algebra Checkmate",
  obby:"Skyline Obby",coaster:"Roller Coaster Engineer","midnight-coaster":"Midnight Coaster Works",flag:"Capture the Flag",escape:"Escape Room",rally:"Pit Stop Rally",
  case:"Case Closed",battleship:"Battleship Review",vault:"Vault Breakers",patient:"Operation: Patient Ready",races:"Class Races",facts:"Fact Relay"}));
const uuid=(value:unknown)=>typeof value==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const text=(value:unknown,max:number)=>typeof value==="string"?value.trim().slice(0,max):"";
const timestamp=()=>new Date().toISOString();
const validToken=(value:string)=>/^[a-f0-9]{64}$/.test(value);
const digest=async (value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),
  b=>b.toString(16).padStart(2,"0")).join("");
function read(result:any){if(result.error)throw result.error;return result.data;}
const bio=(scope:string)=>scope.startsWith("b:");
const bearer=(req:Request)=>req.headers.get("authorization")?.replace(/^Bearer /i,"")||"";
async function teacher(req:Request,scope:string){
  const token=bio(scope)?bearer(req):req.headers.get("x-teacher-browser")||"";
  if(!validToken(token))return false;
  const tokenHash=await digest(token);
  if(bio(scope))return Boolean(read(await db.from("biology_teacher_sessions").select("token_hash").eq("token_hash",tokenHash).gt("expires_at",timestamp()).maybeSingle()));
  const row=read(await db.from("tomcat_eoc_teacher_browser_access").select("focus_owner,focus_delegate")
    .eq("token_hash",tokenHash).eq("kind","browser").gt("expires_at",timestamp()).maybeSingle());
  return Boolean(row?.focus_owner||row?.focus_delegate);
}
async function participant(req:Request,scope:string,body:any,game:string){
  if(game==="facts"||game==="midnight-coaster"){
    const token=bearer(req);
    if(!validToken(token))return null;
    const session=read(await db.from("tomcat_student_sessions")
      .select("credential_version,tomcat_student_accounts(id,first_name,block,credential_version,temporary_until)")
      .eq("digest",await digest(token)).gt("expires_at",timestamp()).maybeSingle());
    const account=session?.tomcat_student_accounts;
    if(!account||account.block!==Number(scope.slice(2))||account.credential_version!==session.credential_version||
      (account.temporary_until&&Date.parse(account.temporary_until)<=Date.now()))return null;
    return {id:account.id,name:account.first_name};
  }
  if(!bio(scope)){
    const name=text(body.name,40);
    return uuid(body.player)&&name?{id:body.player,name}:null;
  }
  const token=bearer(req);
  if(!validToken(token))return null;
  const account=read(await db.from("biology_student_sessions").select("biology_students(id,class_id,username)")
    .eq("token_hash",await digest(token)).gt("expires_at",timestamp()).maybeSingle())?.biology_students;
  return account?.class_id===scope.slice(2)?{id:account.id,name:account.username}:null;
}
async function settings(scope:string){
  const data=read(await db.from(rules).select("game,locked,paused,only_game,fact_seconds").eq("scope",scope));
  return {only:data.find((row:any)=>row.game==="*")?.only_game||null,
    games:Object.fromEntries(data.filter((row:any)=>row.game!=="*").map(({game,locked,paused,fact_seconds}:any)=>[
      game,game==="facts"?{locked,paused,seconds:fact_seconds??90}:{locked,paused}]))};
}
const gate=(policy:any,game:string)=>({locked:Boolean(policy.games[game]?.locked||(policy.only&&policy.only!==game)),paused:Boolean(policy.games[game]?.paused)});
function session(scope:string,game:string,player:string){
  return db.from(players).select("frozen").eq("scope",scope).eq("game",game).eq("player",player).maybeSingle();
}
async function archiveAttempt(scope:string,game:string,person:any,attempt:string,fields:any){
  read(await db.from(answers).upsert({scope,game,player:person.id,attempt,...fields},
    {onConflict:"scope,game,player,attempt",ignoreDuplicates:true}));
}
function gradeFact(body:any) {
  const {op,left,right,response}=body;
  if(!["add","subtract","multiply","divide"].includes(op)||![left,right].every(Number.isSafeInteger)||
    Math.abs(left)>144||Math.abs(right)>144||typeof response!=="string"||!/^[-+]?\d{1,4}$/.test(response))return null;
  if(op==="divide"&&(!right||!Number.isInteger(left/right)||Math.abs(right)>12||Math.abs(left/right)>12))return null;
  if(op==="multiply"&&(Math.abs(left)>12||Math.abs(right)>12))return null;
  const [symbol,skill,answer]=op==="add"?["+", "Addition", left+right]:op==="subtract"?["−", "Subtraction", left-right]:
    op==="multiply"?["×", "Multiplication", left*right]:["÷", "Division", left/right];
  return {prompt:left+" "+symbol+" "+(right<0?"("+right+")":right)+" = ?",response,expected:String(answer),
    standard:left<0||right<0?"Integer "+String(skill).toLowerCase():String(skill),correct:Number(response)===answer};
}
function tokenTiles(formula:any){
  const values=[...formula.tokens,...formula.distractors];
  for(let i=values.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[values[i],values[j]]=[values[j],values[i]];}
  return values;
}
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST"||(req.headers.has("origin")&&req.headers.get("origin")!==origin))return error(405,"Request unavailable.");
  try{
    const raw=await req.text();
    if(raw.length>12000)return error(413,"Request is too large.");
    let body;try{body=JSON.parse(raw);}catch{return error(400,"Invalid request.");}
    const {scope,game,action}=body||{};
    if(typeof scope!=="string"&&!scope)return error(400,"Choose a class.");
    if(!/^a:(1|3|4|5)$/.test(scope)&&!(typeof scope==="string"&&scope.startsWith("b:")&&uuid(scope.slice(2))))return error(400,"Choose a class.");
    if(action==="policy")return respond(200,await settings(scope));
    const validGame=game==="formulas"||(!bio(scope)&&builtins.has(game))||(typeof game==="string"&&game.startsWith("custom:")&&uuid(game.slice(7)));
    if(["catalog","feed","control","freeze","fact_timer"].includes(action)){
      if(!await teacher(req,scope))return error(401,"Sign in to the teacher dashboard.");
      if(action==="catalog"){
        const options=bio(scope)?[["formulas","Formula Forge"]]:[...builtins];
        const list=bio(scope)?db.from("biology_games").select("id,title").eq("class_id",scope.slice(2)):
          db.from("tomcat_teacher_games").select("id,title").eq("block",Number(scope.slice(2)));
        return respond(200,{games:[...options,...read(await list).map((entry:any)=>["custom:"+entry.id,entry.title])]});
      }
      if(!validGame)return error(400,"Choose a game.");
      if(action==="fact_timer"){
        const {seconds}=body;
        if(game!=="facts"||!Number.isInteger(seconds)||(seconds!==0&&(seconds<15||seconds>600)))
          return error(400,"Enter 15 to 600 seconds, or choose Untimed.");
        read(await db.from(rules).upsert({scope,game,fact_seconds:seconds},{onConflict:"scope,game"}));
        return respond(200,await settings(scope));
      }
      if(action==="control"){
        if(!["locked","paused","only"].includes(body.control)||typeof body.value!=="boolean")return error(400,"Choose a control.");
        read(await db.rpc("classroom_game_rule",{p_scope:scope,p_game:game,p_control:body.control,p_value:body.value}));
        return respond(200,await settings(scope));
      }
      if(action==="freeze"){
        if(!uuid(body.player)||typeof body.value!=="boolean")return error(400,"Choose a student.");
        read(await db.from(players).update({frozen:body.value}).eq("scope",scope).eq("game",game).eq("player",body.player));
        return respond(200,{ok:true});
      }
      const [scores,latest,people,policy]=await Promise.all([
        db.rpc("classroom_game_scores",{p_scope:scope,p_game:game}),
        db.from(answers).select("player,prompt,response,expected,explanation,standard,correct,created_at")
          .eq("scope",scope).eq("game",game).order("created_at",{ascending:false}).limit(75),
        db.from(players).select("player,name").eq("scope",scope).eq("game",game),settings(scope)]);
      const names=new Map(read(people).map((p:any)=>[p.player,p.name]));
      return respond(200,{policy,scores:read(scores),latest:read(latest).map((row:any)=>({...row,name:names.get(row.player)||"Student"}))});
    }
    if(["competition_join","competition_board","competition_score"].includes(action)){
      if(bio(scope)||game!=="obby")return error(400,"Open Skyline Obby from your class page.");
      const person=await participant(req,scope,body,game);
      if(!person)return error(401,"Check in to join Class Competition.");
      const rule=gate(await settings(scope),game);
      const student=read(await session(scope,game,person.id));
      if(rule.locked||rule.paused||student?.frozen)return error(423,"Skyline Obby is locked or paused.");
      const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Chicago",dateStyle:"short"}).format(new Date());
      const cup="obby-cup:"+day;
      const alias="Runner "+(await digest(scope+day+person.id)).slice(0,7).toUpperCase();
      if(action==="competition_join"){
        read(await db.from(players).upsert({scope,game:cup,player:person.id,name:alias,touched:timestamp()},
          {onConflict:"scope,game,player"}));
        return respond(200,{alias});
      }
      if(!read(await session(scope,cup,person.id)))return error(401,"Join Class Competition first.");
      if(action==="competition_score"){
        if(!Number.isSafeInteger(body.checkpoint)||body.checkpoint<1||body.checkpoint>100000)
          return error(400,"Finish a checkpoint first.");
        await archiveAttempt(scope,cup,person,"checkpoint:"+body.checkpoint,{
          prompt:"Course checkpoint",response:String(body.checkpoint),correct:true
        });
        return respond(200,{ok:true});
      }
      const totals=read(await db.rpc("classroom_game_scores",{p_scope:scope,p_game:cup}));
      const ranked=totals.map(({name,correct}:any)=>({alias:name,checkpoints:Number(correct)}))
        .sort((a:any,b:any)=>b.checkpoints-a.checkpoints||a.alias.localeCompare(b.alias)).slice(0,20);
      return respond(200,{rows:ranked});
    }
    if(!validGame||!["presence","record","state","formula_open","formula_answer","fact_answer"].includes(action))return error(400,"Choose a game.");
    const person=await participant(req,scope,body,game);
    if(!person)return error(401,"Check in with your class first.");
    if(["presence","record","formula_open","fact_answer"].includes(action)){
      read(await db.from(players).upsert({scope,game,player:person.id,name:person.name,touched:timestamp()},{onConflict:"scope,game,player"}));
    }
    const [policy,player]=await Promise.all([settings(scope),session(scope,game,person.id).then(read)]);
    const access={...gate(policy,game),frozen:Boolean(player?.frozen)};
    if(action==="presence"||action==="state")return respond(200,access);
    if(access.locked||access.paused||access.frozen)return error(423,"Your teacher has paused or locked this game.");
    if(action==="fact_answer"){
      if(game!=="facts"||!uuid(body.attempt))return error(400,"Choose a fact to answer.");
      const grade=gradeFact(body);
      if(!grade)return error(400,"Enter a whole number.");
      await archiveAttempt(scope,game,person,body.attempt,grade);
      const saved=read(await db.from(answers).select("prompt,response,expected,standard,correct")
        .eq("scope",scope).eq("game",game).eq("player",person.id).eq("attempt",body.attempt).single());
      return respond(200,saved);
    }
    if(action==="record"){
      if(game==="formulas"||game==="facts")return error(400,"Use the game to submit your answer.");
      if(!uuid(body.attempt)||!text(body.prompt,500))return error(400,"Choose an answer.");
      await archiveAttempt(scope,game,person,body.attempt,{prompt:text(body.prompt,500),response:text(body.response,900),
        expected:text(body.expected,500),standard:text(body.standard,90),correct:typeof body.correct==="boolean"?body.correct:null});
      return respond(200,{ok:true});
    }
    if(game!=="formulas")return error(400,"Choose Formula Forge.");
    const bank=formulaBank(scope);
    const getAnswers=()=>db.from(answers).select("attempt,correct,response,explanation").eq("scope",scope).eq("game",game).eq("player",person.id);
    if(action==="formula_open")return respond(200,{rounds:bank.map(q=>({prompt:q.prompt,meaning:q.meaning,tiles:tokenTiles(q)})),saved:read(await getAnswers())});
    const index=body.index,pieces=body.pieces,meaning=text(body.explanation,900);
    if(!Number.isInteger(index)||!bank[index]||!meaning||!Array.isArray(pieces)||pieces.length<2||pieces.length>12||
      pieces.some(piece=>typeof piece!=="string"||piece.length>80))return error(400,"Build the formula and explain what it means.");
    const item=bank[index], attempt="round:"+index;
    const correct=pieces.length===item.tokens.length&&pieces.every((piece,i)=>piece===item.tokens[i]);
    await archiveAttempt(scope,game,person,attempt,{prompt:item.prompt,response:pieces.join(" "),expected:item.tokens.join(" "),
      explanation:meaning,standard:item.standard,correct});
    const saved=read(await getAnswers().eq("attempt",attempt).single());
    return respond(200,{correct:saved.correct,expected:item.tokens.join(" ")});
  }catch{
    return error(503,"Game controls could not connect. Try again.");
  }
});
