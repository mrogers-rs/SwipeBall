// Level design. Each group has 5 kicks and introduces a new challenge.
// World units are yards. Posts stand at z = 0; the ball sits at z = dist.

export const KICKS_PER_GROUP = 5;

export const GROUPS = [
  { name: 'ROOKIE CAMP', icon: '🏈', isNew: 'THE BASICS',
    desc: 'Swipe up through the ball. A faster swipe kicks it farther. Bow your swipe to curve the ball, and keep an eye on the wind.' },
  { name: 'HASH MARKS', icon: '📐', isNew: 'ANGLES',
    desc: 'The ball moves off the hash. The uprights are no longer straight ahead, so aim your swipe at them.' },
  { name: 'THE RUSH', icon: '🛡️', isNew: 'BLOCK TIMER',
    desc: 'Wait for the snap. When you hear "HUT!", kick before the rushers get there. Swipe early and it\'s a false start: 5 yards back.' },
  { name: 'DRONE ZONE', icon: '🛸', isNew: 'DRONES',
    desc: 'Camera drones patrol the air. Time your kick, or curve it around them. Thread a gold ring for bonus points.' },
  { name: 'MOVING TARGET', icon: '↔️', isNew: 'SLIDING UPRIGHTS',
    desc: 'The goal posts are on rails. Lead the target: kick where the uprights will be when the ball gets there.' },
  { name: 'LASER GRID', icon: '🔴', isNew: 'LASER CEILING',
    desc: 'A laser field sits above the crossbar. Clear the bar but stay under the beam: control your power. The uprights also get narrower.' },
  { name: 'STORM FRONT', icon: '⛈️', isNew: 'GUSTS & WEATHER',
    desc: 'Rain, snow and night games. The wind gusts and shifts while the ball is in the air. Watch the dial.' },
  { name: 'PRIME TIME', icon: '🌙', isNew: 'COMBOS',
    desc: 'Under the lights, the challenges stack up: rushers, drones, moving posts and lasers, together.' },
  { name: 'HALL OF FAME', icon: '🏆', isNew: 'LEGEND DISTANCE',
    desc: 'Every challenge at full strength, from 50 yards and beyond. Only legends make it out.' },
];

export const OVERTIME = { name: 'OVERTIME', icon: '♾️', isNew: 'ENDLESS',
  desc: 'You beat the Hall of Fame. Now it\'s sudden death: random challenges that keep getting harder. Every 5 makes still earns a bonus football.' };

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const sign = () => (Math.random() < 0.5 ? -1 : 1);

export function groupInfo(gi) {
  return gi < GROUPS.length ? GROUPS[gi] : OVERTIME;
}

function wind(min, max) {
  return { mph: Math.round(rnd(min, max)), dir: rnd(0, Math.PI * 2) };
}

function makeDrones(n, dist, hashX, speed, patterns = ['sweep', 'bob', 'eight', 'guard']) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? rnd(0.35, 0.6) : 0.25 + (i / (n - 1)) * 0.45 + rnd(-0.05, 0.05);
    const z = dist * f;
    const lineX = hashX * (z / dist);
    // Height near the ball's likely path at that point.
    const tPath = 1 - f; // fraction of the way from ball to posts
    const y = 2.5 + Math.sin(Math.PI * Math.min(1, tPath * 0.95 + 0.1)) * rnd(4, 8);
    out.push({
      pattern: pick(patterns), z, cx: lineX, y,
      amp: rnd(4, 8), speed: speed * rnd(0.8, 1.2), phase: rnd(0, Math.PI * 2),
    });
  }
  return out;
}

function ring(dist, hashX) {
  const f = rnd(0.4, 0.55);
  const z = dist * f;
  return { z, x: hashX * (z / dist) + rnd(-3, 3), y: rnd(6.5, 10), r: 1.7, move: Math.random() < 0.4 ? rnd(1.5, 3) : 0 };
}

// Build a level. gi = group index, li = kick index within group (0..4), n = total kicks made so far (for overtime).
export function buildLevel(gi, li, n = 0) {
  const t = li / (KICKS_PER_GROUP - 1);
  const L = {
    dist: 30, hashX: 0, wind: { mph: 0, dir: 0 }, gust: 0, rush: null, drones: [], posts: null,
    narrow: 1, laser: null, ring: null, weather: { time: 'day', rain: 0, snow: 0, fog: 0 }, mult: 1,
  };
  const hash = (a, b) => sign() * rnd(a, b);

  switch (gi) {
    case 0:
      L.dist = Math.round(20 + li * 4.5);
      L.wind = wind(0, 3 + li * 1.5);
      break;
    case 1:
      L.dist = Math.round(28 + li * 4);
      L.hashX = hash(4 + li, 7 + li * 1.4);
      L.wind = wind(4, 9 + li);
      L.weather.time = 'dusk';
      break;
    case 2:
      L.dist = Math.round(28 + li * 4);
      L.hashX = hash(0, 3 + li * 1.5);
      L.wind = wind(3, 10);
      L.rush = { window: 1.65 - li * 0.12 };
      break;
    case 3:
      L.dist = Math.round(30 + li * 3.5);
      L.hashX = hash(0, 5);
      L.wind = wind(3, 10);
      L.drones = makeDrones([1, 1, 2, 2, 3][li], L.dist, L.hashX, 0.9 + li * 0.15);
      if (li >= 1) L.ring = ring(L.dist, L.hashX);
      break;
    case 4:
      L.dist = Math.round(32 + li * 3.5);
      L.hashX = hash(0, 5);
      L.wind = wind(3, 11);
      L.posts = { amp: 2 + li * 0.9, speed: 0.9 + li * 0.18, phase: rnd(0, 6.28) };
      L.weather.time = 'dusk';
      if (li >= 3) L.drones = makeDrones(1, L.dist, L.hashX, 1);
      break;
    case 5:
      L.dist = Math.round(32 + li * 3.5);
      L.hashX = hash(0, 6);
      L.wind = wind(3, 10);
      L.narrow = 1 - li * 0.05;
      L.laser = { window: 6.5 - li * 0.75 };
      L.weather.time = 'night';
      break;
    case 6:
      L.dist = Math.round(36 + li * 3.5);
      L.hashX = hash(0, 8);
      L.wind = wind(10 + li * 2, 16 + li * 2);
      L.gust = 0.4 + li * 0.08;
      L.weather = pick([
        { time: 'night', rain: 1, snow: 0, fog: 0.4 },
        { time: 'day', rain: 0, snow: 1, fog: 0.5 },
        { time: 'dusk', rain: 0.7, snow: 0, fog: 0.6 },
      ]);
      break;
    case 7: {
      L.dist = Math.round(40 + li * 3);
      L.hashX = hash(0, 8);
      L.wind = wind(6, 14);
      L.weather.time = 'night';
      const combos = [['rush', 'drones'], ['posts', 'drones'], ['laser', 'rush'], ['posts', 'laser', 'drones'], ['rush', 'posts', 'drones', 'gust']];
      applyCombo(L, combos[li], 0.5 + t * 0.4);
      L.ring = ring(L.dist, L.hashX);
      break;
    }
    case 8: {
      L.dist = Math.round(47 + li * 3.5);
      L.hashX = hash(2, 10);
      L.wind = wind(8, 18);
      L.weather = pick([{ time: 'night', rain: 0, snow: 0, fog: 0 }, { time: 'night', rain: 1, snow: 0, fog: 0.3 }, { time: 'dusk', rain: 0, snow: 1, fog: 0.4 }]);
      const all = ['rush', 'drones', 'posts', 'laser', 'gust'];
      const k = li < 2 ? 2 : li < 4 ? 3 : 4;
      applyCombo(L, shuffle(all).slice(0, k), 0.8 + t * 0.2);
      L.ring = ring(L.dist, L.hashX);
      break;
    }
    default: {
      // Overtime: endless and escalating.
      const k = Math.min(30, n);
      L.dist = Math.round(Math.min(66, 46 + k * 0.8 + rnd(-3, 3)));
      L.hashX = hash(0, 12);
      L.wind = wind(6, Math.min(26, 12 + k * 0.5));
      L.weather = pick([{ time: 'night', rain: 0, snow: 0, fog: 0 }, { time: 'night', rain: 1, snow: 0, fog: 0.3 },
        { time: 'dusk', rain: 0, snow: 1, fog: 0.5 }, { time: 'day', rain: 0, snow: 0, fog: 0 }]);
      const all = ['rush', 'drones', 'posts', 'laser', 'gust'];
      applyCombo(L, shuffle(all).slice(0, 2 + Math.min(3, Math.floor(k / 6))), Math.min(1.2, 0.85 + k * 0.015));
      L.ring = ring(L.dist, L.hashX);
    }
  }
  L.wind.mph = Math.max(0, L.wind.mph);
  return L;
}

function applyCombo(L, list, s) {
  for (const c of list) {
    if (c === 'rush') L.rush = { window: 1.55 - s * 0.45 };
    if (c === 'drones') L.drones = makeDrones(Math.round(1 + s * 2), L.dist, L.hashX, 0.9 + s * 0.6);
    if (c === 'posts') L.posts = { amp: 2 + s * 3.5, speed: 0.9 + s * 0.8, phase: rnd(0, 6.28) };
    if (c === 'laser') { L.laser = { window: 7 - s * 3 }; L.narrow = 1 - s * 0.15; }
    if (c === 'gust') L.gust = 0.3 + s * 0.4;
  }
}

function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Score multiplier for the active challenges.
export function challengeMult(L) {
  let m = 1;
  if (L.rush) m += 0.2;
  if (L.drones.length) m += 0.1 + 0.07 * L.drones.length;
  if (L.posts) m += 0.15 + L.posts.amp * 0.03;
  if (L.laser) m += 0.25;
  if (L.gust) m += 0.15;
  if (L.weather.rain || L.weather.snow) m += 0.1;
  m += Math.abs(L.hashX) * 0.015;
  m += L.wind.mph * 0.012;
  return m;
}
