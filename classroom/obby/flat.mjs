import { bridgeFor, makeCourse, stepPlayer } from './course.mjs';

export function buildFlatWorld(stage, keys, { onCheckpoint, onFall, paused }) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', 'Playable skyline obstacle course');
  const context = canvas.getContext('2d');
  if (!context) throw Error('Canvas failed to start.');
  const pads = makeCourse();
  for (const pad of pads) pad.position = pad.previous = pad.x;
  const player = {};
  let progress = 0, bridge, last = 0, time = 0, frame;
  function resize() {
    canvas.width = stage.clientWidth;
    canvas.height = stage.clientHeight;
  }
  function reset(index, removeBridge = true) {
    if (removeBridge && bridge) {
      pads.splice(pads.indexOf(bridge), 1);
      bridge = null;
    }
    progress = index;
    const pad = pads.find(item => item.checkpoint === index);
    Object.assign(player, {x:0, y:pad.top, z:pad.z + 1.75, velocity:0, ground:pad});
  }
  function render(now) {
    const dt = Math.min((now - (last || now)) / 1000, .045);
    last = now;
    if (!paused()) {
      time += dt;
      for (const pad of pads) {
        pad.previous = pad.position;
        if (pad.travel) pad.position = pad.x + Math.sin(time * 1.35 + pad.phase) * pad.travel;
      }
      stepPlayer(player, pads, keys, dt, progress);
      if (player.y < -7) { reset(progress, false); onFall(); }
      if (player.ground?.checkpoint === progress + 1) onCheckpoint();
    }
    const {width, height} = canvas;
    const scale = Math.min(width / 18, height / 22);
    const x = worldX => width / 2 + (worldX - player.x * .45) * scale;
    const z = worldZ => height * .72 + (worldZ - player.z) * scale;
    context.fillStyle = '#56548c';
    context.fillRect(0, 0, width, height);
    for (const pad of pads) {
      const left = x(pad.position - pad.width / 2), top = z(pad.z - pad.depth / 2);
      context.fillStyle = pad === bridge ? '#' + bridge.color.toString(16).padStart(6, '0') :
        pad.checkpoint === undefined ? '#29a7b0' : '#cdf65c';
      context.fillRect(left, top, pad.width * scale, pad.depth * scale);
      context.strokeStyle = '#242a58';
      context.strokeRect(left, top, pad.width * scale, pad.depth * scale);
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
    install(color) {
      if (bridge) return;
      bridge = { ...bridgeFor(progress), color, position:0, previous:0 };
      pads.push(bridge);
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.remove();
    }
  };
}
