// How Runner holds himself while a visitor plays with him. Every bone is
// named in each, so any two mix cleanly.

import * as B from "../body";
import { mix, type Pose, type Vec3 } from "../poses";

/** Where he can be picked up. */
export type Hold = "scruff" | "handL" | "handR" | "footL" | "footR";

const clamp1 = (v: number) => Math.min(1, Math.max(-1, v));
const legs = (swing: number, kick: number, lag: number): Pose => ({
  thighL: [0.16 + lag, -0.95, 0.12 + swing + kick * 0.7],
  shinL: [0.06 + lag * 1.6, -0.92, -0.3 + swing * 0.5 - Math.max(0, -kick) * 0.8],
  footL: [0.05, -0.85, 0.5],
  thighR: [-0.16 + lag, -0.95, 0.12 + swing - kick * 0.7],
  shinR: [-0.06 + lag * 1.6, -0.92, -0.3 + swing * 0.5 - Math.max(0, kick) * 0.8],
  footR: [-0.05, -0.85, 0.5],
});

/** Picked up. `kick` is a beat from -1 to 1 for the legs, `flap` the same for
    the arms, `lag` how far whatever hangs trails behind the swing. */
export const held = (by: Hold, kick: number, flap: number, lag: number): Pose => {
  const l = clamp1(lag);
  if (by === "scruff")
    return {
      ...B.HANG,
      hips: [0, 0.98, 0.16], spine: [0, 0.97, 0.2], chest: [0, 0.98, 0.12], neck: [0, 0.94, 0.3], head: [0, 0.98, 0.16],
      uarmL: [0.72 + l * 0.5, -0.3 + flap * 0.55, 0.3], farmL: [0.4 + l, -0.55 + flap * 0.6, 0.5], handL: [0.3 + l, -0.8 + flap * 0.4, 0.4],
      uarmR: [-0.72 + l * 0.5, -0.3 - flap * 0.55, 0.3], farmR: [-0.4 + l, -0.55 - flap * 0.6, 0.5], handR: [-0.3 + l, -0.8 - flap * 0.4, 0.4],
      ...legs(0.1, kick, l * 0.6),
    };
  if (by === "handL" || by === "handR") {
    const up = by === "handR" ? -1 : 1;
    const hand: Pose = {
      uarmR: [-0.3, 0.94, 0.12], farmR: [0.1, 0.99, 0.06], handR: [0.05, 1, 0],
      uarmL: [0.6 + l * 0.5, -0.6 + flap * 0.5, 0.2], farmL: [0.35 + l, -0.75 + flap * 0.5, 0.35], handL: [0.2 + l, -0.9, 0.3],
    };
    const arms: Pose = up < 0 ? hand : Object.fromEntries(Object.entries(hand).map(([bone, [x, y, z]]) => [bone.replace(/[LR]$/, (s) => (s === "L" ? "R" : "L")), [-x + (y < 0 ? l : 0), y, z]]));
    return { ...B.HANG, ...arms, ...legs(0.05, kick, l * 0.6) };
  }
  // Upside down: in his own space everything loose falls towards his head.
  const loose: Pose = {
    hips: [0, 1, 0.05], spine: [0, 0.99, 0.12], chest: [0, 0.99, 0.1], neck: [0, 1, -0.05], head: [0, 1, -0.1],
    uarmL: [0.42 - l * 0.5, 0.86 + flap * 0.2, 0.2], farmL: [0.16 - l, 0.96, 0.15 + flap * 0.4], handL: [0.1 - l, 0.98, 0.1],
    uarmR: [-0.42 - l * 0.5, 0.86 - flap * 0.2, 0.2], farmR: [-0.16 - l, 0.96, 0.15 - flap * 0.4], handR: [-0.1 - l, 0.98, 0.1],
  };
  const straight: Vec3 = [0.02, -1, 0];
  const bent = (side: number) => ({ thigh: [side * 0.55 - l * 0.4, -0.5 + kick * 0.3, 0.6 + kick * 0.3] as Vec3, shin: [side * 0.2 - l * 0.6, 0.1 + kick * 0.5, 0.75] as Vec3, foot: [side * 0.2, 0.4, 0.8] as Vec3 });
  const free = bent(by === "footL" ? -1 : 1);
  return by === "footL"
    ? { ...B.HANG, ...loose, thighL: straight, shinL: straight, footL: [0, -0.95, 0.3], thighR: free.thigh, shinR: free.shin, footR: free.foot }
    : { ...B.HANG, ...loose, thighR: straight, shinR: straight, footR: [0, -0.95, 0.3], thighL: free.thigh, shinL: free.shin, footL: free.foot };
};

/** Tumbling through the air, everything going round. */
export const flail = (t: number): Pose => {
  const arm = (side: 1 | -1, a: number): Vec3 => [side * 0.62, Math.cos(a), Math.sin(a) * 0.8];
  const a = t * 15;
  const k = Math.sin(t * 17) * 0.6;
  return {
    ...B.FALL,
    uarmL: arm(1, a), farmL: arm(1, a - 0.5), handL: arm(1, a - 0.7),
    uarmR: arm(-1, a + Math.PI), farmR: arm(-1, a + Math.PI - 0.5), handR: arm(-1, a + Math.PI - 0.7),
    ...legs(0.15, k, 0),
  };
};

/** One fist out in front, the way he's going, which is over his head. */
export const SUPER = B.complete({
  ...B.STAND,
  neck: [0, 0.9, 0.35], head: [0, 0.85, 0.5],
  uarmR: [-0.2, 0.97, 0.12], farmR: [0.02, 1, 0.1], handR: [0.02, 1, 0.05],
  uarmL: [0.4, -0.9, 0.05], farmL: [-0.1, -0.95, 0.2], handL: [-0.1, -0.95, 0.2],
  thighL: [0.05, -1, 0.02], shinL: [0.02, -1, -0.08], footL: [0.03, -0.97, 0.15],
  thighR: [-0.1, -0.9, 0.35], shinR: [-0.03, -0.9, -0.4], footR: [-0.03, -0.95, 0.1],
});

/** Lying where he fell, arms and legs anyhow. */
export const SPLAT = B.complete({
  ...B.STAND,
  hips: [0, 1, 0], spine: [0, 1, 0.04], chest: [0, 1, 0.06], neck: [0, 0.97, 0.2], head: [0, 0.98, 0.1],
  uarmL: [0.62, 0.72, 0.25], farmL: [0.2, 0.95, 0.2], handL: [0.1, 0.98, 0.1],
  uarmR: [-0.45, -0.6, 0.62], farmR: [-0.1, -0.75, 0.62], handR: [0, -0.9, 0.4],
  thighL: [0.3, -0.88, 0.3], shinL: [0.1, -0.9, -0.4], footL: [0.05, -0.85, 0.5],
  thighR: [-0.12, -0.99, 0.05], shinR: [-0.04, -0.99, -0.1], footR: [-0.05, -0.7, 0.7],
});

/** Deep in the knees from landing (1) to standing (0). */
export const landing = (deep: number) => mix(B.STAND, B.CROUCH, Math.min(1, Math.max(0, deep)));

/** Under an umbrella held in the right hand. */
export const GLIDE = B.complete({
  ...B.HANG,
  uarmR: [-0.28, 0.72, 0.5], farmR: [0.06, 0.95, 0.3], handR: [0, 1, 0.05],
  uarmL: [0.85, -0.2, 0.2], farmL: [0.75, 0.1, 0.3], handL: [0.6, 0.4, 0.2],
  thighL: [0.18, -0.7, 0.6], shinL: [0.05, -0.92, -0.35],
  thighR: [-0.14, -0.96, 0.1], shinR: [-0.05, -0.85, -0.5],
});

export const RISE = B.complete({
  ...B.STAND,
  hips: [0, 0.99, 0.12], spine: [0, 0.99, 0.12], chest: [0, 1, 0.02], neck: [0, 0.98, -0.1],
  uarmL: [0.5, 0.75, 0.3], farmL: [0.2, 0.95, 0.2], handL: [0.1, 1, 0.1],
  uarmR: [-0.75, -0.45, -0.4], farmR: [-0.5, -0.7, 0.3], handR: [-0.4, -0.8, 0.3],
  thighL: [0.14, -0.35, 0.92], shinL: [0.04, -0.95, -0.25], footL: [0.05, -0.75, 0.65],
  thighR: [-0.1, -0.97, -0.22], shinR: [-0.05, -0.85, -0.5], footR: [-0.04, -0.95, 0.1],
});
export { FALL, PROUD, STAND, TUCK } from "../body";
