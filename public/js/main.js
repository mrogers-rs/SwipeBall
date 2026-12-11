import * as THREE from 'three';
import { createWorld } from './world.js';
import {
  createBall, createTee, createPosts, createDrone, createRing, Particles, Trail,
  CROSSBAR_Y, UPRIGHT_TOP, HALF_WIDTH, BALL_R,
} from './entities.js';
import { buildLevel, groupInfo, challengeMult, KICKS_PER_GROUP, GROUPS, ZONE_H, ZONE_V } from './levels.js';
import * as SFX from './audio.js';
import { createReferee, poseRef } from './referee.js';
import { createPlayer, posePlayer } from './players.js';

// ---------------------------------------------------------------- constants
const G = 10.7;            // gravity, yd/s^2
const DRAG = 0.0035;       // quadratic drag, 1/yd
const MPH = 0.489;         // mph -> yd/s
const ELEV = 37 * Math.PI / 180;
const V_MIN = 8, V_MAX = 43;
const SPIN_K = 16;         // lateral yd/s^2 per unit of swipe bow
const BALL_Y = 0.31;
const START_LIVES = 3, MAX_LIVES = 5;

// ---------------------------------------------------------------- DOM
const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const swipeCanvas = $('swipe');
const sctx = swipeCanvas.getContext('2d');

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1500);
const W = createWorld();
const scene = W.scene;

const posts = createPosts();
scene.add(posts.group, posts.rail);
const ball = createBall();
scene.add(ball);
const tee = createTee();
scene.add(tee);
const fx = new Particles(scene, 1800);
const trail = new Trail(scene, 70);
const ring = createRing();
scene.add(ring.group);
ring.group.visible = false;

const drones = [];
for (let i = 0; i < 4; i++) { const d = createDrone(); d.group.visible = false; scene.add(d.group); drones.push(d); }
// Hunter drones for Drone Attack: red, glowing, they chase the ball.
const hunters = [];
for (let i = 0; i < 3; i++) {
  const d = createDrone();
  d.halo.material.color.setHex(0xff2020); d.halo.material.opacity = 0.9; d.halo.scale.set(2.6, 2.6, 1);
  d.group.traverse((o) => { if (o.isMesh && o.material.color && o.material.color.getHex() === 0x1b1f2a) { o.material = o.material.clone(); o.material.color.setHex(0x5a0a0a); o.material.emissive = new THREE.Color(0x400000); } });
  d.group.visible = false; scene.add(d.group);
  d.rel = new THREE.Vector3(); d.alive = false; d.spawnAt = 0; d.state = 'idle';
  hunters.push(d);
}

const offense = [], defense = [];
for (let i = 0; i < 7; i++) { const p = createPlayer(0xf2f2f2, 0xd8b24a, 0x13245e, [62, 75, 64, 55, 66, 71, 88][i]); scene.add(p.group); offense.push(p); }
for (let i = 0; i < 9; i++) { const p = createPlayer(0xb3141f, 0xf2f2f2, 0xb3141f, [91, 97, 52, 99, 94, 55, 58, 90, 24][i]); scene.add(p.group); defense.push(p); }
const refs = [createReferee({ skin: 0xc68d63, cap: 0xffffff, number: 51 }), createReferee({ skin: 0x8a5a3c, cap: 0x111111, number: 23 })];
refs.forEach((r, i) => {
  r.group.position.set(i ? 6 : -6, 0, -1.5);
  r.group.rotation.y = i ? -0.25 : 0.25;
  scene.add(r.group);
  poseRef(r, 'idle', 0);
});

// ---------------------------------------------------------------- state
const S = {
  mode: 'menu',          // menu | intro | aim | flight | result | over | paused
  // Per-level physics (ball size, gravity, drag, wind sensitivity).
  br: BALL_R, by: BALL_Y, g: G, drag: DRAG, wm: 1, bs: 1,
  gi: 0, li: 0, lives: START_LIVES, score: 0, streak: 0, bestStreak: 0, made: 0, attempts: 0, longest: 0,
  L: null, t: 0, ot: 0,
  // kick
  kicked: false, kickT: 0, v0: 0, spinAcc: 0, resolved: null, crossed: false, doink: false, ringHit: false, resolveT: 0,
  ballPos: new THREE.Vector3(), ballVel: new THREE.Vector3(), prevPos: new THREE.Vector3(),
  // rush
  rush: null,            // { phase: 'set'|'snap'|'live'|'blocked', snapAt, snapT, window }
  falseStarts: 0,
  windNow: new THREE.Vector3(),
  camShake: 0,
  paused: false,
  lastResultGood: false,
  pendingBonus: false,
};
let best = Number(localStorage.getItem('sb_best') || 0);

// ---------------------------------------------------------------- helpers
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const fmt = (n) => Math.round(n).toLocaleString('en-US');

function postsX(t = S.t) {
  const P = S.L && S.L.posts;
  return P ? Math.sin(t * P.speed + P.phase) * P.amp : 0;
}

function windAt(t) {
  const L = S.L;
  if (!L) return S.windNow.set(0, 0, 0);
  let mph = L.wind.mph, dir = L.wind.dir;
  if (L.gust) {
    mph *= 1 + L.gust * (0.6 * Math.sin(t * 1.3) + 0.4 * Math.sin(t * 3.1 + 1));
    dir += L.gust * 0.9 * Math.sin(t * 0.55);
  }
  mph = Math.max(0, mph);
  S.windMph = mph; S.windDir = dir;
  return S.windNow.set(Math.sin(dir) * mph * MPH, 0, -Math.cos(dir) * mph * MPH);
}

// Height of the ball when it reaches the goal plane, for a straight kick (no wind/spin).
function heightAtPosts(v0, dist) {
  let vy = v0 * Math.sin(ELEV), vz = v0 * Math.cos(ELEV), y = S.by, z = 0;
  const dt = 1 / 240;
  for (let t = 0; t < 8; t += dt) {
    const s = Math.hypot(vy, vz);
    vy -= (S.g + S.drag * s * vy) * dt; vz -= S.drag * s * vz * dt;
    y += vy * dt; z += vz * dt;
    if (z >= dist) return y;
    if (y < 0) return -1;
  }
  return -1;
}

// ---------------------------------------------------------------- HUD
function renderLives(gain = false) {
  const el = $('hudLives');
  el.innerHTML = '';
  const n = Math.max(S.lives, START_LIVES);
  for (let i = 0; i < n; i++) {
    const d = document.createElement('div');
    d.className = 'fb' + (i >= S.lives ? ' lost' : '') + (gain && i === S.lives - 1 ? ' gain' : '');
    el.appendChild(d);
  }
}
function renderScore(bump = false) {
  const el = $('hudScore');
  el.textContent = fmt(S.score);
  if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  const st = $('hudStreak');
  st.classList.toggle('hidden', S.streak < 2);
  st.textContent = `🔥 STREAK ${S.streak} · x${streakMult().toFixed(1)}`;
}
function streakMult() { return 1 + 0.1 * Math.min(10, Math.max(0, S.streak - 1)); }

function renderLevelHud() {
  const L = S.L, info = groupInfo(S.gi);
  $('hudGroup').textContent = S.gi < GROUPS.length ? `G${S.gi + 1} · ${info.name}` : `OVERTIME`;
  $('hudKick').textContent = `KICK ${S.li + 1} / ${KICKS_PER_GROUP}`;
  $('hudDist').innerHTML = `${L.dist} <span>YD</span>`;
  const tags = [];
  const hx = Math.abs(L.hashX);
  if (hx > 1) tags.push([`${L.hashX < 0 ? 'LEFT' : 'RIGHT'} ${Math.round(hx)} YD`, '']);
  if (L.rush) tags.push(['RUSH', 'hot']);
  if (L.drones.length) tags.push([`${L.drones.length} DRONE${L.drones.length > 1 ? 'S' : ''}`, 'hot']);
  if (L.posts) tags.push(['MOVING POSTS', 'hot']);
  if (L.laser) tags.push(['LASER', 'hot']);
  if (L.narrow < 0.99) tags.push([`NARROW ${Math.round(L.narrow * 100)}%`, 'hot']);
  if (L.gust) tags.push(['GUSTS', 'cool']);
  if (L.weather.rain) tags.push(['RAIN', 'cool']);
  if (L.weather.snow) tags.push(['SNOW', 'cool']);
  if (L.ring) tags.push(['BONUS RING', 'gold']);
  if (L.zoneH || L.zoneV) tags.push([`TARGET: ${[L.zoneV && ZONE_V[L.zoneV], L.zoneH && ZONE_H[L.zoneH]].filter(Boolean).join('-')}`, 'gold']);
  if (L.ballSize) tags.push([L.ballSize === 'tiny' ? 'TINY BALL' : 'GIANT BALL', 'cool']);
  if (L.attack) tags.push([`${L.attack.count} HUNTER${L.attack.count > 1 ? 'S' : ''}`, 'hot']);
  if (L.gravity < 1) tags.push(['LOW GRAVITY', 'cool']);
  if (L.blackout) tags.push(['BLACKOUT', 'hot']);
  $('hudTags').innerHTML = tags.map(([t, c]) => `<span class="tag ${c}">${t}</span>`).join('');
  $('windGust').classList.toggle('hidden', !L.gust);
}

function renderWindHud() {
  $('windMph').textContent = Math.round(S.windMph || 0);
  // Arrow: 0deg = blowing straight away from the camera.
  const camFwd = new THREE.Vector3(); camera.getWorldDirection(camFwd);
  const camHead = Math.atan2(camFwd.x, -camFwd.z);
  const deg = ((S.windDir || 0) - camHead) * 180 / Math.PI;
  $('windArrow').style.transform = `rotate(${deg}deg)`;
  $('windArrow').style.opacity = S.windMph < 0.5 ? 0.25 : 1;
}

let calloutTimer = 0;
function callout(text, cls = 'good', sub = '') {
  const el = $('callout'), se = $('subcallout');
  el.className = 'callout'; se.className = 'subcallout';
  void el.offsetWidth;
  el.textContent = text; el.className = `callout ${cls} show`;
  se.textContent = sub; if (sub) se.className = 'subcallout show';
  clearTimeout(calloutTimer);
}
function flash(color) {
  const f = $('flash');
  f.style.background = color;
  f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
}
function popupAt(world, text, color) {
  const v = world.clone().project(camera);
  const el = document.createElement('div');
  el.className = 'pop';
  el.textContent = text;
  if (color) el.style.color = color;
  el.style.left = `${clamp((v.x * 0.5 + 0.5) * 100, 10, 90)}%`;
  el.style.top = `${clamp((-v.y * 0.5 + 0.5) * 100, 15, 80)}%`;
  $('popups').appendChild(el);
  setTimeout(() => el.remove(), 1500);
}
function popupScreen(xPct, yPct, text, color) {
  const el = document.createElement('div');
  el.className = 'pop'; el.textContent = text;
  if (color) el.style.color = color;
  el.style.left = `${xPct}%`; el.style.top = `${yPct}%`;
  $('popups').appendChild(el);
  setTimeout(() => el.remove(), 1500);
}

function show(id) { $(id).classList.remove('hidden'); }
function hide(id) { $(id).classList.add('hidden'); }

// ---------------------------------------------------------------- level setup
function setupLevel(rebuild = true) {
  if (rebuild) S.L = buildLevel(S.gi, S.li, S.made);
  const L = S.L;
  S.t = 0; S.kicked = false; S.blockedBall = false; S.resolved = null; S.crossed = false; S.doink = false; S.ringHit = false;
  S.mode = 'aim';
  W.setWeather(L.weather);
  posts.setWidth(HALF_WIDTH * L.narrow);
  posts.rail.visible = !!L.posts;
  posts.setZone(L.zoneH, L.zoneV);
  // Ball size and gravity.
  S.bs = L.ballSize === 'tiny' ? 0.55 : L.ballSize === 'giant' ? 2.1 : 1;
  S.br = BALL_R * S.bs;
  S.by = 0.12 + 0.19 * S.bs;
  S.drag = DRAG * (L.ballSize === 'giant' ? 1.45 : L.ballSize === 'tiny' ? 0.85 : 1);
  S.wm = L.ballSize === 'tiny' ? 1.9 : L.ballSize === 'giant' ? 1.3 : 1;
  S.g = G * (L.gravity || 1);
  ball.scale.setScalar(S.bs);
  hunters.forEach((h) => { h.group.visible = false; h.alive = false; h.state = 'idle'; });
  S.slowmo = false; S.kills = 0;
  S.lightsOn = 1;
  // Laser height from the power window.
  if (L.laser) {
    // The gap between crossbar and laser shrinks from about 7 to 4 yards.
    posts.setLaser(clamp(CROSSBAR_Y + L.laser.window * 1.1, CROSSBAR_Y + 3.5, UPRIGHT_TOP - 1.5));
  } else posts.setLaser(null);

  S.ballPos.set(L.hashX, S.by, L.dist);
  S.ballVel.set(0, 0, 0);
  ball.position.copy(S.ballPos);
  ball.quaternion.setFromEuler(new THREE.Euler(-0.22, 0, 0));
  ball.visible = true;
  tee.position.set(L.hashX, 0, L.dist);
  tee.visible = true;
  trail.reset();

  // Drones.
  drones.forEach((d, i) => {
    const cfg = L.drones[i];
    d.cfg = cfg || null; d.hit = false; d.group.visible = !!cfg; d.spin = 0;
    d.group.rotation.set(0, 0, 0);
  });
  // Ring.
  ring.group.visible = !!L.ring; ring.hit = false;
  if (L.ring) { ring.group.scale.setScalar(L.ring.r); ring.mat.emissive.setHex(0xffa000); }

  // Players (rush).
  const showPlayers = !!L.rush;
  const los = L.dist - 7;
  offense.forEach((p, i) => {
    p.group.visible = showPlayers;
    p.home = new THREE.Vector3(L.hashX + (i - 3) * 1.25, 0, los + 0.6);
    p.group.position.copy(p.home);
    p.group.rotation.y = Math.PI;
    posePlayer(p, 'stance', 0);
  });
  defense.forEach((p, i) => {
    p.group.visible = showPlayers;
    const x = L.hashX + (i - 4) * 1.4 + (i === 0 ? -2.5 : i === 8 ? 2.5 : 0);
    p.home = new THREE.Vector3(x, 0, los - 0.9);
    p.group.position.copy(p.home);
    p.group.rotation.y = 0;
    posePlayer(p, 'stance', 0);
  });
  if (L.rush) {
    const snapDelay = 0.9 + Math.random() * 1.6;
    S.rush = { phase: 'set', snapAt: snapDelay, snapT: 0, window: L.rush.window, blockedT: 0 };
    ball.position.set(L.hashX, S.by, los + 0.3);
    show('rushBox');
    $('rushLabel').textContent = 'SET…'; $('rushLabel').className = 'rush-label';
    $('rushFill').style.transform = 'scaleX(1)';
  } else {
    S.rush = null;
    hide('rushBox');
  }

  renderLevelHud();
  $('hint').classList.remove('hidden');
  $('hint').textContent = L.rush ? 'Wait for the snap… then swipe!'
    : (L.zoneH || L.zoneV) ? `Hit the ${[L.zoneV && ZONE_V[L.zoneV], L.zoneH && ZONE_H[L.zoneH]].filter(Boolean).join('-')} zone`
    : L.attack ? 'Kick, then TAP the hunter drones!'
    : L.blackout ? 'Memorize the uprights before the lights go out'
    : 'Swipe up through the ball';
  const info = groupInfo(S.gi);
  W.drawJumbo([`${L.dist} YARDS`, S.gi < GROUPS.length ? `GROUP ${S.gi + 1} · KICK ${S.li + 1}` : 'OVERTIME', info.name]);
  SFX.setCrowd(0.2);
  snapCamera();
}

// ---------------------------------------------------------------- camera
const camTarget = new THREE.Vector3();
const camLook = new THREE.Vector3();
const lookNow = new THREE.Vector3();
function aimDir() {
  const L = S.L;
  const toPosts = new THREE.Vector2(-L.hashX, -L.dist).normalize();
  const fwd = new THREE.Vector2(0, -1);
  return fwd.lerp(toPosts, 0.65).normalize();
}
function aimCamera(out, look) {
  const L = S.L;
  const a = aimDir();
  const back = (window.innerWidth > window.innerHeight ? 5.8 : 5.0) + (L.rush ? 0.8 : 0);
  const h = L.rush ? 2.9 : 2.2;
  out.set(L.hashX - a.x * back, h, L.dist - a.y * back);
  look.set(L.hashX + a.x * 34, (L.rush ? 2.5 : 3.4) - (window.innerWidth > window.innerHeight ? 0.6 : 0), L.dist + a.y * 34);
}
function snapCamera() {
  aimCamera(camTarget, camLook);
  camera.position.copy(camTarget);
  lookNow.copy(camLook);
  camera.lookAt(lookNow);
}

function updateCamera(dt) {
  if (S.mode === 'menu' || S.mode === 'over') {
    const t = performance.now() / 1000;
    camTarget.set(Math.sin(t * 0.12) * 14, 7 + Math.sin(t * 0.2) * 1.5, 46 + Math.cos(t * 0.12) * 4);
    camLook.set(0, 6, 0);
    camera.position.lerp(camTarget, 1 - Math.exp(-dt * 1.5));
    lookNow.lerp(camLook, 1 - Math.exp(-dt * 2));
  } else if (S.kicked && S.mode !== 'aim') {
    const p = S.ballPos;
    const hv = new THREE.Vector3(S.ballVel.x, 0, S.ballVel.z);
    if (hv.lengthSq() < 1) hv.set(0, 0, -1);
    hv.normalize();
    const since = S.t - S.kickT;
    const back = 7;
    camTarget.set(p.x - hv.x * back, Math.max(1.6, p.y * 0.75 + 1.5), p.z - hv.z * back);
    camTarget.z = Math.max(camTarget.z, 15);
    camTarget.y = Math.max(camTarget.y, 2.6);
    camLook.set(lerp(p.x, postsX(), 0.35), lerp(p.y, 6, 0.35), lerp(p.z, 0, 0.35));
    const k = since < 0.15 ? 0.6 : 2.4;
    camera.position.lerp(camTarget, 1 - Math.exp(-dt * k));
    lookNow.lerp(camLook, 1 - Math.exp(-dt * 5));
  } else {
    aimCamera(camTarget, camLook);
    camera.position.lerp(camTarget, 1 - Math.exp(-dt * 4));
    lookNow.lerp(camLook, 1 - Math.exp(-dt * 4));
  }
  camera.lookAt(lookNow);
  if (S.camShake > 0) {
    S.camShake = Math.max(0, S.camShake - dt * 2.5);
    camera.position.x += (Math.random() - 0.5) * S.camShake * 0.15;
    camera.position.y += (Math.random() - 0.5) * S.camShake * 0.15;
  }
}

// ---------------------------------------------------------------- input
const swipe = { active: false, pts: [], trailPts: [] };
canvas.addEventListener('pointerdown', (e) => {
  SFX.unlock();
  if (S.mode === 'result' && S.resolveT > 0.8) { advance(); return; }
  if ((S.mode === 'flight' || S.mode === 'result') && tapHunter(e.clientX, e.clientY)) return;
  if (S.mode !== 'aim' || S.kicked) return;
  swipe.active = true;
  swipe.pts = [{ x: e.clientX, y: e.clientY, t: e.timeStamp || performance.now() }];
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!swipe.active) return;
  let ev = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
  if (!ev || !ev.length) ev = [e];
  for (const c of ev) {
    const p = { x: c.clientX, y: c.clientY, t: c.timeStamp || e.timeStamp || performance.now() };
    swipe.pts.push(p); swipe.trailPts.push({ x: p.x, y: p.y, t: performance.now() });
  }
});
const endSwipe = (e) => {
  if (!swipe.active) return;
  swipe.active = false;
  swipe.pts.push({ x: e.clientX, y: e.clientY, t: e.timeStamp || performance.now() });
  tryKick(swipe.pts);
};
canvas.addEventListener('pointerup', endSwipe);
canvas.addEventListener('pointercancel', () => { swipe.active = false; });

function analyzeSwipe(pts) {
  const H = window.innerHeight;
  const p0 = pts[0], p1 = pts[pts.length - 1];
  const dx = p1.x - p0.x, dy = p1.y - p0.y;
  const chord = Math.hypot(dx, dy);
  if (chord < H * 0.07 || dy > -H * 0.04) return null; // must be an upward swipe
  // Speed over the final 110 ms.
  const tEnd = p1.t;
  let i = pts.length - 1;
  while (i > 0 && tEnd - pts[i - 1].t < 110) i--;
  if (i > 0) i--;
  let len = 0;
  for (let k = i + 1; k < pts.length; k++) len += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
  const dur = Math.max(16, tEnd - pts[i].t);
  const avgDur = Math.max(30, p1.t - p0.t);
  const speed = Math.max(len / dur, chord / avgDur * 0.9) * 1000 / H; // screen heights per second
  // Bow of the path: signed max perpendicular deviation from the chord (positive = bows right).
  const ux = dx / chord, uy = dy / chord;
  let dev = 0;
  for (const p of pts) {
    const d = ux * (p.y - p0.y) - uy * (p.x - p0.x);
    if (Math.abs(d) > Math.abs(dev)) dev = d;
  }
  // For an upward chord in screen coords (y down), d is positive where the path bows to the right.
  let bow = clamp(dev / chord, -0.45, 0.45);
  if (Math.abs(bow) < 0.035) bow = 0;
  return { dirX: ux, dirY: uy, speed, bow };
}

const ray = new THREE.Raycaster();
function tryKick(pts) {
  if (S.mode !== 'aim' || S.kicked) return;
  const sw = analyzeSwipe(pts);
  if (!sw) return;
  const L = S.L;
  if (S.rush) {
    if (S.rush.phase === 'set') { falseStart(); return; }
    if (S.rush.phase === 'snap') return; // ball still in the air from the snapper
    if (S.rush.phase === 'blocked') return;
  }
  // Aim: project the swipe direction from the ball's screen position onto the ground plane.
  const bp = S.ballPos.clone().project(camera);
  const stepPx = window.innerHeight * 0.18;
  const sx = bp.x + (sw.dirX * stepPx * 2) / window.innerWidth, sy = bp.y - (sw.dirY * stepPx * 2) / window.innerHeight;
  ray.setFromCamera(new THREE.Vector2(sx, sy), camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -S.by);
  const hit = new THREE.Vector3();
  let yaw;
  if (ray.ray.intersectPlane(plane, hit) && hit.z < S.ballPos.z - 0.5) {
    yaw = Math.atan2(hit.x - S.ballPos.x, S.ballPos.z - hit.z);
  } else {
    const f = new THREE.Vector3(); camera.getWorldDirection(f);
    yaw = Math.atan2(f.x, -f.z) + Math.atan2(sw.dirX, -sw.dirY);
  }
  yaw = clamp(yaw, -1.0, 1.0);
  yaw += sw.bow * 0.1;
  let v0 = clamp(V_MIN + (sw.speed - 0.5) * 7.2, V_MIN, V_MAX);
  // Power assist for height-precision levels: power is compressed around the
  // speed that crosses mid-height, so slow / medium / fast swipes map to
  // bottom / middle / top instead of needing pinpoint swipe speed.
  if (L.zoneV || L.laser) {
    const d = Math.hypot(L.dist, L.hashX);
    const yRef = L.laser ? (CROSSBAR_Y + posts.laserY) / 2 : (CROSSBAR_Y + UPRIGHT_TOP) / 2;
    let vRef = V_MIN;
    while (vRef < V_MAX && heightAtPosts(vRef, d) < yRef) vRef += 0.25;
    v0 = clamp(vRef + (v0 - 26) * 0.33, V_MIN, V_MAX); // a medium (~3 screen-heights/s) swipe hits mid-height
  }
  const power = (v0 - V_MIN) / (V_MAX - V_MIN);
  const elev = ELEV + (power - 0.5) * 0.06;
  S.v0 = v0;
  S.spinAcc = -sw.bow * SPIN_K;
  S.ballVel.set(Math.sin(yaw) * Math.cos(elev) * v0, Math.sin(elev) * v0, -Math.cos(yaw) * Math.cos(elev) * v0);
  S.kicked = true; S.kickT = S.t; S.mode = 'flight';
  S.attempts++;
  S.camShake = 0.5 + power * 0.6;
  S.spinVisual = 9 + v0 * 0.35;
  S.sideSpin = sw.bow * 10;
  S.reaction = S.rush ? S.t - S.rush.snapT - 0.3 : null;
  trail.color.setHSL(sw.bow ? 0.08 : 0.58, 1, 0.65);
  SFX.kick(power);
  navigator.vibrate?.(18);
  $('hint').classList.add('hidden');
  $('powerFill').style.width = `${Math.round(power * 100)}%`;
  $('powerVal').textContent = `${Math.round(power * 100)}%`;
  tee.visible = true;
  fx.emit(S.ballPos, 14, { speed: 3, up: 1, color: [0.5, 0.8, 0.4], life: 0.6, grav: 8 });
  if (S.rush) { S.rush.phase = 'kicked'; hide('rushBox'); }
  if (L.attack) {
    for (let i = 0; i < L.attack.count; i++) {
      const h = hunters[i];
      h.spawnAt = S.t + 0.25 + i * 0.5; h.state = 'pending'; h.alive = false;
    }
    S.slowmo = true;
    $('hint').textContent = 'TAP THE DRONES!';
    $('hint').classList.remove('hidden');
  }
}

function falseStart() {
  S.falseStarts++;
  SFX.whistle();
  callout('FALSE START', 'info', '5 YARD PENALTY · RE-KICK');
  flash('rgba(255,210,0,.4)');
  S.L.dist = Math.min(70, S.L.dist + 5);
  S.mode = 'result';
  S.resolved = { good: false, penalty: true };
  S.resolveT = 0;
  hide('rushBox');
}

// ---------------------------------------------------------------- simulation
const tmp = new THREE.Vector3();
function stepBall(dt) {
  const p = S.ballPos, v = S.ballVel;
  S.prevPos.copy(p);
  const w = windAt(S.t);
  const rx = v.x - w.x * S.wm, ry = v.y, rz = v.z - w.z * S.wm;
  const s = Math.hypot(rx, ry, rz);
  let ax = -S.drag * s * rx, ay = -S.g - S.drag * s * ry, az = -S.drag * s * rz;
  const hs = Math.hypot(v.x, v.z);
  if (hs > 1 && S.spinAcc && p.y > S.br + 0.05) {
    const k = S.spinAcc * (Math.hypot(v.x, v.y, v.z) / S.v0);
    ax += (-v.z / hs) * k; az += (v.x / hs) * k;
  }
  v.x += ax * dt; v.y += ay * dt; v.z += az * dt;
  p.addScaledVector(v, dt);

  const px = postsX(), hw = posts.halfWidth;
  // Uprights.
  if (p.y > CROSSBAR_Y && p.y < UPRIGHT_TOP + 0.3) {
    for (const side of [-1, 1]) {
      const ux = px + side * hw;
      const dx = p.x - ux, dz = p.z;
      const d = Math.hypot(dx, dz), R = 0.06 + S.br;
      if (d < R && d > 1e-5) {
        const nx = dx / d, nz = dz / d, vn = v.x * nx + v.z * nz;
        if (vn < 0) {
          v.x -= 1.65 * vn * nx; v.z -= 1.65 * vn * nz; v.x *= 0.75; v.z *= 0.75;
          p.x = ux + nx * R; p.z = nz * R;
          onDoink(p);
        }
      }
    }
  }
  // Crossbar.
  if (Math.abs(p.x - px) < hw) {
    const dy = p.y - CROSSBAR_Y, dz = p.z, d = Math.hypot(dy, dz), R = 0.085 + S.br;
    if (d < R && d > 1e-5) {
      const ny = dy / d, nz = dz / d, vn = v.y * ny + v.z * nz;
      if (vn < 0) {
        v.y -= 1.6 * vn * ny; v.z -= 1.6 * vn * nz; v.y *= 0.8; v.z *= 0.8;
        p.y = CROSSBAR_Y + ny * R; p.z = nz * R;
        onDoink(p);
      }
    }
  }
  // Goal plane crossing.
  if (!S.crossed && S.prevPos.z > 0 && p.z <= 0) {
    S.crossed = true;
    const f = S.prevPos.z / (S.prevPos.z - p.z);
    const cx = lerp(S.prevPos.x, p.x, f), cy = lerp(S.prevPos.y, p.y, f);
    const rel = cx - px;
    if (!S.resolved) {
      if (cy > CROSSBAR_Y && Math.abs(rel) < hw) {
        if (posts.laserY != null && cy > posts.laserY - S.br) {
          zap(new THREE.Vector3(cx, cy, 0));
        } else {
          const zh = rel < -hw / 3 ? 'L' : rel > hw / 3 ? 'R' : 'C';
          const band = (UPRIGHT_TOP - CROSSBAR_Y) / 3;
          const zv = cy < CROSSBAR_Y + band ? 'B' : cy < CROSSBAR_Y + 2 * band ? 'M' : 'T';
          const L = S.L;
          if ((L.zoneH && zh !== L.zoneH) || (L.zoneV && zv !== L.zoneV)) {
            const want = [L.zoneV && ZONE_V[L.zoneV], L.zoneH && ZONE_H[L.zoneH]].filter(Boolean).join('-');
            const got = [L.zoneV && ZONE_V[zv], L.zoneH && ZONE_H[zh]].filter(Boolean).join('-');
            resolve({ good: false, why: 'WRONG ZONE', sub: `TARGET ${want} · YOU HIT ${got}` });
          } else {
            resolve({ good: true, perfect: Math.abs(rel) < 0.55 && !S.doink, rel, y: cy, zone: !!(L.zoneH || L.zoneV) });
          }
        }
      } else if (Math.abs(rel) < hw) {
        resolve({ good: false, why: S.doink ? 'NO GOOD' : 'SHORT', sub: 'UNDER THE CROSSBAR' });
      } else {
        resolve({ good: false, why: rel < 0 ? 'WIDE LEFT' : 'WIDE RIGHT', sub: `MISSED BY ${(Math.abs(rel) - hw).toFixed(1)} YD` });
      }
    }
  }
  // Bonus ring.
  const R = S.L.ring;
  if (R && !ring.hit && S.prevPos.z > R.z && p.z <= R.z) {
    const f = (S.prevPos.z - R.z) / (S.prevPos.z - p.z);
    const cx = lerp(S.prevPos.x, p.x, f), cy = lerp(S.prevPos.y, p.y, f);
    const rp = ring.group.position;
    if (Math.hypot(cx - rp.x, cy - rp.y) < R.r * 0.92) {
      ring.hit = true; S.ringHit = true;
      SFX.chime();
      fx.emit(rp, 90, { speed: 7, colors: [[1, 0.85, 0.2], [1, 1, 0.6], [1, 0.6, 0.1]], life: 1.1, grav: 2 });
      ring.mat.emissive.setHex(0xffffff);
      popupAt(rp, 'RING! +250');
    }
  }
  // Drones.
  for (const d of drones) {
    if (!d.cfg || d.hit) continue;
    const dp = d.group.position;
    const ex = (p.x - dp.x) / (1.05 + S.br), ey = (p.y - dp.y) / (0.45 + S.br), ez = (p.z - dp.z) / (1.05 + S.br);
    if (ex * ex + ey * ey + ez * ez < 1) {
      d.hit = true;
      tmp.subVectors(p, dp).normalize();
      const vn = v.dot(tmp);
      if (vn < 0) v.addScaledVector(tmp, -1.6 * vn);
      v.multiplyScalar(0.45);
      S.spinAcc = 0;
      d.vel.copy(tmp).multiplyScalar(-4).add(new THREE.Vector3((Math.random() - 0.5) * 3, 2, 0));
      d.spin = (Math.random() - 0.5) * 18;
      SFX.crash();
      S.camShake = 0.8;
      fx.emit(dp, 70, { speed: 9, colors: [[1, 0.7, 0.2], [1, 1, 1], [1, 0.3, 0.1]], life: 0.9, grav: 9 });
      if (!S.resolved) resolve({ good: false, why: 'DRONE STRIKE!', sub: 'SHOT DOWN MID-FLIGHT' });
    }
  }
  // Ground.
  if (p.y < S.br) {
    p.y = S.br;
    if (v.y < 0) {
      if (!S.resolved && !S.crossed) resolve({ good: false, why: S.doink ? 'NO GOOD' : 'SHORT', sub: S.doink ? 'DOINK!' : `${Math.round(Math.max(0, p.z))} YARDS SHORT` });
      v.y = -v.y * 0.45; v.x *= 0.6; v.z *= 0.6;
      S.spinVisual *= 0.6;
      if (Math.abs(v.y) > 1) fx.emit(p, 6, { speed: 2, up: 1, color: [0.4, 0.7, 0.3], life: 0.4 });
    }
  }
}

function onDoink(p) {
  if (S.doinkCooldown > 0) return;
  S.doinkCooldown = 0.15;
  S.doink = true;
  S.spinAcc = 0;
  SFX.doink();
  S.camShake = 0.6;
  fx.emit(p, 30, { speed: 5, color: [1, 0.9, 0.3], life: 0.6, grav: 6 });
  popupAt(p, 'DOINK!', '#fff');
}

function zap(at) {
  SFX.zap();
  fx.emit(at, 80, { speed: 8, colors: [[1, 0.2, 0.2], [1, 0.8, 0.8], [1, 0.5, 0]], life: 0.8, grav: 4 });
  S.ballVel.multiplyScalar(0.12);
  S.ballVel.z = 1.5;
  flash('rgba(255,40,40,.35)');
  resolve({ good: false, why: 'ZAPPED!', sub: 'TOO MUCH POWER FOR THE LASER' });
}

function resolve(r) {
  if (S.resolved) return;
  S.resolved = r;
  S.resolveT = 0;
  const L = S.L;
  if (r.good) {
    S.streak++;
    S.bestStreak = Math.max(S.bestStreak, S.streak);
    S.made++;
    S.longest = Math.max(S.longest, L.dist);
    const distEff = L.gravity < 1 ? 20 + (L.dist - 20) * 0.55 : L.dist;
    let pts = (100 + Math.max(0, distEff - 20) * 12) * challengeMult(L);
    if (r.perfect) pts *= 1.5;
    pts *= streakMult();
    let bonus = 0;
    if (S.ringHit) bonus += 250;
    bonus += (S.kills || 0) * 100;
    if (S.reaction != null && S.L.rush) bonus += Math.max(0, Math.round((S.L.rush.window - S.reaction) * 150));
    pts = Math.round(pts + bonus);
    S.score += pts;
    r.pts = pts;
    const big = L.dist >= 50 ? 'BOOMED IT!' : r.perfect ? 'PERFECT!' : S.doink ? 'DOINK… GOOD!' : 'IT\'S GOOD!';
    const subs = [`+${fmt(pts)}`];
    if (r.perfect) subs.push('DEAD CENTER');
    if (r.zone) subs.push('ZONE HIT');
    if (S.kills) subs.push(`${S.kills} DRONE${S.kills > 1 ? 'S' : ''} DOWN`);
    if (S.reaction != null && S.L.rush) subs.push(`${S.reaction.toFixed(2)}s GET-OFF`);
    callout(big, 'good', subs.join(' · '));
    flash('rgba(61,255,139,.25)');
    SFX.cheer(L.dist >= 45 ? 1.2 : 1);
    SFX.setCrowd(0.9);
    W.crowdBounce = 2.5;
    fx.emit(new THREE.Vector3(postsX(), CROSSBAR_Y + 4, -1), 160, {
      speed: 10, up: 4, colors: [[1, 0.8, 0.2], [1, 1, 1], [0.3, 0.6, 1], [1, 0.3, 0.3]], life: 2, grav: 5, drag: 1.2,
    });
    renderScore(true);
    W.drawJumbo(['GOOD!', `+${fmt(pts)}`, `${L.dist} YARD FIELD GOAL`], '#3dff8b');
    navigator.vibrate?.([20, 40, 20]);
  } else {
    S.streak = 0;
    renderScore();
    callout(r.why || 'NO GOOD', 'bad', r.sub || '');
    SFX.groan();
    SFX.setCrowd(0.35);
    flash('rgba(255,40,40,.22)');
    W.drawJumbo(['NO GOOD', r.why || '', `${L.dist} YARD ATTEMPT`], '#ff3b3b');
    navigator.vibrate?.(60);
  }
  S.lastResultGood = r.good;
  S.mode = 'result';
}

function advance() {
  if (S.mode !== 'result') return;
  const r = S.resolved;
  if (r && r.penalty) { setupLevel(false); return; }
  if (r && r.good) {
    S.li++;
    if (S.li >= KICKS_PER_GROUP) {
      S.gi++; S.li = 0;
      groupIntro(true);
      return;
    }
    setupLevel();
  } else {
    S.lives--;
    renderLives();
    if (S.lives <= 0) { gameOver(); return; }
    setupLevel();
  }
}

// ---------------------------------------------------------------- drone attack
const hv3 = new THREE.Vector3();
function hunterScreen(h) {
  const v = h.group.position.clone().project(camera);
  return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight, front: v.z < 1 };
}
function tapHunter(x, y) {
  let best = null, bd = 1e9;
  for (const h of hunters) {
    if (!h.alive) continue;
    const s = hunterScreen(h);
    if (!s.front) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bd) { bd = d; best = h; }
  }
  if (!best || bd > Math.max(56, window.innerHeight * 0.075)) return false;
  killHunter(best, true);
  return true;
}
function killHunter(h, byTap) {
  h.alive = false; h.state = 'dead';
  h.group.visible = false;
  fx.emit(h.group.position, 80, { speed: 9, colors: [[1, 0.5, 0.1], [1, 0.9, 0.4], [1, 0.2, 0.1]], life: 0.9, grav: 5 });
  SFX.crash();
  if (byTap) { S.kills++; popupAt(h.group.position, 'DRONE DOWN +100', '#ff7a5c'); navigator.vibrate?.(15); }
  if (!hunters.some((k) => k.alive || k.state === 'pending')) { S.slowmo = false; $('hint').classList.add('hidden'); }
}
function updateHunters(dt) {
  const L = S.L;
  for (const h of hunters) {
    if (h.state === 'pending' && S.t >= h.spawnAt) {
      if (S.resolved || !S.kicked) { h.state = 'idle'; continue; }
      // Appear 6-10 yards ahead of the ball and off to one side, inside the chase camera's view.
      const side = Math.random() < 0.5 ? -1 : 1;
      h.rel.set(side * (2.5 + Math.random() * 2.5), 1.5 + Math.random() * 2.5, -(5 + Math.random() * 4));
      h.state = 'live'; h.alive = true; h.group.visible = true;
      h.group.position.copy(S.ballPos).add(h.rel);
      fx.emit(h.group.position, 25, { speed: 4, color: [1, 0.25, 0.2], life: 0.5, grav: 0 });
      SFX.zap();
    }
    if (!h.alive) continue;
    if (S.resolved) {
      // Ball is done: hunters fly off.
      h.rel.y += dt * 6; h.rel.multiplyScalar(1 + dt * 1.5);
    } else {
      const d = h.rel.length();
      hv3.copy(h.rel).normalize().multiplyScalar(-L.attack.speed * dt);
      h.rel.add(hv3);
      h.rel.x += Math.sin(S.t * 7 + h.spawnAt * 10) * dt * 1.2;
      if (d < 0.6 + S.br) {
        // Intercepted.
        killHunter(h, false);
        S.ballVel.multiplyScalar(0.2); S.ballVel.y = 2; S.spinAcc = 0;
        S.camShake = 1;
        fx.emit(S.ballPos, 60, { speed: 7, colors: [[1, 0.6, 0.2], [0.4, 0.4, 0.4]], life: 1, grav: 4 });
        resolve({ good: false, why: 'INTERCEPTED!', sub: 'A HUNTER DRONE GOT THE BALL' });
        hunters.forEach((k) => { if (k.state === 'pending') k.state = 'idle'; });
        S.slowmo = false;
      }
    }
    h.group.position.copy(S.ballPos).add(h.rel);
    h.group.lookAt(S.ballPos);
    h.rotors.forEach((r, i) => { r.rotation.y += (i % 2 ? 1 : -1) * 70 * dt; });
    h.ledR.visible = Math.sin(S.t * 20) > 0;
    if (h.rel.length() > 60) { h.alive = false; h.group.visible = false; h.state = 'idle'; }
  }
  if (S.resolved && S.slowmo) S.slowmo = false;
}

// ---------------------------------------------------------------- rush
function updateRush(dt) {
  const R = S.rush, L = S.L;
  if (!R) return;
  const los = L.dist - 7;
  const tee = new THREE.Vector3(L.hashX, S.by, L.dist);
  if (R.phase === 'set') {
    offense.forEach((p) => posePlayer(p, 'stance', S.t));
    defense.forEach((p) => posePlayer(p, 'stance', S.t));
    if (S.t >= R.snapAt) {
      R.phase = 'snap'; R.snapT = S.t;
      SFX.hut();
      $('rushLabel').textContent = 'HUT!'; $('rushLabel').className = 'rush-label hut';
      $('hint').textContent = 'KICK IT!';
    }
  }
  if (R.phase === 'snap' || R.phase === 'live' || R.phase === 'kicked' || R.phase === 'blocked') {
    const since = S.t - R.snapT;
    if (R.phase === 'snap') {
      const k = Math.min(1, since / 0.3);
      ball.position.set(L.hashX, S.by + Math.sin(k * Math.PI) * 0.6, lerp(los + 0.3, L.dist, k));
      ball.rotation.x = -k * 12;
      if (k >= 1) { R.phase = 'live'; ball.quaternion.setFromEuler(new THREE.Euler(-0.22, 0, 0)); ball.position.copy(tee); }
    }
    const frac = clamp(since / R.window, 0, 1);
    if (R.phase === 'live' || R.phase === 'snap') $('rushFill').style.transform = `scaleX(${1 - frac})`;
    // Rushers converge on the kick spot.
    defense.forEach((p, i) => {
      if (R.phase === 'blocked' && p === R.blocker) return;
      const target = new THREE.Vector3(L.hashX + (i - 4) * 0.35, 0, L.dist - 1.3);
      const kk = clamp(since / R.window, 0, 1);
      const ease = kk * kk * (3 - 2 * kk);
      const edge = (i === 0 || i === 8) ? 1 : 0.75;
      p.group.position.lerpVectors(p.home, target, Math.min(1, ease * edge));
      p.group.position.x += Math.sin(i * 3 + S.t * 4) * 0.05;
      posePlayer(p, 'run', S.t + i);
    });
    offense.forEach((p, i) => {
      p.group.position.z = p.home.z + Math.min(1.2, since * 1.5);
      posePlayer(p, 'block', S.t + i);
    });
    if (R.phase === 'live' && since > R.window && !S.kicked) {
      // Blocked!
      R.phase = 'blocked';
      const blocker = defense[4];
      R.blocker = blocker;
      blocker.group.position.set(L.hashX, 0, L.dist - 1.2);
      R.blockedT = S.t;
      SFX.block();
      S.camShake = 1;
      S.kicked = false;
      S.ballVel.set((Math.random() - 0.5) * 4, 4, 5);
      S.ballPos.copy(tee);
      S.kickT = S.t;
      S.mode = 'flight';
      S.blockedBall = true;
      hide('rushBox');
      $('hint').classList.add('hidden');
      resolve({ good: false, why: 'BLOCKED!', sub: `TOO SLOW: ${R.window.toFixed(2)}s WINDOW` });
    }
    if (R.phase === 'blocked') {
      posePlayer(R.blocker, 'leap', 0, (S.t - R.blockedT) / 0.7);
    }
  }
}

// ---------------------------------------------------------------- drones & ring
function updateDrones(dt) {
  let near = 0;
  for (const d of drones) {
    const c = d.cfg;
    if (!c) continue;
    const g = d.group;
    if (d.hit) {
      d.vel.y -= 12 * dt;
      g.position.addScaledVector(d.vel, dt);
      g.rotation.z += d.spin * dt; g.rotation.x += d.spin * 0.6 * dt;
      if (g.position.y < 0.3) {
        g.position.y = 0.3; d.vel.set(0, 0, 0); d.spin = 0;
        if (!d.smoked) { d.smoked = true; fx.emit(g.position, 30, { speed: 2, up: 2, color: [0.4, 0.4, 0.45], life: 1.5, grav: -1 }); }
      }
      continue;
    }
    d.smoked = false;
    const t = S.t * c.speed + c.phase;
    let x = c.cx, y = c.y, z = c.z;
    if (c.pattern === 'sweep') { x += Math.sin(t) * c.amp; y += Math.sin(t * 2) * 0.4; }
    else if (c.pattern === 'bob') { x += Math.sin(t * 0.5) * c.amp * 0.35; y += Math.sin(t) * 2.6; }
    else if (c.pattern === 'eight') { x += Math.sin(t) * c.amp; y += Math.sin(t * 2) * 2; }
    else { x += Math.sin(t) * c.amp; z += Math.sin(t * 0.7) * 3; }
    y = Math.max(1.5, y);
    const prevX = g.position.x;
    g.position.set(x, y, z);
    const vx = (x - prevX) / Math.max(dt, 1e-3);
    g.rotation.z = clamp(-vx * 0.05, -0.4, 0.4);
    g.rotation.y = Math.PI;
    d.rotors.forEach((r, i) => { r.rotation.y += (i % 2 ? 1 : -1) * 60 * dt; });
    d.ledR.visible = Math.sin(S.t * 8) > 0;
    near = Math.max(near, 1 - camera.position.distanceTo(g.position) / 40);
  }
  SFX.setDroneLevel(S.mode === 'menu' ? 0 : near);
  const R = S.L && S.L.ring;
  if (R && ring.group.visible) {
    ring.group.position.set(R.x + (R.move ? Math.sin(S.t * 1.1) * R.move : 0), R.y, R.z);
    ring.torus.rotation.z += dt * 0.8;
    ring.halo.material.opacity = 0.25 + Math.sin(S.t * 4) * 0.1;
  }
}

// ---------------------------------------------------------------- screens
function groupIntro(fromClear) {
  S.mode = 'intro';
  const info = groupInfo(S.gi);
  $('gcNum').textContent = S.gi < GROUPS.length ? `GROUP ${S.gi + 1} OF ${GROUPS.length}` : 'BONUS ROUND';
  $('gcName').textContent = info.name;
  $('gcIcon').textContent = info.icon;
  $('gcNew').textContent = `NEW: ${info.isNew}`;
  $('gcDesc').textContent = info.desc;
  const bonus = $('gcBonus');
  if (fromClear) {
    SFX.fanfare();
    W.crowdBounce = 3;
    for (let i = 0; i < 6; i++) setTimeout(() => fireworks(), i * 280);
    if (S.lives < MAX_LIVES) { S.lives++; bonus.textContent = 'GROUP CLEARED · +1 BONUS FOOTBALL'; renderLives(true); }
    else { S.score += 500; bonus.textContent = 'GROUP CLEARED · FULL RACK: +500'; renderScore(true); }
    bonus.classList.remove('hidden');
  } else bonus.classList.add('hidden');
  hide('hud');
  show('groupCard');
}
function fireworks() {
  const p = new THREE.Vector3((Math.random() - 0.5) * 50, 25 + Math.random() * 15, -10 - Math.random() * 20);
  const hue = Math.random();
  const c = new THREE.Color().setHSL(hue, 1, 0.6), c2 = new THREE.Color().setHSL((hue + 0.1) % 1, 1, 0.75);
  fx.emit(p, 120, { speed: 14, colors: [[c.r, c.g, c.b], [c2.r, c2.g, c2.b], [1, 1, 1]], life: 1.8, grav: 4, drag: 1.8 });
}
$('btnGroupGo').addEventListener('click', () => {
  SFX.click();
  hide('groupCard'); show('hud');
  setupLevel();
});

function startGame() {
  SFX.unlock(); SFX.click();
  Object.assign(S, { gi: 0, li: 0, lives: START_LIVES, score: 0, streak: 0, bestStreak: 0, made: 0, attempts: 0, longest: 0, falseStarts: 0 });
  renderLives(); renderScore();
  $('powerFill').style.width = '0'; $('powerVal').textContent = '–';
  hide('menu'); hide('over');
  // Show the field before the card.
  S.L = buildLevel(0, 0); setupLevel(false);
  groupIntro(false);
}

function gameOver() {
  S.mode = 'over';
  clearExtras();
  hide('hud'); hide('rushBox');
  ball.visible = false; tee.visible = false;
  drones.forEach((d) => { d.group.visible = false; d.cfg = null; });
  ring.group.visible = false;
  [...offense, ...defense].forEach((p) => { p.group.visible = false; });
  posts.setLaser(null);
  SFX.whistle();
  const newBest = S.score > best;
  if (newBest) { best = S.score; localStorage.setItem('sb_best', String(best)); }
  $('overScore').textContent = fmt(S.score);
  const reached = S.gi < GROUPS.length ? `G${S.gi + 1} · ${groupInfo(S.gi).name}` : 'OVERTIME';
  $('overStats').innerHTML = `
    <div>Reached<b>${reached}</b></div>
    <div>Field goals<b>${S.made} / ${S.attempts}</b></div>
    <div>Longest<b>${S.longest || '–'} YD</b></div>
    <div>Best streak<b>${S.bestStreak}</b></div>` + (newBest ? '<div style="grid-column:1/3;text-align:center;color:#ffc53d">★ NEW PERSONAL BEST ★</div>' : '');
  $('nameInput').value = localStorage.getItem('sb_name') || '';
  $('submitMsg').textContent = '';
  $('btnSubmit').disabled = false;
  $('overSubmit').classList.toggle('hidden', S.score <= 0);
  W.drawJumbo(['FINAL', fmt(S.score), reached]);
  show('over');
  updateMenuBest();
}

function updateMenuBest() {
  $('menuBest').textContent = best > 0 ? `PERSONAL BEST · ${fmt(best)}` : '';
}

function clearExtras() {
  hunters.forEach((h) => { h.group.visible = false; h.alive = false; h.state = 'idle'; });
  posts.setZone(null, null);
  ball.scale.setScalar(1);
  S.slowmo = false; S.lightsOn = 1;
}

function toMenu() {
  S.mode = 'menu';
  clearExtras();
  ['hud', 'over', 'pause', 'groupCard', 'board', 'how'].forEach(hide);
  ball.visible = false; tee.visible = false;
  drones.forEach((d) => { d.group.visible = false; d.cfg = null; });
  ring.group.visible = false;
  [...offense, ...defense].forEach((p) => { p.group.visible = false; });
  posts.setLaser(null); posts.rail.visible = false;
  S.L = null;
  W.setWeather({ time: 'night', rain: 0, snow: 0, fog: 0 });
  W.drawJumbo(['SWIPEBALL', 'FIELD GOAL CHALLENGE', 'MIKEROSOFT GAMES']);
  show('menu');
  updateMenuBest();
}

function pause(on) {
  if (on && !['aim', 'flight', 'result'].includes(S.mode)) return;
  S.paused = on;
  if (on) show('pause'); else hide('pause');
}

// ---------------------------------------------------------------- leaderboard
async function loadBoard(highlight) {
  const list = $('boardList');
  list.innerHTML = '<div class="muted">Loading…</div>';
  try {
    const r = await fetch('/api/scores', { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    const data = await r.json();
    const rows = data.scores || [];
    if (!rows.length) { list.innerHTML = '<div class="muted">No scores yet. Be the first legend!</div>'; return; }
    list.innerHTML = rows.map((s, i) => `
      <div class="board-row${highlight && s.id === highlight ? ' me' : ''}">
        <span class="rk">${i + 1}</span><span class="nm">${esc(s.name)}</span>
        <span class="lv">${esc(s.reached || '')}</span><span class="sc">${fmt(s.score)}</span>
      </div>`).join('');
  } catch {
    list.innerHTML = '<div class="muted">The leaderboard is offline right now.</div>';
  }
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

async function submitScore() {
  const name = $('nameInput').value.trim().replace(/\s+/g, ' ').slice(0, 14);
  if (!name) { $('submitMsg').textContent = 'Enter a name first.'; return; }
  localStorage.setItem('sb_name', name);
  $('btnSubmit').disabled = true;
  $('submitMsg').textContent = 'Submitting…';
  try {
    const reached = S.gi < GROUPS.length ? `G${S.gi + 1}-${S.li + 1}` : `OT ${S.made}`;
    const r = await fetch('/api/scores', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, score: S.score, made: S.made, stage: S.gi * KICKS_PER_GROUP + S.li, reached, longest: S.longest }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || r.status);
    $('submitMsg').textContent = data.rank ? `You're #${data.rank} in the world!` : 'Score saved.';
    $('overSubmit').querySelector('.row').classList.add('hidden');
    setTimeout(() => { show('board'); loadBoard(data.id); }, 900);
  } catch (e) {
    $('btnSubmit').disabled = false;
    $('submitMsg').textContent = `Couldn't submit (${e.message}). Try again.`;
  }
}

// ---------------------------------------------------------------- buttons
$('btnPlay').addEventListener('click', startGame);
$('btnAgain').addEventListener('click', startGame);
$('btnBoard').addEventListener('click', () => { SFX.unlock(); SFX.click(); show('board'); loadBoard(); });
$('btnOverBoard').addEventListener('click', () => { SFX.click(); show('board'); loadBoard(); });
$('btnHow').addEventListener('click', () => { SFX.unlock(); SFX.click(); show('how'); });
$('btnOverMenu').addEventListener('click', () => { SFX.click(); toMenu(); });
$('btnSubmit').addEventListener('click', submitScore);
$('nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitScore(); e.stopPropagation(); });
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { SFX.click(); b.closest('.screen').classList.add('hidden'); }));
$('btnPause').addEventListener('click', () => { SFX.click(); pause(true); });
$('btnResume').addEventListener('click', () => { SFX.click(); pause(false); });
$('btnQuit').addEventListener('click', () => { SFX.click(); pause(false); toMenu(); });
const soundLabel = () => {
  const on = SFX.isOn();
  $('btnSound').textContent = on ? '🔊 Sound on' : '🔇 Sound off';
  $('btnSound2').textContent = on ? 'SOUND: ON' : 'SOUND: OFF';
};
const toggleSound = () => { SFX.unlock(); SFX.setOn(!SFX.isOn()); soundLabel(); };
$('btnSound').addEventListener('click', toggleSound);
$('btnSound2').addEventListener('click', toggleSound);
soundLabel();
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'p') pause(!S.paused);
  if ((e.key === ' ' || e.key === 'Enter') && S.mode === 'result' && S.resolveT > 0.8) advance();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

// ---------------------------------------------------------------- swipe trail drawing
function drawSwipe() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  sctx.clearRect(0, 0, swipeCanvas.width, swipeCanvas.height);
  const now = performance.now();
  // Target reticles on hunter drones.
  for (const h of hunters) {
    if (!h.alive) continue;
    const s = hunterScreen(h);
    if (!s.front) continue;
    const r = 30 + Math.sin(now / 90) * 4;
    sctx.strokeStyle = 'rgba(255,60,60,0.95)'; sctx.lineWidth = 3;
    sctx.beginPath(); sctx.arc(s.x, s.y, r, 0, Math.PI * 2); sctx.stroke();
    sctx.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { sctx.moveTo(s.x + dx * (r - 8), s.y + dy * (r - 8)); sctx.lineTo(s.x + dx * (r + 8), s.y + dy * (r + 8)); }
    sctx.stroke();
  }
  swipe.trailPts = swipe.trailPts.filter((p) => now - p.t < 380);
  const pts = swipe.trailPts;
  if (pts.length < 2) return;
  sctx.lineCap = 'round'; sctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < pts.length; i++) {
      const a = 1 - (now - pts[i].t) / 380;
      sctx.strokeStyle = pass ? `rgba(255,255,255,${a})` : `rgba(255,197,61,${a * 0.45})`;
      sctx.lineWidth = (pass ? 4 : 16) * (0.3 + a * 0.7);
      sctx.beginPath(); sctx.moveTo(pts[i - 1].x, pts[i - 1].y); sctx.lineTo(pts[i].x, pts[i].y); sctx.stroke();
    }
  }
}

// ---------------------------------------------------------------- resize & loop
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 62 : 46;
  camera.updateProjectionMatrix();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  swipeCanvas.width = w * dpr; swipeCanvas.height = h * dpr;
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
const quatTmp = new THREE.Quaternion();
const axisTmp = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (S.paused) dt = 0;
  S.doinkCooldown = Math.max(0, (S.doinkCooldown || 0) - dt);

  const realDt = dt;
  if (S.slowmo && S.mode === 'flight') dt *= 0.45;
  if (S.L && ['aim', 'flight', 'result'].includes(S.mode) && dt > 0) {
    S.t += dt;
    if (S.L.attack) updateHunters(dt);
    windAt(S.t);
    if (S.rush) updateRush(dt);
    if (S.kicked || S.blockedBall) {
      const n = Math.ceil(dt / (1 / 240));
      for (let i = 0; i < n; i++) stepBall(dt / n);
      ball.position.copy(S.ballPos);
      // End-over-end tumble plus side spin.
      const hv = axisTmp.set(S.ballVel.z, 0, -S.ballVel.x);
      if (hv.lengthSq() > 0.01) {
        hv.normalize();
        quatTmp.setFromAxisAngle(hv, -S.spinVisual * dt);
        ball.quaternion.premultiply(quatTmp);
        quatTmp.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (S.sideSpin || 0) * dt);
        ball.quaternion.premultiply(quatTmp);
      }
      if (S.ballPos.y > S.br + 0.05) trail.push(S.ballPos);
      if (S.t - S.kickT > (S.L.gravity < 1 ? 12 : 6) && !S.resolved) resolve({ good: false, why: 'NO GOOD' });
    }
    if (S.mode === 'result') {
      S.resolveT += realDt;
      const wait = S.resolved && S.resolved.penalty ? 1.8 : 2.8;
      if (S.resolveT > wait) advance();
      // Refs signal.
      if (S.resolved && S.resolved.good && S.L.rush) offense.forEach((p) => posePlayer(p, 'celebrate', S.t + p.t));
    }
    if (S.mode === 'aim' || S.mode === 'flight' || S.mode === 'result') {
      posts.group.position.x = postsX();
    }
  }
  if (S.L) updateDrones(dt);
  {
    const R = S.mode === 'result' ? S.resolved : null;
    const sig = R && !R.penalty ? (R.good ? 'good' : 'nogood') : 'idle';
    refs.forEach((r) => poseRef(r, sig, performance.now() / 1000, S.resolveT || 0));
  }
  posts.update(performance.now() / 1000, S.L ? S.windNow : new THREE.Vector3(1.5, 0, 0));
  if (S.L && S.mode !== 'menu') renderWindHud();
  fx.update(dt);
  trail.update(camera.position);
  W.update(dt, camera.position);
  if (!S.debugCam) updateCamera(dt || 0.016);
  // Blackout: the stadium lights cycle on and off.
  let lights = 1;
  const B = S.L && S.L.blackout;
  if (B && ['aim', 'flight', 'result'].includes(S.mode)) {
    const cyc = B.on + B.off, ph = S.t % cyc;
    const target = ph < B.on ? 1 : 0;
    // Flicker on the way out.
    const flick = ph > B.on - 0.35 && ph < B.on ? (Math.random() < 0.5 ? 0.25 : 1) : target;
    S.lightsOn = lerp(S.lightsOn ?? 1, flick, 1 - Math.exp(-realDt * 25));
    lights = 0.04 + 0.96 * S.lightsOn;
    if (S.lastLights === 1 && target === 0) SFX.click();
    S.lastLights = target;
  }
  renderer.toneMappingExposure = (W.exposure || 1) * lights;
  renderer.render(scene, camera);
  drawSwipe();
}

// ---------------------------------------------------------------- boot
toMenu();
camera.position.set(0, 7, 46);
lookNow.set(0, 6, 0);
requestAnimationFrame(frame);
setTimeout(() => $('loading').classList.add('done'), 150);

// Test hook for automated play-throughs.
window.__swipeball = { S, tryKick, startGame, setupLevel, buildLevel, camera, swipe, hunters };
