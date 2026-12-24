// Runner's poses on About's small world (journeyAbout.ts).

import { add } from "../bit";
import * as B from "../body";
import type { Pose, Vec3 } from "../poses";

const flip = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
/** Both arms the same. */
const arms = (uarm: Vec3, farm: Vec3, hand: Vec3 = farm): Pose => ({ uarmL: uarm, farmL: farm, handL: hand, uarmR: flip(uarm), farmR: flip(farm), handR: flip(hand) });

/** Straight up, a fist first. */
export const ROCKET = add(B.PULL, { uarmL: [0.3, -0.95, -0.1], head: [0, 0.94, -0.3] });
/** Up in the air a moment too long, looking at the visitor. */
export const HOVER = add(B.STAND, { ...arms([0.95, -0.1, 0.2], [0.75, 0.6, 0.2], [0.8, 0.4, 0.2]), thighL: [0.2, -0.95, 0.2], shinL: [0.05, -0.9, -0.4], thighR: [-0.2, -0.95, 0.2], shinR: [-0.05, -0.9, -0.4], footL: [0, -0.8, 0.5], footR: [0, -0.8, 0.5] });
/** Lying on the wind (with a pitch forward), looking where he goes. */
export const FLYING = add(B.PULL, { neck: [0, 0.8, -0.5], head: [0, 0.6, -0.8], uarmL: [0.35, -0.93, -0.1], farmL: [0.1, -0.99, 0], shinR: [-0.03, -0.9, -0.42] });

/** Sideways on a board, knees bent, arms out. */
export const SURF = add(B.CROUCH, {
  hips: [0, 0.94, 0.33], spine: [0, 0.96, 0.28], chest: [0.1, 0.98, 0.18], neck: [0, 0.98, 0.1], head: [0, 1, 0],
  uarmL: [0.96, 0.18, 0.12], farmL: [0.9, 0.4, 0.15], handL: [0.8, 0.55, 0],
  uarmR: [-0.96, 0, -0.12], farmR: [-0.95, 0.25, 0], handR: [-0.9, 0.2, 0],
  thighL: [0.55, -0.72, 0.42], shinL: [0.12, -0.96, -0.25],
  thighR: [-0.55, -0.72, 0.42], shinR: [-0.12, -0.96, -0.25],
});

/** On the ground, legs out in front. */
const GROUND = add(B.SIT, { thighL: [0.3, 0.06, 0.95], shinL: [0.12, -0.12, 0.98], footL: [0.15, 0.85, 0.5], thighR: [-0.3, 0.06, 0.95], shinR: [-0.12, -0.12, 0.98], footR: [-0.15, 0.85, 0.5] });
/** Out like a light, chin on his chest. */
export const NODDING = add(GROUND, { hips: [0, 0.97, 0.12], spine: [0, 0.92, 0.35], chest: [0, 0.86, 0.5], neck: [0.05, 0.62, 0.78], head: [0.16, 0.55, 0.82], ...arms([0.3, -0.9, 0.3], [-0.05, -0.55, 0.83]) });
export const TYPING = add(GROUND, { spine: [0, 0.98, 0.14], neck: [0, 0.93, 0.36], head: [0, 0.9, 0.42], ...arms([0.34, -0.75, 0.55], [-0.24, -0.1, 0.96], [-0.15, -0.25, 0.95]) });
export const HANDS_UP = arms([0.75, 0.6, 0.25], [0.1, 0.95, 0.35], [-0.1, 0.9, 0.45]);
export const HANDS_DOWN = arms([0.3, -0.72, 0.62], [-0.35, -0.25, 0.9], [-0.2, -0.3, 0.93]);
/** On his back in the sea, hands behind his head. */
export const AFLOAT = add(GROUND, { hips: [0, 0.6, -0.8], spine: [0, 0.6, -0.8], chest: [0, 0.68, -0.73], neck: [0, 0.85, -0.5], head: [0, 0.95, -0.25], ...arms([0.85, 0.5, -0.15], [-0.5, 0.75, -0.4]), thighR: [-0.2, 0.3, 0.93], shinR: [0.4, -0.2, 0.9] });

// The four feelings, acted for the back row.
export const JOY = add(B.STAND, { neck: [0, 0.98, -0.1], head: [0, 0.96, -0.2], ...arms([0.6, 0.8, 0.1], [0.2, 0.97, 0.1], [0.3, 0.95, 0]), thighL: [0.4, -0.8, 0.45], shinL: [0.15, -0.8, -0.6], thighR: [-0.4, -0.8, 0.45], shinR: [-0.15, -0.8, -0.6] });
export const GLOOM = add(B.STAND, { spine: [0, 0.96, 0.25], chest: [0, 0.9, 0.42], neck: [0.1, 0.8, 0.6], head: [0.2, 0.75, 0.62], ...arms([0.16, -0.97, 0.22], [0.02, -0.98, 0.18]) });
export const RAGE = add(B.STAND, { chest: [0, 0.95, 0.3], neck: [0, 0.85, 0.5], ...arms([0.75, 0.1, 0.65], [-0.1, 0.95, 0.3], [-0.2, 0.95, 0.2]) });
export const FRIGHT = add(B.STAND, { chest: [0, 0.98, -0.2], neck: [0, 0.98, -0.2], ...arms([0.95, 0.25, 0.1], [0.6, 0.8, 0.1], [0.7, 0.7, 0.1]), thighL: [0.5, -0.8, 0.2], shinL: [0.3, -0.92, 0], thighR: [-0.5, -0.8, 0.2], shinR: [-0.3, -0.92, 0] });
