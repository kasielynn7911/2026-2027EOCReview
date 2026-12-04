import { createRun } from './course.mjs?v=3';

export function buildFlatWorld(stage, keys, { onCheckpoint, onFall, paused, difficulty=()=>1, boost=()=>false, protect=()=>false }) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', 'Playable skyline obstacle course');
  const context = canvas.getContext('2d');
  if (!context) throw Error('Canvas failed to start.');
  const run=createRun();
  const {pads,player,drone,sweeper}=run;
  let progress=0,last=0,frame;
  function resize() {
    canvas.width = stage.clientWidth;
    canvas.height = stage.clientHeight;
  }
  function reset(index, clear = true) {
    progress=index;
    run.reset(index,clear);
  }
  function render(now) {
    const dt = Math.min((now - (last || now)) / 1000, .045);
    last = now;
    if (!paused()) {
      const result=run.tick(keys,dt,difficulty(),boost(),protect);
      if(result.hit){reset(progress,false);onFall(result.hit);}
      if(result.checkpoint)onCheckpoint();
    }
    const {width, height} = canvas;
    const scale = Math.min(width / 18, height / 22);
    const x = worldX => width / 2 + (worldX - player.x * .45) * scale;
    const z = worldZ => height * .72 + (worldZ - player.z) * scale;
    context.fillStyle = '#56548c';
    context.fillRect(0, 0, width, height);
    for (const pad of pads) {
      if(pad.gone)continue;
      const left = x(pad.position - pad.width / 2), top = z(pad.z - pad.depth / 2);
      context.fillStyle = pad.built ? '#' + pad.color.toString(16).padStart(6,'0') : pad.fragile ? '#ee9943' : pad.travel ? '#9a87ff' :
        pad.checkpoint === undefined ? '#29a7b0' : '#cdf65c';
      context.fillRect(left, top, pad.width * scale, pad.depth * scale);
      context.strokeStyle = '#242a58';
      context.strokeRect(left, top, pad.width * scale, pad.depth * scale);
    }
    if(sweeper.active){
      context.fillStyle='#ff7852';
      context.fillRect(x(sweeper.x-.55),z(sweeper.z-.25),1.1*scale,.5*scale);
    }
    if(drone.active){
      context.fillStyle='#e05388';
      context.beginPath();
      context.arc(x(drone.x),z(drone.z),.70*scale,0,Math.PI*2);
      context.fill();
    }
    context.fillStyle = '#252742';
    context.fillRect(x(player.x - .36), z(player.z - .25), .72 * scale, .52 * scale);
    context.fillStyle = '#ffae51';
    context.fillRect(x(player.x - .42), z(player.z - .42) - player.y * scale, .84 * scale, .84 * scale);
    frame = requestAnimationFrame(render);
  }
  stage.replaceChildren(canvas);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  reset(0);
  frame = requestAnimationFrame(render);
  return {
    reset,
    install(index, style, color) { run.place(index,style,color); },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.remove();
    }
  };
}
