// What a stop's bit is made of, shared by journeyAbout.ts and journeySkills.ts.

import type { Drawn } from "./director";
import type { Pose, Vec3 } from "./poses";

/** How Runner is, at a moment of a stop's bit. What he wears, holds and shows
    goes to the director as it is. */
export type Bit = Pick<Drawn, "face" | "props" | "mark" | "squash" | "lines" | "behind"> & {
  pose: Pose;
  yaw: number;
  /** Down from the resting place, in heights. */
  drop?: number;
  /** Turns the whole body (radians). */
  roll?: number;
  /** Forward, head over heels (radians). */
  pitch?: number;
  /** Off his place, in heights: up, and to the right. */
  up?: number;
  over?: number;
  /** In Skills: somewhere else on his ring, sitting on it, or on a line from
      the top of the window. */
  spot?: { deg: number; to?: number; across?: number };
  seat?: boolean;
  hoist?: boolean;
  /** 0 to 1, how far into a run he is: then his feet have to keep up with
      the ground, and his pose is hardly eased. */
  running?: number;
  /** Still doing something (otherwise he's still by STILL). */
  busy?: boolean;
};

/** Every bit is still by this many seconds. */
export const STILL = 2.7;
/** 1 through a bit, easing to 0 as it comes to rest. */
export const ending = (t: number) => 1 - smooth(STILL - 0.7, STILL, t);

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const add = (pose: Pose, more: Pose): Pose => ({ ...pose, ...more });
export const wag = (v: Vec3, x: number, y: number, z: number): Vec3 => [v[0] + x, v[1] + y, v[2] + z];
