import * as THREE from './vendor/three.mjs';
import { createRun } from './course.mjs?v=3';

export function buildWorld(stage, keys, { onCheckpoint, onFall, paused, difficulty=()=>1, boost=()=>false, protect=()=>false }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6d68ad);
  scene.fog = new THREE.Fog(0x6d68ad, 29, 100);
  scene.add(new THREE.HemisphereLight(0xffebff, 0x525783, 2.5));
  const sun = new THREE.DirectionalLight(0xffe7ba, 2.35);
  sun.position.set(-16, 22, 7);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(57, 1, .1, 115);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const materials = new Map();
  function box(parent, width, height, depth, x, y, z, color) {
    if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: .73 }));
    const block = new THREE.Mesh(geometry, materials.get(color));
    block.scale.set(width, height, depth);
    block.position.set(x, y, z);
    parent.add(block);
    return block;
  }
  const run = createRun();
  const {pads,player,drone,sweeper}=run;
  const markers = [];
  const buildMeshes = [];
  for (const pad of pads) {
    const island = new THREE.Group();
    const checkpoint = pad.checkpoint !== undefined;
    box(island, pad.width, .76, pad.depth, 0, -.38, 0, checkpoint ? 0x224562 : pad.color);
    box(island, pad.width - .15, .08, pad.depth - .15, 0, -.04, 0, checkpoint ? 0x138a89 : pad.fragile ? 0xdb8437 : pad.travel ? 0x675cce : 0x5262a5);
    for (const edge of [-1, 1]) {
      box(island, .12, .09, pad.depth, edge * (pad.width / 2 - .07), .015, 0, checkpoint ? 0xd9fa59 : 0x70eff4);
    }
    if (checkpoint) {
      for (const edge of [-1, 1]) box(island, .24, 2.55, .25, edge * 2.45, 1.275, -.7, 0xaafa63);
      const cap = box(island, 5.15, .24, .32, 0, 2.55, -.7, 0xdafb61);
      markers[pad.checkpoint] = cap;
    }
    pad.previous = pad.position = pad.x;
    pad.mesh = island;
    island.position.set(pad.x, pad.top, pad.z);
    scene.add(island);
  }
  // Distant rooflines give depth without any collision or decorative assets.
  for (let i = 0; i < 25; i++) {
    for (const side of [-1, 1]) {
      const height = 9 + (i * 13 % 15);
      const x = side * (14 + (i * 7 % 17));
      const z = 9 - i * 10;
      box(scene, 4 + i % 4, height, 5, x, -15 + height / 2, z, i % 2 ? 0x47447d : 0x333267);
      box(scene, 1.1, .12, 3.7, x, -15 + height, z, i % 2 ? 0xe878bb : 0x66d3db);
    }
  }
  const avatar = new THREE.Group();
  box(avatar, .83, .75, .56, 0, .83, 0, 0x15bdad);
  box(avatar, .83, .67, .75, 0, 1.52, 0, 0x29d3c5);
  box(avatar, .64, .34, .1, 0, 1.53, -.39, 0xffeac4);
  box(avatar, .58, .61, .22, 0, .88, .36, 0xc6ed55);
  for (const side of [-1, 1]) {
    box(avatar, .24, .59, .26, side * .52, .83, 0, 0x63e5bf);
  }
  const feet = [-1, 1].map(side => box(avatar, .31, .40, .42, side * .22, .2, -.03, 0xffa447));
  scene.add(avatar);
  const chaser = new THREE.Group();
  box(chaser, 1.25, .58, 1.12, 0, 0, 0, 0xbd356e);
  box(chaser, .9, .17, .11, 0, 0, -.58, 0xffe667);
  for(const side of [-1,1])box(chaser,.48,.13,.88,side*.78,.05,0,0xffa05e);
  scene.add(chaser);
  const hazard=box(scene,1.15,.32,.45,0,0,0,0xff7852);
  const follow = new THREE.Vector3();
  const target = new THREE.Vector3();
  let progress = 0;
  let time = 0;
  let last = 0;
  let frame;
  function reset(index, clear = true) {
    if(clear){
      for(const mesh of buildMeshes)scene.remove(mesh);
      buildMeshes.length=0;
    }
    run.reset(index,clear);
    progress = index;
    camera.position.set(0, player.y + 6.1, player.z + 9.2);
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  function animate(now) {
    const dt = Math.min((now - (last || now)) / 1000, .045);
    last = now;
    let moving = false;
    if (!paused()) {
      time += dt;
      const result=run.tick(keys,dt,difficulty(),boost(),protect);
      moving=result.moving;
      if(result.hit){reset(progress,false);onFall(result.hit);}
      if(result.checkpoint)onCheckpoint();
    }
    for(const pad of pads){
      pad.mesh.visible=!pad.gone;
      pad.mesh.position.x=pad.position;
      if(pad.fragile)pad.mesh.rotation.z=pad.crumble>.55?Math.sin(time*35)*.05:0;
    }
    chaser.visible=drone.active;
    chaser.position.set(drone.x,drone.y,drone.z);
    hazard.visible=sweeper.active;
    hazard.position.set(sweeper.x,sweeper.y-.13,sweeper.z);
    avatar.position.set(player.x, player.y, player.z);
    feet[0].position.z = moving && player.ground ? Math.sin(time * 16) * .15 : 0;
    feet[1].position.z = -feet[0].position.z;
    if (markers[progress + 1]) markers[progress + 1].position.y = 2.57 + Math.sin(time * 3) * .16;
    follow.set(player.x * .82, Math.max(player.y, -2) + 6.1, player.z + 9.2);
    camera.position.lerp(follow, 1 - Math.exp(-dt * 9));
    target.set(player.x * .78, .65, player.z - 4.6);
    camera.lookAt(target);
    renderer.render(scene, camera);
    frame = requestAnimationFrame(animate);
  }
  renderer.domElement.setAttribute('aria-label', 'Playable 3D skyline obstacle course');
  stage.replaceChildren(renderer.domElement);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  reset(0);
  resize();
  frame = requestAnimationFrame(animate);
  return {
    reset,
    install(index, style, color) {
      const pad=run.place(index,style,color);
      if(pad.mesh)return;
      pad.mesh=box(scene,pad.width,.27,pad.depth,pad.x,pad.top-.135,pad.z,color);
      buildMeshes.push(pad.mesh);
      if(pad.tower)for(const side of [-1,1])buildMeshes.push(
        box(scene,.22,3,.28,pad.x+side*(pad.width/2-.18),pad.top-1.5,pad.z,0x353559));
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      geometry.dispose();
      for (const material of materials.values()) material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
