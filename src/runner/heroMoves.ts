// Runner's moment in the hero, as pure timing and poses: no drawing, no page,
// so it can be stepped frame by frame. scenes/hero.ts places it on the page.
//
//   landing  drops onto the k of Mukka, sticks it like a gymnast, throws the
//            arms up, overbalances, windmills, saves it, and stands hands on
//            hips as if nothing happened
//   leaving  the letters fly off as the page scrolls; Runner looks down,
//            runs on thin air, gives the visitor a wave and drops, still
//            waving

import { mix, type Bone, type Vec3 } from "./poses";

/** Here every bone is named, so that any two poses mix cleanly. */
type Pose = Record<Bone, Vec3>;

export type HeroFrame = {
  pose: Pose;
  /** Lean of the whole body (radians, positive tips to the visitor's left). */
  lean: number;
  /** Where Runner looks: 0, 0 is out at the visitor, positive is down and to the visitor's right. */
  nod: number;
  turn: number;
  /** Feet above the letter, as a share of the way to off the top of the screen (1 → 0 on landing). */
  above: number;
  /** Feet below the letter, as a share of the way to off the bottom (0 → 1 on leaving). */
  below: number;
  /** How far the letter gives under the landing (0 → 1, springing back past 0). */
  dent: number;
  /** How far the points knocked loose by the landing have flown (0 → 1 → 0). */
  scatter: number;
};

/** Seconds each move takes. */
export const LANDING = 4.6;
/** …and the short landing, for coming back. */
export const ENCORE = 1.8;
/** From noticing the letter has gone to being out of sight. */
export const LEAVING = 2.1;
/** When the feet touch, in the landing. */
export const TOUCH = 0.55;
/** When the wave gives way to the drop, in the leaving. */
const LET_GO = 1.5;

const FOOT_L: Vec3 = [0.1, -0.38, 0.92];
const FOOT_R: Vec3 = [-0.1, -0.38, 0.92];

const body = (lean = 0): Pick<Pose, "hips" | "spine" | "chest" | "neck" | "head"> => ({
  hips: [0, 1, lean], spine: [0, 1, lean], chest: [0, 1, lean], neck: [0, 1, lean], head: [0, 1, lean * 0.4],
});

const COOL: Pose = {
  ...body(),
  uarmL: [0.82, -0.52, -0.28], farmL: [-0.72, -0.6, 0.36], handL: [-0.75, -0.5, 0.4],
  uarmR: [-0.82, -0.52, -0.28], farmR: [0.72, -0.6, 0.36], handR: [0.75, -0.5, 0.4],
  thighL: [0.2, -0.98, 0.05], shinL: [0.1, -0.99, -0.05], footL: FOOT_L,
  thighR: [-0.14, -0.99, 0.02], shinR: [-0.06, -0.99, -0.05], footR: FOOT_R,
};
const FALL: Pose = {
  ...body(0.12),
  uarmL: [0.72, 0.66, 0.05], farmL: [0.35, 0.92, 0.1], handL: [0.2, 0.97, 0.1],
  uarmR: [-0.72, 0.66, 0.05], farmR: [-0.35, 0.92, 0.1], handR: [-0.2, 0.97, 0.1],
  thighL: [0.2, -0.8, 0.55], shinL: [0.08, -0.92, -0.38], footL: [0.1, -0.7, 0.7],
  thighR: [-0.2, -0.95, -0.1], shinR: [-0.08, -0.8, -0.6], footR: [-0.1, -0.85, 0.5],
};
const CROUCH: Pose = {
  ...body(0.55),
  uarmL: [0.75, -0.45, -0.5], farmL: [0.55, -0.5, -0.65], handL: [0.6, -0.4, -0.6],
  uarmR: [-0.75, -0.45, -0.5], farmR: [-0.55, -0.5, -0.65], handR: [-0.6, -0.4, -0.6],
  thighL: [0.38, -0.35, 0.85], shinL: [0.02, -0.82, -0.57], footL: FOOT_L,
  thighR: [-0.38, -0.35, 0.85], shinR: [-0.02, -0.82, -0.57], footR: FOOT_R,
};
const TADA: Pose = {
  ...body(-0.12),
  uarmL: [0.68, 0.72, 0.05], farmL: [0.5, 0.86, 0.05], handL: [0.6, 0.8, 0.05],
  uarmR: [-0.68, 0.72, 0.05], farmR: [-0.5, 0.86, 0.05], handR: [-0.6, 0.8, 0.05],
  thighL: [0.06, -1, 0.02], shinL: [0.03, -1, -0.03], footL: FOOT_L,
  thighR: [-0.06, -1, 0.02], shinR: [-0.03, -1, -0.03], footR: FOOT_R,
};
const SAVED: Pose = {
  ...body(0.25),
  uarmL: [0.98, 0.06, 0.1], farmL: [0.98, 0.1, 0.15], handL: [0.8, 0.55, 0.1],
  uarmR: [-0.98, 0.06, 0.1], farmR: [-0.98, 0.1, 0.15], handR: [-0.8, 0.55, 0.1],
  thighL: [0.3, -0.8, 0.5], shinL: [0.04, -0.93, -0.36], footL: FOOT_L,
  thighR: [-0.3, -0.8, 0.5], shinR: [-0.04, -0.93, -0.36], footR: FOOT_R,
};
const WAVE: Pose = {
  ...COOL,
  uarmL: [0.5, -0.85, 0.05], farmL: [0.25, -0.95, 0.2], handL: [0.2, -0.95, 0.2],
  uarmR: [-0.8, 0.45, 0.2], farmR: [-0.25, 0.95, 0.15], handR: [-0.2, 0.97, 0.1],
  thighL: [0.1, -0.99, 0.08], shinL: [0.05, -0.98, -0.2], footL: [0.1, -0.8, 0.6],
  thighR: [-0.1, -0.99, 0.02], shinR: [-0.05, -0.96, -0.28], footR: [-0.1, -0.85, 0.5],
};

export const HERO_REST: HeroFrame = { pose: COOL, lean: 0, nod: 0, turn: 0, above: 0, below: 0, dent: 0, scatter: 0 };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

const mixPose = (a: Pose, b: Pose, k: number) => (k <= 0 ? a : k >= 1 ? b : (mix(a, b, k) as Pose));

/** Blends whole frames, for picking up one move from the middle of another. */
export const mixFrame = (a: HeroFrame, b: HeroFrame, k: number): HeroFrame => ({
  pose: mixPose(a.pose, b.pose, k),
  lean: lerp(a.lean, b.lean, k),
  nod: lerp(a.nod, b.nod, k),
  turn: lerp(a.turn, b.turn, k),
  above: lerp(a.above, b.above, k),
  below: lerp(a.below, b.below, k),
  dent: lerp(a.dent, b.dent, k),
  scatter: lerp(a.scatter, b.scatter, k),
});

// Arms going round like windmills, half a turn apart; one knee comes up on
// each side as the weight tips over.
const windmill = (angle: number, tip: number): Pose => {
  const arm = (side: 1 | -1, a: number): Vec3 => [side * 0.55, Math.cos(a), Math.sin(a)];
  const up = Math.max(0, tip);
  const down = Math.max(0, -tip);
  return {
    ...TADA,
    ...body(0.1),
    uarmL: arm(1, angle), farmL: arm(1, angle - 0.35), handL: arm(1, angle - 0.5),
    uarmR: arm(-1, angle + Math.PI), farmR: arm(-1, angle + Math.PI - 0.35), handR: arm(-1, angle + Math.PI - 0.5),
    thighL: [0.1 + down * 0.5, -1, 0.08 + down * 0.5], shinL: [0.03 + down * 0.3, -1, -0.05 - down * 0.5],
    thighR: [-0.1 - up * 0.5, -1, 0.08 + up * 0.5], shinR: [-0.03 - up * 0.3, -1, -0.05 - up * 0.5],
  };
};

// Legs at a sprint, going nowhere.
const sprint = (angle: number): Pose => {
  const leg = (a: number) => ({ thigh: Math.sin(a) * 0.95, shin: Math.sin(a) * 0.5 - 0.75 - 0.45 * Math.cos(a) });
  const l = leg(angle);
  const r = leg(angle + Math.PI);
  return {
    ...body(0.2),
    uarmL: [0.4, -0.75, -l.thigh * 0.8], farmL: [0.15, -0.1 - l.thigh * 0.3, 0.9], handL: [0.1, 0, 1],
    uarmR: [-0.4, -0.75, -r.thigh * 0.8], farmR: [-0.15, -0.1 - r.thigh * 0.3, 0.9], handR: [-0.1, 0, 1],
    thighL: [0.12, -0.75, l.thigh], shinL: [0.03, -0.8, l.shin], footL: [0.08, -0.6, 0.6 + l.shin * 0.4],
    thighR: [-0.12, -0.75, r.thigh], shinR: [-0.03, -0.8, r.shin], footR: [-0.08, -0.6, 0.6 + r.shin * 0.4],
  };
};

/** The landing at `t` seconds. `encore` is the short one, for coming back up to the top: it lands and is straight away cool about it. */
export const landing = (t: number, encore = false): HeroFrame => {
  const since = t - TOUCH;
  const above = since < 0 ? 1 - (t / TOUCH) ** 1.6 : 0;
  // The letter gives, then springs back, ringing a little.
  const dent = since < 0 ? 0 : Math.sin(since * 13) * Math.exp(-since * 4.2);
  const flown = clamp01(since / 0.8);
  const scatter = 4 * flown * (1 - flown);

  let pose = mixPose(FALL, CROUCH, smooth(TOUCH - 0.06, TOUCH + 0.12, t));
  if (encore) {
    pose = mixPose(pose, COOL, smooth(TOUCH + 0.2, TOUCH + 0.75, t));
    return { ...HERO_REST, pose, above, dent, scatter, nod: 0.35 * (1 - smooth(TOUCH + 0.2, TOUCH + 0.7, t)) };
  }
  pose = mixPose(pose, TADA, smooth(0.8, 1.08, t));
  // Tipping one way, then further the other.
  const wobbling = smooth(1.5, 1.75, t) * (1 - smooth(2.7, 2.95, t));
  const tip = Math.sin((t - 1.5) * 5.4) * lerp(0.6, 1, smooth(1.5, 2.3, t)) * wobbling;
  if (wobbling > 0) pose = mixPose(pose, windmill((t - 1.5) * 15, tip), wobbling);
  pose = mixPose(pose, SAVED, smooth(2.68, 2.92, t));
  pose = mixPose(pose, COOL, smooth(3.35, 3.8, t));

  // Chin up for the applause, eyes on the feet for the wobble, a sideways
  // check that nobody saw, then straight at the visitor with a small nod.
  const nod =
    0.4 * (1 - smooth(0.75, 1.0, t)) - 0.18 * smooth(0.85, 1.05, t) * (1 - smooth(1.5, 1.7, t)) +
    0.45 * smooth(1.55, 1.75, t) * (1 - smooth(2.95, 3.15, t)) + 0.2 * Math.sin(Math.PI * clamp01((t - 4.15) / 0.4));
  const turn = -0.9 * smooth(2.95, 3.05, t) * (1 - smooth(3.2, 3.3, t)) + 0.9 * smooth(3.25, 3.35, t) * (1 - smooth(3.6, 3.75, t));
  return { pose, lean: tip * 0.2, nod, turn, above, below: 0, dent, scatter };
};

/** Leaving at `t` seconds, picked up from whatever Runner was doing. */
export const leaving = (t: number, from: HeroFrame): HeroFrame => {
  const start: HeroFrame = { ...from, dent: 0, scatter: 0 };
  if (from.above > 0.02) {
    // Still on the way down as the letter goes: falls on past it, waving.
    const past = t - from.above * 0.4;
    return { ...start, pose: mixPose(from.pose, WAVE, smooth(0.1, 0.35, t)), above: Math.max(0, -past / 0.4), below: past > 0 ? past * 1.2 + past * past * 2 : 0 };
  }
  const running = smooth(0.28, 0.42, t) * (1 - smooth(0.9, 1.08, t));
  let pose = mixPose(COOL, WAVE, smooth(0.9, 1.12, t));
  if (running > 0) pose = mixPose(pose, sprint(t * 26), running);
  // The wave goes on all the way down.
  const waving = smooth(1.05, 1.15, t);
  if (waving > 0) {
    const swing = Math.sin((t - 1.05) * 17) * 0.45;
    pose = { ...pose, farmR: [-0.25 - swing * waving, 0.95, 0.15], handR: [-0.2 - swing * 1.3 * waving, 0.97, 0.1] };
  }
  const drop = clamp01((t - LET_GO) / (LEAVING - LET_GO));
  const frame: HeroFrame = {
    ...HERO_REST,
    pose,
    // Down at where the letter was, up at the visitor.
    nod: 0.75 * smooth(0.05, 0.22, t) * (1 - smooth(0.85, 1.0, t)),
    lean: 0.06 * running,
    below: drop * drop,
  };
  return mixFrame(start, frame, smooth(0, 0.2, t));
};
