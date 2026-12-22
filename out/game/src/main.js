// Neon Kart Rush — race orchestration: states, physics, AI, items, camera.
import * as THREE from 'three';
import {
  TRACK_HALF_WIDTH, TOTAL_LAPS, PLAYER_MAX_SPEED, BOOST_SPEED, PLAYER_ACCEL,
  BRAKE_DECEL, REVERSE_MAX, OFFTRACK_MAX, SHIELD_TIME, TURBO_TIME, SPIN_TIME,
  ITEMS, ITEM_KEYS, RACERS, DIFFICULTIES, clamp, lerp, wrapDelta,
} from './config.js';
import { Track } from './track.js';
import { buildKart } from './kart.js';
import { ItemField } from './items.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');            // deterministic screenshot setups
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2000);
const track = new Track(scene);
const L = track.length;
const itemField = new ItemField(scene, track);
const hud = new Hud(track);
const input = new Input();
const sound = new SoundBank();
input.onFirstGesture = () => sound.start();

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- racers
const racers = RACERS.map((colors, i) => {
  const parts = buildKart(colors, i + 1);
  scene.add(parts.group);
  return {
    name: colors.name, colors, isPlayer: i === RACERS.length - 1, parts,
    s: 0, lat: 0, speed: 0, steerVis: 0, item: null, itemTimer: 0,
    boostT: 0, shieldT: 0, spinT: 0, spinAngle: 0, lap: 1, position: i + 1,
    lapStart: 0, nextLapAt: L, bestLap: null, finishTime: null,
    aiTop: 29, laneTarget: 0, laneTimer: 0, worldPos: new THREE.Vector3(),
    heading: 0, drift: 0, bumpCooldown: 0,
  };
});
const player = racers[racers.length - 1];

let state = 'menu';            // menu | countdown | racing | paused | finished
let difficulty = 'medium';
let raceTime = 0;
let countdownT = 0;
let countdownStep = -1;
let finishDelay = -1;
let elapsed = 0;               // wall-clock for idle animation
const camPos = new THREE.Vector3(0, 8, -30);
const camLook = new THREE.Vector3();

function placeOnGrid() {
  racers.forEach((racer, i) => {
    racer.s = -7 - i * 5.2;
    racer.lat = i % 2 === 0 ? -3.1 : 3.1;
    racer.speed = 0; racer.item = null; racer.boostT = 0; racer.shieldT = 0;
    racer.spinT = 0; racer.spinAngle = 0; racer.lap = 1; racer.position = i + 1;
    racer.lapStart = 0; racer.nextLapAt = L; racer.bestLap = null;
    racer.finishTime = null; racer.laneTarget = racer.lat; racer.laneTimer = i;
    const diff = DIFFICULTIES[difficulty];
    const spread = diff.aiTop[1] - diff.aiTop[0];
    racer.aiTop = diff.aiTop[0] + spread * ((i * 0.37) % 1);
    syncMesh(racer, 0);
  });
  itemField.reset();
  track.setStartLights(0, false);
}

function startCountdown() {
  placeOnGrid();
  raceTime = 0;
  countdownT = 3.4;
  countdownStep = -1;
  finishDelay = -1;
  state = 'countdown';
  hud.showMenu(false);
  hud.showResults(false);
  hud.showPause(false);
  hud.showHud(true);
  hud.message('', 0);
}

function syncMesh(racer, dt) {
  const frame = track.frameAt(racer.s);
  racer.worldPos.copy(frame.pos).addScaledVector(frame.normal, racer.lat);
  racer.heading = frame.heading;
  const group = racer.parts.group;
  group.position.copy(racer.worldPos);
  const driftYaw = -racer.drift * 0.38;
  const steerYaw = -racer.steerVis * clamp(Math.abs(racer.speed) / 34, 0, 1) * 0.16;
  group.rotation.y = frame.heading + driftYaw + steerYaw + racer.spinAngle;
  // Body lean, bounce and wheel animation.
  const body = racer.parts.body;
  body.rotation.z = racer.steerVis * clamp(racer.speed / 34, 0, 1) * 0.09;
  body.rotation.x = clamp(-racer.accelVis * 0.006, -0.05, 0.05);
  body.position.y = Math.abs(racer.speed) > 1
    ? Math.sin(elapsed * 26 + racer.s) * 0.018 * clamp(Math.abs(racer.speed) / 20, 0, 1) : 0;
  for (const wheel of racer.parts.wheels) {
    wheel.spin.rotation.x += (racer.speed / wheel.radius) * dt;
    if (wheel.steerable) wheel.pivot.rotation.y = -racer.steerVis * 0.42;
  }
  racer.parts.flames.visible = racer.boostT > 0;
  if (racer.boostT > 0) {
    racer.parts.flames.scale.set(1, 1, 0.85 + Math.sin(elapsed * 46 + racer.s) * 0.3);
  }
  const shieldOn = racer.shieldT > 0;
  racer.parts.shield.visible = shieldOn;
  racer.parts.shieldWire.visible = shieldOn;
  if (shieldOn) {
    racer.parts.shieldWire.rotation.y += dt * 1.6;
    racer.parts.shield.material.opacity = 0.16 + Math.sin(elapsed * 6) * 0.06;
  }
}

// ---------------------------------------------------------------- items
function rollItem(position) {
  // Comeback weighting: leaders get defence, trailers get speed and rockets.
  const weights = {
    1: [0.12, 0.34, 0.44, 0.10], 2: [0.24, 0.26, 0.30, 0.20],
    3: [0.32, 0.20, 0.20, 0.28], 4: [0.38, 0.14, 0.12, 0.36],
    5: [0.42, 0.10, 0.08, 0.40],
  }[position] || [0.25, 0.25, 0.25, 0.25];
  let roll = Math.random();
  for (let i = 0; i < ITEM_KEYS.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return ITEM_KEYS[i];
  }
  return 'turbo';
}

function useItem(racer) {
  if (!racer.item || racer.spinT > 0) return;
  const item = racer.item;
  racer.item = null;
  if (item === 'turbo') {
    racer.boostT = TURBO_TIME;
    if (racer.isPlayer) { sound.boost(); hud.message('🔥 Turbo!', 1.1); }
  } else if (item === 'shield') {
    racer.shieldT = SHIELD_TIME;
    if (racer.isPlayer) { sound.shieldUp(); hud.message('🛡️ Shield up!', 1.1); }
  } else if (item === 'peel') {
    itemField.dropPeel(((racer.s - 3.4) % L + L) % L, racer.lat, racer);
    if (racer.isPlayer) { sound.drop(); hud.message('🍌 Peel dropped!', 1.1); }
  } else if (item === 'rocket') {
    itemField.launchRocket(racer.s + 3, racer.lat, racer);
    if (racer.isPlayer) { sound.launch(); hud.message('🚀 Rocket away!', 1.1); }
  }
}

function spinOut(racer, cause) {
  if (racer.shieldT > 0) {
    racer.shieldT = 0;
    if (racer.isPlayer) hud.message('🛡️ Shield saved you!', 1.6);
    return false;
  }
  racer.spinT = SPIN_TIME;
  if (racer.isPlayer) { sound.spin(); hud.message(`💫 You spun out (${cause})!`, 1.8); }
  else if (cause === 'rocket' || cause === 'peel') hud.message(`💫 ${racer.name} spun out!`, 1.6);
  return true;
}

function updateItems(dt) {
  for (const racer of racers) {
    if (racer.item || racer.finishTime) continue;
    for (const box of itemField.boxes) {
      if (!box.active) continue;
      const ds = wrapDelta(box.s - racer.s, L);
      if (Math.abs(ds) < 2.5 && Math.abs(box.lat - racer.lat) < 2.0) {
        itemField.takeBox(box, elapsed);
        racer.item = rollItem(racer.position);
        racer.itemTimer = 1.4 + Math.random() * 2.6 / DIFFICULTIES[difficulty].itemRate;
        if (racer.isPlayer) {
          sound.pickup();
          hud.message(`${ITEMS[racer.item].icon} ${ITEMS[racer.item].name} ready!`, 1.5);
        }
        break;
      }
    }
  }
  // Banana peels.
  for (const peel of [...itemField.peels]) {
    peel.age += dt;
    if (peel.age > 45) { itemField.removePeel(peel); continue; }
    for (const racer of racers) {
      if (racer.spinT > 0 || racer.speed < 4) continue;
      if (racer === peel.owner && peel.age < 1.6) continue;
      const ds = wrapDelta(peel.s - racer.s, L);
      if (Math.abs(ds) < 2.1 && Math.abs(peel.lat - racer.lat) < 1.7) {
        itemField.removePeel(peel);
        spinOut(racer, 'peel');
        break;
      }
    }
  }
  // Rockets home gently toward the nearest kart ahead of their owner.
  for (const rocket of [...itemField.rockets]) {
    rocket.life -= dt;
    rocket.s += rocket.speed * dt;
    let target = null, bestDs = 80;
    for (const racer of racers) {
      if (racer === rocket.owner) continue;
      const ds = racer.s - rocket.s;
      if (ds > -2 && ds < bestDs) { bestDs = ds; target = racer; }
    }
    if (target) rocket.lat += clamp(target.lat - rocket.lat, -7 * dt, 7 * dt);
    let exploded = rocket.life <= 0;
    if (target && bestDs < 2.6 && Math.abs(target.lat - rocket.lat) < 2.1) {
      spinOut(target, 'rocket');
      exploded = true;
    }
    if (exploded) {
      burst(track.pointAt(rocket.s, rocket.lat, 1.1), 0xff9f1c, 26, 7);
      itemField.removeRocket(rocket);
    }
  }
}

// ---------------------------------------------------------------- particles
const PMAX = 700;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(PMAX * 3);
const pCol = new Float32Array(PMAX * 3);
const pVel = new Float32Array(PMAX * 3);
const pLife = new Float32Array(PMAX);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({
  size: 0.38, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false,
}));
points.frustumCulled = false;
scene.add(points);
let pCursor = 0;
const tmpColor = new THREE.Color();
function burst(origin, color, count, spread = 4, up = 3) {
  tmpColor.set(color);
  for (let n = 0; n < count; n++) {
    const i = pCursor; pCursor = (pCursor + 1) % PMAX;
    pPos.set([origin.x, origin.y, origin.z], i * 3);
    pVel.set([(Math.random() - 0.5) * spread, Math.random() * up, (Math.random() - 0.5) * spread], i * 3);
    pCol.set([tmpColor.r, tmpColor.g, tmpColor.b], i * 3);
    pLife[i] = 0.7 + Math.random() * 0.8;
  }
}
function updateParticles(dt) {
  for (let i = 0; i < PMAX; i++) {
    if (pLife[i] <= 0) { pPos[i * 3 + 1] = -50; continue; }
    pLife[i] -= dt;
    pVel[i * 3 + 1] -= 5.5 * dt;
    pPos[i * 3] += pVel[i * 3] * dt;
    pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt;
    pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
    if (pPos[i * 3 + 1] < 0.1) pPos[i * 3 + 1] = 0.1;
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;
}

// ---------------------------------------------------------------- driving
function drivePlayer(dt) {
  let throttle = input.throttle, brake = input.brake, steer = input.steer;
  if (SHOT === 'items' || SHOT === 'action') {   // autopilot for screenshots
    throttle = 1; brake = 0;
    steer = clamp((player.shotLat ?? 0) - player.lat, -1, 1);
  }
  if (state === 'finished') { throttle = 0.35; brake = 0; steer = clamp(-player.lat * 0.2, -1, 1); }
  const prevSpeed = player.speed;
  const boosting = player.boostT > 0;
  let top = boosting ? BOOST_SPEED : PLAYER_MAX_SPEED;
  if (Math.abs(player.lat) > TRACK_HALF_WIDTH + 0.4 && !boosting) top = Math.min(top, OFFTRACK_MAX);
  if (player.spinT > 0) {
    player.speed = Math.max(0, player.speed - 30 * dt);
  } else if (throttle) {
    player.speed += PLAYER_ACCEL * (1 - clamp(player.speed / (top * 1.25), 0, 0.85)) * dt;
    if (player.speed > top) player.speed = Math.max(top, player.speed - 14 * dt);
  } else if (brake) {
    player.speed -= (player.speed > 0.5 ? BRAKE_DECEL : 9) * dt;
    player.speed = Math.max(REVERSE_MAX, player.speed);
  } else {
    player.speed -= player.speed * 0.55 * dt;      // engine braking / drag
    if (Math.abs(player.speed) < 0.05) player.speed = 0;
  }
  if (Math.abs(player.lat) > TRACK_HALF_WIDTH + 0.4 && player.speed > OFFTRACK_MAX && !boosting) {
    player.speed = Math.max(OFFTRACK_MAX, player.speed - 20 * dt);
  }
  player.steerVis = lerp(player.steerVis, steer, 1 - Math.exp(-10 * dt));
  const latRate = clamp(Math.abs(player.speed) * 0.34, 0, 11) * Math.sign(player.speed || 1);
  player.lat += steer * latRate * dt;
  if (Math.abs(steer) > 0.5 && player.speed > 15) player.speed -= 1.6 * dt;  // scrub
  player.drift = lerp(player.drift,
    Math.abs(steer) > 0.5 && player.speed > 23 ? steer : 0, 1 - Math.exp(-6 * dt));
  player.accelVis = dt > 0 ? (player.speed - prevSpeed) / dt : 0;
  if (input.useItem && state === 'racing') useItem(player);
}

function driveAI(racer, dt) {
  const diff = DIFFICULTIES[difficulty];
  const bend = track.bendAhead(racer.s, 16 + racer.speed * 0.9);
  let top = racer.aiTop * clamp(1.12 - bend * 0.85, 0.52, 1);
  // Gentle rubber-banding keeps the pack honest but beatable.
  const gap = racer.s - player.s;
  top *= 1 + clamp(-gap / 220, -1, 1) * diff.rubber;
  if (racer.boostT > 0) top = BOOST_SPEED - 2;
  if (Math.abs(racer.lat) > TRACK_HALF_WIDTH + 0.4 && racer.boostT <= 0) top = Math.min(top, OFFTRACK_MAX);
  if (racer.finishTime) top = Math.min(top, 16);
  const prevSpeed = racer.speed;
  if (racer.spinT > 0) {
    racer.speed = Math.max(0, racer.speed - 30 * dt);
  } else if (racer.speed < top) {
    racer.speed += diff.aiAccel * (1 - clamp(racer.speed / (top * 1.3), 0, 0.8)) * dt;
  } else {
    racer.speed = Math.max(top, racer.speed - 18 * dt);
  }
  racer.accelVis = dt > 0 ? (racer.speed - prevSpeed) / dt : 0;

  // Lane choice: wander, dive for item boxes, dodge peels and slower karts.
  racer.laneTimer -= dt;
  if (racer.laneTimer <= 0) {
    racer.laneTimer = 1.6 + Math.random() * 2.4;
    racer.laneTarget = (Math.random() * 2 - 1) * 4.6;
  }
  if (!racer.item) {
    for (const box of itemField.boxes) {
      if (!box.active) continue;
      const ds = wrapDelta(box.s - racer.s, L);
      if (ds > 4 && ds < 55) { racer.laneTarget = box.lat; break; }
    }
  }
  for (const peel of itemField.peels) {
    const ds = wrapDelta(peel.s - racer.s, L);
    if (ds > 2 && ds < 17 && Math.abs(peel.lat - racer.lat) < 2.4) {
      racer.laneTarget = clamp(peel.lat + (racer.lat >= peel.lat ? 3.6 : -3.6), -5.4, 5.4);
    }
  }
  for (const other of racers) {
    if (other === racer) continue;
    const ds = other.s - racer.s;
    if (ds > 1 && ds < 11 && Math.abs(other.lat - racer.lat) < 2.2 && other.speed < racer.speed + 1) {
      racer.laneTarget = clamp(other.lat + (racer.lat >= other.lat ? 3.4 : -3.4), -5.4, 5.4);
    }
  }
  const latStep = clamp(racer.laneTarget - racer.lat, -5.2 * dt, 5.2 * dt);
  racer.lat += latStep * clamp(racer.speed / 18, 0, 1);
  racer.steerVis = lerp(racer.steerVis, clamp(latStep / Math.max(dt, 0.001) / 6, -1, 1),
    1 - Math.exp(-6 * dt));
  racer.drift = lerp(racer.drift,
    Math.abs(racer.steerVis) > 0.75 && racer.speed > 25 ? racer.steerVis : 0,
    1 - Math.exp(-5 * dt));

  // AI item use.
  if (racer.item && state === 'racing' && !racer.finishTime) {
    racer.itemTimer -= dt;
    if (racer.itemTimer <= 0) useItem(racer);
  }
}

function stepRacer(racer, dt) {
  racer.boostT = Math.max(0, racer.boostT - dt);
  racer.shieldT = Math.max(0, racer.shieldT - dt);
  if (racer.spinT > 0) {
    racer.spinT -= dt;
    racer.spinAngle += dt * (Math.PI * 2 / SPIN_TIME) * clamp(racer.spinT / SPIN_TIME + 0.25, 0, 1);
    if (racer.spinT <= 0) racer.spinAngle = 0;
  }
  racer.lat = clamp(racer.lat, -(TRACK_HALF_WIDTH + 3.4), TRACK_HALF_WIDTH + 3.4);
  racer.s += racer.speed * dt;
  racer.lap = clamp(Math.floor(Math.max(0, racer.s) / L) + 1, 1, TOTAL_LAPS);
  if (state === 'racing' && racer.s >= racer.nextLapAt) {
    const lapTime = raceTime - racer.lapStart;
    if (lapTime > 8) {
      if (!racer.bestLap || lapTime < racer.bestLap) racer.bestLap = lapTime;
    }
    racer.lapStart = raceTime;
    racer.nextLapAt += L;
    if (racer.nextLapAt > TOTAL_LAPS * L && !racer.finishTime) {
      racer.finishTime = raceTime;
      if (racer.isPlayer) onPlayerFinish();
    } else if (racer.isPlayer) {
      sound.lap();
      hud.message(racer.lap >= TOTAL_LAPS ? '🔥 FINAL LAP!' : `🏁 Lap ${racer.lap}!`, 2);
    }
  }
  syncMesh(racer, dt);
  // Drift / off-track smoke and boost trail.
  const speedRatio = clamp(Math.abs(racer.speed) / 34, 0, 1);
  if ((Math.abs(racer.drift) > 0.45 || Math.abs(racer.lat) > TRACK_HALF_WIDTH + 0.4) &&
      racer.speed > 12 && Math.random() < 0.75) {
    const back = track.pointAt(racer.s - 1.6, racer.lat + (Math.random() - 0.5), 0.35);
    burst(back, 0xd8d8e8, 2, 1.6, 1.6);
  }
  if (racer.boostT > 0 && Math.random() < 0.9) {
    burst(track.pointAt(racer.s - 2.4, racer.lat, 0.8), 0x37c8ff, 2, 1.2, 0.8);
  }
  if (racer.spinT > 0 && Math.random() < 0.6) {
    burst(track.pointAt(racer.s, racer.lat, 2.2), 0xffe93c, 1, 2.2, 1);
  }
  void speedRatio;
}

function collideKarts() {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const ds = b.s - a.s, dlat = b.lat - a.lat;
      if (Math.abs(ds) < 3.3 && Math.abs(dlat) < 1.85) {
        const push = (1.85 - Math.abs(dlat)) * 0.5 * (dlat >= 0 ? 1 : -1);
        a.lat -= push * 0.6; b.lat += push * 0.6;
        const rear = ds > 0 ? a : b, front = ds > 0 ? b : a;
        if (rear.speed > front.speed) rear.speed = Math.max(front.speed * 0.92, rear.speed - 4);
        front.speed += 0.6;
        if ((a.isPlayer || b.isPlayer) && player.bumpCooldown <= 0 && state === 'racing') {
          sound.bump();
          player.bumpCooldown = 0.5;
          burst(player.worldPos.clone().setY(0.8), 0xffffff, 8, 3.5, 2.5);
        }
      }
    }
  }
  player.bumpCooldown = Math.max(0, player.bumpCooldown - 1 / 60);
}

function updatePositions() {
  const ordered = [...racers].sort((a, b) => {
    if (a.finishTime && b.finishTime) return a.finishTime - b.finishTime;
    if (a.finishTime) return -1;
    if (b.finishTime) return 1;
    return b.s - a.s;
  });
  ordered.forEach((racer, i) => { racer.position = i + 1; });
}

function onPlayerFinish() {
  sound.finish();
  hud.message('🏁 FINISH!', 2.4);
  finishDelay = 1.7;
  const origin = track.pointAt(player.s + 4, player.lat, 6);
  for (const color of [0xff2e88, 0xffe93c, 0x00f5d4, 0x7b2cbf, 0xff9f1c]) {
    burst(origin, color, 46, 11, 6);
  }
}

// ---------------------------------------------------------------- camera
function updateCamera(dt) {
  let targetPos, targetLook, fov = 62;
  if (state === 'menu' || SHOT === 'grid') {
    const sway = Math.sin(elapsed * 0.24) * 2.2;
    targetPos = track.pointAt(15, -14.5 + sway * 0.3, 6.0);
    targetLook = track.pointAt(-12, 6.5, 1.0);
  } else if (SHOT === 'finish') {
    targetPos = track.pointAt(20, -16, 6.6);
    targetLook = track.pointAt(-6, 8, 1.4);
  } else {
    const back = 9.6 + clamp(player.speed, 0, 45) * 0.045;
    targetPos = track.pointAt(player.s - back, player.lat * 0.52, 4.7);
    targetLook = track.pointAt(player.s + 13, player.lat * 0.82, 1.1);
    if (player.boostT > 0) fov = 73;
  }
  const posBlend = state === 'menu' ? 1 : 1 - Math.exp(-5.5 * dt);
  camPos.lerp(targetPos, posBlend);
  camLook.lerp(targetLook, state === 'menu' ? 1 : 1 - Math.exp(-8 * dt));
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  camera.fov = lerp(camera.fov, fov, 1 - Math.exp(-4 * dt));
  camera.updateProjectionMatrix();
  // Keep the shadow camera centred on the action.
  const focus = state === 'menu' ? track.pointAt(-10, 0) : player.worldPos;
  track.sunLight.position.copy(focus).add(new THREE.Vector3(-150, 170, -190));
  track.sunLight.target.position.copy(focus);
}

// ---------------------------------------------------------------- UI wiring
document.querySelectorAll('.diff-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    difficulty = btn.dataset.diff;
    document.querySelectorAll('.diff-btn').forEach((b) =>
      b.classList.toggle('selected', b === btn));
    sound.start(); sound.click();
  });
});
document.getElementById('start-btn').addEventListener('click', () => {
  sound.start(); sound.click(); startCountdown();
});
document.getElementById('again-btn').addEventListener('click', () => {
  sound.start(); sound.click(); startCountdown();
});
document.getElementById('item-slot').addEventListener('click', () => {
  if (state === 'racing') useItem(player);
});
const muteBtn = document.getElementById('mute-btn');
function toggleMute() {
  sound.start();
  muteBtn.textContent = sound.toggleMute() ? '🔇 Sound off' : '🔊 Sound on';
}
muteBtn.addEventListener('click', toggleMute);

// ---------------------------------------------------------------- shot setups
function setupShot() {
  hud.showMenu(false); hud.showResults(false); hud.showHud(true);
  state = 'racing';
  raceTime = 42.6;
  const put = (racer, s, lat, speed) => {
    racer.s = s; racer.lat = lat; racer.speed = speed;
    racer.lapStart = Math.max(0, raceTime - 31);
    racer.nextLapAt = (Math.floor(Math.max(0, s) / L) + 1) * L;
    racer.lap = clamp(Math.floor(Math.max(0, s) / L) + 1, 1, TOTAL_LAPS);
    syncMesh(racer, 0);
  };
  if (SHOT === 'items') {
    const row = 0.16 * L;
    put(racers[0], row + 16, 2.6, 27);
    put(racers[1], row + 7, -3.4, 26.5);
    put(racers[2], row - 12, 3.6, 27.5);
    put(racers[3], row - 41, 3.9, 26);
    put(player, row - 25, -1.4, 27);
    player.shotLat = -1.4;
    player.item = 'rocket';
    racers[1].item = 'peel';
    hud.message('🚀 Rocket ready!', 30);
  } else if (SHOT === 'action') {
    const base = L + 0.45 * L;
    put(racers[0], base + 26, -2.4, 29);
    put(racers[1], base + 10, 2.7, 28.5);
    put(racers[2], base - 13, 4.6, 29.5);
    put(racers[3], base - 24, -3.6, 28);
    put(player, base, -0.6, 42);
    player.shotLat = 0.8;
    player.boostT = 2.4;
    player.item = 'peel';
    racers[1].shieldT = 5;
    itemField.dropPeel(((base + 17) % L + L) % L, -1.8, racers[0]);
    hud.message('🔥 TURBO BOOST!', 30);
  } else if (SHOT === 'finish') {
    raceTime = 108.4;
    const end = TOTAL_LAPS * L;
    put(racers[0], end - 34, 2.8, 27);
    put(racers[1], end - 58, -3.2, 26.5);
    put(racers[2], end - 15, 4.0, 28);
    put(racers[3], end - 82, -1.6, 26);
    put(player, end + 5, -1.2, 24);
    player.finishTime = raceTime;
    player.bestLap = 33.8;
    // Rivals are shown with their projected finishing times for the table.
    racers.forEach((r, i) => {
      r.bestLap = r.bestLap || 34.5 + i * 0.7;
      if (!r.isPlayer) r.finishTime = raceTime + (end - r.s) / 27;
    });
    state = 'finished';
    updatePositions();
    hud.showFinalResults(racers, player.position);
    hud.message('🏁 FINISH!', 30);
    for (const color of [0xff2e88, 0xffe93c, 0x00f5d4, 0x7b2cbf]) {
      burst(track.pointAt(4, 0, 6.5), color, 60, 13, 5);
    }
  }
  updatePositions();
  // Snap the camera so the first rendered frame is already composed.
  updateCamera(10);
  camPos.copy(camera.position);
}

// ---------------------------------------------------------------- main loop
placeOnGrid();
if (SHOT && SHOT !== 'grid') setupShot();
if (SHOT === 'grid') { hud.showHud(false); updateCamera(10); }

let lastNow = performance.now();
let frameCount = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - lastNow) / 1000, 0, 0.12);
  lastNow = now;
  elapsed += dt;

  if (input.hit('KeyM')) toggleMute();
  if (input.hit('KeyR') && state !== 'menu') { sound.start(); startCountdown(); }
  if (input.hit('KeyP') && (state === 'racing' || state === 'paused')) {
    state = state === 'racing' ? 'paused' : 'racing';
    hud.showPause(state === 'paused');
  }

  if (state === 'countdown') {
    countdownT -= dt;
    const step = countdownT > 2.55 ? 3 : countdownT > 1.7 ? 2 : countdownT > 0.85 ? 1 : 0;
    if (step !== countdownStep) {
      countdownStep = step;
      if (step > 0) {
        hud.setCountdown(String(step));
        track.setStartLights(4 - step, false);
        sound.count(false);
      } else {
        hud.setCountdown('GO!');
        track.setStartLights(3, true);
        sound.count(true);
        state = 'racing';
        raceTime = 0;
        racers.forEach((r) => { r.lapStart = 0; });
        setTimeout(() => hud.setCountdown(''), 750);
      }
    }
    for (const racer of racers) syncMesh(racer, dt);
  } else if (state === 'racing' || state === 'finished') {
    // Sub-step so slow frames still simulate in real time without tunnelling.
    const steps = Math.max(1, Math.ceil(dt / 0.033));
    const sub = dt / steps;
    for (let k = 0; k < steps; k++) {
      if (state === 'racing') raceTime += sub;
      drivePlayer(sub);
      for (const racer of racers) if (!racer.isPlayer) driveAI(racer, sub);
      for (const racer of racers) stepRacer(racer, sub);
      collideKarts();
      updateItems(sub);
    }
    updatePositions();
    if (finishDelay > 0) {
      finishDelay -= dt;
      if (finishDelay <= 0 && state === 'racing') {
        state = 'finished';
        updatePositions();
        hud.showFinalResults(racers, player.position);
      }
    }
    if (state === 'finished' && SHOT === 'finish' && Math.random() < 0.3) {
      burst(track.pointAt(2 + Math.random() * 8, (Math.random() - 0.5) * 10, 7),
        [0xff2e88, 0xffe93c, 0x00f5d4][(Math.random() * 3) | 0], 8, 6, 2);
    }
  } else if (state === 'menu') {
    for (const racer of racers) syncMesh(racer, dt);
  }

  itemField.update(elapsed, dt);
  updateParticles(dt);
  updateCamera(dt);
  if (state !== 'menu') {
    hud.update({ player, racers, raceTime, boosting: player.boostT > 0 });
  }
  sound.setEngine(clamp(Math.abs(player.speed) / BOOST_SPEED, 0, 1),
    player.boostT > 0, state === 'racing' || state === 'countdown');
  frameCount++;
  renderer.render(scene, camera);

  // Debug / playtest surface.
  window.__game = {
    state, difficulty, raceTime, trackLength: L,
    player: {
      s: player.s, lat: player.lat, speed: player.speed, lap: player.lap,
      position: player.position, item: player.item, boostT: player.boostT,
      shieldT: player.shieldT, spinT: player.spinT, finishTime: player.finishTime,
    },
    racers: racers.map((r) => ({ name: r.name, s: r.s, speed: r.speed, item: r.item, position: r.position })),
    giveItem: (item) => { player.item = item; },
    useItem: () => useItem(player),
  };
  input.endFrame();
}
requestAnimationFrame(frame);
