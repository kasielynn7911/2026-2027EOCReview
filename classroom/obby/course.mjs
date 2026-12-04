export const checkpointCount = 9;
export const sectorLength = 26;
const colors = [0x278c93, 0xa44696, 0x5156b4];

export function makeCourse() {
  const pads = [{ x: 0, z: 0, top: 0, width: 10, depth: 9, checkpoint: 0 }];
  for (let section = 0; section < checkpointCount; section++) {
    const color = colors[section % colors.length];
    const side = section % 2 ? -1 : 1;
    const layout = section === 0 ? [0, 0, 0] : [1.6 * side, 2.4 * side, .6 * side];
    for (const [index, offset] of [9.5, 14.5, 20].entries()) {
      pads.push({
        x: layout[index], z: -(section * sectorLength + offset),
        top: index === 1 ? .52 : .24,
        width: section < 3 ? 5 : 4.1, depth: 4.4, color,
        travel: index === 1 && section > 0 ? (section < 4 ? 1 : 1.6) : 0,
        phase: section * .7,
        fragile: index === 2 && section % 3 === 2
      });
    }
    pads.push({ x: 0, z: -(section + 1) * sectorLength, top: .2, width: 9, depth: 7, checkpoint: section + 1 });
  }
  return pads;
}


export function buildPiece(checkpoint, index, style, color) {
  const x = style === 'step' ? [0, -.42, .42][index % 3] : 0;
  return {
    x, position:x, previous:x, z:-checkpoint * sectorLength - 4.45 - index * 1.65,
    top:style === 'tower' ? .65 : style === 'step' ? .22 + index * .18 : .13,
    width:style === 'step' ? 2.05 : 3.35, depth:1.88, color, built:true, tower:style==='tower'
  };
}

export function createRun() {
  const pads = makeCourse();
  const player = {};
  const drone = {};
  const sweeper = {};
  let progress = 0, time = 0;
  let built = [];
  function reset(index, clear = true) {
    if (clear) {
      pads.splice(pads.length - built.filter(Boolean).length);
      built = [];
    }
    progress = index;
    time = 0;
    const dock = pads.find(pad=>pad.checkpoint === index);
    for (const pad of pads) {
      pad.position = pad.previous = pad.x;
      pad.crumble = 0;
      pad.gone = false;
    }
    Object.assign(player,{x:0,y:dock.top,z:dock.z + 1.75,ground:dock,velocity:0});
    Object.assign(drone,{x:0,z:dock.z + 6,y:dock.top + 1,active:false,gap:0});
    Object.assign(sweeper,{x:0,z:-index*sectorLength-14.5,y:.80,active:index%3===1});
  }
  function place(index, style, color) {
    if(built[index])return built[index];
    const pad=buildPiece(progress,index,style,color);
    built[index]=pad;
    pads.push(pad);
    return pad;
  }
  function tick(keys,dt,tier=1,boost=false,protect=()=>false) {
    time += dt;
    for(const pad of pads) {
      pad.previous=pad.position;
      if(pad.travel)pad.position=pad.x+Math.sin(time*(1.12+.18*tier)+pad.phase)*pad.travel;
    }
    sweeper.x=Math.sin(time*1.75)*3.2;
    const moving=stepPlayer(player,pads,keys,dt,progress,boost);
    if(player.ground?.fragile){
      player.ground.crumble+=dt;
      if(player.ground.crumble>1.30-.13*tier){
        player.ground.gone=true;
        player.ground=null;
      }
    }
    if(player.ground?.checkpoint===progress+1)return {moving,checkpoint:true};
    if(player.y < -7)return {moving,hit:'fall'};
    if(sweeper.active&&Math.abs(player.x-sweeper.x)<.8&&Math.abs(player.z-sweeper.z)<.65&&player.y<sweeper.y)
      if(!protect())return {moving,hit:'sweeper'};
    if(player.z < -progress*sectorLength-2.8)drone.active=true;
    if(drone.active){
      const dx=player.x-drone.x,dz=player.z-drone.z;
      const distance=Math.hypot(dx,dz)||.001;
      const speed=5.15+tier*.55+(progress%3)*.38;
      const step=Math.min(distance,speed*dt);
      drone.x+=dx/distance*step;
      drone.z+=dz/distance*step;
      drone.y+=(Math.max(.8,player.y+.55)-drone.y)*dt*2;
      drone.gap=distance-step;
      if(drone.gap<.85&&Math.abs(drone.y-player.y-.55)<1.2){
        if(!protect())return {moving,hit:'drone'};
        drone.z+=3;
      }
    }
    return {moving};
  }
  reset(0);
  return {pads,player,drone,sweeper,place,reset,tick};
}

export function stepPlayer(player, pads, keys, dt, progress, boost=false) {
  const ground = player.ground;
  if (ground) player.x += ground.position - ground.previous;
  const forward = Number(keys.has('forward')) - Number(keys.has('back'));
  const sideways = Number(keys.has('right')) - Number(keys.has('left'));
  const distance = (boost?12.9:9.4) * dt / (Math.hypot(forward, sideways) || 1);
  player.x += sideways * distance;
  player.z = Math.max(-(progress + 1) * sectorLength - 2.7, player.z - forward * distance);
  if (keys.has('jump') && ground) {
    player.velocity = 8.05;
    player.ground = null;
    keys.delete('jump');
  }
  const previousY = player.y;
  player.velocity -= 18 * dt;
  player.y += player.velocity * dt;
  player.ground = null;
  if (player.velocity <= 0) {
    for (const pad of pads) {
      const stepHeight = ground ? .25 : 0;
      if (!pad.gone && previousY >= pad.top - .001 - stepHeight && player.y <= pad.top &&
          Math.abs(player.x - pad.position) < pad.width / 2 + .12 &&
          Math.abs(player.z - pad.z) < pad.depth / 2 + .12) {
        player.y = pad.top;
        player.velocity = 0;
        player.ground = pad;
        break;
      }
    }
  }
  return Boolean(forward || sideways);
}
