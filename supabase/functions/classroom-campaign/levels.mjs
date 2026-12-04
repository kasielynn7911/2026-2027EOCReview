export const maxLevel = 200;

const theme = (title, places, resource, action, output, curve = 'linear') =>
  ({ title, places: places.split('|'), resource, action, output, curve });

export const games = {
  court: theme('Snowcourt Shootout','Warm-up court|Three-point arc|Full-court press|Championship arena','practice minutes','shot sets','projected points','quadratic'),
  rescue: theme('Operation Whiteout','Supply yard|Icy overpass|Mountain relay|Final evacuation route','supply units','rescue stops','people reached'),
  chess: theme('Algebra Checkmate','Opening book|Center square|Tactical position|Endgame study','clock seconds','moves analyzed','lines verified'),
  obby: theme('Skyline Obby','Rooftop runway|Suspension bridge|Wind tunnel|Skyway design lab','build materials','platform sections','route capacity','quadratic'),
  coaster: theme('Roller Coaster Engineer','Launch track|Banked turn|High-speed hill|Ride certification','steel units','track modules','predicted ride capacity','quadratic'),
  formulas: theme('Formula Forge','Tile bench|Assembly line|Calibration chamber|Formula design studio','material units','prototype runs','usable pieces'),
  flag: theme('Capture the Flag','Practice field|Bridge crossing|Night patrol|Final relay','energy units','scouting loops','territory points'),
  escape: theme('Escape Room','Practice lock|Mirror hallway|Tiled vault|Master lock','clue tokens','locks investigated','evidence points'),
  rally: theme('Pit Stop Rally','Practice laps|Rain circuit|Mountain switchbacks|Endurance final','fuel units','track sectors','race points','quadratic'),
  case: theme('Case Closed','Evidence desk|Witness timeline|Cold-case file|Case conference','investigation hours','evidence checks','verified leads'),
  battleship: theme('Battleship Review','Harbor grid|Reef channel|Open water|Fleet exercise','search tokens','grid sweeps','grid cells cleared'),
  vault: theme('Vault Breakers','Training safe|Laser corridor|Gold reserve|Grand vault','battery units','security bypasses','coins banked','exponential'),
  patient: theme('Operation: Patient Ready','Supply station|Shift handoff|Care simulation|Staffing debrief','supply units','simulated service rounds','checklist points'),
  races: theme('Class Races','Starting line|Relay exchange|Final straight|Race strategy review','pace tokens','training segments','projected points','quadratic'),
  'lock-in': theme('Class Lock-In','Practice podium|Qualifier|Final round|Game-show design studio','timer tokens','quiz rounds','projected points')
};

const customPlaces = {
  sprint:'Warm-up|Checkpoint|Final stretch|Strategy review',
  treasure:'Trailhead|Hidden caches|Treasure vault|Expedition report',
  checkpoint:'Entry gate|Checkpoint lane|Control room|Route audit',
  tower:'Foundation|Midrise|Wind zone|Structural review',
  reactor:'Startup|Cooling loop|Peak load|Systems audit',
  hoops:'Warm-up court|Three-point arc|Full-court press|Championship arena',
  escape:'Practice lock|Mirror hallway|Tiled vault|Master lock',
  memory:'Practice grid|Pattern wall|Recall tournament|Design review'
};

export function customGame(title, style, biology) {
  const places=customPlaces[style]||customPlaces.sprint;
  return biology?theme(title,places,'sample credits','sampling rounds','observations recorded'):
    theme(title,places,'challenge tokens','action sets','challenge points',style==='tower'||style==='hoops'?'quadratic':style==='treasure'?'exponential':'linear');
}

export function biologyGame(design) {
  return theme(design.title,design.places.join('|'),'sample credits','sampling rounds','observations recorded');
}

export function levelFor(design, level, biology=false) {
  const depth=Math.ceil(level/50);
  const band=(level-1)%50;
  const zone=design.places[depth-1];
  const stop=3+Math.floor(band/5);
  const step=2+Math.floor(band/10);
  const slope=3+level;
  const base=7+level;
  const letterA=biology?'Site A':'Plan A',letterB=biology?'Site B':'Plan B';
  const lesson=biology?'Treat these as simulated sampling data.':'Treat all totals as estimates for this challenge.';
  const growth=design.curve==='quadratic'?' + x²':design.curve==='exponential'?' + 2^⌊x/2⌋':'';
  const extra=x=>design.curve==='quadratic'?x*x:design.curve==='exponential'?2**Math.floor(x/2):0;
  const modelA=x=>base+slope*x+extra(x);
  const tradeoff=Math.max(1,Math.floor(slope/2));
  const crossing=stop-2+band%6;
  const modelB=x=>base+crossing*tradeoff+(slope-tradeoff)*x;
  const expressionA=base+' + '+slope+'x'+growth;
  const expressionB=(base+crossing*tradeoff)+' + '+(slope-tradeoff)+'x';
  const formula=letterA+': '+expressionA+'. '+letterB+': '+expressionB+'.';
  const resource=design.resource, action=design.action, output=design.output;
  const kind=biology?'BIOLOGY':depth===1?'A1.F.IF.A.2':design.curve==='linear'?'A1.A.REI.B.2':'A1.F.IF.B.4';
  const task={level,depth,zone,title:design.title,standard:kind,lesson,counter:'Level '+level+' of '+maxLevel};
  if(depth===1){
    return {...task,objective:'Check the starting model',prompt:letterA+' estimates '+output+' with '+expressionA+
      ', where x is the number of '+action+'. Find the estimate when x = '+stop+'.'+
      (design.curve==='exponential'?' The floor symbols ⌊ ⌋ round down to a whole number.':''),
      fields:[{label:'Estimated '+output}],answers:[modelA(stop)],
      hint:'Replace every x in the model with '+stop+', then evaluate in order.'};
  }
  if(depth===2){
    const budget=modelA(stop)+Math.floor((modelA(stop+1)-modelA(stop))/2);
    return {...task,objective:'Work within the limit',prompt:'Each choice of x '+action+' costs '+expressionA+' '+resource+
      '. Your budget is '+budget+' '+resource+'. Choose the largest whole number of '+action+' you can finish.'+
      (design.curve==='exponential'?' The floor symbols ⌊ ⌋ round down to a whole number.':''),
      fields:[{label:'Largest whole number of '+action},{label:'Cost for that choice'}],
      answers:[stop,modelA(stop)],hint:'Test consecutive whole-number values. Your choice must fit, and the next value must go over budget.'};
  }

  function scenario(name,budget,minimum,adjustment){
    const limit=stop+depth;
    const unitCost=step+depth;
    const costB=x=>step+unitCost*x;
    const result=[];
    for(let x=minimum;x<=limit;x++){
      if(unitCost*x<=budget)result.push({plan:letterA,x,score:modelA(x),cost:unitCost*x});
      if(costB(x)<=budget)result.push({plan:letterB,x,score:modelB(x)+adjustment,cost:costB(x)});
    }
    result.sort((a,b)=>b.score-a.score||a.cost-b.cost||a.x-b.x||a.plan.localeCompare(b.plan));
    const best=result[0];
    return {name,budget,minimum,adjustment,limit,unitCost,best,choice:{label:name+' plan',options:[letterA,letterB]},
      fields:[{label:name+' plan',options:[letterA,letterB]},{label:name+' · '+action},{label:name+' · predicted '+output}]};
  }

  const budget=(stop+depth-1)*(step+depth)+band%(step+depth);
  const cases=[scenario('Starting conditions',budget,1+Math.floor(band/15),0)];
  const projectChecks=[
    'Describe an assumption in the model. Propose a test for it and explain how the result could change your recommendation.',
    'Identify the least reliable estimate. Propose what additional data to collect and describe how to use it to revise your model.',
    'Find a plausible budget outside the given cases. Explain how you would locate a point where the preferred plan changes.',
    'Propose a change to one model that accounts for diminishing returns. Explain which of your recommendations might change.'
  ];
  if(depth===4){
    cases.push(scenario('Reduced budget',budget-(step+depth)*(1+band%3),2,0));
    cases.push(scenario('Changed conditions',budget+step,3,Math.floor(modelA(stop)/(2+band%4))));
  }
  return {...task,
    standard:biology?'BIOLOGY':depth===3?'A1.F.IF.C.9':'A1.N.Q.A.1',
    objective:depth===4?'Design and defend a strategy':'Compare strategies',
    prompt:'Choose the plan and whole-number action count that give the highest '+output+' without exceeding the budget.'+
      ' Each action in '+letterA+' costs '+cases[0].unitCost+' '+resource+'. '+letterB+' has an extra setup cost of '+step+
      ' '+resource+' and the same cost per action. The two output models are '+formula+
      ' In a tie, choose the lower-cost plan, then fewer actions, then '+letterA+'.'+
      (design.curve==='exponential'?' The floor symbols ⌊ ⌋ round down to a whole number.':''),
    cases:cases.map(({name,budget,minimum,limit,adjustment})=>({name,text:'Budget: '+budget+' '+resource+
      '. Choose from '+minimum+' to '+limit+' '+action+'.'+(adjustment?' '+letterB+' gains '+adjustment+' additional '+output+'.':'')})),
    fields:cases.flatMap(item=>item.fields),
    answers:cases.flatMap(({best})=>[best.plan,best.x,best.score]),
    hint:'Find the largest affordable count for each plan, apply the separate output rules, and compare the results.',
    ...(depth===4?{written:[
      'Explain how you checked the two plans across all three cases. Cite at least two of your numerical results.',
      projectChecks[band%projectChecks.length]
    ]}:{})
  };
}
