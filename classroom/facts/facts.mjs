export const title = 'Fact Relay';
export const maxLevel = 200;
export const defaultSeconds = 90;
export const tracks = {
  course: 'Multiplication & division',
  add: 'Addition',
  subtract: 'Subtraction',
  integers: 'Integer rules'
};

const tables = Array.from({length:13}, (_, i) => i);
const divisionTables = tables.slice(1);
const operation = {
  add: ['+', 'Addition'],
  subtract: ['−', 'Subtraction'],
  multiply: ['×', 'Multiplication'],
  divide: ['÷', 'Division']
};

export function stageFor(track, level) {
  if (track !== 'course') return {label:tracks[track], count:15, track, level};
  if (level <= 13) return {label:'Multiply by '+(level-1), count:13, track, level};
  if (level === 14) return {label:'Mixed multiplication', count:20, track, level};
  if (level <= 26) return {label:'Divide by '+(level-14), count:13, track, level};
  if (level === 27) return {label:'Mixed division', count:20, track, level};
  return {label:level < 55 ? 'Mixed multiplication & division' :
    level < 100 ? 'Mixed operations' : 'Mixed operations with signed integers', count:20, track, level};
}

export function minimumFor(stage) {
  return Math.ceil(stage.count * .85);
}

function item(op, left, right) {
  const answer = op === 'add' ? left+right : op === 'subtract' ? left-right
    : op === 'multiply' ? left*right : left/right;
  const prompt = left+' '+operation[op][0]+' '+(right < 0 ? '('+right+')' : right)+' = ?';
  const skill = left < 0 || right < 0 ? 'Integer '+operation[op][1].toLowerCase() : operation[op][1];
  return {op,left,right,answer,prompt,skill};
}

function shuffled(items) {
  const deck = [...items];
  for (let i=deck.length-1; i>0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [deck[i],deck[j]] = [deck[j],deck[i]];
  }
  return deck;
}

function product(a,b) { return item('multiply',a,b); }
function quotient(divisor,result) { return item('divide',divisor*result,divisor); }

export function createDeck(stage) {
  const {track,level,count} = stage;
  if(track === 'course' && level <= 13) return shuffled(tables.map(i=>product(level-1,i)));
  if(track === 'course' && level > 14 && level <= 26) return shuffled(tables.map(i=>quotient(level-14,i)));
  const signed = track === 'integers' || track === 'course' && level >= 100;
  const operations = track !== 'course' ? (signed ? ['add','subtract','multiply','divide'] : [track])
    : level === 14 ? ['multiply']
    : level === 27 ? ['divide']
    : level < 55 ? ['multiply','divide']
    : ['multiply','divide','add','subtract'];

  const minimumFactor = track === 'course' ? Math.max(0,Math.min(7,Math.floor((level-28)/12))) : 0;
  const factors = tables.slice(minimumFactor);
  const bound = Math.min(120,12+Math.max(0,level-55));
  const values = track === 'course' && level > 55
    ? Array.from({length:13},(_,i)=>Math.round(1+i*(bound-1)/12)) : tables;
  const decks = operations.map(op=>{
    const first = op === 'divide' ? divisionTables.slice(Math.max(0,minimumFactor-1))
      : op === 'multiply' ? factors : values;
    const second = op === 'divide' || op === 'multiply' ? factors : values;
    const bank = first.flatMap(a=>second.flatMap(b=>{
      if(track === 'subtract' && b>a)return [];
      if(!signed)return [op === 'divide' ? quotient(a,b) : item(op,a,b)];
      return [-1,1].flatMap(s=>[-1,1].flatMap(t=>{
        if ((a===0&&s===-1)||(b===0&&t===-1)) return [];
        return [op === 'divide' ? quotient(a*s,b*t) : item(op,a*s,b*t)];
      }));
    }));
    return shuffled(bank);
  });
  // Rotate through operation-specific decks so mixed rounds cover every operation.
  return shuffled(Array.from({length:count},(_,i)=>decks[i%decks.length][Math.floor(i/decks.length)]));
}

export function explanation(fact) {
  const {op,left:a,right:b,answer}=fact;
  const grouped = x => x<0 ? '('+x+')' : String(x);
  if(op==='divide'){
    if(a===0)return 'Zero shared into any nonzero number of equal groups gives zero in each group.';
    const positive = 'Ask: '+Math.abs(b)+' times what equals '+Math.abs(a)+'? '+
      Math.abs(b)+' × '+Math.abs(answer)+' = '+Math.abs(a)+'.';
    return positive+(a < 0 || b < 0 ? ' Same signs give a positive quotient. Different signs give a negative quotient.' : '')+
      ' Check: '+grouped(b)+' × '+grouped(answer)+' = '+a+'. So the quotient is '+answer+'.';
  }
  if(op==='multiply'){
    if(a===0||b===0)return 'Any number multiplied by zero is zero.';
    return 'Multiply the magnitudes: '+Math.abs(a)+' × '+Math.abs(b)+' = '+Math.abs(answer)+'.'+
      (a<0||b<0 ? ' Same signs give a positive product. Different signs give a negative product. The result is '+answer+'.' :
        ' Think of '+a+' groups of '+b+'.');
  }
  if(op==='subtract')return 'Subtract by adding the opposite. '+a+' − '+grouped(b)+' = '+a+' + '+grouped(-b)+' = '+answer+'.';
  if(a<0||b<0)return 'For matching signs, add the magnitudes and keep the sign. For different signs, subtract the smaller magnitude from the larger and use the sign of the larger (or 0 when they match). The result is '+answer+'.';
  return 'Start at '+Math.max(a,b)+' and count up '+Math.min(a,b)+' to land on '+answer+'.';
}

export function practiceFor(fact) {
  if(fact.op==='divide') {
    const result = fact.answer === 12 ? 11 : fact.answer+1;
    return quotient(fact.right,result);
  }
  return item(fact.op,fact.left,fact.right===12 ? 11 : fact.right+1);
}

export function roundClock(ms) {
  if(ms===null)return 'Untimed';
  const seconds = Math.ceil(ms/1000);
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
