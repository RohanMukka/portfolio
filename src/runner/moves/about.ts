// Runner's poses for the bits in About (journeyAbout.ts). The right hand has
// the line in all of them.

import { add } from "../bit";
import * as B from "../body";
import type { Pose, Vec3 } from "../poses";

/** Knees up and coiled, looking where he's about to go. */
export const COILED = add(B.HANG, {
  neck: [0, 0.98, -0.1],
  head: [0, 0.9, -0.42],
  uarmL: [0.5, -0.6, -0.6],
  farmL: [0.2, -0.7, 0.6],
  thighL: [0.18, -0.1, 0.98],
  shinL: [0.02, -0.92, -0.4],
  thighR: [-0.18, -0.25, 0.95],
  shinR: [-0.02, -0.92, -0.4],
});
/** Straight up, a fist first. */
export const ROCKET = add(B.PULL, { uarmL: [0.3, 0.95, 0.1], farmL: [0, 1, 0.05], handL: [0, 1, 0], head: [0, 0.94, -0.3] });
/** Head against something above, the hand on the line beside it. */
export const BONKED = add(B.HANG, {
  neck: [0.1, 0.95, 0.3],
  head: [0.3, 0.9, 0.3],
  uarmR: [-0.75, 0.5, 0.35],
  farmR: [0.25, 0.95, 0.1],
  uarmL: [0.95, 0.1, 0.1],
  farmL: [0.7, 0.7, 0.1],
  handL: [0.5, 0.8, 0.1],
  thighL: [0.5, -0.6, 0.6],
  shinL: [0.1, -0.9, -0.3],
  thighR: [-0.5, -0.6, 0.6],
  shinR: [-0.1, -0.9, -0.3],
});
/** Nothing left in the arms and legs. */
export const LIMP = add(B.ASLEEP, { uarmL: [0.4, -0.92, 0.05], farmL: [0.1, -0.99, 0.05] });
/** Hung in the air a moment too long, looking at the visitor. */
export const OOPS = add(B.HANG, { uarmL: [0.95, -0.1, 0.2], farmL: [0.75, 0.6, 0.2], handL: [0.8, 0.4, 0.2], thighL: [0.2, -0.95, 0.2], shinL: [0.05, -1, 0], thighR: [-0.2, -0.95, 0.2], shinR: [-0.05, -1, 0] });

const swing = (a: number): Vec3 => [0, -0.75, Math.sin(a) * 1.15];
const bend = (a: number): Vec3 => [0, -0.8, -0.55 + 0.6 * Math.sin(a - 0.9)];
/** Running, side on; `a` goes up by a whole turn every two strides. */
export const run = (a: number): Pose =>
  add(B.HANG, {
    chest: [0, 0.96, 0.25],
    uarmL: [0.25, -0.75, -0.8 * Math.sin(a)],
    farmL: [0.05, 0.1, 0.95],
    thighL: swing(a),
    shinL: bend(a),
    thighR: swing(a + Math.PI),
    shinR: bend(a + Math.PI),
  });
/** Sat on something round, fast asleep. */
export const NODDED_OFF = add(B.ASLEEP, {
  thighL: [0.35, -0.35, 0.86],
  shinL: [0.12, -0.98, 0.1],
  footL: [0.2, -0.6, 0.75],
  thighR: [-0.35, -0.4, 0.84],
  shinR: [-0.12, -0.98, 0.02],
  footR: [-0.2, -0.65, 0.7],
});

/** In a chair that isn't there, a laptop on his knees. */
export const AT_WORK = add(B.LOUNGE, { thighL: [0.18, 0.05, 1], shinL: [0.05, -0.99, 0.1], thighR: [-0.18, 0.05, 1], shinR: [-0.05, -0.99, 0], footR: [-0.05, -0.2, 1], neck: [0, 0.93, 0.36], head: [0, 0.9, 0.42] });
export const HAND_UP = { uarmL: [0.75, 0.6, 0.25] as Vec3, farmL: [0.1, 0.95, 0.35] as Vec3, handL: [-0.1, 0.9, 0.45] as Vec3 };
export const HAND_DOWN = { uarmL: [0.3, -0.72, 0.62] as Vec3, farmL: [-0.35, -0.25, 0.9] as Vec3, handL: [-0.2, -0.3, 0.93] as Vec3 };

// The four feelings, acted for the back row.
export const JOY = add(B.HANG, { neck: [0, 0.98, -0.1], head: [0, 0.96, -0.2], uarmL: [0.6, 0.8, 0.1], farmL: [0.2, 0.97, 0.1], handL: [0.3, 0.95, 0], thighL: [0.5, -0.35, 0.75], shinL: [0.1, -0.7, -0.7], thighR: [-0.5, -0.35, 0.75], shinR: [-0.1, -0.7, -0.7] });
export const GLOOM = add(B.ASLEEP, { neck: [0.1, 0.92, 0.38], head: [0.25, 0.9, 0.36], uarmL: [0.12, -0.98, 0.2] });
export const RAGE = add(B.HANG, { chest: [0, 0.95, 0.3], neck: [0, 0.85, 0.5], uarmL: [0.75, 0.1, 0.65], farmL: [-0.1, 0.95, 0.3], handL: [-0.2, 0.95, 0.2], thighL: [0.3, -0.5, 0.8], shinL: [0.05, -0.95, -0.2] });
export const FRIGHT = add(B.HANG, { chest: [0, 0.98, -0.2], neck: [0, 0.98, -0.2], uarmL: [0.95, 0.25, 0.1], farmL: [0.6, 0.8, 0.1], handL: [0.7, 0.7, 0.1], thighL: [0.65, -0.72, 0.25], shinL: [0.5, -0.85, 0.1], thighR: [-0.65, -0.72, 0.25], shinR: [-0.5, -0.85, 0.1] });
