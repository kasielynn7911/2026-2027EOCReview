const zero=[0n,1n],one=[1n,1n];
const isZero=([n])=>n===0n;

function fraction(n,d){
  if(!d)throw Error('Division by zero.');
  if(d<0n){n=-n;d=-d;}
  let a=n<0n?-n:n,b=d;
  while(b)[a,b]=[b,a%b];
  return [n/a,d/a];
}
function add([a,b],[c,d]){return fraction(a*d+c*b,b*d);}
function neg([n,d]){return [-n,d];}
function multiply([a,b],[c,d]){return fraction(a*c,b*d);}
function divide([a,b],[c,d]){return fraction(a*d,b*c);}
function format([n,d]){return d===1n?String(n):n+'/'+d;}

function readEquation(text,variable){
  const input=text.trim().toLowerCase().replaceAll('−','-').replaceAll('×','*').replaceAll('÷','/');
  if(input.length>180)throw Error('Enter one short equation on this line.');
  const tokens=input.match(/\d+(?:\.\d+)?|\.\d+|[a-z]|[+*/=()-]|\S/g)??[];
  let index=0;
  const peek=()=>tokens[index];
  const take=()=>tokens[index++];
  function atom(){
    const token=take();
    if(token==='('){
      const result=sum();
      if(take()!==')')throw Error('Check the parentheses.');
      return result;
    }
    if(token===variable)return [one,zero];
    if(token&&/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(token)){
      const [whole,decimal='']=token.split('.');
      if(whole.length+decimal.length>12)throw Error('Use a number with at most 12 digits.');
      return [zero,fraction(BigInt(whole+decimal),10n**BigInt(decimal.length))];
    }
    throw Error('Use a linear equation with one variable, numbers, and arithmetic operations.');
  }
  function factor(){
    if(peek()==='+'){take();return factor();}
    if(peek()==='-'){take();return factor().map(neg);}
    return atom();
  }
  function product(){
    let value=factor();
    while(peek()==='*'||peek()==='/'||peek()==='('||peek()===variable){
      const op=peek();
      if(op==='*'||op==='/')take();
      const right=factor();
      if(op==='/'){
        if(peek()===variable||peek()==='(')throw Error('Use parentheses or an explicit multiplication sign after a fraction.');
        if(!isZero(right[0]))throw Error('A variable in the denominator needs manual review.');
        value=value.map(part=>divide(part,right[1]));
      }else{
        if(!isZero(value[0])&&!isZero(right[0]))throw Error('A product of variable terms needs manual review.');
        value=isZero(right[0])?value.map(part=>multiply(part,right[1])):
          right.map(part=>multiply(part,value[1]));
      }
    }
    return value;
  }
  function sum(){
    let value=product();
    while(peek()==='+'||peek()==='-'){
      const op=take(),right=product();
      value=value.map((part,i)=>add(part,op==='-'?neg(right[i]):right[i]));
    }
    return value;
  }
  const left=sum();
  if(take()!=='=')throw Error('Enter exactly one equals sign per line.');
  const right=sum();
  if(index!==tokens.length)throw Error('Check the equation or review this line manually.');
  const coefficient=add(left[0],neg(right[0]));
  const constant=add(right[1],neg(left[1]));
  if(isZero(coefficient))return isZero(constant)?'All real numbers':'No solution';
  return variable+' = '+format(divide(constant,coefficient));
}

function equationVariable(original){
  const variables=new Set(original.toLowerCase().match(/[a-z]/g)??[]);
  if(variables.size!==1)throw Error('Enter a starting linear equation with one variable.');
  return [...variables][0];
}

export function followUpEquation(original,offset){
  if(!Number.isInteger(offset)||offset===0||Math.abs(offset)>12)throw Error('Choose a nonzero offset from −12 to 12.');
  const variable=equationVariable(original);
  const originalSolution=readEquation(original,variable);
  if(!originalSolution.includes('='))throw Error('Use a starting equation with one solution.');
  const expression='('+variable+(offset<0?' − ':' + ')+Math.abs(offset)+')';
  const equation=original.trim().replace(new RegExp(variable,'gi'),expression);
  const solution=readEquation(equation,variable);
  return {equation,solution,prompt:'Solve '+equation+'. Show your work and explain why one operation you used keeps both sides equal.'};
}

export function reviewEquations(original,work){
  const variable=equationVariable(original);
  const solution=readEquation(original,variable);
  let previous=solution;
  const lines=work.split(/\r?\n/).flatMap((raw,index)=>{
    const text=raw.trim();
    if(!text)return [];
    const line=index+1;
    try{
      const current=readEquation(text,variable);
      const comparedWith=previous===null?'the starting equation':'the preceding equation';
      const before=previous??solution;
      previous=current;
      return [{line,text,message:current===before
        ?'Same solution set as '+comparedWith+' ('+current+').'
        :'Different solution set from '+comparedWith+' ('+before+' to '+current+').'}];
    }catch(error){
      previous=null;
      return [{line,text,message:'Manual review needed. '+error.message}];
    }
  });
  return {solution,lines};
}

export function algebraWorkReview({signedIn}){
  const node=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
  const panel=node('details');
  const form=node('form');
  form.className='homework-review-form';
  const original=Object.assign(node('input'),{type:'text',required:true,maxLength:180,placeholder:'Example: 3(x − 2) = 12'});
  const work=Object.assign(node('textarea'),{rows:6,required:true,maxLength:4000,placeholder:'3x − 6 = 12\n3x = 18\nx = 6'});
  function label(text,input){
    const wrapper=node('label',text);
    wrapper.append(input);
    return wrapper;
  }
  const status=node('p');status.setAttribute('role','status');
  const results=node('ol');
  const review=Object.assign(node('button','Check algebra steps'),{type:'submit'});
  const clear=Object.assign(node('button','Clear work'),{type:'reset'});
  const generate=Object.assign(node('button','Generate follow-up problem'),{type:'button'});
  const followUp=node('section');
  followUp.hidden=true;
  const prompt=node('p');
  const answer=node('p');
  const copy=Object.assign(node('button','Copy student prompt'),{type:'button'});
  const copyStatus=node('p');copyStatus.setAttribute('role','status');
  followUp.append(node('h3','Follow-up problem'),prompt,answer,copy,copyStatus);
  form.append(label('Starting equation',original),label('Student work, one equation per line',work),review,generate,clear);
  panel.append(node('summary','Algebra I work review'),
    node('p','Review one-variable linear equations. This checks whether each line preserves the solution set. It cannot identify AI use. The work stays in this browser.'),
    form,status,results,followUp);
  function reset(){status.textContent='';results.replaceChildren();}
  function clearFollowUp(){
    followUp.hidden=true;prompt.textContent=answer.textContent=copyStatus.textContent='';
  }
  form.addEventListener('reset',()=>{reset();clearFollowUp();});
  form.addEventListener('input',reset);
  original.addEventListener('input',clearFollowUp);
  let lastOffset;
  generate.addEventListener('click',()=>{
    if(!signedIn()||!panel.open)return;
    clearFollowUp();
    if(!original.reportValidity())return;
    const offsets=[-9,-8,-7,-6,-5,-4,-3,-2,2,3,4,5,6,7,8,9].filter(value=>value!==lastOffset);
    try{
      const offset=offsets[Math.floor(Math.random()*offsets.length)];
      const item=followUpEquation(original.value,offset);
      lastOffset=offset;
      prompt.textContent=item.prompt;
      answer.textContent='Teacher answer: '+item.solution;
      followUp.hidden=false;
    }catch(error){status.textContent='Could not make a follow-up problem. '+error.message;}
  });
  copy.addEventListener('click',async()=>{
    if(!signedIn()||!panel.open||followUp.hidden)return;
    try{await navigator.clipboard.writeText(prompt.textContent);copyStatus.textContent='Student prompt copied.';}
    catch{copyStatus.textContent='Copy the student prompt directly from the page.';}
  });
  panel.addEventListener('toggle',()=>{if(!panel.open)form.reset();});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(!signedIn()||!panel.open)return;
    reset();
    try{
      const {solution,lines}=reviewEquations(original.value,work.value);
      status.textContent='Starting solution set: '+solution+'. '+(lines.length<2
        ?'Ask the student to show the steps they took.':'Ask the student to explain an operation between two lines and why it preserves the solution.');
      for(const result of lines){
        const item=node('li');
        item.append(node('strong','Line '+result.line+' · '+result.text),node('p',result.message));
        results.append(item);
      }
    }catch(error){status.textContent='Starting equation needs manual review. '+error.message;}
  });
  return panel;
}
