import * as THREE from 'three';

// Game officials: rounded human proportions, striped shirt, black pants, cap,
// belt with a penalty flag, and articulated arms for signals.

let stripeTex = null;
function stripes() {
  if (stripeTex) return stripeTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  const n = 28;
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#111214' : '#f3f3f0'; g.fillRect((i * 256) / n, 0, 256 / n + 1, 64); }
  // Subtle fabric weave.
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; g.fillRect(Math.random() * 256, Math.random() * 64, 2, 1); }
  stripeTex = new THREE.CanvasTexture(c);
  stripeTex.colorSpace = THREE.SRGBColorSpace;
  stripeTex.wrapS = THREE.RepeatWrapping;
  stripeTex.anisotropy = 4;
  return stripeTex;
}

function capsule(r, len, mat, segs = 10) {
  return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, segs), mat);
}

export function createReferee({ skin = 0xc68d63, cap = 0xffffff, number = 0 } = {}) {
  const shirt = new THREE.MeshStandardMaterial({ map: stripes(), roughness: 0.85 });
  const sleeveTex = stripes().clone(); sleeveTex.repeat.set(0.35, 1); sleeveTex.needsUpdate = true;
  const sleeve = new THREE.MeshStandardMaterial({ map: sleeveTex, roughness: 0.85 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.75 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.35, metalness: 0.1 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 });
  const capMat = new THREE.MeshStandardMaterial({ color: cap, roughness: 0.6 });
  const black = new THREE.MeshStandardMaterial({ color: 0x0d0d0f, roughness: 0.5 });

  const root = new THREE.Group();

  // ---- Legs (hip pivot at y = 0.98) ----
  const hips = new THREE.Group(); hips.position.y = 0.98; root.add(hips);
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), pants);
  pelvis.scale.set(0.17, 0.11, 0.115); pelvis.position.y = 0.02;
  hips.add(pelvis);
  const leg = (side) => {
    const hip = new THREE.Group(); hip.position.set(side * 0.09, 0, 0); hips.add(hip);
    const thigh = capsule(0.084, 0.3, pants); thigh.position.y = -0.22; hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee);
    const shin = capsule(0.066, 0.3, pants); shin.position.y = -0.2; knee.add(shin);
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.13, 4, 10), shoeMat);
    shoe.rotation.x = Math.PI / 2; shoe.scale.set(1.05, 1, 0.75); shoe.position.set(0, -0.455, 0.045);
    knee.add(shoe);
    return { hip, knee };
  };
  const L = leg(-1), R = leg(1);

  // ---- Torso ----
  const torso = new THREE.Group(); torso.position.y = 0.98; root.add(torso);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.05, 20), black);
  belt.scale.z = 0.7; belt.position.y = 0.05;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.01), new THREE.MeshStandardMaterial({ color: 0xbfc4cc, metalness: 0.9, roughness: 0.25 }));
  buckle.position.set(0, 0.05, 0.12);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.165, 0.5, 24, 1, true), shirt);
  chest.scale.z = 0.68; chest.position.y = 0.32;
  const chestTop = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), shirt);
  chestTop.scale.set(1, 0.32, 0.68); chestTop.position.y = 0.57;
  const shoulders = capsule(0.075, 0.3, shirt); shoulders.rotation.z = Math.PI / 2; shoulders.position.y = 0.54; shoulders.scale.z = 0.95;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.014, 6, 18), black);
  collar.rotation.x = Math.PI / 2; collar.position.y = 0.61;
  // Penalty flag tucked in the belt.
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.012), new THREE.MeshStandardMaterial({ color: 0xffd400, roughness: 0.8 }));
  flag.position.set(0.12, -0.03, -0.09); flag.rotation.z = 0.15;
  // Whistle on a lanyard.
  const lanyard = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.004, 4, 20, Math.PI), black);
  lanyard.position.set(0, 0.6, 0.06); lanyard.rotation.set(0.35, 0, Math.PI);
  const whistle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.035, 8), black);
  whistle.rotation.z = Math.PI / 2; whistle.position.set(0, 0.53, 0.12);
  torso.add(belt, buckle, chest, chestTop, shoulders, collar, flag, lanyard, whistle);

  // Number on the back.
  if (number) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#f3f3f0'; g.fillRect(14, 4, 100, 56);
    g.font = '900 48px "Arial Black", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#111'; g.fillText(String(number), 64, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ map: t }));
    num.position.set(0, 0.42, -0.142); num.rotation.y = Math.PI;
    torso.add(num);
  }

  // ---- Head ----
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.09, 12), skinMat);
  neck.position.y = 0.65; torso.add(neck);
  const head = new THREE.Group(); head.position.y = 0.76; torso.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 18), skinMat);
  skull.scale.set(0.9, 1.08, 0.98);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 10), skinMat);
  jaw.scale.set(0.95, 0.75, 0.9); jaw.position.set(0, -0.05, 0.022);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.035, 8), skinMat);
  nose.rotation.x = Math.PI / 2 + 0.3; nose.position.set(0, -0.005, 0.1);
  const eyeGeo = new THREE.SphereGeometry(0.009, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, black), eyeR = new THREE.Mesh(eyeGeo, black);
  eyeL.position.set(-0.032, 0.018, 0.088); eyeR.position.set(0.032, 0.018, 0.088);
  const browGeo = new THREE.BoxGeometry(0.03, 0.006, 0.01);
  const browL = new THREE.Mesh(browGeo, black), browR = new THREE.Mesh(browGeo, black);
  browL.position.set(-0.032, 0.036, 0.089); browR.position.set(0.032, 0.036, 0.089);
  const earGeo = new THREE.SphereGeometry(0.022, 8, 8);
  const earL = new THREE.Mesh(earGeo, skinMat), earR = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.5, 1, 0.8); earR.scale.set(0.5, 1, 0.8);
  earL.position.set(-0.092, 0, 0); earR.position.set(0.092, 0, 0);
  // Cap with a brim and a button on top.
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.104, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
  crown.scale.set(0.93, 0.8, 1); crown.position.y = 0.035;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.097, 0.097, 0.012, 24, 1, true), black);
  band.scale.z = 1.07; band.position.y = 0.038;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.008, 24, 1, false, -Math.PI / 2, Math.PI), capMat);
  brim.scale.set(1, 1, 1.15); brim.position.set(0, 0.035, 0.07); brim.rotation.x = 0.12;
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), capMat);
  button.position.y = 0.118;
  head.add(skull, jaw, nose, eyeL, eyeR, browL, browR, earL, earR, crown, band, brim, button);

  // ---- Arms (shoulder pivots) ----
  const arm = (side) => {
    const sh = new THREE.Group(); sh.position.set(side * 0.235, 0.53, 0); sh.rotation.order = 'YXZ';
    torso.add(sh);
    const sl = capsule(0.062, 0.1, sleeve); sl.position.y = -0.07; sh.add(sl);
    const upper = capsule(0.045, 0.16, skinMat); upper.position.y = -0.17; sh.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.29; sh.add(elbow);
    const fore = capsule(0.04, 0.2, skinMat); fore.position.y = -0.13; elbow.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), skinMat);
    hand.scale.set(0.7, 1.15, 0.5); hand.position.y = -0.29; elbow.add(hand);
    return { sh, elbow };
  };
  const AL = arm(-1), AR = arm(1);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return {
    group: root, torso, head, armL: AL.sh, armR: AR.sh, elbowL: AL.elbow, elbowR: AR.elbow,
    legL: L.hip, legR: R.hip, kneeL: L.knee, kneeR: R.knee, phase: Math.random() * 6,
  };
}

const ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };

// mode: 'idle' | 'good' (both arms straight up) | 'nogood' (arms waving across in front).
// k = seconds since the signal began.
export function poseRef(r, mode, t, k = 1) {
  const ph = t + r.phase;
  r.legL.rotation.x = r.legR.rotation.x = 0;
  r.legL.rotation.z = -0.06; r.legR.rotation.z = 0.06;
  r.kneeL.rotation.x = r.kneeR.rotation.x = 0;
  r.torso.position.y = 0.98 + Math.sin(ph * 1.7) * 0.004;
  r.torso.rotation.set(0, 0, 0);
  r.head.rotation.set(0, Math.sin(ph * 0.4) * 0.25, 0);
  if (mode === 'good') {
    const e = ease(k / 0.35);
    const sway = Math.sin(ph * 6) * 0.04 * e;
    r.armL.rotation.set(0, 0, lerp(-0.12, Math.PI + 0.1, e) + sway);
    r.armR.rotation.set(0, 0, lerp(0.12, Math.PI - 0.1, e) - sway);
    r.elbowL.rotation.x = r.elbowR.rotation.x = lerp(-0.25, 0, e);
    r.head.rotation.set(-0.15 * e, 0, 0);
    r.torso.position.y += Math.abs(Math.sin(ph * 6)) * 0.02 * e;
  } else if (mode === 'nogood') {
    const e = ease(k / 0.3);
    const s = Math.sin(t * 9);
    r.armL.rotation.set(lerp(0, -Math.PI / 2 + 0.12, e), e * (0.05 + s * 0.75), 0);
    r.armR.rotation.set(lerp(0, -Math.PI / 2 - 0.02, e), -e * (0.05 + s * 0.75), 0);
    r.elbowL.rotation.x = r.elbowR.rotation.x = 0;
    r.head.rotation.set(0, 0, 0);
  } else {
    r.armL.rotation.set(0, 0, -0.1 - Math.sin(ph * 1.7) * 0.015);
    r.armR.rotation.set(0, 0, 0.1 + Math.sin(ph * 1.7) * 0.015);
    r.elbowL.rotation.x = r.elbowR.rotation.x = -0.22;
  }
}

function lerp(a, b, k) { return a + (b - a) * k; }
