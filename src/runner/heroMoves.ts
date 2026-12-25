// Runner's moment in the hero, as pure timing and poses: no drawing, no page,
// so it can be stepped frame by frame. scenes/hero.ts places it on the page.
//
//   landing   leaps in from the left onto the R, which gives underfoot; surprised, tries it
//             again, likes it, and sprints across the tops of the letters, each
//             sinking underfoot like a piano key, somersaults onto
//             the k, sticks it like a gymnast, overbalances, windmills, saves it, and
//             stands hands on hips as if nothing happened
//   clinging  the visitor holds the mouse button and the points' pull drags
//             Runner off sideways, hanging on to the k with both hands
//   poked     a click startles, then annoys, then pleases Runner
//   dancing   after a long wait, to whatever is in the headphones, the k
//             going down on the beat
//   leaving   the letters fly off as the page scrolls; Runner looks down,
//             runs on thin air, gives the visitor a wave and drops, still
//             waving

import type { Mark } from "./extras";
import type { Face } from "./figure";
import { mix, type Bone, type Vec3 } from "./poses";
import { alongTo, gait, running, stride, type Course, type Footing } from "./run";

/** Here every bone is named, so that any two poses mix cleanly. */
type Pose = Record<Bone, Vec3> & { twist?: Vec3 };

export type HeroFrame = {
  pose: Pose;
  /** Which letter the feet are over, along the footholds (stage/name.ts); between two, partway. */
  at: number;
  /** Feet clear of the letters, in Runner's heights. */
  up: number;
  /** Turn of the body toward the visitor's right (radians). */
  yaw: number;
  /** Lean of the whole body (radians, positive tips to the visitor's left). */
  lean: number;
  /** Where Runner looks: 0, 0 is out at the visitor, positive is down and to the visitor's right. */
  nod: number;
  turn: number;
  /** Short of the letter, as a share of the way to off the left of the screen (1 → 0 on landing). */
  aside: number;
  /** Feet above the letter, as a share of the way to off the top of the screen (1 → 0 on coming back). */
  above: number;
  /** Feet below the letter, as a share of the way to off the bottom (0 → 1 on leaving). */
  below: number;
  /** Per letter: how far it gives underfoot (0 → 1, springing back past 0), and
      how far the points knocked loose have flown (0 → 1 → 0). */
  dents: number[];
  scatters: number[];
  /** 1 as Runner is, below it squashed, above it stretched. */
  squash: number;
  face: Face;
  mark: Mark | null;
  /** The feet are put exactly on the letters (director.ts, Drawn). */
  planted?: boolean;
};

/** Seconds from arriving to standing still. */
export const LANDING = 5;
/** …and the short landing, for coming back. */
export const ENCORE = 1.8;
/** From noticing the letter has gone to being out of sight. */
export const LEAVING = 2.1;
/** How long Runner shakes it off after being dragged about. */
export const SHAKEN = 1.3;
export const POKED = 1.5;
export const DANCING = 3.4;
/** When the wave gives way to the drop, in the leaving. */
const LET_GO = 1.5;

// When the feet come down on each letter. The gap between the words is a
// longer jump, and the last one is the dismount.
const STEPS = [0.42, 1.3, 1.48, 1.77, 1.99, 2.24, 2.88];
const LAST = STEPS.length - 1;
/** Feet on the k, where Runner stays. */
export const TOUCH = STEPS[LAST];
// On the R: the second bounce, and off.
const AGAIN = 0.9;
const OFF = 0.95;
const ENCORE_TOUCH = 0.55;

const YAW = -0.32; // three-quarters on, toward the name
const RUN_YAW = 1.2; // side on, the way it's going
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
// At full stretch between two strides, one leg ahead and one behind.
const LEAP: Pose = {
  ...body(0.28),
  uarmL: [0.4, -0.5, -0.75], farmL: [0.2, -0.75, -0.3], handL: [0.1, -0.7, -0.1],
  uarmR: [-0.35, -0.6, 0.72], farmR: [0.05, 0.05, 0.99], handR: [0.05, 0.2, 0.97],
  thighL: [0.1, -0.35, 0.93], shinL: [0.02, -0.75, 0.55], footL: [0.05, -0.1, 0.99],
  thighR: [-0.1, -0.62, -0.78], shinR: [-0.02, -0.35, -0.93], footR: [-0.05, -0.95, -0.3],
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

// Coiled over both feet, ready to go.
const SET: Pose = {
  ...body(0.95),
  neck: [0, 0.9, 0.45], head: [0, 0.98, 0.2],
  uarmL: [0.3, -0.75, -0.7], farmL: [0.05, -0.75, 0.3], handL: [0, -0.7, 0.5],
  uarmR: [-0.3, -0.85, -0.2], farmR: [-0.02, -0.3, 0.95], handR: [0, -0.1, 1],
  thighL: [0.12, -0.42, 0.9], shinL: [-0.02, -0.8, -0.6], footL: FOOT_L,
  thighR: [-0.12, -0.42, 0.9], shinR: [0.02, -0.8, -0.6], footR: FOOT_R,
};
// Head over heels, knees held in.
const BALL: Pose = {
  ...body(0.6),
  chest: [0, 0.7, 0.72], neck: [0, 0.55, 0.85], head: [0, 0.6, 0.8],
  uarmL: [0.32, -0.6, 0.72], farmL: [-0.15, -0.75, 0.62], handL: [-0.3, -0.8, 0.5],
  uarmR: [-0.32, -0.6, 0.72], farmR: [0.15, -0.75, 0.62], handR: [0.3, -0.8, 0.5],
  thighL: [0.12, 0.35, 0.94], shinL: [0, -0.92, -0.42], footL: [0.05, -0.8, 0.6],
  thighR: [-0.12, 0.35, 0.94], shinR: [0, -0.92, -0.42], footR: [-0.05, -0.8, 0.6],
};
// Legs out for the ground, arms up to slow the turn.
const OPEN: Pose = {
  ...body(0.18),
  uarmL: [0.75, 0.5, 0.25], farmL: [0.6, 0.75, 0.2], handL: [0.6, 0.75, 0.1],
  uarmR: [-0.75, 0.5, 0.25], farmR: [-0.6, 0.75, 0.2], handR: [-0.6, 0.75, 0.1],
  thighL: [0.24, -0.93, 0.32], shinL: [0.06, -0.97, -0.12], footL: FOOT_L,
  thighR: [-0.24, -0.93, 0.32], shinR: [-0.06, -0.97, -0.12], footR: FOOT_R,
};

/** How far the soles are below the hips in a pose, in Runner's heights. */
export const legs = (pose: Pose) => {
  const down = ([x, y, z]: Vec3) => -y / Math.hypot(x, y, z);
  const leg = (thigh: Vec3, shin: Vec3) => down(thigh) * 0.373 + down(shin) * 0.343;
  return (0.02 + 0.13 + Math.max(leg(pose.thighL, pose.shinL), leg(pose.thighR, pose.shinR))) / 1.95;
};

const COURSE: Omit<Course, "end"> = { from: OFF, crouch: legs(SET), steps: STEPS.slice(1, LAST), lands: TOUCH, landing: legs(OPEN), gravity: 18, yaw: RUN_YAW };
/** The letters as they stand to each other in a usual window, for stepping through this without a page. */
const USUAL: Footing[] = [0, 1.23, 1.84, 2.98, 3.88, 4.91, 7.2].map((x, i) => ({ x, y: [0, 0.28, 0, 0.28, 0.28, 0, 0][i] * -1, press: 0 }));

const STILL = STEPS.map(() => 0);
export const HERO_REST: HeroFrame = { pose: COOL, at: LAST, up: 0, yaw: YAW, lean: 0, nod: 0, turn: 0, aside: 0, above: 0, below: 0, dents: STILL, scatters: STILL, squash: 1, face: "cool", mark: null };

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
  at: lerp(a.at, b.at, k),
  up: lerp(a.up, b.up, k),
  yaw: lerp(a.yaw, b.yaw, k),
  lean: lerp(a.lean, b.lean, k),
  nod: lerp(a.nod, b.nod, k),
  turn: lerp(a.turn, b.turn, k),
  aside: lerp(a.aside, b.aside, k),
  above: lerp(a.above, b.above, k),
  below: lerp(a.below, b.below, k),
  dents: a.dents.map((d, i) => lerp(d, b.dents[i], k)),
  scatters: a.scatters.map((d, i) => lerp(d, b.scatters[i], k)),
  squash: lerp(a.squash, b.squash, k),
  face: b.face,
  mark: b.mark,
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

// A letter `since` seconds after it was landed on: it gives, then springs
// back, ringing a little; the points knocked loose go up and come back.
const struck = (since: number, hard: number) => {
  if (since <= 0) return { dent: 0, scatter: 0 };
  const flown = clamp01(since / 0.8);
  return { dent: hard * Math.sin(since * 13) * Math.exp(-since * 4.2), scatter: hard * 4 * flown * (1 - flown) };
};

/** The k alone giving way. */
const onK = ({ dent, scatter }: { dent: number; scatter: number }) => ({
  dents: STILL.map((_, i) => (i === LAST ? dent : 0)),
  scatters: STILL.map((_, i) => (i === LAST ? scatter : 0)),
});
/** Flat for a moment on hitting something, `since` seconds ago. */
const flat = (since: number, by: number) => (since < 0 ? 1 : 1 - by * Math.sin(Math.min(1, since / 0.24) * Math.PI));

/** The short landing, for coming back up to the top: straight onto the k, and cool about it. */
export const encore = (t: number): HeroFrame => {
  const since = t - ENCORE_TOUCH;
  const crouched = mixPose(FALL, CROUCH, smooth(-0.06, 0.12, since));
  const up = smooth(0.2, 0.75, since);
  return {
    ...HERO_REST,
    pose: mixPose(crouched, COOL, up),
    above: since < 0 ? 1 - (t / ENCORE_TOUCH) ** 1.6 : 0,
    nod: 0.35 * (1 - up),
    squash: since < 0 ? 1.12 : flat(since, 0.25),
    face: up < 0.5 ? "happy" : "cool",
    ...onK(struck(since, 1)),
  };
};

/** The landing at `t` seconds, from off the left of the screen: under the role
    and the employer in the corner above the R, never across them. `spots` are the
    tops of the letters, in Runner's heights. */
export const landing = (t: number, spots = USUAL): HeroFrame => {
  const hits = STEPS.map((step, i) => struck(t - step, i === LAST ? 1 : i === 0 ? 1.5 : 0.7));
  const again = struck(t - AGAIN, 1.2);
  const frame: HeroFrame = {
    ...HERO_REST,
    dents: hits.map((h, i) => (i === 0 ? h.dent * (1 - smooth(AGAIN - 0.05, AGAIN, t)) + again.dent : h.dent)),
    scatters: hits.map((h, i) => (i === 0 ? Math.max(h.scatter, again.scatter) : h.scatter)),
  };

  // Up from below the R's top and down onto it, pulled down as in the run.
  if (t < STEPS[0]) {
    const flown = t / STEPS[0];
    const pose = mixPose(LEAP, CROUCH, smooth(STEPS[0] - 0.14, STEPS[0], t));
    const up = COURSE.gravity * 0.5 * STEPS[0] ** 2 * flown * (1 - flown) - 0.5 * (1 - flown);
    return { ...frame, pose, at: 0, aside: 1 - flown, up, yaw: lerp(RUN_YAW, 0.2, smooth(0.6, 1, flown)), nod: 0.2 + 0.2 * flown, squash: 1.05, face: "happy" };
  }
  // It gives underfoot. Runner freezes, looks down at it, tries it once more
  // and is off.
  if (t < OFF) {
    const hop = clamp01((t - 0.72) / (AGAIN - 0.72));
    const pose = mixPose(mixPose(CROUCH, SAVED, smooth(0.46, 0.6, t)), SET, smooth(0.8, OFF, t));
    return {
      ...frame,
      pose,
      at: 0,
      up: 4 * hop * (1 - hop) * 0.17,
      // Turned to go before the feet are down again.
      yaw: lerp(0.2, RUN_YAW, smooth(0.7, AGAIN, t)),
      nod: 0.7 * (1 - smooth(0.8, AGAIN, t)),
      squash: flat(t - STEPS[0], 0.3) * flat(t - AGAIN, 0.2),
      face: t < 0.74 ? "shocked" : "happy",
      mark: t > 0.5 && t < 0.78 ? "!" : null,
    };
  }
  if (t < TOUCH) {
    const letters = spots.slice(0, LAST);
    const run = running(t, letters, { ...COURSE, end: spots[LAST] });
    // Off the n, over once in the air, and open to land.
    const flown = clamp01((t - run.off) / (TOUCH - run.off));
    const tucked = smooth(0.04, 0.3, flown);
    const pose = mixPose(mixPose(mixPose(SET, run.pose, smooth(OFF, OFF + 0.05, t)), BALL, tucked), OPEN, smooth(0.6, 0.92, flown));
    const at = alongTo(run.x, spots);
    const i = Math.min(LAST - 1, Math.floor(at));
    const top = lerp(spots[i].y, spots[i + 1].y, at - i);
    return {
      ...frame,
      pose,
      at,
      up: run.y - legs(pose) - top,
      planted: flown === 0,
      yaw: lerp(RUN_YAW, YAW, smooth(0.5, 0.95, flown)),
      lean: -2 * Math.PI * smooth(-0.12, 0.96, flown) * (flown > 0 ? 1 : 0),
      turn: 0.7 * (1 - tucked),
      nod: 0.1,
      face: flown > 0 || t < STEPS[1] ? "effort" : "happy",
    };
  }

  const u = t - TOUCH;
  let pose = mixPose(mixPose(OPEN, CROUCH, smooth(0, 0.11, u)), TADA, smooth(0.14, 0.36, u));
  // Tipping one way, then further the other.
  const wobbling = smooth(0.6, 0.78, u) * (1 - smooth(1.42, 1.6, u));
  const tip = Math.sin((u - 0.6) * 6.4) * lerp(0.6, 1, smooth(0.6, 1.2, u)) * wobbling;
  if (wobbling > 0) pose = mixPose(pose, windmill((u - 0.6) * 16, tip), wobbling);
  pose = mixPose(pose, SAVED, smooth(1.4, 1.58, u));
  pose = mixPose(pose, COOL, smooth(1.84, 2.12, u));
  // Chin up for the applause, eyes on the feet for the wobble, a look each
  // way that nobody saw, then straight at the visitor.
  const nod = 0.4 * (1 - smooth(0.1, 0.3, u)) - 0.18 * smooth(0.18, 0.36, u) * (1 - smooth(0.6, 0.74, u)) + 0.45 * smooth(0.64, 0.8, u) * (1 - smooth(1.52, 1.66, u));
  const turn = -0.9 * smooth(1.52, 1.62, u) * (1 - smooth(1.74, 1.82, u)) + 0.9 * smooth(1.78, 1.86, u) * (1 - smooth(1.98, 2.08, u));
  return {
    ...frame,
    pose,
    lean: tip * 0.2,
    nod,
    turn,
    squash: flat(u, 0.28),
    face: u < 0.62 ? "happy" : u < 1.62 ? "shocked" : u < 2 ? "calm" : "cool",
    mark: u > 0.75 && u < 1.6 ? "sweat" : null,
  };
};

/** Clicked on, for the `times`th time: a jump out of the skin; next, both feet
    stamped so that the k goes right down; next, pleased after all; and round again. */
export const poked = (t: number, times: number): HeroFrame => {
  const kind = (times - 1) % 3;
  const back = smooth(1.05, 1.4, t);
  if (kind === 2) {
    const sway = Math.sin(t * 12) * (1 - back);
    return { ...HERO_REST, pose: mixPose(mixPose(COOL, TADA, smooth(0, 0.2, t)), COOL, back), lean: sway * 0.12, face: t < 1.2 ? "love" : "cool", mark: t < 1.1 ? "♥" : null };
  }
  const startled = kind === 0;
  const down = startled ? 0.5 : 0.36;
  const hop = clamp01(t / down);
  const inAir = mixPose(COOL, startled ? FALL : TADA, smooth(0, 0.1, t));
  return {
    ...HERO_REST,
    pose: mixPose(mixPose(inAir, CROUCH, smooth(down - 0.08, down + 0.05, t)), COOL, back),
    up: 4 * hop * (1 - hop) * (startled ? 0.42 : 0.2),
    squash: t < down ? 1 + 0.15 * Math.sin(hop * Math.PI) : flat(t - down, 0.3),
    face: t > 1.2 ? "cool" : startled ? "shocked" : "angry",
    mark: t < 0.95 ? (startled ? "!" : "!?") : null,
    ...onK(struck(t - down, startled ? 0.9 : 1.6)),
  };
};

const BEAT = 0.5;
const BEATS = 6;
/** Nobody has done anything for a while: a dance, six beats of it. */
export const dancing = (t: number): HeroFrame => {
  const on = smooth(0, 0.25, t) * (1 - smooth(BEATS * BEAT, BEATS * BEAT + 0.3, t));
  const beat = Math.min(BEATS - 1, Math.floor(t / BEAT));
  const into = clamp01(t / BEAT - beat);
  // One arm up and one down, changing over on the beat.
  const reach = (beat % 2 ? 1 : -1) * lerp(-1, 1, smooth(0, 0.45, into));
  const dip = Math.sin(into * Math.PI) ** 2;
  const bend = 0.12 + 0.3 * dip;
  const groove: Pose = {
    ...body(0.05 + 0.12 * dip),
    uarmL: [0.8, reach * 0.55, 0.2], farmL: [0.3, 0.75 + reach * 0.25, 0.4], handL: [0.2, 0.9, 0.2],
    uarmR: [-0.8, -reach * 0.55, 0.2], farmR: [-0.3, 0.75 - reach * 0.25, 0.4], handR: [-0.2, 0.9, 0.2],
    thighL: [0.22, -0.95, bend], shinL: [0.06, -0.97, -bend], footL: FOOT_L,
    thighR: [-0.22, -0.95, bend], shinR: [-0.06, -0.97, -bend], footR: FOOT_R,
  };
  return {
    ...HERO_REST,
    pose: mixPose(COOL, groove, on),
    lean: 0.13 * reach * on,
    nod: 0.25 * dip * on,
    squash: 1 - 0.07 * dip * on,
    face: on > 0.5 ? "happy" : "cool",
    mark: on > 0.5 ? "♪" : null,
    ...onK({ dent: 0.45 * dip * on, scatter: 0 }),
  };
};

/** Hanging on by both hands, `t` seconds into being dragged: the legs kick, less and less. */
export const clinging = (t: number): Pose => {
  const kick = Math.sin(t * 15) * 0.5 * Math.exp(-t * 0.9);
  return {
    ...body(),
    uarmL: [0.32, 0.94, 0.12], farmL: [-0.3, 0.94, 0.12], handL: [-0.25, 0.96, 0.1],
    uarmR: [-0.32, 0.94, 0.12], farmR: [0.3, 0.94, 0.12], handR: [0.25, 0.96, 0.1],
    thighL: [0.12, -0.97, 0.12 + kick], shinL: [0.06, -0.95, -0.25 + kick * 0.7], footL: [0.1, -0.9, 0.3],
    thighR: [-0.12, -0.97, 0.12 - kick], shinR: [-0.06, -0.95, -0.25 - kick * 0.7], footR: [-0.1, -0.9, 0.3],
  };
};

/** Set down again, `t` seconds after being let go: a stagger, a shake of the head, and cool as ever. */
export const shaken = (t: number): HeroFrame => {
  const over = 1 - smooth(0.7, SHAKEN - 0.1, t);
  const pose = mixPose(mixPose(CROUCH, SAVED, smooth(0.35, 0.55, t)), COOL, smooth(0.75, SHAKEN, t));
  return {
    ...HERO_REST,
    pose,
    lean: 0.1 * Math.sin(t * 9) * over,
    turn: 0.6 * Math.sin(t * 22) * smooth(0.35, 0.5, t) * over,
    squash: flat(t - 0.28, 0.25),
    face: t < SHAKEN - 0.2 ? "dizzy" : "cool",
    ...onK(struck(t - 0.28, 0.7)),
  };
};

/** Legs going as fast as they can, getting nowhere. */
const FLAT_OUT = gait(6);

/** Leaving at `t` seconds, picked up from whatever Runner was doing. */
export const leaving = (t: number, from: HeroFrame): HeroFrame => {
  // A turn in the air is finished the short way.
  const start: HeroFrame = { ...from, lean: Math.atan2(Math.sin(from.lean), Math.cos(from.lean)), dents: STILL, scatters: STILL, mark: null };
  if (from.above > 0.02) {
    // Still on the way down as the letter goes: falls on past it, waving.
    const past = t - from.above * 0.4;
    return { ...start, pose: mixPose(from.pose, WAVE, smooth(0.1, 0.35, t)), above: Math.max(0, -past / 0.4), below: past > 0 ? past * 1.2 + past * past * 2 : 0, face: "shocked" };
  }
  const running = smooth(0.28, 0.42, t) * (1 - smooth(0.9, 1.08, t));
  let pose = mixPose(COOL, WAVE, smooth(0.9, 1.12, t));
  if (running > 0) pose = mixPose(pose, stride(t * FLAT_OUT.rate, FLAT_OUT) as Pose, running);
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
    at: from.at,
    aside: from.aside,
    lean: 0.06 * running,
    squash: 1 + 0.2 * drop,
    face: t < 0.28 ? "shocked" : t < 0.95 ? "effort" : drop < 0.15 ? "happy" : "shocked",
    mark: t > 0.1 && t < 0.34 ? "!" : running > 0.5 ? "sweat" : null,
    below: drop * drop,
  };
  return mixFrame(start, frame, smooth(0, 0.2, t));
};
