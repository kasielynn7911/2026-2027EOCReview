import {practiceQuestion, stageByCode} from './obby/algebra-bank.mjs';

export function algebraPractice(standard, originalPrompt, seed = 0) {
  const bare = String(standard || '').replace(/^A1\./,'')
    .replace(/^(SSE|APR|CED|REI)\./,'A.$1.').replace(/(\.\d)([a-z])$/,'$1.$2');
  const code = 'A1.' + bare;
  const stage = stageByCode[code] || stageByCode[code.replace(/\.[a-z]$/, '')];
  if (!stage) return {prompt:originalPrompt, rework:true};
  const form = Math.abs(Number(seed)||0)%12+3;
  const worked = practiceQuestion(stage,1,form);
  const {prompt, options, explanation} = practiceQuestion(stage,1,form+12);
  if (prompt === originalPrompt) return {prompt:originalPrompt, rework:true};
  return {
    prompt, choices:options, answer:options[0], hint:explanation,
    example:worked.prompt+' '+worked.explanation+' The answer is '+worked.options[0]+'.'
  };
}
