// How Runner holds himself in Credentials (scenes/credentials.ts).

import { add, smooth } from "../bit";
import * as B from "../body";
import type { Pose, Vec3 } from "../poses";

/** How many rolls of paper the pile takes (props/diplomas.ts), and how long
    they're in the air when he loses it (props/spill.ts). */
export const MOST = 6;
export const SPILL_S = 0.95;

/** On his hands, `t` seconds after getting there; legs still when `still` is 1. */
export const HANDSTAND = (t: number, still: number): Pose => {
  const w = 1 - still;
  const a = t * 9;
  return add(B.STAND, {
    uarmR: [-0.2, 0.98, 0.05],
    farmR: [-0.04, 1, 0.02],
    handR: [0, 1, 0],
    uarmL: [0.2, 0.98, 0.05],
    farmL: [0.04, 1, 0.02],
    handL: [0, 1, 0],
    neck: [0, 0.94, -0.3],
    head: [0, 0.92, -0.38],
    thighL: [0.3 + 0.25 * w, -0.9, 0.35 + 0.6 * w * Math.sin(a)],
    shinL: [0.15, -0.9, -0.35 - 0.3 * w],
    thighR: [-0.3 - 0.25 * w, -0.9, -0.3 - 0.6 * w * Math.sin(a)],
    shinR: [-0.12, -0.75, -0.6],
  });
};
export const STAR: Pose = { uarmL: [0.85, 0.5, 0], farmL: [0.8, 0.6, 0], handL: [0.8, 0.6, 0], uarmR: [-0.85, 0.5, 0], farmR: [-0.8, 0.6, 0], handR: [-0.8, 0.6, 0], thighL: [0.6, -0.8, 0.05], shinL: [0.55, -0.83, 0], thighR: [-0.6, -0.8, 0.05], shinR: [-0.55, -0.83, 0] };
export const HUG: Pose = { uarmL: [0.42, -0.86, 0.3], farmL: [-0.12, -0.12, 0.98], handL: [-0.3, 0.05, 0.95], uarmR: [-0.42, -0.86, 0.3], farmR: [0.12, -0.12, 0.98], handR: [0.3, 0.05, 0.95] };
export const DAZED = add(B.SIT, { chest: [0, 0.94, 0.34], thighL: [0.45, 0.02, 0.9], shinL: [0.4, -0.2, 0.9], thighR: [-0.45, 0.02, 0.9], shinR: [-0.4, -0.2, 0.9] });
export const UP = add(B.STAND, { uarmR: [-0.1, 1, 0.1], farmR: [0.02, 1, 0.05], handR: [0, 1, 0], uarmL: [0.4, -0.9, -0.2], farmL: [0.2, -0.95, -0.2], thighL: [0.12, -0.75, 0.6], shinL: [0.05, -0.8, -0.6], footL: [0, -0.9, 0.3], footR: [0, -1, 0.1] });

/** Running, `a` radians through his stride, `hard` 0 → 1. */
export const run = (a: number, hard: number, arms: boolean): Pose => {
  const leg = (o: number): Vec3 => [0, -0.8, 0.12 + Math.sin(a + o) * (0.35 + 0.65 * hard)];
  const shin = (o: number): Vec3 => [0, -0.8, -0.35 - 0.3 * hard + (0.35 + 0.35 * hard) * Math.sin(a + o - 0.9)];
  const swing = Math.sin(a) * (0.4 + 0.5 * hard);
  const pose = add(B.STAND, {
    hips: [0, 0.98, 0.1 + 0.12 * hard],
    spine: [0, 0.97, 0.16 * hard],
    chest: [0, 0.96, 0.05 + 0.22 * hard],
    neck: [0, 0.99, 0.1],
    head: [0, 1, 0.05],
    thighL: leg(0),
    shinL: shin(0),
    footL: [0.05, -0.45, 0.88],
    thighR: leg(Math.PI),
    shinR: shin(Math.PI),
    footR: [-0.05, -0.45, 0.88],
  });
  if (!arms) return pose;
  // Hard pressed, the arms stop helping and go round.
  const w = smooth(0.55, 0.9, hard);
  const m = (x: Vec3, y: Vec3): Vec3 => [x[0] + (y[0] - x[0]) * w, x[1] + (y[1] - x[1]) * w, x[2] + (y[2] - x[2]) * w];
  const round = (side: number): Vec3 => [side * 0.9, 0.8 * Math.sin(a * 0.8 * side), 0.6 * Math.cos(a * 0.8)];
  return add(pose, {
    uarmL: m([0.3, -0.75, -swing], round(1)),
    farmL: m([0.05, -0.15, 0.9], round(1)),
    uarmR: m([-0.3, -0.75, swing], round(-1)),
    farmR: m([-0.05, -0.15, 0.9], round(-1)),
  });
};
/** Limp, in the drum. */
export const limp = (a: number): Pose =>
  add(B.TUCK, {
    uarmL: [0.8, 0.5 * Math.sin(a), 0.5],
    farmL: [0.6, 0.7 * Math.sin(a - 0.8), 0.4],
    uarmR: [-0.8, 0.5 * Math.cos(a), 0.4],
    farmR: [-0.6, 0.7 * Math.cos(a - 0.8), 0.5],
    thighL: [0.4, -0.3 + 0.4 * Math.cos(a), 0.8],
    shinL: [0.2, -0.7, 0.5 * Math.sin(a)],
    thighR: [-0.4, -0.3 - 0.4 * Math.cos(a), 0.7],
    shinR: [-0.2, -0.7, -0.5 * Math.sin(a)],
  });
