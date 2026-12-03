// Keep calculated answer keys exact even when a small language model miscalculates.
export const skillNames={
  equation:'Solving linear equations', inequality:'Solving inequalities',
  quadratic:'Quadratic functions', system:'Systems of equations', exponent:'Exponential models',
  polynomial:'Polynomial operations', rate:'Average rate of change', evaluate:'Function notation'
};

export function mathSkill(text){
  const value=text.toLowerCase();
  if(/inequalit|a\.rei\.b\.2/.test(value))return 'inequality';
  if(/quadrat|parabol|vertex|discriminant|a\.rei\.b\.3/.test(value))return 'quadratic';
  if(/system|simultaneous|elimination|a\.rei\.c\.4/.test(value))return 'system';
  if(/exponen|growth factor|decay factor|f\.le/.test(value))return 'exponent';
  if(/polynom|distribut|a\.apr/.test(value))return 'polynomial';
  if(/rate of change|slope|f\.if\.b\.6/.test(value))return 'rate';
  if(/function notation|evaluate a function|f\.if\.a\.2/.test(value))return 'evaluate';
  if(/algebra|linear equation|solve for x|one[- ]step|two[- ]step|a\.rei/.test(value))return 'equation';
  return '';
}

const fmt=n=>n<0?'−'+Math.abs(n):String(n);
const term=n=>n<0?' − '+Math.abs(n):' + '+n;
const issue=(prompt,right,wrong,explanation)=>({prompt,right:String(right),wrong:wrong.map(String),explanation});
export function mathQuestion(skill,n,hard){
  const a=2+n%9,b=2+n%13,x=3+n%21,y=1+n%11;
  if(skill==='equation'){
    return hard?issue('Solve '+a+'(x − '+y+') + '+b+' = '+(a*(x-y)+b)+'.',x,[x+y,x-1,a*x],
      'Subtract '+b+', divide by '+a+', then add '+y+'.'):
      issue('Solve '+a+'x + '+b+' = '+(a*x+b)+'.',x,[x+1,x-1,a*x],'Subtract '+b+' from both sides, then divide by '+a+'.');
  }
  if(skill==='inequality'){
    return issue('Solve '+fmt(-a)+'x + '+b+' ≥ '+fmt(b-a*x)+'.','x ≤ '+x,
      ['x ≥ '+x,'x < '+x,'x ≤ '+(x+1)],'Subtract '+b+' and divide by '+fmt(-a)+'. Reverse the sign because the divisor is negative.');
  }
  if(skill==='quadratic'){
    return hard?issue('Find the minimum value of f(x) = '+a+'(x − '+x+')²'+term(-b)+'.',fmt(-b),[b,x,-b+1],
      'The squared term is zero at x = '+x+' and cannot be negative. The minimum is '+fmt(-b)+'.'):
      issue('Find the vertex of y = (x − '+x+')²'+term(-b)+'.','('+x+', −'+b+')',
        ['(−'+x+', −'+b+')','('+x+', '+b+')','(−'+b+', '+x+')'],'Vertex form y = a(x − h)² + k gives vertex (h, k).');
  }
  if(skill==='system'){
    return issue('Solve the system x + y = '+(x+y)+' and '+a+'x − y = '+(a*x-y)+'.','('+x+', '+y+')',
      ['('+(x+1)+', '+y+')','('+x+', '+(y+1)+')','('+(x-1)+', '+(y+1)+')'],
      'Add the two equations to eliminate y, then use x + y = '+(x+y)+' to find y.');
  }
  if(skill==='exponent'){
    const percent=5+n%15;
    return issue('A quantity starts at '+a*10+' and grows '+percent+'% each period. Which model gives the quantity after t periods?',(a*10)+'(1.'+String(percent).padStart(2,'0')+')ᵗ',
      [(a*10)+'(0.'+String(percent).padStart(2,'0')+')ᵗ',(a*10)+' + '+percent+'t',(a*10)+'('+percent+')ᵗ'],
      'Multiply by 1 plus the growth rate each period.');
  }
  if(skill==='polynomial'){
    return issue('Expand (x + '+a+')(x + '+b+').','x² + '+(a+b)+'x + '+a*b,
      ['x² + '+a*b+'x + '+(a+b),'x² + '+(a+b)+'x + '+(a*b+1),'x² + '+a*b],
      'Distribute both binomials and combine the x-terms.');
  }
  if(skill==='rate'){
    return issue('Find the average rate of change of f(x) = x² + '+b+' from x = '+a+' to x = '+(a+x)+'.',2*a+x,
      [2*a+x+1,2*a+x-1,(2*a+x)*x],'Compute the change in output and divide by '+x+', the change in input.');
  }
  return issue('Given f(x) = '+a+'x + '+b+', what is f('+x+')?',a*x+b,[a*x+b+1,a*x,b+x],
    'Replace x with '+x+', multiply, then add '+b+'.');
}

export function bankQuestion(skill,n,hard,standard){
  const q=mathQuestion(skill,n,hard);
  const choices=[q.right,...q.wrong];
  const shift=n%4;
  const rotated=choices.slice(shift).concat(choices.slice(0,shift));
  if(new Set(rotated).size!==4)return bankQuestion(skill,n+1,hard,standard);
  return {prompt:q.prompt,choices:rotated,answer:rotated.indexOf(q.right),standard,explanation:q.explanation};
}
