import * as THREE from 'three';

// Stadium construction: sky, lights, field, stands, jumbotron, weather.
// Units are yards. Posts at z = 0 (back of the near end zone as seen by the kicker),
// goal line at z = 10, midfield at z = 60. The kicker looks toward -z.

const FIELD_HALF_W = 26.67;

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function fieldTexture() {
  const PX = 16; // pixels per yard
  const [c, g] = canvas(64 * PX, 128 * PX); // x in [-32, 32], z in [-12, 116]
  const X = (x) => (x + 32) * PX;
  const Z = (z) => (z + 12) * PX;
  // Grass base with mowing stripes every 5 yards.
  g.fillStyle = '#2f7a35'; g.fillRect(0, 0, c.width, c.height);
  for (let z = -12; z < 116; z += 5) {
    const k = Math.floor((z + 12) / 5);
    g.fillStyle = k % 2 ? '#36873b' : '#2c7232';
    g.fillRect(0, Z(z), c.width, 5 * PX);
  }
  // Fine grass grain.
  for (let i = 0; i < 60000; i++) {
    const x = Math.random() * c.width, y = Math.random() * c.height;
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,30,0,0.09)';
    g.fillRect(x, y, 1 + Math.random() * 1.5, 2 + Math.random() * 3);
  }
  // End zones.
  const ez = (z0, z1, color, text) => {
    g.fillStyle = color; g.globalAlpha = 0.92;
    g.fillRect(X(-FIELD_HALF_W), Z(z0), FIELD_HALF_W * 2 * PX, (z1 - z0) * PX);
    g.globalAlpha = 1;
    // Diagonal pattern.
    g.save(); g.beginPath(); g.rect(X(-FIELD_HALF_W), Z(z0), FIELD_HALF_W * 2 * PX, (z1 - z0) * PX); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 14;
    for (let x = -60; x < 60; x += 3) { g.beginPath(); g.moveTo(X(x), Z(z0)); g.lineTo(X(x + 10), Z(z1)); g.stroke(); }
    g.restore();
    g.save();
    g.translate(X(0), Z((z0 + z1) / 2));
    if (z0 > 50) g.rotate(Math.PI);
    g.font = `italic 900 ${7 * PX}px "Arial Black", Impact, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = '#ffffff'; g.fillStyle = '#ffc53d';
    g.strokeText(text, 0, 0); g.fillText(text, 0, 0);
    g.restore();
  };
  ez(0, 10, '#13245e', 'SWIPEBALL');
  ez(110, 120, '#7a1220', 'MIKEROSOFT');
  // Yard lines.
  g.fillStyle = '#f5f5f0';
  const lw = 0.13 * PX * 2;
  for (let y = 0; y <= 100; y += 5) {
    const z = 10 + y;
    g.fillRect(X(-FIELD_HALF_W), Z(z) - lw / 2, FIELD_HALF_W * 2 * PX, lw);
  }
  // Sidelines and end lines.
  g.fillRect(X(-FIELD_HALF_W) - 2 * lw, Z(0), 2 * lw, 120 * PX);
  g.fillRect(X(FIELD_HALF_W), Z(0), 2 * lw, 120 * PX);
  g.fillRect(X(-FIELD_HALF_W), Z(0) - lw, FIELD_HALF_W * 2 * PX, 2 * lw);
  g.fillRect(X(-FIELD_HALF_W), Z(120) - lw, FIELD_HALF_W * 2 * PX, 2 * lw);
  // Hash marks and sideline ticks every yard.
  for (let y = 1; y < 100; y++) {
    if (y % 5 === 0) continue;
    const z = Z(10 + y);
    for (const hx of [-3.08, 3.08]) g.fillRect(X(hx) - 0.35 * PX, z - lw / 2, 0.7 * PX, lw);
    g.fillRect(X(-FIELD_HALF_W + 0.3), z - lw / 2, 0.7 * PX, lw);
    g.fillRect(X(FIELD_HALF_W - 1), z - lw / 2, 0.7 * PX, lw);
    for (const hx of [-9, 9]) g.fillRect(X(hx) - 0.3 * PX, z - lw / 2, 0.6 * PX, lw);
  }
  // Numbers.
  g.font = `900 ${2 * PX}px "Arial Black", Impact, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 1; k <= 9; k++) {
    const yard = k <= 5 ? k * 10 : (10 - k) * 10;
    const z = 10 + k * 10;
    for (const side of [-1, 1]) {
      g.save();
      g.translate(X(side * (FIELD_HALF_W - 12)), Z(z));
      g.rotate(side * Math.PI / 2);
      g.fillStyle = 'rgba(245,245,240,0.95)';
      g.fillText(String(yard).split('').join(' '), 0, 0);
      g.restore();
    }
  }
  // Midfield logo.
  g.save(); g.translate(X(0), Z(60));
  g.beginPath(); g.arc(0, 0, 6 * PX, 0, Math.PI * 2); g.fillStyle = 'rgba(19,36,94,0.85)'; g.fill();
  g.lineWidth = 8; g.strokeStyle = '#ffc53d'; g.stroke();
  g.font = `italic 900 ${2.6 * PX}px "Arial Black", Impact, sans-serif`; g.fillStyle = '#fff';
  g.fillText('SB', 0, 0);
  g.restore();
  const t = tex(c);
  return t;
}

function crowdTexture() {
  const [c, g] = canvas(512, 256);
  g.fillStyle = '#1b1f2a'; g.fillRect(0, 0, 512, 256);
  const shirts = ['#13245e', '#13245e', '#1d3a9e', '#ffc53d', '#ffc53d', '#ffffff', '#c3202f', '#e8e8e8', '#0d0d0d', '#ff8a00', '#2f6bd8'];
  const skins = ['#f1c7a5', '#d9a27c', '#a56b46', '#6b4329', '#f7d9bf'];
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    g.fillStyle = row % 2 ? '#242a38' : '#20252f'; g.fillRect(0, y + 11, 512, 5);
    for (let col = 0; col < 32; col++) {
      const x = col * 16 + (row % 2) * 4;
      if (Math.random() < 0.06) { g.fillStyle = '#3550a8'; g.fillRect(x + 3, y + 6, 10, 7); continue; }
      g.fillStyle = shirts[Math.floor(Math.random() * shirts.length)];
      g.fillRect(x + 3, y + 6, 10, 9);
      g.fillStyle = skins[Math.floor(Math.random() * skins.length)];
      g.beginPath(); g.arc(x + 8, y + 4, 3.2, 0, Math.PI * 2); g.fill();
      if (Math.random() < 0.18) { g.fillStyle = shirts[Math.floor(Math.random() * shirts.length)]; g.fillRect(x + 4, y + 0, 8, 2); }
      if (Math.random() < 0.05) { g.fillStyle = '#fff'; g.fillRect(x + 1, y - 2, 14, 6); } // sign
    }
  }
  // Aisles and a soft shade so the crowd reads as sections, not noise.
  g.fillStyle = '#2a3040';
  for (const ax of [0, 256]) g.fillRect(ax, 0, 10, 256);
  g.fillStyle = 'rgba(8,10,20,0.28)'; g.fillRect(0, 0, 512, 256);
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function ledTexture(text, bg = '#06103a', fg = '#ffc53d') {
  const [c, g] = canvas(1024, 64);
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 64);
  g.font = 'italic 900 40px "Arial Black", Impact, sans-serif';
  g.textBaseline = 'middle'; g.fillStyle = fg;
  let x = 10;
  const parts = text.split('|');
  let i = 0;
  while (x < 1024) {
    g.fillStyle = i % 2 ? '#ffffff' : fg;
    const s = parts[i % parts.length] + '   •   ';
    g.fillText(s, x, 34);
    x += g.measureText(s).width;
    i++;
  }
  // LED dot mask.
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let y = 0; y < 64; y += 3) g.fillRect(0, y, 1024, 1);
  for (let xx = 0; xx < 1024; xx += 3) g.fillRect(xx, 0, 1, 64);
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function glowTexture() {
  const [c, g] = canvas(128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.2, 'rgba(255,250,230,0.8)');
  gr.addColorStop(0.5, 'rgba(255,240,200,0.18)');
  gr.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return tex(c);
}

export const glowMap = glowTexture();

// A sloped seating plane. o = unit outward direction (horizontal), slope in radians.
function slope(group, mat, center, o, s, width, len, repX, repY) {
  const geo = new THREE.PlaneGeometry(width, len);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * repX, uv.getY(i) * repY);
  const m = new THREE.Mesh(geo, mat);
  const up = new THREE.Vector3(0, 1, 0);
  const y = o.clone().multiplyScalar(Math.cos(s)).addScaledVector(up, Math.sin(s));
  const z = o.clone().multiplyScalar(-Math.sin(s)).addScaledVector(up, Math.cos(s));
  const x = new THREE.Vector3().crossVectors(y, z);
  m.matrix.makeBasis(x, y, z);
  m.matrix.setPosition(center);
  m.matrixAutoUpdate = false;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

function wall(group, mat, center, o, width, height) {
  const geo = new THREE.PlaneGeometry(width, height);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(center);
  m.lookAt(center.clone().sub(o));
  group.add(m);
  return m;
}

export function createWorld() {
  const scene = new THREE.Scene();
  const W = { scene, flags: [], leds: [], glows: [], time: 0 };

  // Sky dome.
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#2a6bd1') }, mid: { value: new THREE.Color('#8fc0ff') }, bot: { value: new THREE.Color('#d8ecff') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.08 ? mix(mid, top, smoothstep(0.08, 0.6, h)) : mix(bot, mid, smoothstep(-0.05, 0.08, h));
      gl_FragColor = vec4(c, 1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), skyMat);
  sky.position.set(0, 0, 50);
  scene.add(sky);
  W.skyMat = skyMat;

  // Stars.
  {
    const n = 1200, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.9 + 0.1);
      p[i * 3] = 560 * Math.sin(ph) * Math.cos(th); p[i * 3 + 1] = 560 * Math.cos(ph); p[i * 3 + 2] = 560 * Math.sin(ph) * Math.sin(th) + 50;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    W.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
    scene.add(W.stars);
  }

  // Lights.
  W.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x2a4a22, 0.9);
  scene.add(W.hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-40, 80, 60);
  sun.target.position.set(0, 0, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -60; sc.right = 60; sc.top = 70; sc.bottom = -70; sc.near = 10; sc.far = 260;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  W.sun = sun;
  W.fill = new THREE.DirectionalLight(0xffffff, 0.0);
  W.fill.position.set(40, 60, -20);
  scene.add(W.fill);

  // Ground around the field.
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(220, 300), new THREE.MeshStandardMaterial({ color: 0x245e2a, roughness: 1 }));
  apron.rotation.x = -Math.PI / 2; apron.position.set(0, -0.02, 55); apron.receiveShadow = true;
  scene.add(apron);
  const track = new THREE.Mesh(new THREE.RingGeometry(0, 1, 4), new THREE.MeshStandardMaterial({ color: 0x1b2433 }));
  track.visible = false; scene.add(track);

  const fieldMat = new THREE.MeshStandardMaterial({ map: fieldTexture(), roughness: 0.95, metalness: 0 });
  const field = new THREE.Mesh(new THREE.PlaneGeometry(64, 128), fieldMat);
  field.rotation.x = -Math.PI / 2; field.position.set(0, 0, 52); field.receiveShadow = true;
  scene.add(field);

  // Stands.
  const stands = new THREE.Group();
  scene.add(stands);
  const crowd = crowdTexture();
  W.crowdTex = crowd;
  const crowdMat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 0.9 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.9, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: 0x141a26, roughness: 0.8, side: THREE.DoubleSide });

  const sides = [
    { o: new THREE.Vector3(-1, 0, 0), inner: 38, mid: 52, width: 230, center: 50 },
    { o: new THREE.Vector3(1, 0, 0), inner: 38, mid: 52, width: 230, center: 50 },
    { o: new THREE.Vector3(0, 0, -1), inner: 24, mid: 52, width: 170, center: 0 },
    { o: new THREE.Vector3(0, 0, 1), inner: 136, mid: 52, width: 150, center: 0 },
  ];
  for (const sd of sides) {
    const C = (d, y) => sd.o.clone().multiplyScalar(d).add(new THREE.Vector3(0, y, sd.o.x !== 0 ? sd.center : 0));
    // Lower bowl: run 22 yards, rise 14.
    const s1 = Math.atan2(14, 22), l1 = Math.hypot(14, 22);
    slope(stands, crowdMat, C(sd.inner + 11, 2 + 7), sd.o, s1, sd.width, l1, sd.width / 24, l1 / 15);
    // Front wall of the lower bowl.
    wall(stands, dark, C(sd.inner, 1), sd.o, sd.width, 2);
    // Facade (LED ribbon) between decks.
    const ledTex = ledTexture('SWIPEBALL|MIKEROSOFT GAMES|KICK IT THROUGH|GOOD!|FIELD GOAL CHAMPIONSHIP');
    ledTex.repeat.set(sd.width / 60, 1);
    W.leds.push(ledTex);
    const led = wall(stands, new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false }), C(sd.inner + 22.3, 17.5), sd.o, sd.width, 3);
    led.renderOrder = 1;
    wall(stands, dark, C(sd.inner + 22.2, 20.5), sd.o, sd.width, 3);
    // Upper deck.
    const s2 = Math.atan2(17, 17), l2 = Math.hypot(17, 17);
    slope(stands, crowdMat, C(sd.inner + 22 + 8.5, 22 + 8.5), sd.o, s2, sd.width, l2, sd.width / 24, l2 / 15);
    // Roof rim.
    wall(stands, concrete, C(sd.inner + 39, 41.5), sd.o, sd.width, 3);
  }
  // Field-level ad boards.
  const boardTex = ledTexture('SWIPEBALL|FIELD GOAL CHALLENGE|MIKEROSOFT|SWIPE TO KICK', '#0a0f22', '#59d0ff');
  boardTex.repeat.set(3, 1);
  W.leds.push(boardTex);
  const boardMat = new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false });
  const endBoard = new THREE.Mesh(new THREE.BoxGeometry(70, 1.1, 0.3), [dark, dark, dark, dark, boardMat, dark]);
  endBoard.position.set(0, 0.55, -6); scene.add(endBoard);
  for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.1, 120), [boardMat, boardMat, dark, dark, dark, dark]);
    b.position.set(sx * 33, 0.55, 55); scene.add(b);
  }

  // Light towers.
  const glow = glowMap;
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x3a4255, metalness: 0.6, roughness: 0.4 });
  const panelTex = (() => {
    const [c, g] = canvas(128, 64);
    g.fillStyle = '#20242e'; g.fillRect(0, 0, 128, 64);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
      const gr = g.createRadialGradient(8 + x * 16, 8 + y * 16, 0, 8 + x * 16, 8 + y * 16, 7);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, '#fff4d6'); gr.addColorStop(1, '#5d5a50');
      g.fillStyle = gr; g.beginPath(); g.arc(8 + x * 16, 8 + y * 16, 6.5, 0, Math.PI * 2); g.fill();
    }
    return tex(c);
  })();
  const panelMat = new THREE.MeshBasicMaterial({ map: panelTex, toneMapped: false });
  for (const [x, z] of [[-72, -38], [72, -38], [-72, 125], [72, 125], [-77, 45], [77, 45]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 30, 8), towerMat);
    pole.position.set(x, 40, z); scene.add(pole);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), panelMat);
    panel.position.set(x, 57, z);
    panel.lookAt(0, 0, 50);
    scene.add(panel);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xfff1cf, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5, fog: false }));
    sp.scale.set(40, 40, 1);
    sp.position.copy(panel.position).add(new THREE.Vector3(0, 0, 0).sub(panel.position).normalize().multiplyScalar(2));
    scene.add(sp);
    W.glows.push(sp);
  }

  // Jumbotron behind the far end zone.
  const [jc, jg] = canvas(512, 256);
  const jt = tex(jc);
  const jumbo = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(34, 17, 1.5), towerMat);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(32, 15), new THREE.MeshBasicMaterial({ map: jt, toneMapped: false }));
  screen.position.z = 0.8;
  const post = new THREE.Mesh(new THREE.BoxGeometry(2, 20, 2), towerMat);
  post.position.y = -17;
  jumbo.add(frame, screen, post);
  jumbo.position.set(0, 74, -72);
  scene.add(jumbo);
  W.jumbo = { canvas: jc, g: jg, tex: jt };
  W.drawJumbo = (lines, accent = '#ffc53d') => {
    const g = jg;
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#0b1a4a'); grd.addColorStop(1, '#04081c');
    g.fillStyle = grd; g.fillRect(0, 0, 512, 256);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'italic 900 64px "Arial Black", Impact, sans-serif';
    g.fillStyle = accent; g.fillText(lines[0] || '', 256, 90);
    g.font = '900 32px "Arial Black", Impact, sans-serif';
    g.fillStyle = '#fff'; g.fillText(lines[1] || '', 256, 165);
    g.font = '700 22px system-ui, sans-serif';
    g.fillStyle = '#9fb4ff'; g.fillText(lines[2] || '', 256, 212);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = 0; y < 256; y += 3) g.fillRect(0, y, 512, 1);
    jt.needsUpdate = true;
  };
  W.drawJumbo(['SWIPEBALL', 'FIELD GOAL CHALLENGE', 'MIKEROSOFT GAMES']);

  // Weather particles.
  {
    const n = 2200, p = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - 0.5) * 80, y = Math.random() * 40, z = Math.random() * 90 - 10;
      p.set([x, y, z, x + 0.05, y - 0.9, z], i * 6);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    W.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaecbff, transparent: true, opacity: 0.35 }));
    W.rain.frustumCulled = false;
    scene.add(W.rain);
  }
  {
    const n = 2500, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.set([(Math.random() - 0.5) * 80, Math.random() * 40, Math.random() * 90 - 10], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    W.snow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.5, map: glow, transparent: true, depthWrite: false, opacity: 0.9 }));
    W.snow.frustumCulled = false;
    scene.add(W.snow);
  }

  scene.fog = new THREE.Fog(0xa9c8f0, 120, 600);

  W.setWeather = (w) => {
    const presets = {
      day: { top: '#1f5fc6', mid: '#8bbcf5', bot: '#dceeff', sun: 0xffffff, sunI: 2.3, hemi: 0.95, fill: 0, fog: '#b9d4f2', glow: 0.0, stars: 0, exposure: 1.0 },
      dusk: { top: '#1a2160', mid: '#c46a7a', bot: '#ffb27a', sun: 0xffc69a, sunI: 1.7, hemi: 0.6, fill: 0.7, fog: '#d79a8f', glow: 0.35, stars: 0.3, exposure: 1.05 },
      night: { top: '#01030b', mid: '#08122e', bot: '#1a2a55', sun: 0xe6f0ff, sunI: 1.9, hemi: 0.4, fill: 1.1, fog: '#0d1532', glow: 0.9, stars: 1, exposure: 1.1 },
      space: { top: '#030010', mid: '#1c0a45', bot: '#5a2a8a', sun: 0xdcd6ff, sunI: 1.8, hemi: 0.45, fill: 0.9, fog: '#241045', glow: 0.6, stars: 1, exposure: 1.1 },
    };
    const p = presets[w.time] || presets.day;
    skyMat.uniforms.top.value.set(p.top); skyMat.uniforms.mid.value.set(p.mid); skyMat.uniforms.bot.value.set(p.bot);
    if (w.rain || w.snow) {
      const grey = new THREE.Color(w.time === 'night' ? '#0a0f1e' : '#6d7787');
      skyMat.uniforms.top.value.lerp(grey, 0.7); skyMat.uniforms.mid.value.lerp(grey, 0.7); skyMat.uniforms.bot.value.lerp(grey, 0.6);
    }
    sun.color.setHex(p.sun); sun.intensity = p.sunI * (w.rain ? 0.75 : 1);
    if (w.time === 'night') sun.position.set(10, 90, 70); else if (w.time === 'dusk') sun.position.set(-70, 35, 20); else sun.position.set(-40, 80, 60);
    W.hemi.intensity = p.hemi;
    W.fill.intensity = p.fill;
    W.glows.forEach((g) => { g.material.opacity = p.glow; g.visible = p.glow > 0; });
    W.stars.material.opacity = p.stars * (w.rain || w.snow ? 0.1 : 1);
    W.stars.visible = p.stars > 0;
    const fogC = new THREE.Color(p.fog);
    if (w.rain || w.snow) fogC.lerp(new THREE.Color(w.time === 'night' ? '#151b2c' : '#9aa5b5'), 0.6);
    scene.fog.color.copy(fogC);
    scene.fog.near = 60 - w.fog * 45;
    scene.fog.far = 600 - w.fog * 470;
    W.rain.visible = !!w.rain;
    W.snow.visible = !!w.snow;
    W.exposure = p.exposure;
  };

  W.crowdBounce = 0;
  W.update = (dt, camPos) => {
    W.time += dt;
    for (const t of W.leds) t.offset.x = (t.offset.x + dt * 0.05) % 1;
    // Crowd jumps when cheering.
    if (W.crowdBounce > 0) {
      W.crowdBounce = Math.max(0, W.crowdBounce - dt);
      crowd.offset.y = Math.abs(Math.sin(W.time * 14)) * 0.012 * Math.min(1, W.crowdBounce);
    } else crowd.offset.y = 0;
    if (W.rain.visible) {
      const a = W.rain.geometry.attributes.position;
      for (let i = 0; i < a.count; i += 2) {
        let y = a.getY(i) - dt * 38;
        let x = a.getX(i), z = a.getZ(i);
        if (y < 0) { y = 40; x = camPos.x + (Math.random() - 0.5) * 80; z = camPos.z - Math.random() * 90 + 10; }
        a.setXYZ(i, x, y, z); a.setXYZ(i + 1, x + 0.08, y - 0.9, z);
      }
      a.needsUpdate = true;
    }
    if (W.snow.visible) {
      const a = W.snow.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) {
        let y = a.getY(i) - dt * 3;
        let x = a.getX(i) + Math.sin(W.time + i) * dt * 0.8, z = a.getZ(i);
        if (y < 0) { y = 40; x = camPos.x + (Math.random() - 0.5) * 80; z = camPos.z - Math.random() * 90 + 10; }
        a.setXYZ(i, x, y, z);
      }
      a.needsUpdate = true;
    }
  };

  W.setWeather({ time: 'day', rain: 0, snow: 0, fog: 0 });
  return W;
}
