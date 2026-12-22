// Sunset circuit: closed spline, neon-edged asphalt, kerbs, scenery, gantry.
import * as THREE from 'three';
import { TRACK_HALF_WIDTH, clamp, lerp } from './config.js';

// Hand-shaped loop: long start straight, hairpin, sweepers, S-curves.
const CONTROL = [
  [0, -150], [70, -148], [128, -118], [150, -62], [128, -8], [150, 48],
  [118, 96], [58, 108], [18, 76], [-24, 96], [-72, 118], [-126, 92],
  [-148, 34], [-116, -16], [-138, -74], [-96, -122], [-44, -138],
];

function canvasTexture(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Track {
  constructor(scene) {
    const points = CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.curve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.55);
    this.length = this.curve.getLength();
    this.samples = 900;
    this.frames = [];
    let prevHeading = null;
    for (let i = 0; i < this.samples; i++) {
      const u = i / this.samples;
      const pos = this.curve.getPointAt(u);
      const tan = this.curve.getTangentAt(u).setY(0).normalize();
      const normal = new THREE.Vector3(-tan.z, 0, tan.x); // points left of travel
      const heading = Math.atan2(tan.x, tan.z);
      let turn = 0;
      if (prevHeading !== null) {
        turn = heading - prevHeading;
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
      }
      prevHeading = heading;
      this.frames.push({ pos, tan, normal, heading, turn });
    }
    // Smooth curvature so AI braking is stable.
    for (let pass = 0; pass < 3; pass++) {
      const src = this.frames.map((f) => f.turn);
      this.frames.forEach((f, i) => {
        const n = this.samples;
        f.turn = (src[(i - 2 + n) % n] + src[(i - 1 + n) % n] * 2 + src[i] * 3 +
          src[(i + 1) % n] * 2 + src[(i + 2) % n]) / 9;
      });
    }
    this.buildWorld(scene);
  }

  // Interpolated frame at arc distance s (wraps around the loop).
  frameAt(s) {
    const L = this.length, n = this.samples;
    const u = (((s % L) + L) % L) / L;
    const f = u * n, i0 = Math.floor(f) % n, i1 = (i0 + 1) % n, t = f - Math.floor(f);
    const a = this.frames[i0], b = this.frames[i1];
    const pos = a.pos.clone().lerp(b.pos, t);
    const tan = a.tan.clone().lerp(b.tan, t).normalize();
    const normal = new THREE.Vector3(-tan.z, 0, tan.x);
    let dh = b.heading - a.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    return { pos, tan, normal, heading: a.heading + dh * t, turn: lerp(a.turn, b.turn, t) };
  }

  // World position for track-space coordinates (s along, lat sideways).
  pointAt(s, lat, height = 0) {
    const f = this.frameAt(s);
    return f.pos.addScaledVector(f.normal, lat).setY(height);
  }

  // How sharp the road bends over the next `ahead` metres (radians).
  bendAhead(s, ahead) {
    const step = this.length / this.samples;
    let total = 0;
    const from = Math.floor((((s % this.length) + this.length) % this.length) / step);
    const count = Math.max(1, Math.round(ahead / step));
    for (let k = 0; k < count; k++) total += Math.abs(this.frames[(from + k) % this.samples].turn);
    return total;
  }

  ribbon(innerLat, outerLat, material, vScale = 0.08, y = 0.02) {
    const n = this.samples;
    const positions = new Float32Array((n + 1) * 2 * 3);
    const uvs = new Float32Array((n + 1) * 2 * 2);
    const index = [];
    for (let i = 0; i <= n; i++) {
      const f = this.frames[i % n];
      const s = (i / n) * this.length;
      for (let side = 0; side < 2; side++) {
        const lat = side === 0 ? innerLat : outerLat;
        const p = f.pos.clone().addScaledVector(f.normal, lat);
        const o = (i * 2 + side) * 3;
        positions[o] = p.x; positions[o + 1] = y; positions[o + 2] = p.z;
        const q = (i * 2 + side) * 2;
        uvs[q] = side; uvs[q + 1] = s * vScale;
      }
      if (i < n) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        index.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  buildWorld(scene) {
    // --- sky dome with sunset gradient + low sun disc baked in ---
    const skyTex = canvasTexture(64, 512, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#160b45'); grad.addColorStop(0.26, '#4a2480');
      grad.addColorStop(0.4, '#a83e7d'); grad.addColorStop(0.47, '#ff7e47');
      grad.addColorStop(0.505, '#ffc65c'); grad.addColorStop(0.54, '#8a5570');
      grad.addColorStop(1, '#3a2a4e');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    });
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(900, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
    scene.add(sky);

    const sun = new THREE.Sprite(new THREE.SpriteMaterial({
      map: canvasTexture(256, 256, (g) => {
        const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
        grad.addColorStop(0, 'rgba(255,240,200,1)');
        grad.addColorStop(0.25, 'rgba(255,190,90,0.95)');
        grad.addColorStop(0.55, 'rgba(255,120,70,0.35)');
        grad.addColorStop(1, 'rgba(255,100,60,0)');
        g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
      }), fog: false, depthWrite: false,
    }));
    sun.position.set(-560, 82, -620); sun.scale.setScalar(380);
    scene.add(sun);

    scene.fog = new THREE.Fog(0xd96a7e, 230, 720);
    const hemi = new THREE.HemisphereLight(0xffd9a0, 0x3a2a5e, 1.25);
    scene.add(hemi);
    const fill = new THREE.DirectionalLight(0x9be7ff, 0.55);   // cool bounce so shadow sides read
    fill.position.set(160, 90, 200);
    scene.add(fill);
    const sunLight = new THREE.DirectionalLight(0xffb36b, 2.0);
    sunLight.position.set(-180, 140, -220);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.left = -70; sunLight.shadow.camera.right = 70;
    sunLight.shadow.camera.top = 70; sunLight.shadow.camera.bottom = -70;
    sunLight.shadow.camera.far = 700;
    scene.add(sunLight); scene.add(sunLight.target);
    this.sunLight = sunLight;

    // --- ground: warm grass with mown patches ---
    const grassTex = canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = '#2e7d4f'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = ['#35915c', '#27703f', '#3da065', '#2a7a49'][i % 4];
        g.fillRect(Math.random() * w, Math.random() * h, 3, 5);
      }
      g.fillStyle = 'rgba(255,170,80,0.10)'; g.fillRect(0, 0, w, h / 2);
    }, 60, 60);
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(860, 48),
      new THREE.MeshLambertMaterial({ map: grassTex }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05;
    ground.receiveShadow = true;
    scene.add(ground);

    // --- asphalt with neon edge lines and centre dashes ---
    const roadTex = canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = '#26262e'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = i % 2 ? '#2d2d36' : '#202028';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      g.fillStyle = '#00f5d4'; g.fillRect(4, 0, 5, h);          // left neon line
      g.fillStyle = '#ff2e88'; g.fillRect(w - 9, 0, 5, h);      // right neon line
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillRect(w / 2 - 3, 18, 6, 92);                          // centre dash
      g.fillStyle = 'rgba(255,255,255,0.28)';
      g.fillRect(w * 0.27, 0, 3, h); g.fillRect(w * 0.72, 0, 3, h);
    });
    scene.add(this.ribbon(TRACK_HALF_WIDTH, -TRACK_HALF_WIDTH,
      new THREE.MeshLambertMaterial({ map: roadTex, side: THREE.DoubleSide }), 1 / 12, 0.02));

    // --- red/white kerbs just outside the neon lines ---
    const kerbTex = canvasTexture(32, 128, (g, w, h) => {
      g.fillStyle = '#e63946'; g.fillRect(0, 0, w, h / 2);
      g.fillStyle = '#f8f9fa'; g.fillRect(0, h / 2, w, h / 2);
    });
    const kerbMat = new THREE.MeshLambertMaterial({ map: kerbTex, side: THREE.DoubleSide });
    scene.add(this.ribbon(TRACK_HALF_WIDTH + 1.1, TRACK_HALF_WIDTH, kerbMat, 1 / 6, 0.03));
    scene.add(this.ribbon(-TRACK_HALF_WIDTH, -TRACK_HALF_WIDTH - 1.1, kerbMat, 1 / 6, 0.03));

    this.buildStartLine(scene);
    this.buildGantry(scene);
    this.buildScenery(scene);
  }

  flatQuad(s, lat, width, depth, material, y = 0.045) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
    const f = this.frameAt(s);
    mesh.position.copy(f.pos).addScaledVector(f.normal, lat).setY(y);
    mesh.rotation.set(-Math.PI / 2, 0, 0);
    mesh.rotateZ(-f.heading);
    mesh.receiveShadow = true;
    return mesh;
  }

  buildStartLine(scene) {
    const checker = canvasTexture(128, 32, (g, w, h) => {
      const cell = 16;
      for (let y = 0; y < h / cell; y++) for (let x = 0; x < w / cell; x++) {
        g.fillStyle = (x + y) % 2 ? '#111' : '#fff';
        g.fillRect(x * cell, y * cell, cell, cell);
      }
    }, 2, 1);
    scene.add(this.flatQuad(0, 0, TRACK_HALF_WIDTH * 2, 2.4,
      new THREE.MeshLambertMaterial({ map: checker })));
    // Checkered grid slots behind the line, one per kart.
    const slotTex = canvasTexture(64, 96, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 5;
      g.strokeRect(4, 4, w - 8, h - 8);
      const cell = 12;
      for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) {
        g.fillStyle = (x + y) % 2 ? '#111' : '#fff';
        g.fillRect(8 + x * cell, h - 32 + y * cell, cell, cell);
      }
    });
    const slotMat = new THREE.MeshBasicMaterial({ map: slotTex, transparent: true });
    for (let i = 0; i < 5; i++) {
      const s = -7 - i * 5.2, lat = i % 2 === 0 ? -3.1 : 3.1;
      scene.add(this.flatQuad(s, lat, 3.4, 5.4, slotMat, 0.05));
    }
  }

  buildGantry(scene) {
    const group = new THREE.Group();
    const f = this.frameAt(1.5);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x2b2d42, roughness: 0.5, metalness: 0.6 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x00f5d4 });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 9.5, 12), postMat);
      post.position.copy(f.pos).addScaledVector(f.normal, side * (TRACK_HALF_WIDTH + 1.6)).setY(4.75);
      post.castShadow = true;
      group.add(post);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.1, 8, 20), glowMat);
      ring.position.copy(post.position).setY(8.6);
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
    }
    const bannerTex = canvasTexture(1024, 128, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#240046'); grad.addColorStop(0.5, '#7b2cbf'); grad.addColorStop(1, '#240046');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      const cell = 16;
      for (const y of [0, h - cell]) for (let x = 0; x < w / cell; x++) {
        g.fillStyle = (x + y / cell) % 2 ? '#111' : '#fff';
        g.fillRect(x * cell, y, cell, cell);
      }
      g.font = '900 62px system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = '#00f5d4'; g.shadowBlur = 22;
      g.fillStyle = '#ffffff';
      g.fillText('NEON KART RUSH', w / 2, h / 2 + 2);
    });
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 4.4, 2.1, 0.5),
      [postMat, postMat, postMat, postMat,
        new THREE.MeshBasicMaterial({ map: bannerTex }),
        new THREE.MeshBasicMaterial({ map: bannerTex })]);
    beam.position.copy(f.pos).setY(8.4);
    beam.rotation.y = f.heading;
    beam.castShadow = true;
    group.add(beam);
    // Start lights hanging under the beam.
    this.startLights = [];
    for (let i = 0; i < 3; i++) {
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 14, 12),
        new THREE.MeshBasicMaterial({ color: 0x3a3a44 }));
      lamp.position.copy(f.pos)
        .addScaledVector(f.normal, (i - 1) * 1.5)
        .addScaledVector(f.tan, -0.45).setY(6.9);
      group.add(lamp);
      this.startLights.push(lamp);
    }
    scene.add(group);
  }

  setStartLights(lit, go) {
    this.startLights.forEach((lamp, i) => {
      lamp.material.color.set(go ? 0x2ee66b : i < lit ? 0xff2e4d : 0x3a3a44);
    });
  }

  buildScenery(scene) {
    const rand = mulberry(1337);
    // Distant purple mountains.
    const mountainMat = new THREE.MeshLambertMaterial({ color: 0x4a306d });
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xf3e8ff });
    for (let i = 0; i < 26; i++) {
      const angle = (i / 26) * Math.PI * 2 + rand() * 0.15;
      const dist = 560 + rand() * 190;
      const height = 90 + rand() * 150;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(120 + rand() * 110, height, 6), mountainMat);
      cone.position.set(Math.cos(angle) * dist, height / 2 - 6, Math.sin(angle) * dist);
      cone.rotation.y = rand() * Math.PI;
      scene.add(cone);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(cone.geometry.parameters.radius * 0.34, height * 0.3, 6), snowMat);
      cap.position.copy(cone.position).setY(height * 0.85 - 6);
      cap.rotation.y = cone.rotation.y;
      scene.add(cap);
    }
    // Neon city blocks on the horizon.
    const windowTex = canvasTexture(128, 256, (g, w, h) => {
      g.fillStyle = '#1d1b33'; g.fillRect(0, 0, w, h);
      const colors = ['#ffd166', '#7bf1ff', '#ff8fab', '#c8ffb0'];
      for (let y = 8; y < h - 8; y += 14) for (let x = 8; x < w - 8; x += 14) {
        if (rand() < 0.55) { g.fillStyle = colors[(rand() * 4) | 0]; g.fillRect(x, y, 8, 9); }
      }
    });
    const buildingMat = new THREE.MeshBasicMaterial({ map: windowTex });
    for (let i = 0; i < 34; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 490 + rand() * 140;
      const height = 34 + rand() * 85;
      const block = new THREE.Mesh(new THREE.BoxGeometry(22 + rand() * 26, height, 22 + rand() * 26), buildingMat);
      block.position.set(Math.cos(angle) * dist, height / 2, Math.sin(angle) * dist);
      block.rotation.y = rand() * Math.PI;
      scene.add(block);
    }
    // Pink sunset clouds: one stretched puff each, instanced.
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xff9eb5, transparent: true, opacity: 0.75, fog: false,
    });
    const clouds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 10), cloudMat, 26);
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      for (let i = 0; i < 26; i++) {
        const angle = rand() * Math.PI * 2, dist = 330 + rand() * 300;
        e.set(0, rand() * Math.PI, 0); q.setFromEuler(e);
        m.compose(
          new THREE.Vector3(Math.cos(angle) * dist, 95 + rand() * 80, Math.sin(angle) * dist),
          q, new THREE.Vector3(24 + rand() * 26, 7 + rand() * 5, 12 + rand() * 9));
        clouds.setMatrixAt(i, m);
      }
    }
    scene.add(clouds);
    // Trees scattered away from the asphalt, instanced by part.
    const leafColors = [0x1f7a4d, 0x2a9d5c, 0xe07a3f, 0xc94b7c].map((c) => new THREE.Color(c));
    const spots = [];
    let guard = 0;
    while (spots.length < 150 && guard++ < 3000) {
      const s = rand() * this.length;
      const side = rand() < 0.5 ? -1 : 1;
      const pos = this.pointAt(s, side * (13 + rand() * 55));
      if (this.distanceToTrack(pos) < 11.5) continue;   // keep other bends clear
      spots.push({
        pos, pine: rand() < 0.62, scale: 0.85 + rand() * 0.9,
        rot: rand() * Math.PI * 2, color: leafColors[(rand() * leafColors.length) | 0],
      });
    }
    const pines = spots.filter((t) => t.pine), blobs = spots.filter((t) => !t.pine);
    const instanced = (geo, mat, list, place) => {
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      list.forEach((item, i) => {
        e.set(item.tiltX || 0, item.rot || 0, 0); q.setFromEuler(e);
        const [pos, scale] = place(item);
        m.compose(pos, q, new THREE.Vector3(scale, scale, scale));
        mesh.setMatrixAt(i, m);
        if (item.color) mesh.setColorAt(i, item.color);
      });
      mesh.count = list.length;
      mesh.castShadow = true;
      scene.add(mesh);
      return mesh;
    };
    instanced(new THREE.CylinderGeometry(0.28, 0.42, 2.4, 7),
      new THREE.MeshLambertMaterial({ color: 0x6b4226 }), spots,
      (t) => [t.pos.clone().setY(1.2 * t.scale), t.scale]);
    const leafMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    instanced(new THREE.ConeGeometry(2.1, 5.2, 9), leafMat, pines,
      (t) => [t.pos.clone().setY(4.6 * t.scale), t.scale]);
    instanced(new THREE.ConeGeometry(2.1, 5.2, 9), leafMat, pines,
      (t) => [t.pos.clone().setY(6.6 * t.scale), t.scale * 0.62]);
    instanced(new THREE.SphereGeometry(2.2, 10, 8), leafMat, blobs,
      (t) => [t.pos.clone().setY(4.1 * t.scale), t.scale]);
    // Glowing lamp posts alternating sides of the circuit.
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x33334d, roughness: 0.45, metalness: 0.7 });
    const poles = [], arms = [], bulbs = [];
    for (let s = 12, i = 0; s < this.length; s += 46, i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const f = this.frameAt(s);
      const base = f.pos.clone().addScaledVector(f.normal, side * (TRACK_HALF_WIDTH + 2.6));
      poles.push({ pos: base.clone().setY(3.2) });
      arms.push({
        pos: base.clone().addScaledVector(f.normal, -side * 1.0).setY(6.35),
        rot: f.heading + Math.PI / 2,
      });
      bulbs.push({
        pos: base.clone().addScaledVector(f.normal, -side * 2.0).setY(6.15),
        color: new THREE.Color(i % 2 ? 0xff2e88 : 0x00f5d4),
      });
    }
    instanced(new THREE.CylinderGeometry(0.13, 0.18, 6.4, 8), poleMat, poles,
      (t) => [t.pos, 1]);
    instanced(new THREE.BoxGeometry(2.2, 0.16, 0.16), poleMat, arms,
      (t) => [t.pos, 1]);
    instanced(new THREE.SphereGeometry(0.34, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffffff }), bulbs,
      (t) => [t.pos, 1]);
    // Tire stacks on the outside of the sharpest bends.
    const tireColors = [0xe63946, 0xf8f9fa, 0x2b2d42].map((c) => new THREE.Color(c));
    const tires = [];
    for (let s = 0; s < this.length; s += 9) {
      if (this.bendAhead(s, 26) < 0.42) continue;
      const f = this.frameAt(s);
      const outside = f.turn > 0 ? -1 : 1;   // turn sign flips the outer edge
      for (let k = 0; k < 3; k++) {
        const base = f.pos.clone()
          .addScaledVector(f.tan, k * 2.1)
          .addScaledVector(f.normal, outside * (TRACK_HALF_WIDTH + 2.2));
        for (let level = 0; level < 3; level++) {
          tires.push({
            pos: base.clone().setY(0.32 + level * 0.58),
            tiltX: Math.PI / 2, color: tireColors[(level + k) % 3],
          });
        }
      }
      s += 18;
    }
    instanced(new THREE.TorusGeometry(0.62, 0.3, 8, 16),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), tires,
      (t) => [t.pos, 1]);
  }

  distanceToTrack(pos) {
    let best = Infinity;
    for (let i = 0; i < this.samples; i += 6) {
      const d = this.frames[i].pos.distanceToSquared(pos);
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
}

// Deterministic PRNG so scenery is identical every load (stable screenshots).
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export { clamp };
