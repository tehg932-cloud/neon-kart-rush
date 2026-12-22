// Item boxes, banana peels and rockets — meshes plus their track-space state.
import * as THREE from 'three';
import { ITEM_ROWS, ITEM_LANES, ITEM_RESPAWN } from './config.js';

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.4, 'rgba(140,240,255,0.45)');
  grad.addColorStop(1, 'rgba(140,240,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function questionTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#ff2e88'); grad.addColorStop(0.5, '#7b2cbf'); grad.addColorStop(1, '#00c2ff');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 7;
  g.strokeRect(7, 7, 114, 114);
  g.font = '900 84px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = '#ffffff'; g.shadowBlur = 16;
  g.fillStyle = '#ffffff';
  g.fillText('?', 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ItemField {
  constructor(scene, track) {
    this.track = track;
    this.boxes = [];
    const faceMat = new THREE.MeshBasicMaterial({ map: questionTexture() });
    const glowMat = new THREE.SpriteMaterial({
      map: glowTexture(), transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const boxGeo = new THREE.BoxGeometry(1.35, 1.35, 1.35);
    for (const frac of ITEM_ROWS) {
      for (const lat of ITEM_LANES) {
        const s = frac * track.length;
        const group = new THREE.Group();
        const cube = new THREE.Mesh(boxGeo, faceMat);
        cube.castShadow = true;
        group.add(cube);
        const glow = new THREE.Sprite(glowMat);
        glow.scale.setScalar(4.6);
        group.add(glow);
        group.position.copy(track.pointAt(s, lat, 1.35));
        scene.add(group);
        this.boxes.push({
          s, lat, group, cube, active: true, respawnAt: 0,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
    this.peels = [];
    this.rockets = [];
    this.scene = scene;
  }

  reset() {
    for (const box of this.boxes) { box.active = true; box.group.visible = true; }
    for (const peel of this.peels) this.scene.remove(peel.mesh);
    for (const rocket of this.rockets) this.scene.remove(rocket.mesh);
    this.peels = []; this.rockets = [];
  }

  update(time, dt) {
    for (const box of this.boxes) {
      if (!box.active && time >= box.respawnAt) {
        box.active = true; box.group.visible = true;
      }
      if (!box.active) continue;
      box.cube.rotation.y = time * 2.2 + box.phase;
      box.cube.rotation.x = Math.sin(time * 1.7 + box.phase) * 0.35;
      const base = this.track.pointAt(box.s, box.lat, 1.35 + Math.sin(time * 2.6 + box.phase) * 0.22);
      box.group.position.copy(base);
      const pulse = 1 + Math.sin(time * 4 + box.phase) * 0.07;
      box.group.scale.setScalar(pulse);
    }
    for (const rocket of this.rockets) {
      rocket.mesh.position.copy(this.track.pointAt(rocket.s, rocket.lat, 1.05));
      const f = this.track.frameAt(rocket.s);
      rocket.mesh.rotation.y = f.heading;
      rocket.flame.scale.z = 1 + Math.sin(time * 40) * 0.35;
    }
  }

  takeBox(box, time) {
    box.active = false;
    box.group.visible = false;
    box.respawnAt = time + ITEM_RESPAWN;
  }

  dropPeel(s, lat, owner) {
    const mesh = buildPeel();
    mesh.position.copy(this.track.pointAt(s, lat, 0.06));
    mesh.rotation.y = this.track.frameAt(s).heading + Math.random();
    this.scene.add(mesh);
    const peel = { s, lat, owner, mesh, age: 0 };
    this.peels.push(peel);
    return peel;
  }

  removePeel(peel) {
    this.scene.remove(peel.mesh);
    this.peels = this.peels.filter((p) => p !== peel);
  }

  launchRocket(s, lat, owner) {
    const mesh = buildRocket();
    mesh.position.copy(this.track.pointAt(s, lat, 1.05));
    this.scene.add(mesh);
    const rocket = { s, lat, owner, mesh, flame: mesh.userData.flame, speed: 52, life: 4 };
    this.rockets.push(rocket);
    return rocket;
  }

  removeRocket(rocket) {
    this.scene.remove(rocket.mesh);
    this.rockets = this.rockets.filter((r) => r !== rocket);
  }
}

// Cartoon banana peel: yellow dome with four curled skin flaps.
function buildPeel() {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xffd60a, roughness: 0.5 });
  const pale = new THREE.MeshStandardMaterial({ color: 0xfff3b0, roughness: 0.6 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), pale);
  dome.scale.set(1, 0.55, 1); dome.position.y = 0.2; dome.castShadow = true;
  group.add(dome);
  for (let i = 0; i < 4; i++) {
    const flap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.05, 8), skin);
    const angle = (i / 4) * Math.PI * 2 + 0.4;
    flap.position.set(Math.cos(angle) * 0.55, 0.16, Math.sin(angle) * 0.55);
    flap.rotation.set(Math.sin(angle) * 1.25, 0, -Math.cos(angle) * 1.25);
    flap.castShadow = true;
    group.add(flap);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x7f5539, roughness: 0.8 }));
  stem.position.y = 0.52; stem.rotation.z = 0.3;
  group.add(stem);
  group.scale.setScalar(1.25);
  return group;
}

// Red-and-white rocket with fins and a flickering flame. Forward is +Z.
function buildRocket() {
  const group = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xef233c, roughness: 0.35 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 1.5, 14), white);
  body.rotation.x = Math.PI / 2; body.castShadow = true;
  group.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 14), red);
  nose.rotation.x = Math.PI / 2; nose.position.z = 1.12; nose.castShadow = true;
  group.add(nose);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 14), red);
  band.rotation.x = Math.PI / 2; band.position.z = -0.45;
  group.add(band);
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.55), red);
    const angle = (i / 3) * Math.PI * 2;
    fin.position.set(Math.cos(angle) * 0.42, Math.sin(angle) * 0.42, -0.72);
    fin.rotation.z = angle + Math.PI / 2;
    fin.castShadow = true;
    group.add(fin);
  }
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 1.3, 12),
    new THREE.MeshBasicMaterial({ color: 0xff9f1c, transparent: true, opacity: 0.9 }));
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -1.45;
  group.add(flame);
  group.userData.flame = flame;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, color: 0xffb36b,
  }));
  glow.scale.setScalar(2.6);
  group.add(glow);
  return group;
}
