// The rules of the footer's game (src/sections/skyline): swing on a line
// across ROHAN MUKKA, from the R to the last A, with one control: hold to
// swing, let go to fly. Nothing here draws or touches the page, and time
// moves in fixed steps, so the player, the AI and its training
// (scripts/swing/train.mjs) all play by exactly the same rules.
//
// Lengths are in units: the world is 1,000 wide, y points down, and the
// ground is at 0.

export const STEP = 1 / 120;
export const WIDTH = 1000;

const MARGIN = 30;
const GAP = 14.6;
const SPACE = 39.2;
// Each letter: its width, its height, and where along its top a line holds.
const LETTERS: [string, number, number, number][] = [
  ["R", 66.7, 145, 0.36],
  ["O", 78.5, 165, 0.5],
  ["H", 71.7, 138, 0.87],
  ["A", 81.3, 158, 0.5],
  ["N", 67.8, 143, 0.89],
  ["M", 94.7, 156, 0.15],
  ["U", 69.5, 136, 0.13],
  ["K", 71.7, 165, 0.15],
  ["K", 71.7, 146, 0.15],
  ["A", 81.3, 160, 0.5],
];

export type Letter = { name: string; hook: number; top: number };
export const letters: Letter[] = [];
{
  let x = MARGIN;
  LETTERS.forEach(([name, width, height, hold], i) => {
    if (i === 5) x += SPACE;
    letters.push({ name, hook: x + width * hold, top: -height });
    x += width + GAP;
  });
}
export const LAST = letters.length - 1;

const GRAVITY = 160;
const DRAG = 0.032;
/** How far a line reaches. */
export const LONGEST = 170;
/** It reels in fast until he'd clear the ground, then a little more. */
const REEL_FAST = 136;
const REEL = 10;
const CLEAR = 46;
const SHORTEST = 72;
const FASTEST = 156;
/** Letting go gives a small kick, so a good release is felt. */
const KICK = 1.05;
/** Swinging forwards on a tight line he works it a little, as on a swing. */
const WORK = 32;
/** His hips above whatever he stands on. */
export const HIPS = 27;
/** What a fall costs, in seconds. */
export const FALL_S = 1.5;

export type Run = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** ready: on a letter, waiting for a press. fell: about to be put back. */
  state: "ready" | "going" | "fell" | "across";
  /** The letter the line holds, or -1. */
  hook: number;
  line: number;
  /** Whether the line is pulling. */
  tight: boolean;
  held: boolean;
  /** The last letter he got past, where a fall puts him back. (Not the one
      he was reaching for: then falling would be a short cut.) */
  on: number;
  falls: number;
  /** Steps since the first press. */
  steps: number;
  /** Steps in this state. */
  since: number;
};

export const newRun = (): Run => ({ x: letters[0].hook, y: letters[0].top - HIPS, vx: 0, vy: 0, state: "ready", hook: -1, line: 0, tight: false, held: false, on: 0, falls: 0, steps: 0, since: 0 });
export const seconds = (run: Run) => run.steps * STEP;

/** The letter a press would catch: the nearest one ahead, or -1. */
export const target = (run: Run) => {
  const k = letters.findIndex((l) => l.hook > run.x + 14);
  if (k < 0) return -1;
  return Math.hypot(letters[k].hook - run.x, letters[k].top - run.y) <= LONGEST ? k : -1;
};

const enter = (run: Run, state: Run["state"]) => {
  run.state = state;
  run.since = 0;
};

/** One step of STEP seconds, with the button held or not. */
export const step = (run: Run, hold: boolean) => {
  if (run.state === "across") return;
  const pressed = hold && !run.held;
  run.held = hold;
  run.since++;
  if (run.steps || pressed) run.steps++;

  if (run.state === "fell") {
    if (run.since * STEP < FALL_S) return;
    run.x = letters[run.on].hook;
    run.y = letters[run.on].top - HIPS;
    run.vx = run.vy = 0;
    run.held = true; // a press held through the fall doesn't count
    enter(run, "ready");
    return;
  }
  if (run.state === "ready") {
    if (!pressed) return;
    // Off the edge with a hop, and the line follows if it's still held.
    run.vx = 84;
    run.vy = -76;
    enter(run, "going");
  }

  if (!hold && run.hook >= 0) {
    run.hook = -1;
    run.vx *= KICK;
    run.vy *= KICK;
  } else if (hold && run.hook < 0) {
    const k = target(run);
    if (k >= 0) {
      run.hook = k;
      run.tight = false;
      run.line = Math.hypot(letters[k].hook - run.x, letters[k].top - run.y);
    }
  }

  run.vy += GRAVITY * STEP;
  run.vx -= run.vx * DRAG * STEP;
  run.vy -= run.vy * DRAG * STEP;
  const speed = Math.hypot(run.vx, run.vy);
  if (speed > FASTEST) {
    run.vx *= FASTEST / speed;
    run.vy *= FASTEST / speed;
  }
  run.x += run.vx * STEP;
  run.y += run.vy * STEP;

  if (run.hook >= 0) {
    // The line only pulls: past its length he's drawn back onto its circle
    // and loses the speed that was stretching it.
    const { hook, top } = letters[run.hook];
    const safe = -top - CLEAR;
    run.line = Math.max(SHORTEST, run.line - (run.line > safe ? REEL_FAST : REEL) * STEP);
    const dx = run.x - hook;
    const dy = run.y - top;
    const d = Math.hypot(dx, dy) || 1;
    if (d > run.line) {
      const nx = dx / d;
      const ny = dy / d;
      run.x = hook + nx * run.line;
      run.y = top + ny * run.line;
      const out = run.vx * nx + run.vy * ny;
      if (out > 0) {
        // Speed along the circle; as it first goes tight, most of the fall
        // turns into swing instead of being lost.
        let round = run.vx * ny - run.vy * nx;
        if (!run.tight) round = (round < -16 ? -1 : 1) * Math.max(Math.abs(round), 0.92 * Math.hypot(run.vx, run.vy));
        run.tight = true;
        if (round > 0 && ny > 0) round += WORK * STEP;
        run.vx = round * ny;
        run.vy = -round * nx;
      }
    }
  }

  while (run.on < LAST - 1 && run.x > letters[run.on + 1].hook && run.y < -HIPS) run.on++;

  // Over the last A, or caught by its line: he's there.
  const end = letters[LAST];
  if (run.x >= end.hook - 34 && run.y < end.top + 60) enter(run, "across");
  else if (run.y > -HIPS * 0.6 || run.x > WIDTH || run.x < -60) {
    run.falls++;
    run.hook = -1;
    enter(run, "fell");
  }
};

/** How far across he is, 0 to 1. */
export const progress = (run: Run) => (run.state === "across" ? 1 : Math.min(0.99, Math.max(0, (Math.max(run.x, letters[run.on].hook) - letters[0].hook) / (letters[LAST].hook - letters[0].hook))));
