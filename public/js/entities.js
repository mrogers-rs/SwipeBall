import * as THREE from 'three';
import { glowMap } from './world.js';

export const CROSSBAR_Y = 3.33;   // 10 ft
export const UPRIGHT_TOP = 13.0;  // 35 ft above the crossbar, rounded
export const HALF_WIDTH = 3.08;   // 18 ft 6 in / 2
export const BALL_R = 0.14;

function canvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

// ---------- Football ----------
function ballTexture() {
  const [c, g] = canvas(512, 256);
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#5a2a10'); gr.addColorStop(0.5, '#8a4520'); gr.addColorStop(1, '#5a2a10');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,200,150,0.06)';
    g.beginPath(); g.arc(Math.random() * 512, Math.random() * 256, 1 + Math.random() * 1.3, 0, Math.PI * 2); g.fill();
  }
  // Panel seams.
  g.strokeStyle = 'rgba(30,10,0,0.8)'; g.lineWidth = 2.5;
  for (const u of [0, 128, 256, 384]) { g.beginPath(); g.moveTo(u + 1, 0); g.lineTo(u + 1, 256); g.stroke(); }
  // Laces on one seam (u = 128) between the tips.
  g.fillStyle = '#f4f1ea';
  g.fillRect(122, 70, 12, 116);
  for (let y = 76; y < 182; y += 13) g.fillRect(108, y, 40, 6);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let y = 76; y < 182; y += 13) g.fillRect(108, y + 5, 40, 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function createBall() {
  const geo = new THREE.SphereGeometry(1, 40, 28);
  // Make the tips pointier than an ellipsoid.
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const k = Math.pow(1 - Math.abs(y), 0.75) / Math.max(1e-4, Math.sqrt(1 - y * y));
    const s = Math.min(1.25, Math.max(0, k));
    p.setX(i, p.getX(i) * (Math.abs(y) < 0.999 ? s : 0));
    p.setZ(i, p.getZ(i) * (Math.abs(y) < 0.999 ? s : 0));
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.62, metalness: 0.02 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(0.115, 0.19, 0.115);
  mesh.castShadow = true;
  const holder = new THREE.Group();
  holder.add(mesh);
  return holder;
}

export function createTee() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.5 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.04, 20), mat);
  base.position.y = 0.02;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.09, 16), mat);
  stem.position.y = 0.08;
  g.add(base, stem);
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

// ---------- Goal posts ----------
export function createPosts() {
  const g = new THREE.Group();
  const yellow = new THREE.MeshStandardMaterial({ color: 0xffd21f, roughness: 0.35, metalness: 0.25, emissive: 0x2a2000 });
  const r = 0.06;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, CROSSBAR_Y, 16), yellow);
  base.position.set(0, CROSSBAR_Y / 2, -2);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2.0, 20), new THREE.MeshStandardMaterial({ color: 0x13245e, roughness: 0.7 }));
  pad.position.set(0, 1, -2);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2, 12), yellow);
  arm.rotation.x = Math.PI / 2; arm.position.set(0, CROSSBAR_Y, -1);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.4, r * 1.4, 1, 16), yellow);
  bar.rotation.z = Math.PI / 2; bar.position.set(0, CROSSBAR_Y, 0);
  const upGeo = new THREE.CylinderGeometry(r, r, UPRIGHT_TOP - CROSSBAR_Y, 12);
  const upL = new THREE.Mesh(upGeo, yellow), upR = new THREE.Mesh(upGeo, yellow);
  upL.position.y = upR.position.y = (UPRIGHT_TOP + CROSSBAR_Y) / 2;
  g.add(base, pad, arm, bar, upL, upR);
  g.traverse((o) => { o.castShadow = true; });

  // Wind flags (ribbons) on top of each upright.
  const flagGeo = new THREE.PlaneGeometry(0.9, 0.22, 10, 1);
  flagGeo.translate(0.45, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xff3b1f, side: THREE.DoubleSide, roughness: 0.8, emissive: 0x3a0800 });
  const flags = [new THREE.Mesh(flagGeo.clone(), flagMat), new THREE.Mesh(flagGeo.clone(), flagMat)];
  flags.forEach((f) => { f.position.y = UPRIGHT_TOP; g.add(f); });

  // Rail for moving posts.
  const rail = new THREE.Mesh(new THREE.BoxGeometry(26, 0.06, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x59d0ff, emissive: 0x1aa0ff, emissiveIntensity: 1.2 }));
  rail.position.set(0, 0.03, -2);
  rail.visible = false;

  // Laser ceiling.
  const laser = new THREE.Group();
  const beamCore = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8), new THREE.MeshBasicMaterial({ color: 0xffe0e0, toneMapped: false }));
  const beamGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1, 12), new THREE.MeshBasicMaterial({ color: 0xff1a1a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  beamCore.rotation.z = beamGlow.rotation.z = Math.PI / 2;
  const fieldTex = (() => {
    const [c, gg] = canvas(64, 256);
    const gr = gg.createLinearGradient(0, 256, 0, 0);
    gr.addColorStop(0, 'rgba(255,40,40,0.75)'); gr.addColorStop(0.3, 'rgba(255,40,40,0.32)'); gr.addColorStop(1, 'rgba(255,40,40,0.12)');
    gg.fillStyle = gr; gg.fillRect(0, 0, 64, 256);
    gg.fillStyle = 'rgba(255,120,120,0.35)';
    for (let y = 0; y < 256; y += 16) gg.fillRect(0, y, 64, 2);
    const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const fieldPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: fieldTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
  laser.add(beamGlow, beamCore, fieldPlane);
  laser.visible = false;
  g.add(laser);

  const api = {
    group: g, rail, laser, halfWidth: HALF_WIDTH, laserY: null, flags,
    setWidth(hw) {
      api.halfWidth = hw;
      bar.scale.y = hw * 2 + 0.12;
      upL.position.x = -hw; upR.position.x = hw;
      flags[0].position.x = -hw; flags[1].position.x = hw;
    },
    setLaser(y) {
      api.laserY = y;
      laser.visible = y != null;
      if (y == null) return;
      const w = api.halfWidth * 2;
      beamCore.scale.y = beamGlow.scale.y = w;
      beamCore.position.set(0, y, 0); beamGlow.position.set(0, y, 0);
      const h = UPRIGHT_TOP - y;
      fieldPlane.scale.set(w, h, 1);
      fieldPlane.position.set(0, y + h / 2, 0);
      fieldTex.repeat.set(1, h / 3);
    },
    update(t, wind) {
      // Flags stream with the wind (wind vector in world xz).
      const ang = Math.atan2(-wind.z, wind.x); // rotation about y so +x local points downwind
      const strength = Math.min(1, Math.hypot(wind.x, wind.z) / 10);
      for (const f of flags) {
        f.rotation.y = ang;
        const p = f.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i);
          const droop = (1 - strength) * x * 0.9;
          p.setY(i, (i < 11 ? 0.11 : -0.11) - droop + Math.sin(t * (6 + strength * 8) - x * 7) * 0.06 * x * (0.4 + strength));
          p.setZ(i, Math.sin(t * 9 - x * 5) * 0.05 * x);
        }
        p.needsUpdate = true;
      }
      if (laser.visible) {
        fieldTex.offset.y = (fieldTex.offset.y - 0.6 / 60) % 1;
        beamGlow.material.opacity = 0.35 + Math.random() * 0.2;
      }
    },
  };
  api.setWidth(HALF_WIDTH);
  return api;
}

// ---------- Drone ----------
export function createDrone() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1b1f2a, metalness: 0.5, roughness: 0.35 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xe8ecf5, metalness: 0.3, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.7), bodyMat);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), accent);
  dome.position.y = 0.08;
  const cam = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), new THREE.MeshStandardMaterial({ color: 0x050505, metalness: 0.9, roughness: 0.1 }));
  cam.position.set(0, -0.13, 0.25);
  g.add(body, dome, cam);
  const rotors = [];
  const rotorMat = new THREE.MeshBasicMaterial({ color: 0xcfd6e6, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.75), bodyMat);
    arm.position.set(x / 2, 0, z / 2);
    arm.rotation.y = Math.atan2(x, z);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 10), accent);
    motor.position.set(x, 0.04, z);
    const rotor = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), rotorMat);
    rotor.rotation.x = -Math.PI / 2; rotor.position.set(x, 0.1, z);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.01, 0.05), bodyMat);
    blade.position.set(x, 0.1, z);
    rotors.push(blade);
    g.add(arm, motor, rotor, blade);
  }
  const ledR = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false }));
  const ledG = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x20ff60, toneMapped: false }));
  ledR.position.set(-0.3, 0, 0.35); ledG.position.set(0.3, 0, 0.35);
  g.add(ledR, ledG);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: 0xff4040, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(1.6, 1.6, 1);
  halo.position.y = -0.1;
  g.add(halo);
  g.scale.setScalar(1.5);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, rotors, ledR, halo, hit: false, vel: new THREE.Vector3(), spin: 0, cfg: null };
}

// ---------- Players ----------
export function createPlayer(jersey, pants, helmet, number) {
  const g = new THREE.Group();
  const jm = new THREE.MeshStandardMaterial({ color: jersey, roughness: 0.7 });
  const pm = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.7 });
  const hm = new THREE.MeshStandardMaterial({ color: helmet, roughness: 0.25, metalness: 0.3 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.8 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.38), jm);
  torso.position.y = 1.18;
  const pads = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.18, 0.44), jm);
  pads.position.y = 1.45;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), hm);
  head.position.y = 1.7;
  const mask = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.018, 6, 12, Math.PI), new THREE.MeshStandardMaterial({ color: 0x999999 }));
  mask.position.set(0, 1.64, 0.14); mask.rotation.set(0, 0, Math.PI);
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.34), pm);
  hips.position.y = 0.82;
  const legGeo = new THREE.BoxGeometry(0.2, 0.75, 0.22);
  legGeo.translate(0, -0.37, 0);
  const legL = new THREE.Mesh(legGeo, pm), legR = new THREE.Mesh(legGeo, pm);
  legL.position.set(-0.15, 0.75, 0); legR.position.set(0.15, 0.75, 0);
  const armGeo = new THREE.BoxGeometry(0.15, 0.62, 0.16);
  armGeo.translate(0, -0.3, 0);
  const armL = new THREE.Mesh(armGeo, jm), armR = new THREE.Mesh(armGeo, jm);
  armL.position.set(-0.42, 1.42, 0); armR.position.set(0.42, 1.42, 0);
  const handGeo = new THREE.SphereGeometry(0.07, 8, 6); handGeo.translate(0, -0.64, 0);
  armL.add(new THREE.Mesh(handGeo, skin)); armR.add(new THREE.Mesh(handGeo, skin));
  // Number on the back.
  if (number != null) {
    const [c, gg] = canvas(64, 64);
    gg.font = '900 44px "Arial Black", Impact, sans-serif'; gg.textAlign = 'center'; gg.textBaseline = 'middle';
    gg.fillStyle = '#ffffff'; gg.fillText(String(number), 32, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    num.position.set(0, 1.2, -0.2); num.rotation.y = Math.PI;
    g.add(num);
  }
  const body = new THREE.Group();
  body.add(torso, pads, head, mask, hips, legL, legR, armL, armR);
  g.add(body);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, body, legL, legR, armL, armR, state: 'stance', t: Math.random() * 6 };
}

// Pose: crouched stance, running, or jumping with arms up.
export function posePlayer(p, mode, t, k = 1) {
  const b = p.body;
  if (mode === 'stance') {
    b.position.y = -0.35; b.rotation.x = 0.55;
    p.legL.rotation.x = -0.9; p.legR.rotation.x = -0.6;
    p.armL.rotation.x = -1.2; p.armR.rotation.x = -0.4;
    p.armL.rotation.z = p.armR.rotation.z = 0;
  } else if (mode === 'run') {
    const s = Math.sin(t * 14);
    b.position.y = -0.1 + Math.abs(s) * 0.06; b.rotation.x = 0.35;
    p.legL.rotation.x = s * 0.9; p.legR.rotation.x = -s * 0.9;
    p.armL.rotation.x = -s * 0.9; p.armR.rotation.x = s * 0.9;
    p.armL.rotation.z = p.armR.rotation.z = 0;
  } else if (mode === 'block') {
    b.position.y = -0.15; b.rotation.x = 0.25;
    p.legL.rotation.x = 0.3; p.legR.rotation.x = -0.5;
    p.armL.rotation.x = -1.5; p.armR.rotation.x = -1.5;
    p.armL.rotation.z = p.armR.rotation.z = 0;
  } else if (mode === 'leap') {
    b.position.y = Math.sin(Math.min(1, k) * Math.PI) * 0.7; b.rotation.x = -0.1;
    p.legL.rotation.x = 0.4; p.legR.rotation.x = -0.2;
    p.armL.rotation.x = p.armR.rotation.x = -Math.PI * 0.95;
    p.armL.rotation.z = 0.2; p.armR.rotation.z = -0.2;
  } else if (mode === 'celebrate') {
    b.position.y = Math.abs(Math.sin(t * 8)) * 0.35; b.rotation.x = 0;
    p.armL.rotation.x = p.armR.rotation.x = -Math.PI;
    p.armL.rotation.z = 0.35; p.armR.rotation.z = -0.35;
    p.legL.rotation.x = p.legR.rotation.x = 0;
  }
}

// ---------- Bonus ring ----------
export function createRing() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffc53d, emissive: 0xffa000, emissiveIntensity: 0.8, metalness: 0.8, roughness: 0.25 });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 12, 48), mat);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: 0xffc53d, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(3.6, 3.6, 1);
  g.add(torus, halo);
  return { group: g, torus, mat, halo, hit: false };
}

// ---------- Particles ----------
export class Particles {
  constructor(scene, max = 1500) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.35, vertexColors: true, map: glowMap, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.i = 0;
    for (let k = 0; k < max; k++) this.pos[k * 3 + 1] = -999;
  }
  emit(p, n, { speed = 6, up = 0, color = [1, 0.8, 0.3], colors = null, life = 1.2, grav = 6, drag = 1.5, spread = 1 } = {}) {
    for (let k = 0; k < n; k++) {
      const i = this.i; this.i = (this.i + 1) % this.max;
      const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 2 - 1);
      const s = speed * (0.4 + Math.random() * 0.6);
      this.pos.set([p.x, p.y, p.z], i * 3);
      this.vel.set([Math.sin(ph) * Math.cos(th) * s * spread, Math.cos(ph) * s + up, Math.sin(ph) * Math.sin(th) * s * spread], i * 3);
      const c = colors ? colors[Math.floor(Math.random() * colors.length)] : color;
      this.col.set(c, i * 3);
      this.life[i] = life * (0.6 + Math.random() * 0.4);
      this.grav[i] = grav; this.drag[i] = drag;
    }
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) { this.pos[j + 1] = -999; continue; }
      const d = Math.exp(-this.drag[i] * dt);
      this.vel[j] *= d; this.vel[j + 1] = this.vel[j + 1] * d - this.grav[i] * dt; this.vel[j + 2] *= d;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const f = Math.min(1, this.life[i] * 2);
      this.col[j] *= 0.995 + 0.005 * f; this.col[j + 1] *= 0.995 + 0.005 * f; this.col[j + 2] *= 0.995 + 0.005 * f;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

// ---------- Ball trail (camera-facing ribbon) ----------
export class Trail {
  constructor(scene, n = 60) {
    this.n = n;
    this.pts = [];
    this.pos = new Float32Array(n * 2 * 3);
    this.alpha = new Float32Array(n * 2);
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { color: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 color; varying float vA; void main(){ gl_FragColor = vec4(color * vA, vA); }',
    });
    this.color = this.mat.uniforms.color.value;
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.cam = new THREE.Vector3();
  }
  reset() { this.pts.length = 0; this.mesh.geometry.setDrawRange(0, 0); }
  push(p) { this.pts.push(p.clone()); if (this.pts.length > this.n) this.pts.shift(); }
  update(camPos) {
    const m = this.pts.length;
    if (m < 2) { this.mesh.geometry.setDrawRange(0, 0); return; }
    const dir = new THREE.Vector3(), toCam = new THREE.Vector3(), side = new THREE.Vector3();
    for (let i = 0; i < m; i++) {
      const p = this.pts[i];
      const q = this.pts[Math.min(m - 1, i + 1)], o = this.pts[Math.max(0, i - 1)];
      dir.subVectors(q, o).normalize();
      toCam.subVectors(camPos, p).normalize();
      side.crossVectors(dir, toCam).normalize();
      const f = i / (m - 1);
      const w = 0.09 * f + 0.01;
      this.pos.set([p.x + side.x * w, p.y + side.y * w, p.z + side.z * w, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w], i * 6);
      this.alpha[i * 2] = this.alpha[i * 2 + 1] = f * f * 0.9;
    }
    this.mesh.geometry.setDrawRange(0, (m - 1) * 6);
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.alpha.needsUpdate = true;
  }
}
