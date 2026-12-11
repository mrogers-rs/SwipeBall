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
// Regulation proportions: 11 in long, about 7 in across (length / width ~ 1.6),
// built as a lathe of an ogive profile with four leather panels and raised laces.
const BALL_A = 0.19;   // half-length (yd), slightly oversized for visibility
const BALL_RM = 0.118; // max radius (yd)

function ballProfile(y) {
  const a = BALL_A, R = BALL_RM;
  const rho = (a * a + R * R) / (2 * R);
  return Math.max(0, Math.sqrt(Math.max(0, rho * rho - y * y)) - (rho - R));
}

function ballMaps() {
  const W = 1024, H = 512;
  const [c, g] = canvas(W, H);
  const [bc, bg] = canvas(W, H);
  // Leather base, darker and more worn toward the tips.
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#3e1c0b'); gr.addColorStop(0.18, '#6a3115'); gr.addColorStop(0.5, '#7d3b19');
  gr.addColorStop(0.82, '#6a3115'); gr.addColorStop(1, '#3e1c0b');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  bg.fillStyle = '#808080'; bg.fillRect(0, 0, W, H);
  // Panels bulge slightly toward their centers.
  for (let p = 0; p < 4; p++) {
    const x0 = (p * W) / 4;
    const pg = bg.createLinearGradient(x0, 0, x0 + W / 4, 0);
    pg.addColorStop(0, 'rgba(0,0,0,0.25)'); pg.addColorStop(0.5, 'rgba(255,255,255,0.12)'); pg.addColorStop(1, 'rgba(0,0,0,0.25)');
    bg.fillStyle = pg; bg.fillRect(x0, 0, W / 4, H);
  }
  // Pebble grain: thousands of small raised bumps.
  for (let i = 0; i < 60000; i++) {
    const x = Math.random() * W, y = Math.random() * H, r = 0.8 + Math.random() * 1.4;
    bg.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.3})`;
    bg.beginPath(); bg.arc(x, y, r, 0, Math.PI * 2); bg.fill();
    if (i % 3 === 0) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,190,140,0.06)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  }
  // Scuffs.
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = `rgba(255,220,180,${0.04 + Math.random() * 0.05})`; g.lineWidth = 1 + Math.random() * 2;
    const x = Math.random() * W, y = Math.random() * H;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 20); g.stroke();
  }
  // Seams: grooves between panels, with stitch rows on either side.
  for (let p = 0; p <= 4; p++) {
    const x = (p * W) / 4;
    g.fillStyle = '#1e0c03'; g.fillRect(x - 3, 0, 6, H);
    bg.fillStyle = '#101010'; bg.fillRect(x - 4, 0, 8, H);
    for (const off of [-9, 9]) {
      for (let y = 0; y < H; y += 9) {
        g.fillStyle = 'rgba(25,10,2,0.75)'; g.fillRect(x + off - 1, y, 2, 5);
        bg.fillStyle = '#3a3a3a'; bg.fillRect(x + off - 1, y, 2, 5);
      }
    }
  }
  // Lace holes along the lace seam (u = 0.5).
  for (let i = 0; i < 8; i++) {
    const y = H * (0.31 + i * 0.054);
    for (const off of [-22, 22]) {
      g.fillStyle = '#140802'; g.beginPath(); g.arc(W / 2 + off, y, 4, 0, Math.PI * 2); g.fill();
      bg.fillStyle = '#000'; bg.beginPath(); bg.arc(W / 2 + off, y, 4, 0, Math.PI * 2); bg.fill();
    }
  }
  // Stamped logo on the panel opposite the laces.
  g.save(); g.translate(W * 0.125, H / 2); g.rotate(-Math.PI / 2);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 900 46px "Arial Black", Impact, sans-serif';
  g.fillStyle = 'rgba(212,170,90,0.78)'; g.fillText('SWIPEBALL', 0, -6);
  g.font = '700 17px "Arial Black", Impact, sans-serif';
  g.fillStyle = 'rgba(212,170,90,0.6)'; g.fillText('OFFICIAL GAME BALL', 0, 30);
  g.restore();
  bg.save(); bg.translate(W * 0.125, H / 2); bg.rotate(-Math.PI / 2);
  bg.textAlign = 'center'; bg.textBaseline = 'middle'; bg.font = 'italic 900 46px "Arial Black", Impact, sans-serif';
  bg.fillStyle = 'rgba(0,0,0,0.5)'; bg.fillText('SWIPEBALL', 0, -6);
  bg.restore();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const bump = new THREE.CanvasTexture(bc); bump.anisotropy = 8;
  return { map, bump };
}

export function createBall() {
  // Lathe profile from tip to tip, slightly blunted at the ends.
  const pts = [];
  const N = 72;
  pts.push(new THREE.Vector2(0, -BALL_A * 0.995));
  for (let i = 1; i < N; i++) {
    const y = -BALL_A + (2 * BALL_A * i) / N;
    const r = Math.max(0.006, ballProfile(y * 0.975));
    pts.push(new THREE.Vector2(r, y));
  }
  pts.push(new THREE.Vector2(0, BALL_A * 0.995));
  const geo = new THREE.LatheGeometry(pts, 96);
  geo.computeVertexNormals();
  const { map, bump } = ballMaps();
  const mat = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.4, roughness: 0.68, metalness: 0.0 });
  const body = new THREE.Mesh(geo, mat);
  body.castShadow = true;

  const ballGroup = new THREE.Group();
  ballGroup.add(body);

  // Laces on the -z seam (lathe u = 0.5).
  const laceMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, emissive: 0x2a2a2a });
  const surf = (y, lift) => new THREE.Vector3(0, y, -(ballProfile(y * 0.975) + lift));
  const normalAt = (y) => {
    const d = (ballProfile((y + 0.001) * 0.975) - ballProfile((y - 0.001) * 0.975)) / 0.002;
    return new THREE.Vector3(0, -d, -1).normalize();
  };
  const y0 = -0.068, y1 = 0.088;
  // Seam lace running under the cross laces.
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => surf(y0 - 0.012 + ((y1 - y0 + 0.024) * i) / 8, 0.002)));
  const seamLace = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.0042, 6, false), laceMat);
  ballGroup.add(seamLace);
  const crossGeo = new THREE.CapsuleGeometry(0.0055, 0.034, 3, 8);
  crossGeo.rotateZ(Math.PI / 2);
  // Bend each cross lace to follow the ball's curvature.
  const cp = crossGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) { const x = cp.getX(i); cp.setZ(i, cp.getZ(i) - (x * x) * 3.2); }
  crossGeo.computeVertexNormals();
  for (let i = 0; i < 8; i++) {
    const y = y0 + ((y1 - y0) * i) / 7;
    const lace = new THREE.Mesh(crossGeo, laceMat);
    const p = surf(y, 0.0045);
    lace.position.copy(p);
    lace.lookAt(p.clone().add(normalAt(y)));
    lace.castShadow = true;
    ballGroup.add(lace);
  }
  // Turn the laces toward the kicker's camera.
  ballGroup.rotation.y = Math.PI;
  const holder = new THREE.Group();
  holder.add(ballGroup);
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
