import { wordProblem } from './word-problems.mjs?v=1';
import { stages, practiceQuestion, questionCount } from './algebra-bank.mjs';
export { stages, questionCount };
const target=24;

export function normalizeRecord(saved) {
  const existing = saved && typeof saved==='object' ? saved : {};
  if(existing.curriculum===2)return existing;
  return {curriculum:2,tier:1,stage:0,cursor:0,form:0,passed:[],completed:Math.max(0,Number(existing.completed)||0),
    legacyCompleted:Math.max(0,Number(existing.completed)||0),earned:existing.earned===true,pieces:existing.pieces||[],
    kitTier:1,power:0,streak:0,projects:existing.projects||{}};
}
export const currentTier=record=>Math.min(4,record.tier);
export const currentStage=record=>stages[Math.min(stages.length-1,record.stage)];
export const routeParts=record=>Math.min(6,2+(record.kitTier||currentTier(record)));

export function questionFor(record) {
  const stage = currentStage(record), tier = currentTier(record);
  const form = record.form + (record.questionVariant||0);
  const item=checkpointItem(stage,Math.min(tier,3),form);
  if(tier===2){
    const changed=checkpointItem(stage,1,form+1);
    return {...item,standard:stage.code,reasoning:[changed.prompt,changed.options],
      reasoningExplanation:changed.explanation};
  }
  return {...item,standard:stage.code};
}
function checkpointItem(stage,tier,form) {
  const problem = form % 3 !== 2 && wordProblem(stage,tier,form);
  return problem ? {...problem,dok:tier} : practiceQuestion(stage,tier,form);
}
export function nextRecord(record,correct) {
  const next={...record,passed:[...record.passed],cursor:record.cursor+1,
    form:record.form+1+(record.questionVariant||0),questionVariant:0};
  if(correct&&!next.passed.includes(record.cursor))next.passed.push(record.cursor);
  if(next.cursor<questionCount)return next;
  if(next.passed.length>=target)return advance(next);
  next.remediation=true;
  next.cursor=Array.from({length:questionCount},(_,i)=>i).find(i=>!next.passed.includes(i));
  return next;
}
function advance(record){
  const last=record.stage===stages.length-1;
  return {...record,stage:last?0:record.stage+1,tier:last?record.tier+1:record.tier,form:0,cursor:0,
    passed:[],questionVariant:0,earned:false,missed:false,remediation:false};
}
export function avoidPassed(record){
  if(record.tier>=4||!record.remediation||!record.passed.includes(record.cursor))return;
  while(record.passed.includes(record.cursor))record.cursor++;
  if(record.cursor===questionCount)record.cursor=Array.from({length:questionCount},(_,i)=>i).find(i=>!record.passed.includes(i));
}
export function submitProject(record,evidence) {
  return advance({...record,projects:{...record.projects,[currentStage(record).id]:evidence}});
}
