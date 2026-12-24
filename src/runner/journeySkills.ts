// Runner in Skills: the moves between its stops and the bit at each. He dives
// off the section's hairline into the loose dots and floats there, and every
// ring the sentence builds gets a stunt that the ring takes part in:
//
//   Interfaces      a trampoline
//   Services        a lap round the ring, and a shortcut back
//   Infrastructure  the ring above comes down on him; he holds it up
//   Models          a cannonball that sends the whole stack hopping
//
// Hovering a tool in the sentence has him act it out (skillPuns.ts).

import { add, clamp, smooth, wag, type Bit } from "./bit";
import * as B from "./body";
import type { Point } from "./director";
import { pun } from "./skillPuns";
import * as S from "./moves/skills";
import { hopRing, knockRing, loadRing, ringPoint, type Spot } from "./rings";
import type { Pose } from "./poses";

const TAU = Math.PI * 2;

/** Where he stands on each ring: left of the front, clear of the tags. */
export const PERCH = [128, 112, 126, 114];
/** How deep a ring gives with him standing on it. */
const WEIGHT = 0.05;

export type Place = "ledge" | "cloud" | number;

// ---- between the stops ----

export type Way = {
  seconds: number;
  /** How far along across and down, for `s` 0 → 1. */
  x: (s: number) => number;
  y: (s: number) => number;
  /** Bows the path, in heights. */
  bow?: Point;
  pose: (s: number) => Pose;
  yaw: number;
  /** Turns of somersault, on the way to `pitch` (0: upright). */
  flips?: number;
  pitch?: number;
  /** From here on he's thrown up again by what he landed on, once. */
  hop?: number;
  line?: () => Point;
};
const both = (s: number) => smooth(0, 1, s);
const easeIn = (p: number) => (s: number) => s ** p;
const easeOut = (p: number) => (s: number) => 1 - (1 - s) ** p;

/** The move between two of Skills' own stops, as it starts. */
export const skillsWay = (from: Place, to: Place): Way => {
  if (to === "ledge") return { seconds: 0.8, x: both, y: easeIn(1.5), bow: { x: 0.1, y: -0.4 }, pose: (s) => (s < 0.8 ? B.TUCK : B.FALL), yaw: 0.5 };
  // Head first into the dots.
  if (to === "cloud") {
    if (from !== "ledge") knockRing(from as number, PERCH[from as number], 5);
    return { seconds: 0.85, x: both, y: both, bow: { x: 0, y: -0.75 }, pose: (s) => (s < 0.18 ? B.CROUCH : S.DIVE), yaw: 1.45, pitch: 1.5 };
  }
  if (typeof from !== "number") return { seconds: 0.6, x: both, y: easeIn(1.8), bow: { x: 0, y: -0.15 }, pose: () => S.FLAIL, yaw: 0.4 };
  // Up a ring: hauled up on a line from its far side.
  if (to < from) {
    return { seconds: 0.8, x: both, y: easeOut(1.8), bow: { x: -0.1, y: -0.35 }, pose: (s) => (s < 0.75 ? B.PULL : B.FALL), yaw: 0.4, line: () => ringPoint({ layer: to, deg: 268 }) };
  }
  // Down from the trampoline: one last bounce, head over heels.
  if (to === 1) {
    knockRing(from, PERCH[from], 7);
    return { seconds: 1.05, x: both, y: easeIn(2), bow: { x: 0.1, y: -1.15 }, pose: (s) => (s < 0.15 ? S.STAR : s < 0.85 ? B.TUCK : B.FALL), yaw: 0.7, flips: 2 };
  }
  // Out through the middle of the stack on a line, and back.
  if (to === 2) return { seconds: 1.05, x: both, y: easeIn(1.6), bow: { x: 0.65, y: -0.1 }, pose: (s) => (s < 0.8 ? B.SWING : B.FALL), yaw: 0.9, line: () => ringPoint({ layer: from, deg: 268 }) };
  // The cannonball.
  knockRing(from, PERCH[from], 6);
  return { seconds: 1, x: both, y: easeIn(3), bow: { x: -0.05, y: -0.95 }, pose: (s) => (s < 0.22 ? S.STAR : S.BALL), yaw: 0.6, flips: 1 };
};

// ---- where he is ----

type Body = ReturnType<typeof B.reach>;
/** The hips for a bit at a place, and how much smaller he is for being round
    the back of a ring. `h` is his height at the front; `seat` 0 → 1 how far
    he has sat down; `rule` the section's hairline. */
export const skillsRest = (at: Place, b: Partial<Bit>, body: Body, h: number, seat: number, rule: number) => {
  const up = (b.up ?? 0) * h;
  if (at === "cloud") {
    const p = ringPoint({ layer: 0, deg: 180, to: 0, across: 0.36 });
    return { x: p.x + (b.over ?? 0) * h, y: innerHeight * 0.36 - up, size: 1 };
  }
  if (at === "ledge") return { x: ledgeX() + (b.over ?? 0) * h, y: rule + body.sole * h - up, size: 1 };
  const spot: Spot = { layer: at, deg: PERCH[at], ...b.spot };
  const p = ringPoint(spot);
  const size = p.px / ringPoint({ layer: at, deg: PERCH[at] }).px;
  const foot = body.sole * (1 - seat) - 0.05 * seat;
  return { x: p.x + (b.over ?? 0) * h, y: p.y + (foot * h - up) * size, size };
};
export const ledgeX = () => ringPoint({ layer: 0, deg: 118 }).x;

// ---- the bits ----

/** Whether `when` has just gone by. */
const passed = (t: number, dt: number, when: number) => t >= when && t - dt < when;
/** A leap's height, `s` 0 → 1 through the air. */
const arc = (s: number) => 4 * s * (1 - s);

/** Down from the leap, a look at the drop, and a stretch before the dive. */
const ledge = (t: number): Bit => {
  if (t < 0.3) return { pose: B.CROUCH, yaw: 0.9 };
  if (t < 1.2) return { pose: B.PROUD, yaw: 0.2, face: "happy" };
  if (t > 2.6) return { pose: B.STAND, yaw: 0.6, face: "calm" };
  const w = Math.sin(t * 13) * smooth(1.2, 1.5, t) * (1 - smooth(2, 2.4, t));
  return { pose: add(S.READY, { chest: [0.3 * w, 0.95, 0.12] }), yaw: 0.9, face: "effort", busy: true };
};

/** Front crawl through the loose dots, a flip turn, and then he just lies on
    them, hands behind his head, until something is built. */
const cloud = (t: number): Bit => {
  const swim = 1 - smooth(1.55, 1.75, t);
  if (swim > 0.02) {
    const a = t * 11;
    const arm = (o: number, side: number): Pose["uarmL"] => [side * 0.28, Math.cos(a + o), Math.sin(a + o)];
    const kick = Math.sin(t * 26) * 0.28;
    return {
      pose: add(S.DIVE, {
        uarmL: arm(0, 1),
        farmL: arm(0.35, 1),
        handL: arm(0.35, 1),
        uarmR: arm(Math.PI, -1),
        farmR: arm(Math.PI + 0.35, -1),
        handR: arm(Math.PI + 0.35, -1),
        head: [0.45 * Math.sin(a), 0.85, -0.35],
        thighL: [0.08, -1, kick],
        shinL: [0.04, -1, kick - 0.2],
        thighR: [-0.08, -1, -kick],
        shinR: [-0.04, -1, -kick - 0.2],
      }),
      yaw: Math.PI / 2,
      pitch: 1.42,
      over: 1.05 * smooth(0, 1.7, t),
      up: 0.05 * Math.sin(t * 11),
      face: "effort",
      busy: true,
    };
  }
  const bob = Math.sin((t - 1.7) * 3.4) * (1 - smooth(2.6, 3.4, t));
  return {
    pose: S.SUNBATHE,
    yaw: Math.PI / 2,
    pitch: 1.42 + smooth(1.6, 2.1, t) * (Math.PI + 0.1),
    over: 1.05 - 0.75 * smooth(1.7, 3.3, t),
    up: 0.05 * bob,
    face: "happy",
    busy: t < 3.4,
  };
};

// Contact, and flight, by turns: when he leaves the ring, for how long and
// how high (in heights).
const BOUNCES = [
  [0.17, 0.74, 0.95],
  [1.07, 0.62, 0.62],
  [1.84, 0.34, 0.2],
];
const trampoline = (t: number, dt: number): Bit => {
  const deg = PERCH[0];
  if (passed(t, dt, 0.001)) knockRing(0, deg, 8);
  BOUNCES.forEach(([from, long], i) => {
    if (passed(t, dt, from + long)) knockRing(0, deg, [7, 5, 3][i]);
  });
  const i = BOUNCES.findIndex(([from, long]) => t >= from && t < from + long);
  if (i >= 0) {
    const [from, long, high] = BOUNCES[i];
    const s = (t - from) / long;
    // A back flip, a star jump with a twist, and a small one to stop.
    return {
      pose: i === 0 ? (s > 0.12 && s < 0.8 ? B.TUCK : B.FALL) : i === 1 ? (s > 0.1 && s < 0.85 ? S.STAR : B.FALL) : B.FALL,
      yaw: i === 0 ? 0.9 : i === 1 ? 0.35 + TAU * smooth(0.05, 0.9, s) : 0.35,
      pitch: i === 0 ? -TAU * smooth(0.05, 0.95, s) : 0,
      up: arc(s) * high,
      face: i === 0 ? "shocked" : "happy",
      busy: true,
    };
  }
  loadRing(0, deg, WEIGHT);
  if (t < 2.18) return { pose: B.CROUCH, yaw: 0.35, face: t < 0.2 ? "shocked" : "happy", busy: true };
  return { pose: t < 3 ? S.TADA : B.PROUD, yaw: 0.25, face: "happy", busy: t < 3.2 };
};

const GO = 0.42;
const LAP = 1.7;
const BACK = 2.3;
// Short of the front ring's tag, which hangs down on the right.
const FAR = 308;
/** In a squarer window the left of the ring runs up to the sentence: there he
    leaps to the back first and starts from this angle. */
const NEAR = 238;
const tight = () => innerWidth / innerHeight < 1.45;
const lap = (t: number, dt: number): Bit => {
  const home = PERCH[1];
  if (passed(t, dt, 0.001)) knockRing(1, home, 6);
  if (passed(t, dt, LAP)) knockRing(1, FAR, 6);
  if (passed(t, dt, BACK)) knockRing(1, home, 6);
  if (t < 0.12) {
    loadRing(1, home, WEIGHT);
    return { pose: B.CROUCH, yaw: 0.2, busy: true };
  }
  if (t < LAP) {
    // Legs first, then the rest of him.
    const s = clamp((t - GO) / (LAP - GO));
    if (tight() && t > GO && t < GO + 0.5) {
      const over = (t - GO) / 0.5;
      return { pose: S.LEAP, yaw: -Math.PI * 1.1, spot: { deg: home, to: NEAR, across: over }, up: 0.4 * arc(over), face: "effort", busy: true };
    }
    const deg = tight() && t > GO ? NEAR + ((FAR - NEAR) * (t - GO - 0.5)) / (LAP - GO - 0.5) : home + (FAR - home) * (s < 0.2 ? (s * s) / 0.36 : (s - 0.1) / 0.9);
    loadRing(1, deg, 0.09);
    return { pose: S.sprint(t * 30), yaw: -deg * (Math.PI / 180), spot: { deg }, up: 0.03 * Math.abs(Math.sin(t * 30)), face: "effort", busy: true };
  }
  if (t < BACK) {
    // Tags in the way: straight across the middle.
    const s = (t - LAP) / (BACK - LAP);
    return { pose: s < 0.75 ? S.LEAP : B.FALL, yaw: -Math.PI / 2 - TAU, spot: { deg: FAR, to: home, across: s }, up: 0.75 * arc(s), face: "shocked", busy: true };
  }
  loadRing(1, home, WEIGHT);
  if (t < BACK + 0.14) return { pose: B.CROUCH, yaw: -0.4, busy: true };
  const puff = Math.sin((t - BACK) * 13) * (1 - smooth(3, 3.5, t));
  return { pose: add(B.PEER, { chest: wag(B.PEER.chest!, 0, 0.16 * puff, 0), head: wag(B.PEER.head!, 0, 0.12 * puff, 0) }), yaw: 0.35, face: t < 3.4 ? "effort" : "happy", mark: t < 3.5 ? "sweat" : undefined, busy: t < 3.5 };
};

const atlas = (t: number, dt: number): Bit => {
  const deg = PERCH[2];
  if (passed(t, dt, 0.001)) knockRing(2, deg, 5);
  // The ring above, on his head, then his hands, then thrown off.
  const HIT = 0.5;
  const THROW = 2.1;
  if (passed(t, dt, THROW)) {
    knockRing(1, deg, -5);
    knockRing(2, deg, 4);
  }
  if (t < 0.15) {
    loadRing(2, deg, WEIGHT);
    return { pose: B.CROUCH, yaw: 0.4, busy: true };
  }
  if (t < THROW) {
    const strain = smooth(0.85, 1.25, t);
    const shake = Math.sin(t * 47) * smooth(0.8, 1, t) * 0.02;
    const lifted = smooth(1.75, THROW, t);
    loadRing(1, deg, t < 0.3 ? 0 : 0.46 - 0.13 * strain + shake - 0.55 * lifted);
    loadRing(2, deg, WEIGHT + 0.12 * smooth(0.45, 0.7, t));
    if (t < 0.4) return { pose: B.PROUD, yaw: 0.2, face: "happy", busy: true };
    if (t < 0.75) return { pose: S.SQUASHED, yaw: 0.2, squash: 1 - 0.3 * Math.max(0, 1 - Math.abs(t - HIT - 0.05) * 6), face: "dizzy", busy: true };
    const wobble = Math.sin(t * 40) * 0.09 * (1 - lifted);
    const pose = lifted > 0.4 ? S.HOLD : add(S.STRAIN, { thighL: wag(S.STRAIN.thighL!, wobble, 0, 0), thighR: wag(S.STRAIN.thighR!, wobble, 0, 0), chest: [wobble * 0.6, 0.98, 0.15] });
    return { pose, yaw: 0.2, face: "effort", mark: "sweat", busy: true };
  }
  loadRing(2, deg, WEIGHT);
  return { pose: t < THROW + 0.75 ? S.FLEX : B.PROUD, yaw: 0.2, face: "happy", busy: t < 3.1 };
};

const cannonball = (t: number, dt: number): Bit => {
  const deg = PERCH[3];
  if (passed(t, dt, 0.001)) {
    knockRing(3, deg, 12);
    hopRing(3, -2);
  }
  [2, 1, 0].forEach((layer, i) => {
    if (passed(t, dt, 0.1 + i * 0.11)) hopRing(layer, 5.5 - i * 0.5);
  });
  // Thrown back up by it, and down on his seat.
  if (t < 0.14) return { pose: S.BALL, yaw: 0.6, face: "effort", busy: true };
  if (t < 0.72) return { pose: S.FLAIL, yaw: 0.3, up: 0.6 * arc((t - 0.14) / 0.58), face: "shocked", seat: true, busy: true };
  if (passed(t, dt, 0.72)) knockRing(3, deg, 5);
  loadRing(3, deg, WEIGHT);
  if (t < 1.45) return { pose: S.DUCK, yaw: 0.3, seat: true, face: "shocked", busy: true };
  const s = Math.sin(t * 6) * (1 - smooth(2.6, 3.3, t));
  return {
    pose: add(B.SIT, { shinL: [0.04, -0.98, 0.18 + 0.5 * s], shinR: [-0.04, -0.99, 0.02 - 0.5 * s], chest: [0.12 * s, 0.99, 0] }),
    yaw: 0.3,
    seat: true,
    face: "happy",
    mark: t < 3.2 ? "♪" : undefined,
    busy: t < 3.3,
  };
};

const STUNTS = [trampoline, lap, atlas, cannonball];

/** What he does at a stop, `t` seconds after getting there. */
export const skillsBit = (at: Place, t: number, dt: number): Bit => {
  const acted = at === "cloud" ? null : pun(dt, typeof at === "number" ? { layer: at, deg: PERCH[at] } : null);
  if (acted) {
    if (typeof at === "number") loadRing(at, PERCH[at], WEIGHT * (Math.abs(acted.up ?? 0) < 0.05 ? 1 : 0));
    return acted;
  }
  return at === "ledge" ? ledge(t) : at === "cloud" ? cloud(t) : STUNTS[at](t, dt);
};
