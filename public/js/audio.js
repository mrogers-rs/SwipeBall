// Synthesized stadium audio: no sound files needed.
let ctx = null, master = null, crowdGain = null, droneGain = null, droneOsc = null, enabled = true, noiseBuf = null;

export function isOn() { return enabled; }
export function setOn(v) {
  enabled = v;
  try { localStorage.setItem('sb_sound', v ? '1' : '0'); } catch {}
  if (master) master.gain.setTargetAtTime(v ? 0.9 : 0, ctx.currentTime, 0.05);
}
try { enabled = localStorage.getItem('sb_sound') !== '0'; } catch {}

export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = enabled ? 0.9 : 0;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  startCrowd();
  startDroneHum();
}

function noise(loop = false) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf; s.loop = loop;
  return s;
}

function startCrowd() {
  const n = noise(true);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
  crowdGain = ctx.createGain(); crowdGain.gain.value = 0.05;
  n.connect(bp); bp.connect(lp); lp.connect(crowdGain); crowdGain.connect(master);
  n.start();
  // Slow murmur modulation.
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.23;
  const lg = ctx.createGain(); lg.gain.value = 0.015;
  lfo.connect(lg); lg.connect(crowdGain.gain); lfo.start();
}

function startDroneHum() {
  droneOsc = ctx.createOscillator(); droneOsc.type = 'sawtooth'; droneOsc.frequency.value = 190;
  const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 196;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
  droneGain = ctx.createGain(); droneGain.gain.value = 0;
  droneOsc.connect(lp); o2.connect(lp); lp.connect(droneGain); droneGain.connect(master);
  droneOsc.start(); o2.start();
}

export function setDroneLevel(v) {
  if (!ctx || !droneGain) return;
  droneGain.gain.setTargetAtTime(Math.min(0.06, v * 0.06), ctx.currentTime, 0.1);
}

export function setCrowd(level) {
  if (!ctx) return;
  crowdGain.gain.setTargetAtTime(0.03 + level * 0.07, ctx.currentTime, 0.4);
}

function env(g, t, a, peak, dcy, end = 0.0001) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(end, t + a + dcy);
}

export function kick(power = 1) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
  const g = ctx.createGain(); env(g, t, 0.004, 0.9 * (0.6 + power * 0.4), 0.22);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
  const n = noise(); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
  const g2 = ctx.createGain(); env(g2, t, 0.002, 0.5, 0.05);
  n.connect(hp); hp.connect(g2); g2.connect(master); n.start(t); n.stop(t + 0.1);
}

export function whistle() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 2900;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 38;
  const lg = ctx.createGain(); lg.gain.value = 120; lfo.connect(lg); lg.connect(o.frequency);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.setValueAtTime(0.18, t + 0.32);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  o.connect(g); g.connect(master); o.start(t); lfo.start(t); o.stop(t + 0.45); lfo.stop(t + 0.45);
}

export function hut() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.18);
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 800; f.Q.value = 2;
  const g = ctx.createGain(); env(g, t, 0.01, 0.35, 0.2);
  o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
}

export function cheer(big = 1) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const n = noise(true);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.5;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.35 * big, t + 0.25);
  g.gain.exponentialRampToValueAtTime(0.18 * big, t + 1.2);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
  n.connect(bp); bp.connect(g); g.connect(master); n.start(t); n.stop(t + 3.3);
  // Air-horn blast.
  [233, 294, 349].forEach((fq) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fq;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t + 0.05);
    og.gain.exponentialRampToValueAtTime(0.05 * big, t + 0.1); og.gain.setValueAtTime(0.05 * big, t + 0.6);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    o.connect(lp); lp.connect(og); og.connect(master); o.start(t + 0.05); o.stop(t + 0.85);
  });
}

export function groan() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const n = noise(true);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(900, t); bp.frequency.exponentialRampToValueAtTime(260, t + 1.6);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.25, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
  n.connect(bp); bp.connect(g); g.connect(master); n.start(t); n.stop(t + 2);
}

export function doink() {
  if (!ctx) return;
  const t = ctx.currentTime;
  [523, 1307, 2389, 3710].forEach((f, i) => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = ctx.createGain(); env(g, t, 0.002, 0.25 / (i + 1), 0.9 - i * 0.15);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 1);
  });
}

export function crash() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const n = noise();
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.6);
  const g = ctx.createGain(); env(g, t, 0.003, 0.6, 0.6);
  n.connect(f); f.connect(g); g.connect(master); n.start(t); n.stop(t + 0.7);
  const o = ctx.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(600, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.5);
  const og = ctx.createGain(); env(og, t, 0.003, 0.12, 0.5);
  o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.6);
}

export function zap() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.4);
  const g = ctx.createGain(); env(g, t, 0.003, 0.3, 0.4);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.5);
}

export function block() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'triangle';
  o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
  const g = ctx.createGain(); env(g, t, 0.002, 0.8, 0.15);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.2);
  crash();
}

export function chime() {
  if (!ctx) return;
  const t = ctx.currentTime;
  [880, 1175, 1568, 2093].forEach((f, i) => {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    const g = ctx.createGain(); env(g, t + i * 0.06, 0.005, 0.12, 0.5);
    o.connect(g); g.connect(master); o.start(t + i * 0.06); o.stop(t + i * 0.06 + 0.6);
  });
}

export function fanfare() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes = [[392, 0], [523, 0.14], [659, 0.28], [784, 0.42], [659, 0.62], [784, 0.76]];
  notes.forEach(([f, d]) => {
    [1, 1.005].forEach((det) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * det;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      const g = ctx.createGain(); env(g, t + d, 0.02, 0.07, d === 0.76 ? 0.9 : 0.18);
      o.connect(lp); lp.connect(g); g.connect(master); o.start(t + d); o.stop(t + d + 1.1);
    });
  });
}

export function click() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 900;
  const g = ctx.createGain(); env(g, t, 0.002, 0.06, 0.04);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.06);
}
