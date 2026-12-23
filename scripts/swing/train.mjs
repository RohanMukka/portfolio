// Trains the AI in the footer's race: npm run train
//
// An evolution strategy on the site's own physics (src/lib/swing.ts), with
// the player's one control. Each generation tries small random changes to the
// network in opposite pairs, ranks how far and how fast each one got, and
// steps the weights towards what did better. The same seed gives the same
// network again.
//
// The result goes to scripts/swing/runs/latest.json: the weights at a few real
// points of the run, what was measured there, and how every generation did
// (`curve`: share of the way, seconds or 0, falls). The site keeps its own
// until it's told otherwise:
//
//   npm run train                  train, and compare with the site's network
//   npm run train -- --seed=8      another run
//   npm run train -- --use         put the last run into the site
//   npm run train -- --details     print every generation as well
//
// Ctrl+C stops it; nothing is written before the end.

import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

process.chdir(fileURLToPath(new URL("../..", import.meta.url)));
const SITE = "src/data/swing-ai.json";
const LATEST = "scripts/swing/runs/latest.json";

// PowerShell can drop the "--", and npm then keeps the options for itself.
const option = (name) => {
  const given = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  return given ? (given.split("=")[1] ?? "true") : process.env[`npm_config_${name}`];
};
const stop = (why) => {
  console.log(why);
  process.exit(1);
};
const known = ["seed", "use", "details"];
for (const a of process.argv.slice(2)) if (!known.includes(a.replace(/^--/, "").split("=")[0])) stop(`I don't know "${a}". The options are --seed=8, --use and --details.`);
const asked = option("seed");
const SEED = Number(asked ?? 7);
if (!Number.isInteger(SEED) || SEED < 1 || SEED > 2147483646) stop("The seed has to be a whole number, 1 or more, such as --seed=8.");
const use = option("use") !== undefined;
process.on("SIGINT", () => {
  console.log("\nStopped. Nothing was changed.");
  process.exit(130);
});

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] }, appType: "custom", logLevel: "error" });
const { newRun, step, progress, STEP } = await vite.ssrLoadModule("/src/lib/swing.ts");
const { decide, WEIGHTS, EVERY } = await vite.ssrLoadModule("/src/lib/swingAi.ts");
await vite.close();

const GENERATIONS = 160;
const PAIRS = 48;
const TRIES = 5; // starts each candidate is tried from
const LIMIT_S = 24;
const SPREAD = 0.12;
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
const falls = (n) => (n ? `${n} fall${n > 1 ? "s" : ""}` : "no falls");
const did = (r) => (r.across ? `crosses in ${r.time.toFixed(1)} s, ${falls(r.falls)}` : `doesn't get across (${Math.round(r.progress * 100)}% of the way)`);
const quickest = (run) => run.snapshots.filter((s) => s.across).sort((a, b) => a.time - b.time)[0];
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
/** Whole or not at all. */
const write = (file, text) => {
  writeFileSync(`${file}.part`, text);
  renameSync(`${file}.part`, file);
};

/** Puts the last run into the site. */
const putInSite = () => {
  const run = read(LATEST);
  const best = quickest(run);
  if (!best) stop(`Not used: in the run with seed ${run.seed} no generation got across the name, so there would be nobody to race. Try another seed.`);
  const again = play(best.weights.split(" ").map(Number));
  if (!again.across || Math.abs(again.time - best.time) > 0.006) stop("Not used: the game's rules have changed since that run. Train again first: npm run train");
  const site = read(SITE);
  if (JSON.stringify(site) === JSON.stringify(run)) return console.log("The site already has this network. Nothing changed.");
  const copy = `src/data/swing-ai.seed-${site.seed}.json`;
  copyFileSync(SITE, copy);
  write(SITE, JSON.stringify(run, null, 1) + "\n");
  console.log(`The site now has the network from seed ${run.seed}: generation ${best.generation} ${did(best)}.`);
  console.log(`The one before is kept in ${copy}. To go back to the site's own: git restore ${SITE}`);
};
if (use && existsSync(LATEST) && (asked === undefined || read(LATEST).seed === SEED)) {
  putInSite();
  process.exit(0);
}

console.log(`Training with seed ${SEED}. It takes about a minute; Ctrl+C stops it.`);
const began = Date.now();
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
  if (option("details")) console.log(JSON.stringify(log[g]));
  else if (g % 10 === 0) console.log(`Generation ${g} of ${GENERATIONS}: ${did(r)}`);
  await new Promise(setImmediate); // lets Ctrl+C in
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
// Snapshots, picked by rule from the run above: before any training, the
// first to get anywhere, the first across, one about as quick as a scripted
// average player (scripts/swing/check.mjs), the first across without a fall,
// and the quickest. None is later than the quickest, so it is always the last.
const PLAYER_S = 9.2;
const across = log.filter((l) => l.across);
const best = [...across].sort((a, b) => a.time - b.time)[0];
const early = across.filter((l) => l.generation <= best.generation);
const near = [...early].sort((a, b) => Math.abs(a.time - PLAYER_S) - Math.abs(b.time - PLAYER_S))[0];
const picks = new Set([0]);
for (const l of [log.find((l) => l.progress > 0.2), early[0], near, early.find((l) => l.falls === 0), best]) if (l) picks.add(l.generation);
const snapshots = [...picks].sort((a, b) => a - b).map((g) => ({ ...log[g], unseen: measure(g), weights: kept[g].join(" ") }));
const run = { seed: SEED, generations: GENERATIONS, attempts, weights: WEIGHTS, curve: log.map((l) => [l.progress, l.across ? l.time : 0, l.falls].join(" ")).join(","), snapshots };
mkdirSync("scripts/swing/runs", { recursive: true });
write(LATEST, JSON.stringify(run, null, 1) + "\n");

const site = read(SITE);
const theirs = quickest(site);
const by = best && Math.abs(best.time - theirs.time);
console.log(`
Played:      ${attempts.toLocaleString("en-US")} runs in ${Math.round((Date.now() - began) / 1000)} seconds
Best:        ${best ? `generation ${best.generation}, ${did(best)}` : "no generation got across the name"}
New starts:  ${best ? `finished ${Math.round(snapshots.at(-1).unseen.finishes * unseen.length)} of ${unseen.length} it had never practised` : "not tried"}
On the site: ${JSON.stringify(site) === JSON.stringify(run) ? "this same network, number for number" : `generation ${theirs.generation} of seed ${site.seed}, ${did(theirs)}${best ? `; this one is ${by < 0.05 ? "as quick" : `${by.toFixed(1)} s ${best.time < theirs.time ? "quicker" : "slower"}`}` : ""}`}
Saved:       ${LATEST}${best && !use ? ". To race it on your copy of the site: npm run train -- --use" : ""}`);
if (use) putInSite();
