import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { add, clamp, smooth } from "../bit";
import * as B from "../body";
import type { Drawn, Prop } from "../director";
import type { PropUse } from "../figure";
import type { Pose, Vec3 } from "../poses";
import { HIGH as BAR } from "../props/bar";
import { LAND } from "../props/crates";
import { OPENS, STOPS } from "../props/drops";

// What Runner does beside each project: one bit per thing the visitor does
// (ACTS), each still within ACT_S. scenes/work.ts says where he stands.

/** A prop, made in the figure's own units. `up` keeps it pointing that way
    in his space, whatever the hand does. */
export type Held = Omit<PropUse, "at"> & { at: PropUse["at"] | "spot"; up?: Vec3 };
export type Bit = Pick<Drawn, "face" | "mark" | "squash" | "pitch"> & {
  pose: Pose;
  yaw: number;
  roll?: number;
  /** Off his spot, in heights: right, and up. */
  dx?: number;
  up?: number;
  props?: Held[];
  /** Sitting: the spot is under the seat, not the soles. */
  sits?: boolean;
  /** In the air: placed by his middle, so he can turn over. */
  air?: boolean;
  /** Pulls on a rope tied to the box, this far down it (0 to 1). */
  rope?: number;
  /** The far end of his line, in the window. */
  hook?: { x: number; y: number };
};

/** Every bit is still after this many seconds. */
export const ACT_S = 4.3;

const TAU = Math.PI * 2;
/** One bounce, 0 at both ends. */
const hop = (a: number, b: number, t: number) => {
  const s = clamp((t - a) / (b - a));
  return 4 * s * (1 - s);
};
/** 1 between two times, eased at each end. */
const during = (a: number, b: number, t: number, ease = 0.18) => smooth(a, a + ease, t) * (1 - smooth(b - ease, b, t));

/** The figure's units to his heights. */
const UNIT = 1 / 1.95;

// ---- poses ----

const STAND = B.STAND;
const RIGHT_UP: Pose = { uarmR: [-0.42, -0.62, 0.62], farmR: [0.12, 0.72, 0.68], handR: [0.05, 0.9, 0.4] };
const HOLDS = add(STAND, RIGHT_UP);
const PALM_OUT = add(STAND, { uarmL: [0.5, -0.62, 0.6], farmL: [0.35, 0.05, 0.94], handL: [0.3, 0.02, 0.95], head: [0, 0.86, -0.5] });
/** The same, the other way round. */
const mirror = (pose: Pose): Pose =>
  Object.fromEntries(Object.entries(pose).map(([bone, [x, y, z]]) => [bone.replace(/[LR]$/, (side) => (side === "L" ? "R" : "L")), [-x, y, z]])) as Pose;
const SHOWS: Pose = { uarmR: [-0.62, -0.75, 0.1], farmR: [-0.6, 0.25, 0.75], handR: [-0.4, 0.8, 0.4] };
const FLUTTER = (w: number): Pose =>
  add(B.HANG, {
    hips: [0, 0.9, 0.42],
    uarmR: [-0.1, 0.98, 0.15],
    farmR: [0.05, 0.99, 0.1],
    uarmL: [0.6, -0.5, -0.5 + 0.4 * w],
    farmL: [0.4, -0.4, -0.8],
    thighL: [0.15, -0.95, -0.2 + 0.35 * w],
    shinL: [0.1, -0.9, -0.4 + 0.3 * w],
    thighR: [-0.15, -0.95, -0.2 - 0.35 * w],
    shinR: [-0.1, -0.9, -0.4 - 0.3 * w],
  });
// Side on to the box: a bat back over the shoulder, then through.
const BACK_SWING = add(STAND, { chest: [0.1, 0.98, 0.1], uarmR: [-0.75, 0.2, -0.5], farmR: [-0.2, 0.85, -0.45], handR: [-0.1, 0.9, -0.4], uarmL: [0.1, 0.05, 0.6], farmL: [-0.7, 0.4, 0.1], thighL: [0.35, -0.85, 0.4], thighR: [-0.3, -0.95, -0.1] });
const THROUGH = add(STAND, { chest: [0, 0.95, 0.3], uarmR: [-0.1, -0.35, 0.93], farmR: [0.35, 0.15, 0.93], handR: [0.4, 0.2, 0.9], uarmL: [0.7, -0.3, 0.5], farmL: [0.4, 0.4, 0.8], thighL: [0.3, -0.8, 0.5], thighR: [-0.3, -0.9, -0.35], shinR: [-0.1, -0.8, -0.6] });
const SEARCH = add(B.PEER, { ...RIGHT_UP, farmR: [0.15, 0.5, 0.86], handR: [0.1, 0.75, 0.65], uarmL: [0.45, -0.85, -0.2], farmL: [0.1, -0.9, 0.4], neck: [0, 0.75, 0.66], head: [0, 0.8, 0.6] });
const HEAVE = (k: number): Pose =>
  add(STAND, {
    hips: [0, 0.86 - 0.1 * k, -0.5 - 0.2 * k],
    spine: [0, 0.85, -0.5 - 0.2 * k],
    chest: [0, 0.85, -0.45 - 0.2 * k],
    neck: [0, 0.95, -0.1],
    head: [0, 0.98, -0.1],
    uarmR: [-0.15, -0.25, 0.95 - 0.4 * k],
    farmR: [0.15, 0.1, 0.98],
    handR: [0.05, 0.1, 1],
    uarmL: [0.15, -0.3, 0.93 - 0.4 * k],
    farmL: [-0.15, 0.1, 0.98],
    handL: [-0.05, 0.1, 1],
    thighL: [0.12, -0.6, 0.8],
    shinL: [0.04, -0.85, 0.5],
    footL: [0.04, -0.1, 1],
    thighR: [-0.12, -0.85, 0.5],
    shinR: [-0.04, -0.95, 0.25],
    footR: [-0.04, -0.3, 0.95],
  });
const ON_FLOOR = add(B.SIT, { hips: [0, 0.95, -0.3], spine: [0, 0.97, -0.2], thighL: [0.3, 0.02, 0.95], shinL: [0.15, -0.2, 0.96], footL: [0.15, 0.6, 0.78], thighR: [-0.3, 0.02, 0.95], shinR: [-0.15, -0.2, 0.96], footR: [-0.15, 0.6, 0.78] });
const READS = add(ON_FLOOR, { ...SHOWS, head: [-0.2, 0.95, 0.2] });
const FACEPALM = add(STAND, { uarmL: [0.42, -0.2, 0.88], farmL: [-0.62, 0.78, 0.1], handL: [-0.6, 0.75, -0.25], neck: [0, 0.8, 0.6], head: [0, 0.72, 0.7], uarmR: [-0.4, -0.9, 0.05], farmR: [-0.05, -0.95, 0.3] });
const THUMB = add(STAND, { uarmL: [0.55, -0.45, 0.7], farmL: [0.25, 0.55, 0.8], handL: [0.1, 0.8, 0.6] });
const CROSSED = add(STAND, { chest: [0, 0.99, 0.12], uarmR: [-0.55, -0.72, 0.45], farmR: [0.55, 0.12, 0.82], handR: [0.6, 0.6, 0.5], uarmL: [0.55, -0.72, 0.45], farmL: [-0.55, 0.12, 0.82], handL: [-0.6, 0.6, 0.5], thighL: [0.34, -0.94, 0.05], thighR: [-0.34, -0.94, 0.02] });
const FOLDED = add(STAND, { chest: [0, 0.99, -0.12], uarmR: [-0.5, -0.72, 0.48], farmR: [0.92, 0.12, 0.38], handR: [0.95, 0.1, 0.2], uarmL: [0.5, -0.7, 0.5], farmL: [-0.92, 0.02, 0.42], handL: [-0.95, 0, 0.2], thighL: [0.36, -0.93, 0.05], thighR: [-0.36, -0.93, 0.02] });
/** A steward's arms: both up and beckoning, `k` 0 back to 1 forward. */
const WAVES = (k: number, down = 0): Pose =>
  add(STAND, {
    uarmR: [-0.75, 0.1 - 0.5 * down, 0.25 + 0.45 * k],
    farmR: [-0.25, 0.95 - 0.9 * k, 0.25 + 0.75 * k],
    handR: [-0.2, 0.95 - 0.9 * k, 0.25 + 0.75 * k],
    uarmL: [0.75, 0.1 - 0.5 * down, 0.25 + 0.45 * k],
    farmL: [0.25, 0.95 - 0.9 * k, 0.25 + 0.75 * k],
    handL: [0.2, 0.95 - 0.9 * k, 0.25 + 0.75 * k],
  });
const BOW = add(STAND, { hips: [0, 0.62, 0.78], spine: [0, 0.4, 0.92], chest: [0, 0.25, 0.97], neck: [0, 0.2, 0.98], head: [0, 0.25, 0.97], uarmR: [-0.3, -0.75, 0.55], farmR: [0.85, -0.2, 0.45], uarmL: [0.75, 0.1, -0.65], farmL: [0.7, 0.35, -0.6], thighL: [0.18, -0.98, 0.05], thighR: [-0.18, -0.98, -0.05] });
const CHEER = add(STAND, { chest: [0, 0.99, -0.12], uarmL: [0.72, 0.68, 0.1], farmL: [0.35, 0.93, 0.1], handL: [0.2, 0.97, 0], uarmR: [-0.72, 0.68, 0.1], farmR: [-0.35, 0.93, 0.1], handR: [-0.2, 0.97, 0] });
const SHRUG = add(STAND, { uarmL: [0.65, -0.72, 0.25], farmL: [0.75, 0.25, 0.6], handL: [0.95, 0.1, 0.3], uarmR: [-0.65, -0.72, 0.25], farmR: [-0.75, 0.25, 0.6], handR: [-0.95, 0.1, 0.3], head: [0.18, 0.96, 0.1] });
const POINT_UP = add(STAND, { uarmL: [0.6, 0.35, 0.5], farmL: [0.1, 0.98, 0.15], handL: [0, 1, 0.05], uarmR: [-0.88, -0.45, -0.15], farmR: [0.72, -0.66, 0.2], handR: [0.8, -0.3, 0.3] });
const BALANCE = (w: number): Pose => add(STAND, { uarmL: [0.95, 0.12 + 0.25 * w, 0.1], farmL: [0.92, 0.3 + 0.3 * w, 0.15], uarmR: [-0.95, 0.12 - 0.25 * w, 0.1], farmR: [-0.92, 0.3 - 0.3 * w, 0.15], thighL: [0.3, -0.92, 0.25], shinL: [0.1, -0.95, -0.3], thighR: [-0.3, -0.92, 0.25], shinR: [-0.1, -0.95, -0.3] });
/** Points at the box with his left arm, `k` jabs a little further. */
const POINTS = (k: number): Pose => add(STAND, { uarmL: [0.28, -0.12, 0.95], farmL: [0.12, 0.02 + 0.2 * k, 0.98], handL: [0.1, 0.05 + 0.2 * k, 0.98], uarmR: [-0.88, -0.45, -0.15], farmR: [0.72, -0.66, 0.2], handR: [0.8, -0.3, 0.3] });
/** Running, `a` in radians of stride. */
export const RUN = (a: number): Pose => {
  const leg = (o: number): Vec3 => [0, -0.78, 0.95 * Math.sin(a + o)];
  const shin = (o: number): Vec3 => [0, -0.75, -0.55 + 0.6 * Math.sin(a + o - 0.9)];
  return add(STAND, {
    hips: [0, 0.97, 0.22],
    spine: [0, 0.96, 0.26],
    chest: [0, 0.96, 0.26],
    neck: [0, 0.99, 0.1],
    uarmL: [0.25, -0.75, -0.75 * Math.sin(a)],
    farmL: [0.05, 0.05 - 0.2 * Math.sin(a), 0.95],
    uarmR: [-0.25, -0.75, 0.75 * Math.sin(a)],
    farmR: [-0.05, 0.05 + 0.2 * Math.sin(a), 0.95],
    thighL: leg(0),
    shinL: shin(0),
    thighR: leg(Math.PI),
    shinR: shin(Math.PI),
  });
};

// ---- the bits ----

const UP: Vec3 = [0, 1, 0];
const held = (id: string, t = 0, more: Partial<Held> = {}): Held => ({ id, at: "palmR", t, up: UP, ...more });
const TOWARD = 0.95; // turned to the box

// ReviewGuard. The reviews spill over the edge of their box, onto him.
const rain = (t: number): Bit => {
  const open = smooth(OPENS - 0.1, OPENS + 0.12, t);
  const hit = during(0.55, 0.95, t, 0.05);
  return {
    pose: t < 0.55 ? PALM_OUT : t < 0.85 ? add(B.CROUCH, { uarmL: [0.6, 0.7, 0.35], farmL: [-0.6, 0.75, 0.1], uarmR: [-0.6, 0.7, 0.35], farmR: [0.6, 0.75, 0.1] }) : HOLDS,
    yaw: t < 0.85 ? 0.45 : 0.3,
    squash: 1 - 0.14 * hit,
    face: t < 0.55 ? "calm" : t < OPENS ? "shocked" : "happy",
    mark: t < 0.5 ? "?" : t < OPENS ? "!" : undefined,
    props: [...(t > 0.85 ? [held("umbrella", open)] : []), ...(t < STOPS + 1.2 ? [{ id: "drops", at: "spot" as const, t }] : [])],
  };
};
// The date is taken away: so, nearly, is he. The gust turns the umbrella
// inside out and flies him like a flag.
const gust = (t: number): Bit => {
  const up = during(0.35, 2, t, 0.35);
  const w = Math.sin(t * 24);
  const landed = t > 2;
  return {
    pose: t < 0.35 ? add(HOLDS, { chest: [0.15, 0.97, 0.15] }) : !landed ? FLUTTER(w) : t < 2.25 ? add(B.CROUCH, RIGHT_UP) : add(HOLDS, { head: [0.22 * (1 - smooth(2.9, 3.4, t)) * Math.sin(t * 11), 0.96, 0.15] }),
    yaw: landed ? 0.2 : 0.55,
    roll: up * (0.3 * Math.sin((t - 0.35) * 5.6) + 0.04 * w),
    up: 0.6 * up + 0.04 * up * Math.sin(t * 13),
    squash: 1 - 0.2 * hop(2, 2.25, t),
    face: t < 0.35 ? "calm" : !landed ? "shocked" : t < 3.6 ? "dizzy" : "sad",
    mark: t < 0.35 ? "!" : undefined,
    props: [held("umbrella", 1 + smooth(0.3, 0.5, t))],
  };
};
// With the history the fakes gather on one side, and he helps: three swings
// of the shut umbrella, a fake off the end of each.
const HITS = [0.62, 1.42, 2.22];
const bat = (t: number): Bit => {
  const from = [...HITS].reverse().find((h) => t > h - 0.62) ?? HITS[0];
  const through = t > from - 0.08 && t < from + 0.28;
  const done = t > 2.6;
  return {
    pose: done ? add(HOLDS, { uarmR: [-0.6, -0.72, 0.3], farmR: [0.05, 0.85, 0.5], uarmL: B.PROUD.uarmL, farmL: B.PROUD.farmL, handL: B.PROUD.handL }) : through ? THROUGH : BACK_SWING,
    yaw: done ? 0.25 : through ? 0.75 : 0.15,
    face: done ? "happy" : "effort",
    props: [held("umbrella", 0, { up: done ? UP : through ? [0.35, 0.15, 1] : [-0.5, 0.75, -0.4] }), ...(t < 3.2 ? [{ id: "fakes", at: "spot" as const, t }] : [])],
  };
};

// NexusRAG. Looks for the passage, then hauls it out of the page on a rope as
// the dots come loose in the box.
const FREE = 2.75;
const haul = (t: number): Bit => {
  if (t < 1.25) return { pose: SEARCH, yaw: 0.95 + 0.25 * Math.sin(t * 5), face: "calm", mark: t > 0.8 ? "!" : "?", props: [held("magnifier")] };
  if (t < FREE) {
    const k = 0.5 + 0.5 * Math.sin((t - 1.25) * 9.5);
    return { pose: HEAVE(k), yaw: 1.2, dx: -0.1 - 0.12 * smooth(1.25, FREE, t) - 0.04 * k, face: "effort", mark: "sweat", rope: 0.55 };
  }
  const s = t - FREE;
  if (s < 0.3) return { pose: add(B.FALL, { hips: [0, 0.75, -0.65] }), yaw: 0.9, dx: -0.22 - 0.12 * smooth(0, 0.3, s), up: 0.18 * hop(0, 0.3, s), face: "shocked", props: [held("page")] };
  return { pose: s < 0.9 ? ON_FLOOR : READS, yaw: 0.5, dx: -0.3, sits: true, squash: 1 - 0.18 * hop(0.3, 0.5, s), face: s < 0.9 ? "dizzy" : "happy", props: [held("page")] };
};
const agrees = (t: number): Bit => ({
  pose: t < 0.7 ? add(STAND, { ...SHOWS, head: [-0.22, 0.93, 0.3] }) : add(THUMB, SHOWS),
  yaw: 0.35,
  up: 0.1 * hop(0.7, 1, t),
  face: t < 0.7 ? "calm" : t < 1.6 ? "wink" : "happy",
  props: [held("page")],
});
// The check lets the opposite through as well. He reads it twice.
const objects = (t: number): Bit => {
  const no = Math.sin(t * 15) * during(1, 2.1, t);
  return {
    pose: t < 0.55 ? add(STAND, { ...SHOWS, head: [-0.22, 0.93, 0.3] }) : t < 1 ? add(CHEER, { ...SHOWS, hips: [0, 0.96, -0.25] }) : t < 2.2 ? add(POINTS(0), { ...SHOWS, head: [0.12 * no, 0.98, 0.1] }) : add(FACEPALM, SHOWS),
    yaw: t < 1 ? 0.3 : t < 2.2 ? 0.8 + 0.25 * no : 0.25,
    up: 0.12 * hop(0.55, 0.85, t),
    squash: 1 + 0.12 * hop(0.5, 0.9, t),
    face: t < 0.55 ? "calm" : t < 1 ? "shocked" : t < 2.2 ? "angry" : "sad",
    mark: t < 0.55 ? undefined : t < 1 ? "!" : t < 2.2 ? undefined : "…",
    props: [held("page")],
  };
};

// SafeFlow. A steward with light sticks, waving the crowd to its gates.
/** `out`: how far they lean apart; below 0 they cross. */
const wands = (out: number, front = 0.2): Held[] => [held("wand", 0, { up: [-out, 1, front] }), held("wand", 0, { key: "wandL", at: "palmL", up: [out, 1, front] })];
const X = -0.85;
const marshal = (t: number): Bit => {
  const end = smooth(3.2, 3.6, t);
  return { pose: end > 0.5 ? CROSSED : WAVES(0.5 + 0.5 * Math.sin(t * 8.5)), yaw: 0.35, up: 0.03 * Math.abs(Math.sin(t * 8.5)) * (1 - end), face: end > 0.5 ? "calm" : "effort", props: end > 0.5 ? wands(X) : wands(0.25, 0.9 * (0.5 + 0.5 * Math.sin(t * 8.5))) };
};
// Room at the gate: sends them through with everything he has, and bows.
const through = (t: number): Bit => {
  const a = t * 15;
  const spin: Pose = add(STAND, { uarmL: [0.35, Math.sin(a), Math.cos(a)], farmL: [0.2, Math.sin(a), Math.cos(a)], handL: [0.1, Math.sin(a), Math.cos(a)], uarmR: [-0.35, Math.sin(a + 2.6), Math.cos(a + 2.6)], farmR: [-0.2, Math.sin(a + 2.6), Math.cos(a + 2.6)], handR: [-0.1, Math.sin(a + 2.6), Math.cos(a + 2.6)], thighL: [0.3, -0.9, 0.35], thighR: [-0.3, -0.9, -0.3] });
  return { pose: t < 1.7 ? spin : t < 2.7 ? BOW : CHEER, yaw: t < 1.7 ? 0.95 : 0.3, up: 0.1 * hop(2.75, 3, t), face: t < 1.7 ? "effort" : "happy", props: t < 1.7 ? wands(0.2, 1) : wands(0.35) };
};
// Under maintenance: hard hat on, sticks crossed. A bit of the gate falls on him.
const BONK = 1.9;
const closed = (t: number): Bit => ({
  pose: t < 0.4 ? add(CHEER, {}) : t > BONK && t < BONK + 0.25 ? add(B.CROUCH, {}) : CROSSED,
  yaw: 0.2,
  squash: 1 - 0.3 * hop(BONK, BONK + 0.3, t),
  face: t < BONK ? "angry" : t < BONK + 1.3 ? "dizzy" : "calm",
  props: [...wands(t > 0.4 && (t < BONK || t > BONK + 0.25) ? X : 0.35), { id: "hardhat", at: "head" as const, offset: [0, 0.11, 0] as Vec3 }, ...(t < 3 ? [{ id: "brick", at: "spot" as const, t: t - BONK }] : [])],
});
// VIP only: a doorman, and the answer is no.
const doorman = (t: number): Bit => {
  const no = Math.sin(t * 6.5) * during(0.7, 2.6, t, 0.3);
  return { pose: add(FOLDED, { head: [0, 0.99, -0.1] }), yaw: 0.25 + 0.5 * no, squash: 1 + 0.06 * smooth(0, 0.4, t), face: "cool", props: [{ id: "bowtie", at: "chest", scale: 1.6, offset: [0, 0.1, 0.105] }] };
};

// ---- the four after, on the hairline over their list ----

// MLFlowForge: clear the bar or don't ship. He doesn't; then he does.
const RUN_UP = 1.5;
const vault = (t: number): Bit => {
  const gate = (n: number): Held => ({ id: "bar", at: "spot", t: n });
  // Into it, down, back for another go, over.
  if (t < 0.55) return { pose: RUN(t * 19), yaw: 1.3, dx: -RUN_UP * (1 - t / 0.55) - 0.2, face: "happy", props: [gate(Math.min(1, t / 0.3))] };
  if (t < 1.25) return { pose: t < 0.8 ? B.FALL : ON_FLOOR, sits: t >= 0.8, yaw: 0.8, dx: -0.2 - 0.35 * smooth(0.55, 0.8, t), up: 0.2 * hop(0.55, 0.8, t), face: "dizzy", squash: 1 - 0.2 * hop(0.8, 1, t), props: [gate(1 + (t - 0.55) / 1.5)] };
  if (t < 2) return { pose: RUN(-t * 15), yaw: 1.2, dx: -0.55 - (RUN_UP - 0.45) * smooth(1.25, 2, t), face: "angry", props: [gate(1 + (t - 0.55) / 1.5)] };
  if (t < 2.45) return { pose: RUN(t * 21), yaw: 1.35, dx: -RUN_UP + 0.1 + (RUN_UP - 0.75) * ((t - 2) / 0.45), face: "effort", props: [gate(1 + (t - 0.55) / 1.5)] };
  if (t < 3.2) {
    const s = (t - 2.45) / 0.75;
    return { pose: s < 0.75 ? B.TUCK : B.FALL, yaw: 1.35, pitch: TAU * smooth(0.05, 0.9, s), dx: -0.65 + 1.4 * s, air: true, up: (BAR * UNIT + 0.08) * hop(0, 1, s), face: "effort", props: [gate(2)] };
  }
  return { pose: t < 3.4 ? B.CROUCH : CHEER, yaw: 0.2, dx: 0.75, squash: 1 - 0.2 * hop(3.2, 3.45, t), up: 0.12 * hop(3.55, 3.85, t), face: "happy", props: [gate(2)] };
};
// EduLens: misconceptions. A brilliant idea, until it isn't.
const idea = (t: number): Bit => {
  const pop = 2.25;
  const glow = t < 1.5 ? smooth(0.45, 0.75, t) : t < pop ? 1 + (t - 1.5) / (pop - 1.5) : 2 + (t - pop) / 0.6;
  return {
    pose: t < 0.5 ? add(THUMB, { farmL: [-0.45, 0.8, 0.3], handL: [-0.4, 0.8, 0.2] }) : t < 1.5 ? POINT_UP : t < pop ? add(STAND, { head: [0, 0.85, -0.5] }) : t < 2.9 ? B.CROUCH : SHRUG,
    yaw: 0.25,
    up: 0.1 * hop(0.55, 0.85, t),
    squash: 1 - 0.22 * hop(pop, pop + 0.35, t),
    face: t < 0.5 ? "calm" : t < 1.5 ? "happy" : t < pop + 0.6 ? "shocked" : "sad",
    mark: t < 0.45 ? "…" : undefined,
    props: glow > 0 && glow < 3 ? [{ id: "bulb", at: "spot", offset: [0, 1.22, 0], t: glow }] : [],
  };
};
// Polarization: argues both sides, with himself.
const argue = (t: number): Bit => {
  const turn = Math.floor(t / 0.62);
  const over = t > 0.62 * 5;
  const side = turn % 2 ? -1 : 1;
  const jab = Math.sin(t * 20);
  if (over) return { pose: t < 3.6 ? add(STAND, { head: [0.25 * Math.sin(t * 9) * (1 - smooth(3.2, 3.6, t)), 0.96, 0.1] }) : SHRUG, yaw: 0.1, face: t < 3.9 ? "dizzy" : "calm" };
  const jabs = add(POINTS(jab), { hips: [0, 0.97, 0.2], chest: [0, 0.95, 0.3] });
  return { pose: side > 0 ? jabs : mirror(jabs), yaw: 1.1 * side, dx: 0.16 * -side, up: 0.05 * hop(0, 0.2, t - turn * 0.62), face: side > 0 ? "angry" : "effort", mark: "!" };
};
// JobForge: jobs keep arriving, and the queue is his head.
const stack = (t: number): Bit => {
  const beat = t * 0.95;
  const landed = Math.min(3, Math.floor(beat + (1 - LAND)));
  const last = landed > 0 ? (landed - 1 + LAND) / 0.95 : 0;
  const shake = landed ? Math.exp(-(t - last) * 2.6) : 0;
  const w = Math.sin(t * 13) * shake * (1 - smooth(3.7, 4.3, t));
  return { pose: BALANCE(w), yaw: 0.15, roll: 0.05 * w, squash: 1 - 0.12 * landed * 0.5 - 0.12 * hop(last, last + 0.25, t) * (landed ? 1 : 0), face: landed < 1 ? "happy" : landed < 3 ? "effort" : "shocked", mark: landed > 1 ? "sweat" : undefined, props: [{ id: "crates", at: "head", scale: 0.78, offset: [0, 0.23, 0], t: Math.min(beat, 4) }] };
};

export const ACTS: Record<string, (t: number) => Bit> = {
  "0:rain": rain,
  "0:gust": gust,
  "0:bat": bat,
  "1:haul": haul,
  "1:truth": agrees,
  "1:opposite": objects,
  "2:arrive": marshal,
  "2:safe": through,
  "2:closed": closed,
  "2:doorman": doorman,
  "3:0": vault,
  "3:1": idea,
  "3:2": argue,
  "3:3": stack,
};

/** Clicked: jumps out of his skin, then waves. */
export const poked = (t: number): Bit => {
  const s = Math.sin(t * 13);
  return t < 0.4
    ? { pose: B.FALL, yaw: 0.1, up: 0.28 * hop(0, 0.4, t), squash: 1 + 0.12 * hop(0, 0.35, t), face: "shocked", mark: "!" }
    : { pose: add(STAND, { uarmL: [0.75, 0.45, 0.2], farmL: [0.2 + 0.5 * s, 0.95, 0.15], handL: [0.1 + 0.6 * s, 0.95, 0.1] }), yaw: 0.1, squash: 1 - 0.12 * hop(0.4, 0.6, t), face: "happy" };
};
/** Left alone beside a box: taps his foot, then points at what there is to press. */
export const nudge = (t: number): Bit => {
  const tap = Math.max(0, Math.sin(t * 11));
  return t < 1.5
    ? { pose: add(FOLDED, { footL: [0.1, -0.4 + 0.5 * tap, 0.9] }), yaw: 0.15, face: "calm", mark: "…" }
    : { pose: POINTS(Math.sin(t * 9) * during(1.5, 3.2, t)), yaw: 0.8, dx: 0.04 * Math.abs(Math.sin(t * 9)) * during(1.5, 3.2, t), face: "happy" };
};

// ---- for the director ----

const HAND_REST = { palmR: new Vector3(-0.638, -0.765, 0.085).normalize(), palmL: new Vector3(0.638, -0.765, 0.085).normalize() };
const hand = new Quaternion();
const wanted = new Quaternion();
const x = new Vector3();
const y = new Vector3();
const z = new Vector3();
const frame = new Matrix4();
const euler = new Euler();

/** His props as the director takes them. "spot" is the ground where he
    stands, which stays put while he moves: `spot` is it in window pixels. */
export const props = (bit: Bit, pose: Pose, spot: { x: number; y: number }, height: number): Prop[] =>
  (bit.props ?? []).map(({ up, at, ...prop }): Prop => {
    const scale = (prop.scale ?? 1) * UNIT;
    if (at === "spot") {
      const [ox, oy, oz] = prop.offset ?? [0, 0, 0];
      return { ...prop, scale, at: "page", offset: [spot.x + ox * height, spot.y - oy * height, oz] };
    }
    if (!up || (at !== "palmR" && at !== "palmL")) return { ...prop, scale, at };
    hand.setFromUnitVectors(HAND_REST[at], x.set(...(at === "palmR" ? pose.handR! : pose.handL!)).normalize());
    y.set(...up).normalize();
    z.set(0, 0, 1).addScaledVector(y, -y.z);
    if (z.lengthSq() < 0.01) z.set(0, 1, 0).addScaledVector(y, -y.y);
    x.crossVectors(y, z.normalize());
    euler.setFromQuaternion(hand.invert().multiply(wanted.setFromRotationMatrix(frame.makeBasis(x, y, z))));
    return { ...prop, scale, at, turn: [euler.x, euler.y, euler.z] };
  });
