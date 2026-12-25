// How Runner holds himself. A pose says which way each bone points, in his
// own space: +y up, +z the way he faces, +x his left. A bone that isn't
// named follows its parent, as if it were stiff there.

export type Vec3 = [number, number, number];
export type Bone = "hips" | "spine" | "chest" | "neck" | "head" | "uarmL" | "farmL" | "handL" | "uarmR" | "farmR" | "handR" | "thighL" | "shinL" | "footL" | "thighR" | "shinR" | "footR";
/** `twist`: his hips, then his shoulders, turned about his spine (radians,
    positive takes his left side back); the third number isn't used. */
export type Pose = Partial<Record<Bone, Vec3>> & { twist?: Vec3 };

/** Each bone's parent, and which way it points in the model as it was made. */
const BONES: Record<Bone, [Bone | null, Vec3]> = {
  hips: [null, [0, 1, 0]],
  spine: ["hips", [0, 1, 0]],
  chest: ["spine", [0, 1, 0]],
  neck: ["chest", [0, 1, 0]],
  head: ["neck", [0, 1, 0]],
  uarmL: ["chest", [0.725, -0.688, -0.036]],
  farmL: ["uarmL", [0.654, -0.748, 0.112]],
  handL: ["farmL", [0.638, -0.765, 0.085]],
  uarmR: ["chest", [-0.725, -0.688, -0.036]],
  farmR: ["uarmR", [-0.654, -0.748, 0.112]],
  handR: ["farmR", [-0.638, -0.765, 0.085]],
  thighL: ["hips", [0.094, -0.993, 0.067]],
  shinL: ["thighL", [0.044, -0.994, -0.102]],
  footL: ["shinL", [0.097, -0.386, 0.917]],
  thighR: ["hips", [-0.094, -0.993, 0.067]],
  shinR: ["thighR", [-0.044, -0.994, -0.102]],
  footR: ["shinR", [-0.097, -0.386, 0.917]],
};
const NAMES = Object.keys(BONES) as Bone[];

/** Swinging on the line, from falling into it (-1) to kicked through (1). */
export const swingAt = (v: number): Pose => ({ hips: [0, 0.96, 0.2], spine: [0, 0.97, 0.2], chest: [-0.05, 0.98, 0.16], neck: [0, 0.97, 0.15], uarmR: [-0.3, 0.93, 0.16], farmR: [0.1, 0.98, 0.16], handR: [0.1, 0.98, 0.1], uarmL: [0.82, -0.25, -0.45 - 0.15 * v], farmL: [0.6, 0.1, -0.5 - 0.3 * v], thighL: [0.16, -0.38 - 0.12 * v, 0.85], shinL: [0.06, -0.9, -0.38 + 0.2 * v], footL: [0.05, -0.6, 0.7], thighR: [-0.12, -0.9, -0.3 + 0.2 * v], shinR: [-0.06, -0.62, -0.75 + 0.1 * v], footR: [-0.05, -0.95, -0.05] });

const fly: Pose = { hips: [0, 0.97, 0.22], spine: [0, 0.97, 0.12], chest: [0, 1, 0.05], neck: [0, 0.97, 0.2], uarmR: [-0.55, 0.6, 0.55], farmR: [-0.2, 0.75, 0.6], uarmL: [0.85, 0.2, -0.45], farmL: [0.75, 0.35, -0.5], thighL: [0.2, -0.45, 0.85], shinL: [0.06, -0.85, -0.5], thighR: [-0.15, -0.8, -0.55], shinR: [-0.08, -0.55, -0.82], footR: [-0.05, -0.8, -0.5] };

export const POSES = {
  stand: { uarmL: [0.55, -0.82, -0.12], farmL: [0.02, -0.86, 0.5], handL: [-0.12, -0.85, 0.5], uarmR: [-0.5, -0.86, -0.1], farmR: [-0.12, -0.8, 0.58], thighL: [0.24, -0.97, 0.06], shinL: [0.1, -0.99, -0.06], thighR: [-0.2, -0.97, -0.02], shinR: [-0.1, -0.99, -0.04] },
  swing: swingAt(0),
  /** Just let go: long and open. */
  fly,
  /** The right arm out for the next line, the other one trailing. */
  reach: { ...fly, uarmR: [-0.12, 0.12, 1], farmR: [0.1, 0.2, 1], handR: [0.05, 0.2, 1], uarmL: [0.7, -0.35, -0.75], farmL: [0.6, -0.3, -0.8] },
  tuck: { hips: [0, 0.96, 0.28], spine: [0, 0.85, 0.52], chest: [0, 0.75, 0.66], neck: [0, 0.7, 0.7], uarmL: [0.5, -0.55, 0.66], farmL: [-0.25, -0.75, 0.6], uarmR: [-0.5, -0.55, 0.66], farmR: [0.25, -0.75, 0.6], thighL: [0.2, 0.1, 0.97], shinL: [0.02, -0.94, -0.3], thighR: [-0.2, -0.05, 0.97], shinR: [-0.02, -0.9, -0.42] },
  /** Nothing to hold: arms up, legs running on air. */
  fall: { hips: [0, 0.98, -0.18], spine: [0, 0.98, -0.2], chest: [0, 0.97, -0.24], neck: [0, 0.95, 0.3], uarmL: [0.75, 0.62, 0.2], farmL: [0.35, 0.9, 0.25], uarmR: [-0.8, 0.5, 0.3], farmR: [-0.5, 0.85, -0.1], thighL: [0.3, -0.5, 0.8], shinL: [0.12, -0.9, 0.1], thighR: [-0.3, -0.85, 0.4], shinR: [-0.12, -0.7, -0.7] },
  land: { hips: [0, 0.85, 0.5], spine: [0, 0.8, 0.6], chest: [0, 0.82, 0.55], neck: [0, 0.98, 0.15], uarmR: [-0.75, -0.4, -0.45], farmR: [-0.5, -0.65, 0.45], uarmL: [0.8, -0.25, -0.45], farmL: [0.6, -0.55, 0.45], thighL: [0.4, -0.55, 0.8], shinL: [0.08, -0.9, -0.45], thighR: [-0.4, -0.65, 0.65], shinR: [-0.08, -0.85, -0.55], footL: [0.1, -0.35, 0.93], footR: [-0.1, -0.35, 0.93] },
  /** On the line with both hands, right hand high. Mix with climb2 to go up. */
  climb: { spine: [0, 0.99, 0.1], neck: [0, 0.95, 0.2], uarmR: [-0.3, 0.92, 0.22], farmR: [0.32, 0.94, 0.12], handR: [0.1, 0.99, 0.1], uarmL: [0.5, 0.1, 0.86], farmL: [-0.5, 0.75, 0.42], handL: [-0.2, 0.97, 0.1], thighL: [0.25, -0.2, 0.95], shinL: [-0.2, -0.95, -0.25], footL: [-0.1, -0.75, 0.65], thighR: [-0.22, -0.62, 0.75], shinR: [0.16, -0.92, -0.36], footR: [0.05, -0.8, 0.6] },
  /** The pull: the right hand drawn down to the chest, knees falling. */
  climb2: { spine: [0, 0.99, 0.08], neck: [0, 0.97, 0.15], uarmR: [-0.5, 0.05, 0.86], farmR: [0.5, 0.78, 0.38], handR: [0.2, 0.97, 0.1], uarmL: [0.3, 0.92, 0.22], farmL: [-0.32, 0.94, 0.12], handL: [-0.1, 0.99, 0.1], thighL: [0.18, -0.85, 0.5], shinL: [-0.12, -0.95, -0.3], footL: [-0.05, -0.85, 0.5], thighR: [-0.15, -0.95, 0.28], shinR: [0.1, -0.97, -0.2], footR: [0.05, -0.85, 0.5] },
  /** On an edge, legs over it, hands beside him. Anchor "seat". */
  sit: { hips: [0, 0.99, -0.1], spine: [0, 0.99, 0.06], chest: [0, 0.99, 0.12], neck: [0, 0.99, 0.12], uarmL: [0.5, -0.82, -0.28], farmL: [0.22, -0.96, 0.12], handL: [0.3, -0.5, 0.8], uarmR: [-0.5, -0.82, -0.28], farmR: [-0.22, -0.96, 0.12], handR: [-0.3, -0.5, 0.8], thighL: [0.18, -0.08, 0.98], shinL: [0.04, -0.99, 0.12], footL: [0.1, -0.45, 0.88], thighR: [-0.18, -0.1, 0.98], shinR: [-0.03, -0.99, -0.1], footR: [-0.1, -0.5, 0.86] },
  /** The left hand up; mix with wave2 to and fro. The right is free for the line. */
  wave: { spine: [-0.04, 1, 0], chest: [-0.06, 0.99, 0.04], uarmL: [0.88, 0.42, 0.2], farmL: [0.42, 0.9, 0.15], handL: [0.3, 0.95, 0.1], uarmR: [-0.5, -0.86, -0.1], farmR: [-0.12, -0.8, 0.58], thighL: [0.24, -0.97, 0.06], shinL: [0.1, -0.99, -0.06], thighR: [-0.2, -0.97, -0.02], shinR: [-0.1, -0.99, -0.04] },
  wave2: { spine: [-0.02, 1, 0], chest: [-0.03, 0.99, 0.04], uarmL: [0.9, 0.36, 0.2], farmL: [-0.28, 0.94, 0.18], handL: [-0.45, 0.88, 0.1], uarmR: [-0.5, -0.86, -0.1], farmR: [-0.12, -0.8, 0.58], thighL: [0.24, -0.97, 0.06], shinL: [0.1, -0.99, -0.06], thighR: [-0.2, -0.97, -0.02], shinR: [-0.1, -0.99, -0.04] },
} satisfies Record<string, Pose>;

type Quat = [number, number, number, number];
const unit = ([x, y, z]: Vec3): Vec3 => {
  const n = Math.hypot(x, y, z) || 1;
  return [x / n, y / n, z / n];
};
/** The shortest turn from one direction to another, as three.js makes it. */
const between = (a: Vec3, b: Vec3): Quat => {
  const w = 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (w < 1e-6) return Math.abs(a[0]) > Math.abs(a[2]) ? [-a[1], a[0], 0, 0] : [0, -a[2], a[1], 0];
  const q: Quat = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], w];
  const n = Math.hypot(...q);
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
};
const turned = ([x, y, z, w]: Quat, [a, b, c]: Vec3): Vec3 => {
  const tx = 2 * (y * c - z * b);
  const ty = 2 * (z * a - x * c);
  const tz = 2 * (x * b - y * a);
  return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
};
const turnOf = (pose: Pose, bone: Bone): Quat => {
  const [parent, rest] = BONES[bone];
  const d = pose[bone];
  if (d) return between(unit(rest), unit(d));
  return parent ? turnOf(pose, parent) : [0, 0, 0, 1];
};

/** Part of the way from one pose to another; t may overshoot a little. */
export const mix = (a: Pose, b: Pose, t: number): Pose => {
  if (t === 0) return a;
  if (t === 1) return b;
  const out: Pose = {};
  for (const bone of NAMES) {
    if (!a[bone] && !b[bone]) continue;
    const rest = unit(BONES[bone][1]);
    const from = a[bone] ? unit(a[bone]!) : turned(turnOf(a, bone), rest);
    const to = b[bone] ? unit(b[bone]!) : turned(turnOf(b, bone), rest);
    out[bone] = unit([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t]);
  }
  if (a.twist || b.twist) {
    const [from, to] = [a.twist ?? [0, 0, 0], b.twist ?? [0, 0, 0]];
    out.twist = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, 0];
  }
  return out;
};
