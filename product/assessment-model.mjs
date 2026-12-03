export const validFirstName = /^\p{L}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*$/u;

export function publicQuestion(q) {
  return {prompt:q.prompt,choices:q.choices,table:q.table,reasonPrompt:q.reasonPrompt,reasons:q.reasons};
}
export function shuffledOrder(length, random=Math.random) {
  const order=Array.from({length},(_,index)=>index);
  for(let i=order.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [order[i],order[j]]=[order[j],order[i]];
  }
  return order;
}
export function correct(q,response) {
  if(!Number.isInteger(response?.choice)||(q.reasons&&!Number.isInteger(response?.reason)))return null;
  return response.choice===q.key&&(!q.reasons||response.reason===q.reasonKey);
}
export function cleanAnswer(q,input) {
  if(input===undefined)return undefined;
  if(!input||typeof input!=='object')return false;
  const option=(value,list)=>value===null||(Number.isInteger(value)&&value>=0&&value<list.length);
  const choice=input.choice??null, reason=input.reason??null;
  if(!option(choice,q.choices)||!option(reason,q.reasons||[]))return false;
  return {choice,reason};
}
export function reportFor(assessment,attempt,teacher=false) {
  return attempt.question_order.map((index,position)=>{
    const q=assessment.questions[index];
    const response=attempt.answers[position]||{};
    return {...publicQuestion(q),response,correct:correct(q,response),key:q.key,
      reasonKey:q.reasonKey,explanation:q.explanation,...(teacher?{dok:q.dok,standard:q.standard}:{})};
  });
}
export function scoreFor(assessment,attempt) {
  let right=0,answered=0;
  for(const [position,index] of attempt.question_order.entries()){
    const result=correct(assessment.questions[index],attempt.answers[position]);
    if(result!==null){answered++;if(result)right++;}
  }
  return {right,answered,total:attempt.question_order.length};
}
export function roomView(room,assessment) {
  return {id:room.id,title:assessment.name,opened_at:room.opened_at,closed_at:room.closed_at,
    focus:Boolean(room.focus),paused:Boolean(room.paused)};
}
export function studentView(room,assessment,attempt,includeQuestions=false) {
  const response={room:roomView(room,assessment),position:attempt.position,answers:attempt.answers,
    frozen:Boolean(attempt.frozen),submitted_at:attempt.submitted_at};
  if(includeQuestions)response.questions=attempt.question_order.map(i=>publicQuestion(assessment.questions[i]));
  if(attempt.submitted_at){
    response.score=scoreFor(assessment,attempt);
    response.report=reportFor(assessment,attempt);
  }
  return response;
}
export function teacherAttempt(assessment,attempt,detail=false) {
  return {id:attempt.id,name:attempt.first_name,position:attempt.position,frozen:Boolean(attempt.frozen),
    joined_at:attempt.joined_at,last_seen_at:attempt.last_seen_at,submitted_at:attempt.submitted_at,
    departures:attempt.departures,score:scoreFor(assessment,attempt),
    ...(detail?{report:reportFor(assessment,attempt,true)}:{})};
}
