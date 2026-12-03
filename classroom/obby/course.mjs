export const checkpointCount = 9;
export const sectorLength = 26;
const colors = [0x278c93, 0xa44696, 0x5156b4];

export function makeCourse() {
  const pads = [{ x: 0, z: 0, top: 0, width: 10, depth: 9, checkpoint: 0 }];
  for (let section = 0; section < checkpointCount; section++) {
    const color = colors[section % colors.length];
    const side = section % 2 ? -1 : 1;
    const layout = section === 0 ? [0, 0, 0] : [1.6 * side, 2.4 * side, .6 * side];
    for (const [index, offset] of [7, 13, 19].entries()) {
      pads.push({
        x: layout[index], z: -(section * sectorLength + offset),
        top: index === 1 ? .52 : .24,
        width: section < 3 ? 5 : 4.1, depth: 4.4, color,
        travel: index === 1 && section > 0 ? (section < 4 ? 1 : 1.6) : 0,
        phase: section * .7
      });
    }
    pads.push({ x: 0, z: -(section + 1) * sectorLength, top: .2, width: 9, depth: 7, checkpoint: section + 1 });
  }
  return pads;
}

export function bridgeFor(checkpoint) {
  return { x: 0, z: -checkpoint * sectorLength - 5.05, top: .12, width: 2.8, depth: 3.5 };

}

export function stepPlayer(player, pads, keys, dt, progress) {
  const ground = player.ground;
  if (ground) player.x += ground.position - ground.previous;
  const forward = Number(keys.has('forward')) - Number(keys.has('back'));
  const sideways = Number(keys.has('right')) - Number(keys.has('left'));
  const distance = 9.4 * dt / (Math.hypot(forward, sideways) || 1);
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
      if (previousY >= pad.top - .001 - stepHeight && player.y <= pad.top &&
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
