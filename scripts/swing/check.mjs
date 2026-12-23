// Checks the footer's game without a browser: node scripts/swing/check.mjs
//
// The same presses always give the same run, each network in
// src/data/swing-ai.json does what the file says, the quickest one gets across
// from starts it never trained on, and scripted players (a sharp one, an
// average one and a beginner, each with their own slips) all get across, and
// someone who has learned it by heart can beat the quickest network.

import { readFileSync } from "node:fs";
import { createServer } from "vite";

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error" });
const { newRun, step, letters, FALL_S, STEP } = await vite.ssrLoadModule("/src/lib/swing.ts");
const { decide, WEIGHTS, EVERY } = await vite.ssrLoadModule("/src/lib/swingAi.ts");
await vite.close();
const { snapshots } = JSON.parse(readFileSync("src/data/swing-ai.json", "utf8"));

let failed = false;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
  failed ||= !ok;
};
let seed = 7;
const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(next() || 1e-9)) * Math.cos(2 * Math.PI * next());

/** Plays until across or out of time; `hold(run, n)` is the button. */
const play = (hold, most = 90) => {
  const run = newRun();
  let n = 0;
  while (run.state !== "across" && n < most / STEP) step(run, hold(run, n++));
  return { across: run.state === "across", time: n * STEP, falls: run.falls, x: run.x, y: run.y };
};

const presses = Array.from({ length: 200 }, () => next() < 0.5);
const same = (_, n) => presses[Math.floor(n / 40) % 200];
check("the same presses give the same run", JSON.stringify(play(same)) === JSON.stringify(play(same)));
const none = play(() => false, 5);
check("nothing moves until a press", none.x === letters[0].hook && none.falls === 0);

for (const s of snapshots) {
  const w = s.weights.split(" ").map(Number);
  let hold = false;
  const r = play((run, n) => (hold = n % EVERY === 0 ? decide(w, run) : hold), 24);
  check(`generation ${s.generation} does what the file says`, w.length === WEIGHTS && r.across === s.across && r.falls === s.falls && Math.abs(r.time - s.time) < 0.006, r.across ? `${r.time.toFixed(2)} s, ${r.falls} falls` : "doesn't get across");
}
const last = snapshots.at(-1);
check("the quickest network gets across from 200 starts it never saw", last.unseen.finishes >= 0.95, `${last.unseen.finishes * 100}%, median ${last.unseen.median} s`);

/** A person: lets go somewhere past the bottom of the swing (`goal` degrees,
    give or take `wander`), a reaction late, and presses again after a wait. */
const person = ({ goal, wander, react, wait }) => {
  let hold = false;
  let timer = 48;
  let aim = goal;
  let peak = -90;
  let fell = false;
  return (run) => {
    if (run.state === "fell") {
      if (!fell) timer = Math.round((FALL_S + 0.4) / STEP);
      fell = true;
      hold = false;
      if (timer > 1) timer--;
      return hold;
    }
    fell = false;
    if (timer > 0) {
      if (--timer === 0) {
        hold = !hold;
        aim = goal + gauss() * wander;
        peak = -90;
      }
    } else if (!hold) timer = Math.max(1, Math.round((wait + (gauss() * wait) / 2) / STEP));
    else if (run.hook >= 0) {
      const h = letters[run.hook];
      const at = (Math.atan2(run.x - h.hook, run.y - h.top) * 180) / Math.PI;
      peak = Math.max(peak, at);
      if (run.vx < 0 && at > 0) aim = Math.min(aim, peak * 0.75);
      if (run.vx > 0 && at > aim) timer = Math.max(1, Math.round((react + (gauss() * react) / 2) / STEP));
    }
    return hold;
  };
};
for (const [name, habits] of [
  ["sharp", { goal: 40, wander: 4, react: 0.03, wait: 0.15 }],
  ["average", { goal: 38, wander: 14, react: 0.08, wait: 0.25 }],
  ["beginner", { goal: 35, wander: 28, react: 0.12, wait: 0.35 }],
]) {
  const runs = Array.from({ length: 200 }, () => play(person(habits)));
  const done = runs.filter((r) => r.across).map((r) => r.time).sort((a, b) => a - b);
  const beats = snapshots.filter((s) => s.across).map((s) => `gen ${s.generation} ${Math.round((done.filter((t) => t < s.time).length / 200) * 100)}%`);
  check(`a scripted ${name} player gets across`, done.length >= 190, `${done.length / 2}%, median ${done[done.length >> 1]?.toFixed(1)} s, beats ${beats.join(", ")}`);
}

// The top of the ladder can be beaten by hand: someone who has learned every
// letter by heart (the angle to let go at and the wait after it, found by
// search), sees everything 0.2 s late and is off by 50 ms either way.
const LET_GO = [-9.31, -2.81, -36.29, -38.58, -12.68, -7.91, -37.86, -29.5, 31.53];
const WAIT = [0.37, 0.08, 0.08, 0.21, 0.44, 0.08, 0.08, 0.08, 0.4];
const LATE = 0.2 / STEP;
const SLIP = 0.05 / STEP;
const learned = () => {
  const seen = [];
  let hold = true;
  let timer = 0;
  let slip = gauss() * SLIP;
  return (run) => {
    const on = run.hook;
    seen.push(on < 0 ? null : { on, at: (Math.atan2(run.x - letters[on].hook, run.y - letters[on].top) * 180) / Math.PI });
    const was = seen[Math.max(0, Math.round(seen.length - 1 - LATE - Math.max(1 - LATE, slip)))];
    if (run.state === "fell") {
      hold = false;
      timer = Math.round(LATE);
    } else if (hold && on >= 0 && was?.on === on && was.at > LET_GO[on]) {
      hold = false;
      timer = Math.max(1, Math.round(WAIT[on] / STEP + gauss() * SLIP));
      slip = gauss() * SLIP;
    } else if (!hold && --timer <= 0) hold = true;
    return hold;
  };
};
const best = Array.from({ length: 500 }, () => play(learned(), 30).time);
const wins = best.filter((t) => t < last.time).length / 5;
check(`someone who has it by heart can beat generation ${last.generation}`, wins > 50, `${Math.round(wins)}% of 500 races, median ${best.sort((a, b) => a - b)[250].toFixed(1)} s`);
process.exit(failed ? 1 : 0);
