// What Runner gets up to in the footer's city when he isn't swinging: each
// act is a list of beats (src/runner/beats.ts). x and y are in his heights,
// from where he stood.

import { into, linear, outOf, over, play, type Beat, type Moment } from "../../runner/beats";
import { POSES, type Pose } from "../../runner/poses";

export type Act = {
  beats: Beat[];
  /** Sitting on what he stood on, from this second on. */
  sits?: number;
  /** He stays as the last beat leaves him. */
  stays?: boolean;
};
export type ActMoment = Moment & { sitting: boolean };

const legs: Pose = { thighL: [0.24, -0.97, 0.06], shinL: [0.1, -0.99, -0.06], thighR: [-0.2, -0.97, -0.02], shinR: [-0.1, -0.99, -0.04] };
const wide: Pose = { thighL: [0.5, -0.86, 0.1], shinL: [0.22, -0.97, -0.08], thighR: [-0.5, -0.86, 0.1], shinR: [-0.22, -0.97, -0.08] };

/** Flat against something, like a star. */
export const STAR: Pose = { uarmL: [0.8, 0.6, 0.05], farmL: [0.62, 0.78, 0.05], uarmR: [-0.8, 0.55, 0.05], farmR: [-0.72, 0.7, 0.05], thighL: [0.62, -0.78, 0.05], shinL: [0.52, -0.85, 0], thighR: [-0.55, -0.83, 0.05], shinR: [-0.62, -0.78, 0] };
const SLIPPING: Pose = { ...STAR, uarmL: [0.35, 0.93, 0.05], farmL: [0.3, 0.95, 0.05], uarmR: [-0.3, 0.95, 0.05], farmR: [-0.36, 0.93, 0.05], thighL: [0.3, -0.95, 0.05], shinL: [0.2, -0.97, 0], thighR: [-0.25, -0.96, 0.05], shinR: [-0.3, -0.95, 0] };
const CROUCH = POSES.land;
const STARTLED: Pose = { chest: [0, 0.98, -0.2], uarmL: [0.75, 0.62, 0.2], farmL: [0.5, 0.86, 0.1], uarmR: [-0.75, 0.62, 0.2], farmR: [-0.5, 0.86, 0.1], thighL: [0.55, -0.6, 0.5], shinL: [0.3, -0.9, -0.3], thighR: [-0.55, -0.6, 0.5], shinR: [-0.3, -0.9, -0.3] };
/** The right arm up to the sky, hip out; then down across. */
const POINT_UP: Pose = { ...wide, hips: [0.14, 0.99, 0], chest: [-0.1, 0.99, 0.05], uarmR: [-0.68, 0.72, 0.1], farmR: [-0.6, 0.8, 0.1], handR: [-0.6, 0.8, 0.1], uarmL: [0.78, -0.55, -0.3], farmL: [-0.62, -0.6, 0.5] };
const POINT_DOWN: Pose = { ...wide, hips: [-0.16, 0.98, 0.05], chest: [0.12, 0.97, 0.18], uarmR: [0.05, -0.75, 0.66], farmR: [0.62, -0.74, 0.25], handR: [0.62, -0.74, 0.25], uarmL: [0.78, -0.55, -0.3], farmL: [-0.62, -0.6, 0.5] };
const FOLDED: Pose = { ...legs, chest: [0, 0.99, -0.1], uarmL: [0.5, -0.74, 0.42], farmL: [-0.86, 0.22, 0.46], uarmR: [-0.5, -0.7, 0.48], farmR: [0.86, 0.12, 0.5] };
const ON_HEAD: Pose = { uarmL: [0.75, 0.6, 0.25], farmL: [0.25, 0.93, 0.25], uarmR: [-0.75, 0.6, 0.25], farmR: [-0.25, 0.93, 0.25], thighL: [0.82, -0.52, 0.15], shinL: [0.45, -0.85, -0.25], thighR: [-0.82, -0.52, -0.15], shinR: [-0.2, -0.9, 0.35] };
const SLUMP: Pose = { ...legs, spine: [0, 0.95, 0.3], chest: [0, 0.88, 0.48], neck: [0, 0.7, 0.72], head: [0, 0.78, 0.62], uarmL: [0.22, -0.97, 0.12], farmL: [0.05, -0.98, 0.2], uarmR: [-0.22, -0.97, 0.12], farmR: [-0.05, -0.98, 0.2] };
const KICK: Pose = { ...SLUMP, hips: [0, 0.98, -0.16], thighR: [-0.12, -0.72, 0.68], shinR: [-0.06, -0.8, 0.6], thighL: [0.12, -0.99, -0.05] };
const ASLEEP: Pose = { ...POSES.sit, spine: [0.05, 0.97, 0.22], chest: [0.08, 0.93, 0.36], neck: [0.18, 0.72, 0.68], head: [0.26, 0.74, 0.62], uarmL: [0.2, -0.95, 0.2], farmL: [-0.1, -0.8, 0.6], uarmR: [-0.2, -0.95, 0.2], farmR: [0.1, -0.8, 0.6] };
const YAWN: Pose = { ...POSES.sit, chest: [0, 0.98, -0.2], neck: [0, 0.93, -0.3], uarmL: [0.75, 0.6, 0.1], farmL: [0.1, 0.99, -0.1], uarmR: [-0.75, 0.6, 0.1], farmR: [-0.1, 0.99, -0.1] };
const COME: Pose = { ...wide, chest: [0, 0.97, 0.22], uarmR: [-0.3, -0.25, 0.92], farmR: [0, 0.2, 0.98], handR: [0, -0.1, 1], uarmL: [0.72, -0.62, -0.3], farmL: [-0.5, -0.7, 0.5] };
const ON: Pose = { ...COME, farmR: [0.05, 0.85, 0.52], handR: [0.05, 0.7, -0.6] };
const EMBARRASSED: Pose = { ...legs, chest: [0.05, 0.98, 0.15], neck: [0.1, 0.95, 0.25], uarmR: [-0.72, 0.35, 0.45], farmR: [0.62, 0.72, -0.2], uarmL: [0.4, -0.9, 0.1], farmL: [0.05, -0.95, 0.3] };

const stars = (t: number): Beat["props"] => [{ id: "stars", at: "head", offset: [0, 0.27, 0], scale: 0.2, t: t / 7 }];

/** Comes down on his feet and folds up like an accordion. 0.75 s. */
export const FLOP: Act = {
  beats: [
    { at: 0, pose: CROUCH, squash: 0.32, face: "effort" },
    { at: 0.16, squash: 0.24, ease: outOf },
    { at: 0.34, pose: STARTLED, squash: 1.35, y: 0.12, face: "dizzy", ease: outOf, props: stars(0) },
    { at: 0.5, pose: SLUMP, squash: 0.86, y: 0, roll: 0.12, ease: into, props: stars(1.5) },
    { at: 0.62, squash: 1, roll: -0.12, props: stars(3) },
    { at: 0.75, roll: 0.06, props: stars(4.5) },
  ],
};

/** Over first: he dances, and ends on his head. */
export const WON: Act = {
  stays: true,
  beats: [
    { at: 0, pose: CROUCH, squash: 0.72, face: "happy", yaw: 0.4 },
    { at: 0.22, pose: STARTLED, y: 0.32, squash: 1.1, ease: outOf, yaw: 0 },
    { at: 0.42, pose: CROUCH, y: 0, squash: 0.85, ease: into, face: "cool" },
    { at: 0.6, pose: POINT_UP, squash: 1, yaw: -0.3, ease: over, mark: "♪" },
    { at: 0.86, pose: POINT_DOWN, ease: over, mark: "♪" },
    { at: 1.12, pose: POINT_UP, ease: over, mark: "♪" },
    { at: 1.38, pose: POINT_DOWN, ease: over, mark: "♪" },
    { at: 1.62, pose: CROUCH, yaw: 0, face: "effort" },
    { at: 1.95, pose: ON_HEAD, pitch: Math.PI, ease: into },
    { at: 3.15, yaw: Math.PI * 6, ease: outOf },
    { at: 3.45, pose: CROUCH, pitch: Math.PI * 2, squash: 0.85 },
    { at: 3.75, pose: FOLDED, squash: 1, yaw: Math.PI * 6 - 0.35, face: "cool", ease: over },
  ],
};
/** Second over. He kicks at the dots, and hangs his head. */
export const LOST: Act = {
  stays: true,
  beats: [
    { at: 0, pose: CROUCH, squash: 0.75, face: "shocked", yaw: 0.6 },
    { at: 0.3, pose: POSES.stand, squash: 1, yaw: 0.1 },
    { at: 0.7, pose: SLUMP, face: "sad", yaw: -0.3 },
    { at: 1.3, mark: "…" },
    { at: 1.5, pose: { ...SLUMP, thighR: [-0.16, -0.9, -0.4], shinR: [-0.08, -0.8, -0.6] }, face: "angry" },
    { at: 1.64, pose: KICK, ease: into },
    { at: 2.1, pose: SLUMP, face: "sad" },
  ],
};
/** The AI, there first: a dance, a yawn, and off to sleep. */
export const WAITED: Act = {
  stays: true,
  sits: 1.75,
  beats: [
    { at: 0, pose: CROUCH, squash: 0.75, yaw: 0.2, face: "happy" },
    { at: 0.3, pose: POINT_UP, squash: 1, ease: over, yaw: -0.3, face: "cool" },
    { at: 0.58, pose: POINT_DOWN, ease: over },
    { at: 0.86, pose: POINT_UP, ease: over },
    { at: 1.14, pose: POINT_DOWN, ease: over },
    { at: 1.75, pose: POSES.sit, yaw: -0.45, face: "calm" },
    { at: 2.6 },
    { at: 3, pose: YAWN, face: "asleep" },
    { at: 3.6 },
    { at: 4.2, pose: ASLEEP, mark: "zzz" },
  ],
};

/** Clicked: he jumps out of his skin, and looks who that was. */
export const JUMPS: Act = {
  beats: [
    { at: 0, pose: POSES.stand, face: "shocked", yaw: 0.2 },
    { at: 0.18, pose: STARTLED, y: 0.55, squash: 1.3, ease: outOf, mark: "!", yaw: 0 },
    { at: 0.42, pose: CROUCH, y: 0, squash: 0.7, ease: into, mark: "!" },
    { at: 0.62, pose: POSES.stand, squash: 1, ease: over, yaw: -0.5, mark: "!" },
    { at: 1, yaw: 0.4, mark: "?" },
    { at: 1.4, yaw: 0, face: "angry", mark: "?" },
    { at: 1.8, pose: FOLDED },
    { at: 2.8 },
    { at: 3.2, pose: POSES.stand, face: "calm" },
  ],
};
/** Clicked again: all right then, a dance. */
export const DANCES: Act = {
  beats: [
    { at: 0, pose: POSES.stand, face: "happy", yaw: 0 },
    ...[0.3, 0.86, 1.42].flatMap((at): Beat[] => [
      { at, pose: POINT_UP, face: "cool", yaw: -0.3, ease: over, mark: "♪" },
      { at: at + 0.28, pose: POINT_DOWN, ease: over, mark: "♪" },
    ]),
    { at: 2, pose: CROUCH, yaw: 0, mark: "♪" },
    { at: 2.7, pose: STARTLED, yaw: Math.PI * 4, y: 0.25, ease: linear },
    { at: 2.95, pose: CROUCH, y: 0, squash: 0.8, ease: into, face: "dizzy" },
    { at: 3.2, pose: POSES.stand, squash: 1, roll: 0.14, props: stars(0) },
    { at: 3.5, roll: -0.14, props: stars(3) },
    { at: 3.8, roll: 0.08, props: stars(6) },
    { at: 4.1, roll: 0, props: stars(9) },
    { at: 4.3, face: "calm" },
  ],
};
/** Once more: off the letter altogether, `drop` heights down to the street. */
export const TOPPLES = (drop: number): Act => ({
  beats: [
    { at: 0, pose: POSES.stand, face: "shocked", yaw: 0.3, mark: "!" },
    { at: 0.25, pose: STARTLED, y: 0.3, ease: outOf, mark: "!" },
    // For a moment nothing happens.
    { at: 0.75, pose: POSES.fall, y: 0.34, yaw: 0, mark: "!?" },
    { at: 1.15, pose: { ...STARTLED, uarmL: [0.3, 0.95, 0], uarmR: [-0.3, 0.95, 0], thighL: [0.2, -0.97, 0.1], thighR: [-0.2, -0.97, 0.1] }, y: -drop, squash: 1.45, ease: into },
    { at: 1.2, pose: CROUCH, squash: 0.24, ease: linear, face: "effort" },
    { at: 1.75 },
    { at: 1.95, pose: STARTLED, y: -drop + 0.15, squash: 1.35, ease: outOf, face: "dizzy", props: stars(0) },
    { at: 2.12, pose: SLUMP, y: -drop, squash: 0.9, roll: 0.14, ease: into, props: stars(1.5) },
    { at: 2.5, squash: 1, roll: -0.14, props: stars(5) },
    { at: 2.9, roll: 0.08, props: stars(9) },
    { at: 3.1, pose: POSES.stand, roll: 0, face: "calm" },
  ],
});
/** Nobody has done anything for a while. */
export const DOZES: Act = {
  stays: true,
  sits: 0.55,
  beats: [
    { at: 0, pose: POSES.stand, yaw: 0.3 },
    { at: 0.55, pose: POSES.sit, yaw: -0.4 },
    { at: 1.4 },
    { at: 1.9, pose: YAWN, face: "asleep" },
    { at: 2.5 },
    { at: 3.2, pose: ASLEEP },
    { at: 3.4, mark: "z" },
    { at: 3.9, mark: "zz" },
    { at: 4.4, mark: "zzz" },
  ],
};
/** The pointer is over the button: come on, then. */
export const DARES: Act = {
  stays: true,
  beats: [
    { at: 0, pose: POSES.stand, yaw: -0.3 },
    { at: 0.25, pose: COME, yaw: -1, face: "wink", ease: over },
    { at: 0.45, pose: ON },
    { at: 0.62, pose: COME },
    { at: 0.8, pose: ON },
    { at: 1, pose: COME },
    { at: 1.4, pose: FOLDED, yaw: -0.7, face: "cool", ease: over },
  ],
};
/** Flat on the front of a letter, seen from behind; then the slow slide. */
export const SPLATS: Act = {
  beats: [
    { at: 0, pose: STAR, yaw: Math.PI, squash: 0.8, face: "dizzy" },
    { at: 0.14, squash: 1.12, ease: outOf },
    { at: 0.24, squash: 1 },
    { at: 0.62 },
    { at: 1.35, pose: SLIPPING, y: -0.62, ease: into },
    { at: 1.5, y: -0.66 },
  ],
};
/** Made it, after all that. Nobody saw, surely. */
export const ARRIVES: Act = {
  beats: [
    { at: 0, pose: CROUCH, squash: 0.75, yaw: 0.5, face: "effort" },
    { at: 0.3, pose: POSES.stand, squash: 1, ease: over, yaw: 0.1 },
    { at: 0.7, pose: EMBARRASSED, yaw: -0.15, face: "blink", mark: "sweat" },
    { at: 1.7, face: "wink", mark: "sweat" },
    { at: 2.1, pose: POSES.stand, yaw: 0, face: "calm" },
  ],
};

export const length = (a: Act) => a.beats[a.beats.length - 1].at;
export const at = (a: Act, t: number): ActMoment => ({ ...play(a.beats, t), sitting: a.sits !== undefined && t >= a.sits - 0.2 });
