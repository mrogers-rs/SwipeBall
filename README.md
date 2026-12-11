# SwipeBall

A pro-style 3D field goal game. Swipe up through the ball to kick: swipe speed sets the distance, and the bow of your swipe curves the ball. Nine groups of five kicks each add a new challenge (angles, a block timer, drones, sliding uprights, a laser ceiling, gusting storms, combos, legend distances), then endless Overtime. You start with 3 footballs; a miss costs one, and clearing a group earns one back.

Built with Three.js (vendored in `public/vendor/`) and synthesized Web Audio. No build step.

## Global leaderboard
`functions/api/scores.js` is a Cloudflare Pages Function:
- `GET /api/scores` returns the top 50.
- `POST /api/scores` with `{ name, score, made, stage, reached, longest }` saves a score and returns its rank.

It needs a KV namespace bound as `SCORES` (namespace `swipeball-scores`) in the Pages project: Settings → Bindings → KV namespace.

## Deploy
Static site in `public/`, Cloudflare Pages deploys every push to `main`.
- Framework preset: None
- Build command: (empty)
- Build output directory: `public`

## Local play
```sh
npx serve public      # game only, leaderboard shows "offline"
npx wrangler pages dev public --kv SCORES   # game + leaderboard
```
