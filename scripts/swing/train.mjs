// Trains the AI in the footer's race: node scripts/swing/train.mjs
//
// An evolution strategy on the site's own physics (src/lib/swing.ts), with
// the player's one control. Each generation tries small random changes to the
// network in opposite pairs, ranks how far and how fast each one got, and
// steps the weights towards what did better. The seed is fixed, so a run
// gives the same result again. Writes src/data/swing-ai.json: the weights at
// a few real points of the run, what was measured there, and how every
// generation did (`curve`: share of the way, seconds or 0, falls).

import { writeFileSync } from "node:fs";
import { createServer } from "vite";

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error" });
const { newRun, step, progress, STEP } = await vite.ssrLoadModule("/src/lib/swing.ts");
const { decide, WEIGHTS, EVERY } = await vite.ssrLoadModule("/src/lib/swingAi.ts");
await vite.close();

const option = (name, usual) => Number(process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? usual);
const SEED = option("seed", 7);
const GENERATIONS = 160;
const PAIRS = 48;
const TRIES = 5; // starts each candidate is tried from
const LIMIT_S = 24;
const SPREAD = option("spread", 0.12);
const RATE = 0.04; // falls to a tenth of this by the end

const random = (seed) => () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
const next = random(SEED);
const gauss = () => Math.sqrt(-2 * Math.log(next() || 1e-12)) * Math.cos(2 * Math.PI * next());

/** One run. `shake` varies the start a little: [steps late, push x, push y]. */
const play = (weights, shake) => {
  const run = newRun();
  let hold = false;
  let n = 0;
  let shaken = false;
  while (run.state !== "across" && n < LIMIT_S / STEP) {
    if (n % EVERY === 0) hold = n >= (shake?.[0] ?? 0) && decide(weights, run);
    step(run, hold);
    if (shake && !shaken && run.state === "going") {
      run.vx += shake[1];
      run.vy += shake[2];
      shaken = true;
    }
    n++;
  }
  return { across: run.state === "across", time: n * STEP, falls: run.falls, progress: progress(run) };
};
const shakes = (n, from) => Array.from({ length: n }, () => [Math.floor(from() * 12), (from() - 0.5) * 24, (from() - 0.5) * 24]);
// Falling costs little at first, or the safest network is one that never
// jumps, and more as it learns.
const fallCost = (g) => 0.03 + 0.32 * Math.min(1, g / 80);
const score = (r, g) => r.progress + (r.across ? 1 + 2 * (1 - r.time / LIMIT_S) : 0) - fallCost(g) * Math.min(4, r.falls);

const round = (w) => Array.from(w, (v) => Math.round(v * 1000) / 1000);
let weights = Float64Array.from({ length: WEIGHTS }, () => gauss() * 0.4);
const m = new Float64Array(WEIGHTS);
const v = new Float64Array(WEIGHTS);
const log = [];
const kept = [];
let attempts = 0;
for (let g = 0; g <= GENERATIONS; g++) {
  // What the site would show of this generation: the real start, the rounded
  // weights.
  const now = round(weights);
  const r = play(now);
  log.push({ generation: g, attempts, ...r, time: +r.time.toFixed(2), progress: +r.progress.toFixed(3) });
  kept.push(now);
  if (g === GENERATIONS) break;

  const starts = shakes(TRIES, next);
  const tried = [];
  for (let p = 0; p < PAIRS; p++) {
    const e = Float64Array.from({ length: WEIGHTS }, gauss);
    for (const sign of [1, -1]) {
      const w = weights.map((x, i) => x + sign * SPREAD * e[i]);
      let s = score(play(w), g);
      for (const start of starts) s += score(play(w, start), g);
      tried.push({ e, sign, s });
      attempts += TRIES + 1;
    }
  }
  tried.sort((a, b) => a.s - b.s);
  const step_ = new Float64Array(WEIGHTS);
  tried.forEach(({ e, sign }, rank) => {
    const share = rank / (tried.length - 1) - 0.5;
    for (let i = 0; i < WEIGHTS; i++) step_[i] += (share * sign * e[i]) / (tried.length * SPREAD);
  });
  weights = weights.map((x, i) => {
    m[i] = 0.9 * m[i] + 0.1 * step_[i];
    v[i] = 0.99 * v[i] + 0.01 * step_[i] ** 2;
    return x + (RATE * (1 - (0.9 * g) / GENERATIONS) * (m[i] / (1 - 0.9 ** (g + 1)))) / (Math.sqrt(v[i] / (1 - 0.99 ** (g + 1))) + 1e-8) - x * 0.0005;
  });
}

// How sure each generation is: 200 slightly different starts it never
// trained on.
const unseen = shakes(200, random(99));
const measure = (g) => {
  const all = unseen.map((s) => play(kept[g], s));
  const done = all.filter((r) => r.across).map((r) => r.time).sort((a, b) => a - b);
  return { finishes: done.length / all.length, median: done.length ? +done[done.length >> 1].toFixed(2) : null, falls: +(all.reduce((s, r) => s + r.falls, 0) / all.length).toFixed(2) };
};
const every = Math.max(1, Math.floor(GENERATIONS / 24));
for (const l of log) if (l.generation % every === 0) console.log(JSON.stringify({ ...l, ...measure(l.generation) }));
if (process.argv.includes("--log")) console.log(log.map((l) => `${l.generation}:${l.across ? l.time + "s/" + l.falls : Math.round(l.progress * 100) + "%"}`).join(" "));

// Snapshots, picked by rule from the run above: before any training, the
// first to get anywhere, the first across, one about as quick as a scripted
// average player (scripts/swing/check.mjs), the first across without a fall,
// and the quickest.
const PLAYER_S = 9.2;
const across = log.filter((l) => l.across);
const picks = new Set([0]);
const near = [...across].sort((a, b) => Math.abs(a.time - PLAYER_S) - Math.abs(b.time - PLAYER_S))[0];
for (const l of [log.find((l) => l.progress > 0.2), across[0], near, across.find((l) => l.falls === 0), [...across].sort((a, b) => a.time - b.time)[0]]) if (l) picks.add(l.generation);
const snapshots = [...picks].sort((a, b) => a - b).map((g) => ({ ...log[g], unseen: measure(g), weights: kept[g] }));
if (!process.argv.includes("--try")) writeFileSync(
  "src/data/swing-ai.json",
  JSON.stringify({ seed: SEED, generations: GENERATIONS, attempts, weights: WEIGHTS, curve: log.map((l) => [l.progress, l.across ? l.time : 0, l.falls].join(" ")).join(","), snapshots }, (k, x) => (k === "weights" && Array.isArray(x) ? x.join(" ") : x), 1) + "\n",
);
console.log("snapshots", snapshots.map((s) => `gen ${s.generation}: ${s.across ? s.time + " s, " + s.falls + " falls" : Math.round(s.progress * 100) + "% of the way"} (unseen ${JSON.stringify(s.unseen)})`).join("\n          "));
console.log(attempts, "attempts");
