export const bounds = [14, 44, 104, 150];
const length = index => bounds[index + 1] - bounds[index];
const number = value => String(Math.round(value * 10) / 10);
const gcd = (a, b) => b ? gcd(b, a % b) : a;
function fraction(top, bottom) {
  const divisor = gcd(top, bottom);
  return bottom === divisor ? String(top / divisor) : top / divisor + '/' + bottom / divisor;
}

export const contracts = Array.from({length:18}, (_, index) => {
  const floor = 6 + index % 6;
  const drop = 27 + 9 * Math.floor(index / 6);
  const crest = floor + drop;
  const exit = floor + 4 * drop / 9;
  const boost = 8 + index % 6;
  const gate = (exit + 4) / 2 + boost;
  const band = ['Pine Ridge', 'Canyon Run', 'Summit Works'][Math.floor(index / 6)];
  return {name:band + ' ' + (index % 6 + 1), floor, crest, exit, gate, boost};
});

export function sections({floor, crest, exit, gate, boost}, contractIndex) {
  const a = crest - floor;
  const run = length(2);
  const lift = rise => ({
    label: 'h(t) = 4 + (' + fraction(rise, 900) + ')t²',
    height: t => 4 + rise * (t / 30) ** 2
  });
  const drop = (bottom, vertex, rise) => ({
    label: 'h(t) = ' + bottom + ' + (' + fraction(rise, vertex ** 2) + ')(t − ' + vertex + ')²',
    height: t => bottom + rise * ((t - vertex) / vertex) ** 2
  });
  const hill = bonus => ({
    label: 'k = ' + bonus,
    height: t => exit + (4 - exit) * (t / run) + 4 * bonus * (t / run) * (1 - t / run)
  });
  const specs = [
    {
      name:'Chain lift', dok:2, standard:'A1.F.IF.C.8',
      prompt:'The lift follows h(t) = 4 + at². At t = 30 m it must reach the ' + crest + ' m release platform. Which equation fits?',
      choices:[lift(crest - 4), lift(crest - 8), lift(crest + 3)],
      feedback:'The rise is ' + (crest - 4) + ' m. Divide that by 30² to find a.'
    },{
      name:'Valley drop', dok:3, standard:'A1.F.IF.B.4',
      prompt:'The valley must start at ' + crest + ' m, dip to at least ' + floor + ' m, and meet the next section at ' + exit + ' m when t = 60. Which curve satisfies all three checks?',
      choices:[drop(floor,36,a), drop(floor-3,36,a+3), drop(floor,30,a)],
      reasoning:['How can you verify your design?', 'Check h(0) and h(60), then use the vertex to check the minimum.', 'Check only the vertex because both ends always have the same height.', 'Check only h(0) because a matching entry guarantees a matching exit.'],
      feedback:'The vertex at t = 36 gives the minimum of ' + floor + ' m. Evaluating both endpoints gives ' + crest + ' m and ' + exit + ' m.'
    },{
      name:'Return hill', dok:3, standard:'A1.F.IF.B.4',
      prompt:'The return hill uses h(t) = ' + exit + ' + (' + (4-exit) + ')(t/46) + 4k(t/46)(1 − t/46). At the midpoint it must reach at least ' + number(gate) + ' m, and the unpowered car must make it over the hill. Which k works?',
      choices:[hill(boost), hill(boost-5), hill(boost+crest)],
      reasoning:['Which checks support your choice?', 'The midpoint boost equals k. Check the midpoint height and keep the hill below the lift’s release height.', 'Set k to zero because a larger boost always changes the brake platform height.', 'Pick the largest k because a passive car gains energy when it climbs.'],
      feedback:'At the midpoint t/46 = ½, so the added rise is k. The hill needs k = ' + boost + ' m and must stay below the energy limit of the car.'
    }
  ];
  return specs.map((spec, index) => {
    const offset = (contractIndex + index + 1) % 3;
    const rotated = items => [...items.slice(offset), ...items.slice(0,offset)];
    return {...spec,
      choices:rotated(spec.choices.map((choice,i)=>({...choice,correct:i===0}))),
      reasons:spec.reasoning&&rotated(spec.reasoning.slice(1).map((label,i)=>({label,correct:i===0})))
    };
  });
}

export function survey(specs, selections) {
  return specs.map((spec,index)=>{
    const choice=spec.choices[selections[index]?.track];
    const start=bounds[index];
    return choice&&{start,end:bounds[index+1],height:x=>choice.height(x-start)};
  });
}

// A classroom energy model. The lift powers the car. After release the car
// trades height for speed and loses a little energy along the track.
export function testTrack(contract, track) {
  const samples=[];
  let report='Passed';
  let previous=4;
  let distance=0;
  let peak=0;
  let clearance=Infinity;
  let stalled=false;
  let reason='All the joins, the valley clearance and the return gate passed. The car reached the brakes.';
  const stop=(message,x,y)=>{
    report='Needs revision';
    reason=message;
    samples.push({x,y,speed:0,distance});
  };
  for(let x=0;x<=14;x+=1) samples.push({x,y:4,speed:4,distance:x});
  distance=14;
  let release=0;
  for(const [index,segment] of track.entries()){
    if(Math.abs(segment.height(segment.start)-previous)>.05){
      stop('The rails do not line up at the ' + ['station','lift exit','valley exit'][index] + '. Compare the endpoint heights.',segment.start,previous);
      return {report,reason,samples,peak};
    }
    for(let x=segment.start+1;x<=segment.end;x+=1){
      const y=segment.height(x);
      distance+=Math.hypot(1,y-previous);
      previous=y;
      let speed=4;
      if(index>0){
        const energy=release+0.9-y-0.022*(x-44);
        if(energy<=0){
          stalled=true;
          stop('The test car stalled on the climb. Choose a lower return hill and test again.',x-1,samples.at(-1).y);
          break;
        }
        speed=Math.sqrt(2*9.81*energy);
        if(index===2&&x>145)speed*=Math.max(0,(150-x)/5);
      }
      if(index===1)clearance=Math.min(clearance,y);
      peak=Math.max(peak,speed);
      samples.push({x,y,speed,distance});
    }
    if(stalled)return {report,reason,samples,peak};
    if(index===0)release=previous;
  }
  if(clearance<contract.floor-.05){
    report='Needs revision';
    reason='The car made it through, but the valley drops below the ' + contract.floor + ' m clearance limit.';
  }else if(track[2].height(127)<contract.gate-.05){
    report='Needs revision';
    reason='The car reached the brakes, but the return hill missed the ' + number(contract.gate) + ' m midpoint height.';
  }
  return {report,reason,samples,peak};
}
