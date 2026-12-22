// Procedural kart + driver. Forward is +Z, ground contact at y=0.
import * as THREE from 'three';

const std = (color, rough = 0.42, metal = 0.15) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}
function ball(r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  return mesh;
}

export function buildKart(colors, number) {
  const kart = new THREE.Group();
  const body = new THREE.Group();          // leans / bounces, wheels stay planted
  kart.add(body);
  const paint = std(colors.body, 0.32, 0.25);
  const accent = std(colors.accent, 0.4, 0.1);
  const dark = std(0x1c1c26, 0.65, 0.2);
  const chrome = std(0xc9ced6, 0.25, 0.85);

  // Floor pan and low wedge nose.
  body.add(box(1.55, 0.16, 2.9, dark, 0, 0.34, 0));
  const nose = box(1.3, 0.34, 1.15, paint, 0, 0.52, 1.18);
  nose.rotation.x = 0.16;
  body.add(nose);
  body.add(box(1.34, 0.14, 0.5, accent, 0, 0.44, 1.62));            // front lip
  body.add(box(0.5, 0.1, 1.5, accent, 0, 0.72, 0.95));              // centre stripe
  // Side pods with intake scoops.
  for (const side of [-1, 1]) {
    body.add(box(0.42, 0.42, 1.5, paint, side * 0.82, 0.55, -0.15));
    body.add(box(0.46, 0.16, 0.7, dark, side * 0.82, 0.8, 0.18));
    body.add(box(0.1, 0.3, 1.1, accent, side * 1.05, 0.55, -0.2));
  }
  // Cockpit tub, seat and headrest.
  body.add(box(1.15, 0.4, 1.35, paint, 0, 0.6, -0.62));
  const seat = box(0.78, 0.95, 0.18, dark, 0, 1.0, -1.12);
  seat.rotation.x = -0.22;
  body.add(seat);
  body.add(box(0.6, 0.34, 0.16, accent, 0, 1.42, -1.24));
  // Rear wing on twin struts.
  for (const side of [-1, 1]) body.add(box(0.12, 0.62, 0.3, dark, side * 0.55, 1.02, -1.5));
  const wing = box(1.95, 0.11, 0.58, paint, 0, 1.4, -1.56);
  wing.rotation.x = -0.18;
  body.add(wing);
  for (const side of [-1, 1]) body.add(box(0.08, 0.42, 0.6, accent, side * 0.97, 1.36, -1.56));
  // Engine block + twin exhausts.
  body.add(box(0.85, 0.5, 0.6, chrome, 0, 0.72, -1.42));
  const exhaustTips = [];
  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.55, 12), chrome);
    pipe.rotation.x = Math.PI / 2 - 0.12;
    pipe.position.set(side * 0.34, 0.78, -1.82);
    pipe.castShadow = true;
    body.add(pipe);
    exhaustTips.push(new THREE.Vector3(side * 0.34, 0.82, -2.12));
  }
  // Number plate on the nose.
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = plateCanvas.height = 128;
  const g = plateCanvas.getContext('2d');
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
  g.lineWidth = 8; g.strokeStyle = '#1c1c26'; g.stroke();
  g.fillStyle = '#1c1c26'; g.font = '900 72px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(number), 64, 68);
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24),
    new THREE.MeshBasicMaterial({ map: plateTex, transparent: true }));
  plate.position.set(0, 0.78, 1.55);
  plate.rotation.x = -0.5;
  body.add(plate);

  // --- driver: suit torso, arms to the wheel, glossy helmet ---
  const suit = std(colors.helmet, 0.55, 0.05);
  const torso = ball(0.42, suit, 0, 1.12, -0.72, 1.05, 1.25, 0.85);
  torso.rotation.x = 0.18;
  body.add(torso);
  body.add(box(0.5, 0.16, 0.1, accent, 0, 1.28, -0.4));             // chest stripe
  const helmet = ball(0.4, std(colors.helmet, 0.18, 0.35), 0, 1.72, -0.66);
  body.add(helmet);
  const visor = ball(0.36, std(0x10131f, 0.08, 0.7), 0, 1.74, -0.5, 0.92, 0.55, 0.72);
  body.add(visor);
  body.add(box(0.16, 0.1, 0.72, accent, 0, 2.08, -0.68));           // helmet fin stripe
  // Steering column + wheel.
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 8), dark);
  column.rotation.x = 0.9; column.position.set(0, 0.95, 0.02);
  body.add(column);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.055, 10, 24), dark);
  wheel.position.set(0, 1.12, -0.22);
  wheel.rotation.x = -0.55;
  wheel.castShadow = true;
  body.add(wheel);
  body.add(ball(0.11, accent, 0, 1.12, -0.2));
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.78, 10), suit);
    arm.position.set(side * 0.42, 1.2, -0.45);
    arm.rotation.set(1.15, 0, side * 0.5);
    arm.castShadow = true;
    body.add(arm);
    body.add(ball(0.13, std(0xf2c49b, 0.6, 0), side * 0.27, 1.14, -0.2));   // glove
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.95, 10), suit);
    leg.position.set(side * 0.3, 0.62, 0.12);
    leg.rotation.x = Math.PI / 2 - 0.18;
    leg.castShadow = true;
    body.add(leg);
    body.add(box(0.24, 0.16, 0.42, accent, side * 0.3, 0.52, 0.68));        // shoe
  }

  // --- open wheels: fat rears, smaller fronts, accent hubs ---
  const tireMat = std(0x15151c, 0.85, 0);
  const wheels = [];
  const makeWheel = (x, z, radius, width, steerable) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, radius, z);
    const spin = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 22), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    spin.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, width + 0.04, 14), accent);
    hub.rotation.z = Math.PI / 2;
    spin.add(hub);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width + 0.1, 10), chrome);
    cap.rotation.z = Math.PI / 2;
    spin.add(cap);
    pivot.add(spin);
    kart.add(pivot);
    wheels.push({ pivot, spin, radius, steerable });
    return pivot;
  };
  makeWheel(-0.92, 1.12, 0.37, 0.34, true);
  makeWheel(0.92, 1.12, 0.37, 0.34, true);
  makeWheel(-0.98, -1.12, 0.48, 0.46, false);
  makeWheel(0.98, -1.12, 0.48, 0.46, false);
  // Axles.
  for (const [z, y] of [[1.12, 0.37], [-1.12, 0.48]]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.9, 8), chrome);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, y, z);
    kart.add(axle);
  }

  // Boost flames (hidden until turbo) — layered cones at each exhaust.
  const flames = new THREE.Group();
  const flameMats = [
    new THREE.MeshBasicMaterial({ color: 0xff7b1c, transparent: true, opacity: 0.88 }),
    new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.92 }),
    new THREE.MeshBasicMaterial({ color: 0x7be7ff, transparent: true, opacity: 0.95 }),
  ];
  for (const tip of exhaustTips) {
    flameMats.forEach((mat, i) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.27 - i * 0.06, 2.3 - i * 0.45, 12), mat);
      cone.rotation.x = -Math.PI / 2;      // point backwards (-Z)
      cone.position.copy(tip).z -= (2.3 - i * 0.45) / 2;
      flames.add(cone);
    });
  }
  flames.visible = false;
  body.add(flames);

  // Shield bubble.
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(1.78, 24, 18),
    new THREE.MeshBasicMaterial({
      color: 0x37c8ff, transparent: true, opacity: 0.22,
      side: THREE.DoubleSide, depthWrite: false,
    }));
  shield.position.y = 1.0;
  shield.scale.set(1, 0.82, 1.25);
  shield.visible = false;
  kart.add(shield);
  const shieldWire = new THREE.Mesh(
    new THREE.SphereGeometry(1.81, 12, 9),
    new THREE.MeshBasicMaterial({ color: 0x9be7ff, wireframe: true, transparent: true, opacity: 0.22 }));
  shieldWire.position.copy(shield.position);
  shieldWire.scale.copy(shield.scale);
  shieldWire.visible = false;
  kart.add(shieldWire);

  kart.scale.setScalar(1.14);
  return { group: kart, body, wheels, flames, shield, shieldWire, wheel };
}
