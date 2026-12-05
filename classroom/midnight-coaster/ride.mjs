const $=id=>document.getElementById(id);
function el(tag,text){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
}
function control(text,action){
  const button=el('button',text);
  button.type='button';
  button.addEventListener('click',action);
  return button;
}
const coaster = {
  stage: 0, unlocked: false, pieces: [], car: 0, frame: 0,
  theme: 'night', depth: '2', testPassed: false
};
const coasterTracks = [
  {name:'Chain lift', start:0, end:0.32, y:t=>4+26*t*t},
  {name:'Valley drop', start:0.32, end:0.70, y:t=>4+(26/25)*(7.5*t-5)**2},
  {name:'Return hill', start:0.70, end:1, y:t=>17-.26*(10*t-5)**2}
];
const coasterQuestions = {
  2: [
    {prompt:'The lift has height h(t) = 4 + at². At t = 5 seconds, the track must be 30 m high. What is a?',
     choices:['26/25','30/25','26/5'], answer:0, why:'Subtract the starting height, 4, from 30. Divide the rise of 26 by 5² to get 26/25.'},
    {prompt:'The planned drop is h(x) = 4 + (26/25)(x − 5)². How far from the start of the drop does the car reach its lowest point?',
     choices:['4 m','5 m','2 m'], answer:1, why:'The squared term is zero at x = 5, giving the lowest possible height of 4 m.'},
    {prompt:'The return hill is h(x) = 17 − 0.26(x − 5)². How high is the track 2 m to the right of the vertex?',
     choices:['13 m','17 m','15.96 m'], answer:2, why:'Two meters to the right of x = 5 gives x = 7. The squared term is 4, so the height is 17 − 1.04 = 15.96 m.'}
  ],
  3: [
    {prompt:'The lift starts at 4 m, meets a 30 m platform at t = 5, and must stay below 22 m at t = 4. Which design satisfies all three requirements?',
     choices:['h(t) = 30 − (26/25)(t − 5)²','h(t) = 4 + (26/25)t²','h(t) = 4 + (13/10)t²'], answer:1,
     why:'The correct lift has heights 4, 30, and 20.64 m at the three checkpoints. The first curve is too high at t = 4. The last misses the release platform.'},
    {prompt:'The valley must enter at 30 m and exit at 10.5 m. It extends from x = 0 to x = 7.5 and needs at least 4 m of clearance. Which curve fits?',
     choices:['h(x) = 4 + (26/25)(x − 5)²','h(x) = 4 + (26/25)(x − 4)²','h(x) = 3 + (27/25)(x − 5)²'], answer:0,
     why:'Evaluate the endpoints to get 30 m at x = 0 and 10.5 m at x = 7.5. The minimum is 4 m at x = 5.'},
    {prompt:'A return hill must join at 10.5 m on both ends, x = 0 and x = 10, and clear 16 m at x = 5. The car can climb to just under 19 m. Which profile satisfies all three checks?',
     choices:['h(x) = 21 − 0.42(x − 5)²','h(x) = 15 − 0.18(x − 5)²','h(x) = 17 − 0.26(x − 5)²'], answer:2,
     why:'Both endpoints are 10.5 m. The vertex at x = 5 is 17 m, which clears the gate and stays below the car’s climbing limit.'}
  ]
};

function installedHeight(track, fit, t) {
  // Short, rounded connector sections retain the surveyed endpoint heights.
  const height = u=>track.y(u)-(fit==='low'?60*u*(1-u):0);
  const transition=.075;
  if(t>=transition&&t<=1-transition)return height(t);
  const atStart=t<transition;
  const a=atStart?0:1-transition, b=atStart?transition:1;
  const slope=u=>(height(u+.0001)-height(u-.0001))/.0002;
  const joinSlope=7*(track.end-track.start);
  const m0=atStart?(track.start===.70?joinSlope:0):slope(a);
  const m1=atStart?slope(b):(track.end===.70?joinSlope:0);
  const u=(t-a)/(b-a);
  return (2*u**3-3*u**2+1)*height(a)+(u**3-2*u**2+u)*(b-a)*m0+
    (-2*u**3+3*u**2)*height(b)+(u**3-u**2)*(b-a)*m1;
}

function rideHeight(distance) {
  const section = coasterTracks.findIndex(track=>distance<=track.end);
  const track = coasterTracks[section];
  const t = (distance-track.start)/(track.end-track.start);
  return installedHeight(track, coaster.pieces[section], t);
}

const coasterBackdrop = new Image();
const coasterPhoto = new Image();
const coasterTrain = new Image();
coasterBackdrop.src=new URL('./coaster-bg.webp',import.meta.url).href;
coasterPhoto.src=new URL('./coaster-photo.webp',import.meta.url).href;
coasterTrain.src=new URL('./coaster-train.webp',import.meta.url).href;

// Rail contact points traced against the coaster artwork in its 1100×550 image.
const railProfile=[
  [103,344],[124,344],[145,338],[169,321],[195,299],[222,277],
  [250,253],[278,231],[306,210],[332,193],[356,184],[380,182],
  [405,183],[430,188],[455,201],[480,218],[508,245],[535,269],
  [560,291],[585,309],[610,323],[637,335],[661,342],[687,342],
  [711,338],[732,333],[751,326],[777,315],[800,301],[823,288],
  [844,278],[865,272],[884,272],[905,277],[927,288],[948,305],
  [970,323],[990,333],[1012,338],[1034,338],[1056,338]
];
const photoStops=[103,380,751,1056];
const photoCrop={top:72,height:438};
const blendCanvas=document.createElement('canvas');

function photographX(position) {
  const index=coasterTracks.findIndex(track=>position<=track.end);
  const {start,end}=coasterTracks[index];
  return photoStops[index]+(photoStops[index+1]-photoStops[index])*(position-start)/(end-start);
}
function contactY(x) {
  const index=railProfile.findIndex(([px])=>px>=x);
  if(index<=0)return railProfile[index===0?0:railProfile.length-1][1];
  const [x1,y1]=railProfile[index-1];
  const [x2,y2]=railProfile[index];
  return y1+(y2-y1)*(x-x1)/(x2-x1);
}
function valleyOffset(x) {
  if(coaster.pieces[1]!=='low'||x<=photoStops[1]||x>=photoStops[2])return 0;
  // Both candidate sections join the same track. The experimental profile dips closer to the ground.
  const t=(x-photoStops[1])/(photoStops[2]-photoStops[1]);
  return 28*(Math.sin(Math.PI*t)**5)*t;
}
function buildPhoto() {
  const ctx=blendCanvas.getContext('2d');
  const boundary=photoStops[coaster.stage];
  const final=coaster.stage===3;
  const low=coaster.pieces[1]==='low';
  ctx.clearRect(0,0,1100,550);
  ctx.drawImage(coasterBackdrop,0,0);
  if(coaster.stage===0)return;
  if(final&&!low){
    ctx.drawImage(coasterPhoto,0,0);
    return;
  }
  // The photos share the same viewpoint, so each installed section is revealed in place.
  const leftEdge=74;
  const rightEdge=final?1100:boundary+2;
  ctx.drawImage(coasterPhoto,leftEdge,0,rightEdge-leftEdge,550,leftEdge,0,rightEdge-leftEdge,550);
  if(low) {
    for(let x=photoStops[1];x<Math.min(photoStops[2],rightEdge);x++) {
      const offset=valleyOffset(x);
      if(offset<.25)continue;
      const railY=contactY(x);
      const top=Math.floor(railY-15);
      const bottom=371;
      ctx.drawImage(coasterBackdrop,x,top,1,bottom-top,x,top,1,bottom-top);
      ctx.drawImage(coasterPhoto,x,top,1,bottom-top,x,top+offset,1,Math.max(1,bottom-top-offset));
    }
  }
}
function drawCoaster() {
  const canvas=$('coaster-scene');
  const ctx=canvas.getContext('2d');
  const w=canvas.width,h=canvas.height;
  const filter=coaster.theme==='snow'?'saturate(.55) brightness(1.14)':coaster.theme==='sunset'?'sepia(.27) saturate(1.18) brightness(1.09)':'none';
  if(blendCanvas.width!==1100){blendCanvas.width=1100;blendCanvas.height=550;}
  const state=coaster.stage+':'+coaster.pieces.join(',');
  if(blendCanvas.dataset.state!==state) {
    buildPhoto();blendCanvas.dataset.state=state;
  }
  ctx.filter=filter;
  ctx.drawImage(blendCanvas,0,photoCrop.top,1100,photoCrop.height,0,0,w,h);
  if(coaster.stage===3) {
    const front=photographX(coaster.car);
    const parts=[[0,137],[138,142],[281,149]];
    for(let i=0;i<parts.length;i++) {
      const [source,width]=parts[i];
      const x=front-(2-i)*21;
      const y=contactY(x)+valleyOffset(x);
      const slope=(contactY(x+7)+valleyOffset(x+7)-contactY(x-7)-valleyOffset(x-7))/14;
      ctx.save();
      ctx.translate(x*w/1100,(y-photoCrop.top)*h/photoCrop.height);
      ctx.rotate(Math.atan(slope*(h/photoCrop.height)/(w/1100)));
      ctx.drawImage(coasterTrain,source,0,width,143,-width*.076,-20,width*.152,143*.152);
      ctx.restore();
    }
  }
  ctx.filter='none';
}

function testTimeline(ending) {
  const samples=[{x:0,time:0}];
  let time=0;
  const rideLength=145;
  const releaseHeight=rideHeight(coasterTracks[0].end);
  for(let step=1;step<=210;step++) {
    const x=ending*step/210;
    const previous=ending*(step-1)/210;
    const height=rideHeight(x);
    const distance=Math.hypot((x-previous)*rideLength,height-rideHeight(previous));
    // A chain lift supplies the climb. Gravity drives the rest until the brake run.
    const energy=releaseHeight-height+1.8-.021*rideLength*(x-coasterTracks[0].end);
    let speed=x<coasterTracks[0].end?5.2:Math.sqrt(2*9.81*Math.max(.2,energy));
    if(x>.92)speed=Math.min(speed,2+123*(1-x));
    time+=distance/speed;
    samples.push({x,time});
  }
  return samples;
}

function renderCoasterStage() {
  const play=$('coaster-play');
  play.replaceChildren();
  $('coaster-progress').value=coaster.stage;
  $('coaster-test').disabled=coaster.stage<3;
  const track=coasterTracks[coaster.stage];
  if(!track) {
    play.append(el('h4','Ready for a test run'),el('p','Check the track and watch where the test car ends up.'));
    return;
  }
  const step=coaster.stage;
  const question=coasterQuestions[coaster.depth][step];
  play.append(el('h4',(step+1)+' of 3 · '+track.name));
  const group=el('div');group.className='choice-list';
  if(!coaster.unlocked) {
    play.append(el('p',question.prompt),group);
    question.choices.forEach((choice,index)=>group.append(control(choice,()=>{
      if(window.tomcatPlayGate?.blocked())return;
      window.tomcatReview.note({activity:'Midnight Coaster Works',standard:step===2?'A1.F.IF.B.4':'A1.F.IF.C.8a',
        dok:Number(coaster.depth),prompt:question.prompt,response:choice,expected:question.choices[question.answer],correct:index===question.answer});
      if(index!==question.answer) {
        $('coaster-status').textContent='Here’s how to work it out. '+question.why+' Now you try again.';
        return;
      }
      coaster.unlocked=true;
      $('coaster-status').textContent='Correct. '+question.why+' Choose a track piece to install.';
      renderCoasterStage();
      $('coaster-play').querySelector('button').focus();
    })));
    return;
  }
  play.append(el('p',step===1?'Choose how much clearance to leave above the lake.':'Install the unlocked track section.'),group);
  const fit=control(step===1?'Install surveyed valley · 4 m clearance':'Install '+track.name.toLowerCase(),()=>installCoasterPiece('fit'));
  group.append(fit);
  if(step===1)group.append(control('Install experimental deep valley',()=>installCoasterPiece('low')));
}
function installCoasterPiece(piece) {
  if(window.tomcatPlayGate?.blocked())return;
  coaster.pieces[coaster.stage]=piece;
  coaster.stage+=1;
  coaster.unlocked=false;
  $('coaster-status').textContent='Section installed.';
  renderCoasterStage();drawCoaster();
  saveRide();
  ($('coaster-play').querySelector('button')||$('coaster-test')).focus();
}
function resetCoaster() {
  cancelAnimationFrame(coaster.frame);
  resumeRun=null;
  $('coaster-resume').hidden=true;
  Object.assign(coaster,{stage:0,unlocked:false,pieces:[],car:0,frame:0,testPassed:false});
  $('coaster-status').textContent='';
  $('coaster-report').textContent='';
  $('coaster-apply').hidden=true;
  $('coaster-apply').replaceChildren();
  renderCoasterStage();drawCoaster();
}
await window.tomcatStudent?.ready;
let resumeRun=null;
const requested=Number(new URLSearchParams(location.search).get('block'));
const block=[1,3,4,5].includes(requested)?requested:1;
const rideKey=()=> 'midnight-coaster:'+block+':'+window.tomcatStudent.account().id+':'+coaster.depth;
function saveRide(){
  try{localStorage.setItem(rideKey(),JSON.stringify(coaster.pieces));}catch{}
}
function restoreRide(){
  try{
    const pieces=JSON.parse(localStorage.getItem(rideKey()));
    if(!Array.isArray(pieces)||pieces.length>3||!pieces.every((piece,index)=>piece==='fit'||index===1&&piece==='low'))return;
    coaster.stage=pieces.length;
    coaster.pieces=pieces;
    renderCoasterStage();drawCoaster();
  }catch{}
}
$('back').href='../?block='+block;
$('build-coaster').onclick=()=>{
  if(window.tomcatPlayGate?.blocked())return;
  const begin=async()=>{
    try {await Promise.all([coasterBackdrop,coasterPhoto,coasterTrain].map(asset=>asset.decode()));}
    catch {$('setup-status').textContent='The ride artwork could not load. Refresh and try again.';return;}
    coaster.depth=$('coaster-depth').value;
    $('coaster-preview').hidden=false;
    coaster.pieces=['fit','fit','fit'];
    coaster.stage=3;
    coaster.car=.62;
    drawCoaster();
    $('coaster-thumbnail').src=$('coaster-scene').toDataURL('image/png');
    resetCoaster();
    restoreRide();
    $('coaster-title').focus();
  };
  window.tomcatReview.requirePlayers(1,begin);
};
$('coaster-reset').onclick=()=>{
  if(window.tomcatPlayGate?.blocked())return;
  resetCoaster();saveRide();$('coaster-play').querySelector('button').focus();
};
$('coaster-test').onclick=()=>{
  if(window.tomcatPlayGate?.blocked()||coaster.stage!==3)return;
  $('coaster-test').disabled=true;
  $('coaster-report').textContent='';
  const fit=coaster.pieces[1]!=='low';
  let elapsed=0, previous=null;
  $('coaster-resume').hidden=true;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const approach=Array.from({length:130},(_,i)=>.32+i*.38/129);
  const firstUnsafe=approach.findIndex(x=>rideHeight(x)<4-.01);
  const ending=fit?1:approach[Math.max(0,firstUnsafe-1)];
  const timeline=testTimeline(ending);
  const duration=fit?5900:4100;
  const endTime=timeline.at(-1).time;
  function run(now) {
    if(document.hidden||window.tomcatPlayGate?.blocked()){
      previous=null;
      $('coaster-resume').hidden=false;
      $('coaster-status').textContent='Review Focus paused the test.';
      return;
    }
    if(previous!==null)elapsed+=Math.min(45,now-previous);
    previous=now;
    const fraction=reduced?1:Math.min(1,elapsed/duration);
    const t=endTime*fraction;
    const i=timeline.findIndex(sample=>sample.time>=t);
    const after=timeline[i];
    const before=timeline[Math.max(0,i-1)];
    coaster.car=i===0?0:before.x+(after.x-before.x)*(t-before.time)/(after.time-before.time);
    drawCoaster();
    if(fraction<1) {
      coaster.frame=requestAnimationFrame(run);return;
    }
    resumeRun=null;
    const firstPass=fit&&!coaster.testPassed;
    coaster.testPassed=fit;
    if(firstPass)renderApplication();
    if(fit) {
      $('coaster-status').textContent='Test passed. The car reached the brakes.';
      $('coaster-report').textContent='The rails connect, the valley maintains 4 m clearance, and the car clears the return hill.';
    } else {
      $('coaster-status').textContent='Test stopped. The clearance sensor detected the track dipping below the safe height.';
      const revise=control('Replace with surveyed valley',()=>{
        if(window.tomcatPlayGate?.blocked())return;
        coaster.pieces[1]='fit';coaster.car=0;drawCoaster();saveRide();
        $('coaster-report').replaceChildren();$('coaster-status').textContent='Valley replaced. Run the test again.';
        $('coaster-test').disabled=false;$('coaster-test').focus();
      });
      $('coaster-report').replaceChildren(revise);
    }
    $('coaster-test').disabled=!fit;
  }
  resumeRun=run;
  coaster.frame=requestAnimationFrame(run);
};
$('coaster-resume').onclick=()=>{
  if(!resumeRun||document.hidden||window.tomcatPlayGate?.blocked())return;
  $('coaster-resume').hidden=true;
  coaster.frame=requestAnimationFrame(resumeRun);
};
const applicationCases = {
  2:{
    prompt:'A parks crew is planning an arch over a walking path. The opening height is h(x) = 4 − ¼(x − 4)² meters, where x is the distance across the opening. A 3.2 m maintenance cart needs to cross 2 m from the center. Does it fit there?',
    choices:['No. The clearance there is 3 m.','Yes. The arch is 4 m high at that spot.','Yes. There are 3.75 m of clearance.'],
    answer:0,
    why:'At 2 m from the center, (x − 4)² = 4. The opening is 4 − ¼(4) = 3 m, which is 0.2 m too low. The crew should use a route closer to the center or a shorter cart.'
  },
  3:{
    prompt:'A park needs a trail arch that starts and ends at ground level at x = 0 and x = 8 m. A maintenance vehicle needs at least 3.2 m of clearance 2 m from the center. The arch must stay under a 4.5 m overhead limit. Which proposal satisfies all three requirements?',
    choices:['h(x) = 4 − 0.25(x − 4)²','h(x) = 4.8 − 0.30(x − 4)²','h(x) = 4.4 − 0.275(x − 4)²'],
    answer:2,
    why:'Check both endpoints, the vehicle path, and the vertex. The chosen arch touches the ground at x = 0 and x = 8, gives 3.3 m of clearance at x = 2, and peaks at 4.4 m. The first option is too low for the vehicle. The second exceeds the overhead limit.'
  }
};
function renderApplication() {
  const panel=$('coaster-apply');
  panel.hidden=false;
  const task=applicationCases[coaster.depth];
  const heading=el('h4','Apply It · Plan a trail arch');
  const choices=el('div');
  choices.className='choice-list';
  const feedback=el('p');feedback.className='coaster-status';feedback.setAttribute('role','status');
  const explainLabel=el('label','Explain your decision');
  const explain=el('textarea');explain.rows=2;
  explain.placeholder='Use a height and its units as evidence.';
  explainLabel.append(explain);
  const compare=control('Compare with a worked explanation',()=>{
    if(window.tomcatPlayGate?.blocked())return;
    window.tomcatReview.note({activity:'Midnight Coaster Works',standard:'A1.F.IF.B.4',dok:Number(coaster.depth),
      prompt:task.prompt,response:task.choices[selected]+' · '+explain.value.trim(),expected:task.why,correct:selected===task.answer});
    explain.readOnly=true;
    compare.disabled=true;
    for(const button of choices.querySelectorAll('button'))button.disabled=true;
    feedback.textContent=task.why;
  });
  let selected=null;
  compare.disabled=true;
  const updateCompare=()=>{compare.disabled=selected===null||!explain.value.trim();};
  explain.oninput=updateCompare;
  task.choices.forEach((choice,index)=>choices.append(control(choice,()=>{
    if(window.tomcatPlayGate?.blocked())return;
    selected=index;updateCompare();
    if(index===task.answer) {
      feedback.textContent='Correct. Use the height from your calculation to explain your recommendation.';
      return;
    }
    feedback.textContent='Start with the part of the arch directly above the vehicle’s path. Substitute a point 2 m from the center, then compare the height with 3.2 m. Now you try again.';
  })));
  panel.replaceChildren(heading,el('p',task.prompt),choices,explainLabel,compare,feedback);
}

