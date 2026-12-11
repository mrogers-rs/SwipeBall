import * as THREE from 'three';

// Football players: helmet with facemask, shoulder pads under a numbered jersey,
// knee-length pants, socks, cleats and gloves, with articulated hips, knees,
// shoulders and elbows. Geometry and materials are shared between players.

const geoCache = new Map();
function geo(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}
const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...opts }));
  return matCache.get(key);
}
const cap = (r, l) => geo(`cap${r}_${l}`, () => new THREE.CapsuleGeometry(r, l, 5, 12));

function jerseyTexture(color, trim, numColor, number) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const col = '#' + new THREE.Color(color).getHexString();
  g.fillStyle = col; g.fillRect(0, 0, 512, 256);
  // Mesh fabric texture.
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.07})`; g.fillRect(Math.random() * 512, Math.random() * 256, 2, 2); }
  // Side panels (u = 0 and 0.5 are the sides).
  g.fillStyle = trim;
  g.fillRect(0, 0, 18, 256); g.fillRect(494, 0, 18, 256); g.fillRect(247, 0, 18, 256);
  if (number != null) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 120px "Arial Black", Impact, sans-serif';
    g.lineWidth = 10; g.strokeStyle = trim; g.fillStyle = numColor;
    // Back is centered at u = 0.25 and front at u = 0.75 (see thetaStart below).
    for (const x of [128, 384]) { g.strokeText(String(number), x, 140); g.fillText(String(number), x, 140); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function helmetTexture(color, stripe) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#' + new THREE.Color(color).getHexString(); g.fillRect(0, 0, 256, 128);
  // Center stripe runs front to back over the top (sphere u = 0.25 / 0.75 meridians).
  g.fillStyle = stripe;
  for (const x of [64, 192]) g.fillRect(x - 6, 0, 12, 64);
  g.fillStyle = '#111'; for (const x of [64, 192]) { g.fillRect(x - 8, 0, 2, 64); g.fillRect(x + 6, 0, 2, 64); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createPlayer(jersey, pants, helmet, number, opts = {}) {
  const trim = opts.trim || (jersey === 0xf2f2f2 ? '#13245e' : '#ffffff');
  const numColor = opts.numColor || (jersey === 0xf2f2f2 ? '#13245e' : '#ffffff');
  const skin = opts.skin || [0x8a5a3c, 0x6b4329, 0xc68d63, 0xa56b46, 0xe0b090][Math.floor(Math.random() * 5)];
  const jerseyMat = new THREE.MeshStandardMaterial({ map: jerseyTexture(jersey, trim, numColor, number), roughness: 0.75 });
  const sleeveMat = mat(jersey, { roughness: 0.75 });
  const pantsMat = mat(pants, { roughness: 0.6 });
  const sockMat = mat(new THREE.Color(trim).getHex(), { roughness: 0.8 });
  const shoeMat = mat(0x0b0b0b, { roughness: 0.35 });
  const gloveMat = mat(0x111111, { roughness: 0.5 });
  const skinMat = mat(skin, { roughness: 0.7 });
  const helmetMat = new THREE.MeshStandardMaterial({ map: helmetTexture(helmet, trim), roughness: 0.18, metalness: 0.35 });
  const maskMat = mat(0x9aa0a8, { roughness: 0.35, metalness: 0.6 });

  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);

  // ---- Hips & legs ----
  const hips = new THREE.Group(); hips.position.y = 1.0; body.add(hips);
  const seat = new THREE.Mesh(geo('seat', () => new THREE.SphereGeometry(1, 16, 12)), pantsMat);
  seat.scale.set(0.2, 0.13, 0.15); hips.add(seat);
  const leg = (side) => {
    const hip = new THREE.Group(); hip.position.set(side * 0.11, -0.02, 0); hips.add(hip);
    const thigh = new THREE.Mesh(cap(0.1, 0.28), pantsMat); thigh.position.y = -0.21; hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee);
    const kneePad = new THREE.Mesh(cap(0.085, 0.04), pantsMat); kneePad.position.y = -0.02; knee.add(kneePad);
    const calf = new THREE.Mesh(cap(0.07, 0.26), sockMat); calf.position.y = -0.21; knee.add(calf);
    const shoe = new THREE.Mesh(geo('shoe', () => { const g = new THREE.CapsuleGeometry(0.058, 0.13, 4, 10); g.rotateX(Math.PI / 2); return g; }), shoeMat);
    shoe.scale.set(1.05, 0.8, 1); shoe.position.set(0, -0.45, 0.05); knee.add(shoe);
    return { hip, knee };
  };
  const LL = leg(-1), LR = leg(1);

  // ---- Torso ----
  const torso = new THREE.Group(); torso.position.y = 1.0; body.add(torso);
  const chest = new THREE.Mesh(geo('chest', () => new THREE.CylinderGeometry(0.27, 0.21, 0.56, 28, 1, true, Math.PI / 2)), jerseyMat);
  chest.scale.z = 0.72; chest.position.y = 0.34; torso.add(chest);
  const chestTop = new THREE.Mesh(geo('chestTop', () => new THREE.SphereGeometry(0.27, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2)), sleeveMat);
  chestTop.scale.set(1, 0.3, 0.72); chestTop.position.y = 0.62; torso.add(chestTop);
  const waist = new THREE.Mesh(geo('waist', () => new THREE.CylinderGeometry(0.21, 0.2, 0.08, 20)), pantsMat);
  waist.scale.z = 0.74; waist.position.y = 0.03; torso.add(waist);
  // Shoulder pads: wide domes over each shoulder.
  const padGeo = geo('pad', () => new THREE.SphereGeometry(0.15, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62));
  for (const s of [-1, 1]) {
    const pad = new THREE.Mesh(padGeo, sleeveMat);
    pad.scale.set(1.15, 0.75, 1.15); pad.position.set(s * 0.23, 0.6, 0); pad.rotation.z = -s * 0.35;
    torso.add(pad);
  }
  const collar = new THREE.Mesh(geo('collar', () => new THREE.TorusGeometry(0.075, 0.02, 6, 18)), mat(new THREE.Color(trim).getHex()));
  collar.rotation.x = Math.PI / 2; collar.position.y = 0.66; torso.add(collar);
  const neck = new THREE.Mesh(geo('neck', () => new THREE.CylinderGeometry(0.065, 0.075, 0.1, 12)), skinMat);
  neck.position.y = 0.71; torso.add(neck);

  // ---- Helmet ----
  const head = new THREE.Group(); head.position.y = 0.84; torso.add(head);
  const face = new THREE.Mesh(geo('face', () => new THREE.SphereGeometry(0.1, 16, 12)), skinMat);
  face.position.z = 0.02; face.scale.set(0.9, 1.05, 1); head.add(face);
  const shell = new THREE.Mesh(geo('shell', () => {
    // Open the front of the sphere for the face.
    const g = new THREE.SphereGeometry(0.14, 28, 20, Math.PI * 0.72, Math.PI * 1.56, 0, Math.PI * 0.8);
    return g;
  }), helmetMat);
  shell.scale.set(0.95, 1, 1.08); shell.position.set(0, 0.015, -0.005); head.add(shell);
  const shellTop = new THREE.Mesh(geo('shellTop', () => new THREE.SphereGeometry(0.14, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.32)), helmetMat);
  shellTop.scale.set(0.95, 1, 1.08); shellTop.position.set(0, 0.015, -0.005); head.add(shellTop);
  // Facemask: three curved horizontal bars and a center bar.
  const barGeo = geo('bar', () => new THREE.TorusGeometry(0.115, 0.009, 6, 20, Math.PI * 0.9));
  for (const [y, s] of [[0.01, 1], [-0.045, 0.92], [-0.095, 0.8]]) {
    const bar = new THREE.Mesh(barGeo, maskMat);
    bar.rotation.set(Math.PI / 2, 0, Math.PI * 0.05);
    bar.scale.set(s, s * 1.05, 1); bar.position.set(0, y, 0.02);
    head.add(bar);
  }
  const vbar = new THREE.Mesh(geo('vbar', () => new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6)), maskMat);
  vbar.position.set(0, -0.045, 0.135); vbar.rotation.x = -0.15; head.add(vbar);
  const chin = new THREE.Mesh(geo('chin', () => new THREE.SphereGeometry(0.04, 10, 8)), mat(0xeeeeee, { roughness: 0.5 }));
  chin.scale.set(1, 0.6, 0.6); chin.position.set(0, -0.12, 0.08); head.add(chin);

  // ---- Arms ----
  const arm = (side) => {
    const sh = new THREE.Group(); sh.position.set(side * 0.29, 0.56, 0); sh.rotation.order = 'YXZ'; torso.add(sh);
    const sleeve = new THREE.Mesh(cap(0.085, 0.08), sleeveMat); sleeve.position.y = -0.06; sh.add(sleeve);
    const upper = new THREE.Mesh(cap(0.07, 0.16), skinMat); upper.position.y = -0.18; sh.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.3; sh.add(elbow);
    const fore = new THREE.Mesh(cap(0.06, 0.18), skinMat); fore.position.y = -0.12; elbow.add(fore);
    const glove = new THREE.Mesh(geo('glove', () => new THREE.SphereGeometry(0.06, 12, 10)), gloveMat);
    glove.scale.set(0.75, 1.15, 0.55); glove.position.y = -0.28; elbow.add(glove);
    return { sh, elbow };
  };
  const AL = arm(-1), AR = arm(1);

  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return {
    group: root, body, hips, torso, head,
    legL: LL.hip, legR: LR.hip, kneeL: LL.knee, kneeR: LR.knee,
    armL: AL.sh, armR: AR.sh, elbowL: AL.elbow, elbowR: AR.elbow,
    state: 'stance', t: Math.random() * 6,
  };
}

function setHipHeight(p, h) { p.hips.position.y = h; p.torso.position.y = h; }

// Poses: 'stance' (three-point), 'run', 'block', 'leap' (k = 0..1 through the jump), 'celebrate'.
export function posePlayer(p, mode, t, k = 1) {
  p.armL.rotation.set(0, 0, 0); p.armR.rotation.set(0, 0, 0);
  p.legL.rotation.set(0, 0, 0); p.legR.rotation.set(0, 0, 0);
  p.head.rotation.set(0, 0, 0);
  if (mode === 'stance') {
    setHipHeight(p, 0.72);
    p.torso.rotation.x = 1.15;
    p.head.rotation.x = -0.9;
    p.legL.rotation.x = -1.25; p.kneeL.rotation.x = 1.75;
    p.legR.rotation.x = -0.75; p.kneeR.rotation.x = 1.35;
    p.legL.rotation.z = -0.12; p.legR.rotation.z = 0.12;
    p.armR.rotation.x = -1.1; p.elbowR.rotation.x = 0;       // hand on the turf
    p.armL.rotation.x = -0.75; p.elbowL.rotation.x = -0.9;   // resting on the thigh
  } else if (mode === 'run') {
    const s = Math.sin(t * 13);
    setHipHeight(p, 0.95 + Math.abs(s) * 0.04);
    p.torso.rotation.x = 0.4;
    p.head.rotation.x = -0.3;
    p.legL.rotation.x = -0.2 - s * 0.85; p.legR.rotation.x = -0.2 + s * 0.85;
    p.kneeL.rotation.x = 0.5 + Math.max(0, s) * 1.0; p.kneeR.rotation.x = 0.5 + Math.max(0, -s) * 1.0;
    p.armL.rotation.x = s * 0.9; p.armR.rotation.x = -s * 0.9;
    p.elbowL.rotation.x = p.elbowR.rotation.x = -1.3;
  } else if (mode === 'block') {
    const s = Math.sin(t * 6) * 0.1;
    setHipHeight(p, 0.86);
    p.torso.rotation.x = 0.5;
    p.head.rotation.x = -0.4;
    p.legL.rotation.x = -0.6 + s; p.kneeL.rotation.x = 0.9;
    p.legR.rotation.x = 0.1 - s; p.kneeR.rotation.x = 0.4;
    p.armL.rotation.x = p.armR.rotation.x = -1.55;
    p.armL.rotation.y = 0.25; p.armR.rotation.y = -0.25;
    p.elbowL.rotation.x = p.elbowR.rotation.x = -0.6;
  } else if (mode === 'leap') {
    const kk = Math.min(1, Math.max(0, k));
    setHipHeight(p, 1.0 + Math.sin(kk * Math.PI) * 0.65);
    p.torso.rotation.x = -0.05;
    p.legL.rotation.x = -0.25; p.kneeL.rotation.x = 0.7;
    p.legR.rotation.x = 0.1; p.kneeR.rotation.x = 0.4;
    p.armL.rotation.z = -Math.PI + 0.2; p.armR.rotation.z = Math.PI - 0.2;
    p.elbowL.rotation.x = p.elbowR.rotation.x = 0;
    p.head.rotation.x = -0.3;
  } else if (mode === 'celebrate') {
    const b = Math.abs(Math.sin(t * 7));
    setHipHeight(p, 1.0 + b * 0.25);
    p.torso.rotation.x = -0.1;
    p.legL.rotation.x = p.legR.rotation.x = 0;
    p.kneeL.rotation.x = p.kneeR.rotation.x = 0.2 + (1 - b) * 0.4;
    p.armL.rotation.z = -Math.PI + 0.35; p.armR.rotation.z = Math.PI - 0.35;
    p.elbowL.rotation.x = p.elbowR.rotation.x = -0.2;
  }
}
