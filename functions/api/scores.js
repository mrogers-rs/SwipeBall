// Global leaderboard for SwipeBall: a Cloudflare Pages Function backed by KV.
// Binding: SCORES (KV namespace "swipeball-scores").
const KEY = 'top:v1';
const KEEP = 100;
const SHOW = 50;
const MAX_SCORE = 5_000_000;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

async function load(env) {
  return (await env.SCORES.get(KEY, 'json')) || [];
}

export async function onRequestGet({ env }) {
  if (!env.SCORES) return json({ error: 'leaderboard not configured' }, 503);
  const list = await load(env);
  return json({ scores: list.slice(0, SHOW) });
}

export async function onRequestPost({ request, env }) {
  if (!env.SCORES) return json({ error: 'leaderboard not configured' }, 503);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad json' }, 400); }

  const name = String(b.name || '').replace(/[^\p{L}\p{N} _.\-!']/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  const score = Math.floor(Number(b.score));
  const made = Math.floor(Number(b.made) || 0);
  const stage = Math.floor(Number(b.stage) || 0);
  const longest = Math.floor(Number(b.longest) || 0);
  const reached = String(b.reached || '').replace(/[^A-Z0-9 \-]/gi, '').slice(0, 10);

  if (!name) return json({ error: 'name required' }, 400);
  if (!Number.isFinite(score) || score <= 0 || score > MAX_SCORE) return json({ error: 'invalid score' }, 400);
  // Plausibility: a single field goal is worth at most a few thousand points.
  if (made <= 0 || score > made * 12000 + 20000 || stage < 0 || stage > 1000 || longest > 100) {
    return json({ error: 'score rejected' }, 400);
  }

  // Light rate limit per client IP: one submission every 15 seconds.
  const ip = request.headers.get('CF-Connecting-IP') || 'anon';
  const rlKey = `rl:${ip}`;
  if (await env.SCORES.get(rlKey)) return json({ error: 'slow down' }, 429);
  await env.SCORES.put(rlKey, '1', { expirationTtl: 60 });

  const entry = { id: crypto.randomUUID().slice(0, 8), name, score, made, reached, longest, at: Date.now() };
  const list = await load(env);
  list.push(entry);
  list.sort((a, b) => b.score - a.score || a.at - b.at);
  const trimmed = list.slice(0, KEEP);
  await env.SCORES.put(KEY, JSON.stringify(trimmed));
  const idx = trimmed.findIndex((e) => e.id === entry.id);
  return json({ id: entry.id, rank: idx >= 0 ? idx + 1 : null, scores: trimmed.slice(0, SHOW) });
}
