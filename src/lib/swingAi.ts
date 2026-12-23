// The AI in the footer's race: what it sees, and one small network that says
// hold or let go. It has the player's one control and the player's rules
// (swing.ts), and sees only what's on screen: where the runner is, how he's
// moving, his line, and the next two letters.

import { LAST, letters, target, type Run } from "./swing";

export const SEES = 11;
export const HIDDEN = 16;
export const WEIGHTS = (SEES + 1) * HIDDEN + HIDDEN + 1;
/** It decides 30 times a second: every fourth step of the physics. */
export const EVERY = 4;

const sees = new Float64Array(SEES);
const look = (run: Run) => {
  const k = run.hook >= 0 ? run.hook : letters.findIndex((l) => l.hook > run.x + 14);
  const near = letters[k < 0 ? LAST : k];
  const next = letters[Math.min(LAST, (k < 0 ? LAST : k) + 1)];
  sees[0] = run.hook >= 0 ? 1 : -1;
  sees[1] = run.state === "ready" ? 1 : -1;
  sees[2] = target(run) >= 0 ? 1 : -1;
  sees[3] = run.vx / 150;
  sees[4] = run.vy / 150;
  sees[5] = run.y / 80 + 1.2;
  sees[6] = (near.hook - run.x) / 80;
  sees[7] = (near.top - run.y) / 80;
  sees[8] = (next.hook - run.x) / 160;
  sees[9] = (next.top - run.y) / 80;
  sees[10] = run.line / 100;
};

/** Hold (true) or let go. */
export const decide = (weights: ArrayLike<number>, run: Run): boolean => {
  look(run);
  let at = 0;
  const end = (SEES + 1) * HIDDEN;
  let out = weights[end + HIDDEN];
  for (let h = 0; h < HIDDEN; h++) {
    let sum = weights[at++];
    for (let i = 0; i < SEES; i++) sum += weights[at++] * sees[i];
    out += Math.tanh(sum) * weights[end + h];
  }
  return out > 0;
};
