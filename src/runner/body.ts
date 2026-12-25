import { Quaternion, Vector3 } from "three";
import type { Pose, Vec3 } from "./poses";

// Where Runner's hips are when the right hand holds a point, or the soles
// stand on one: the scenes move the hips along smooth paths and work back to
// the hand the director places Runner by. The skeleton is runner.bin's own.

type Bone = Exclude<keyof Pose, "twist">;
const SKELETON: [Bone, Bone | null, Vec3, Vec3][] = [
  ["hips", null, [0, 0.86, 0], [0, 0.97, 0]],
  ["spine", "hips", [0, 0.97, 0], [0, 1.14, 0]],
  ["chest", "spine", [0, 1.14, 0], [0, 1.38, 0]],
  ["neck", "chest", [0, 1.38, 0], [0, 1.46, 0]],
  ["head", "neck", [0, 1.46, 0], [0, 1.85, 0]],
  ["uarmL", "chest", [0.2, 1.32, 0], [0.4, 1.13, -0.01]],
  ["farmL", "uarmL", [0.4, 1.13, -0.01], [0.575, 0.93, 0.02]],
  ["handL", "farmL", [0.575, 0.93, 0.02], [0.65, 0.84, 0.03]],
  ["thighL", "hips", [0.1, 0.84, 0], [0.135, 0.47, 0.025]],
  ["shinL", "thighL", [0.135, 0.47, 0.025], [0.15, 0.13, -0.01]],
  ["footL", "shinL", [0.15, 0.13, -0.01], [0.17, 0.05, 0.18]],
  ["uarmR", "chest", [-0.2, 1.32, 0], [-0.4, 1.13, -0.01]],
  ["farmR", "uarmR", [-0.4, 1.13, -0.01], [-0.575, 0.93, 0.02]],
  ["handR", "farmR", [-0.575, 0.93, 0.02], [-0.65, 0.84, 0.03]],
  ["thighR", "hips", [-0.1, 0.84, 0], [-0.135, 0.47, 0.025]],
  ["shinR", "thighR", [-0.135, 0.47, 0.025], [-0.15, 0.13, -0.01]],
  ["footR", "shinR", [-0.15, 0.13, -0.01], [-0.17, 0.05, 0.18]],
];
export const BONES = SKELETON.map(([name]) => name);
/** Runner's height in the skeleton's units. */
const TALL = 1.95;
// From an ankle down to the sole.
const SOLE = 0.13;
// How far along the hand its grip is.
const GRIP = 0.8;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const rest = SKELETON.map(([name, parent, from, to]) => {
  const head = new Vector3(...from);
  const dir = new Vector3(...to).sub(head);
  const length = dir.length();
  return { name, parent: parent ? BONES.indexOf(parent) : -1, head, dir: dir.normalize(), length };
});
const at = rest.map(() => new Vector3());
const turn = rest.map(() => new Quaternion());
const HAND = BONES.indexOf("handR");
const ANKLES = [BONES.indexOf("footL"), BONES.indexOf("footR")];
const v = new Vector3();
const root = new Quaternion();
const q = new Quaternion();

/** From the hips, in heights of Runner, y up: the gripping hand and the lower
    sole. The turn is around the hips, as the director applies it. */
export const reach = (pose: Pose, yaw: number, roll: number, pitch: number) => {
  rest.forEach((bone, i) => {
    const dir = pose[bone.name];
    if (bone.parent < 0) at[i].set(0, 0, 0);
    else at[i].subVectors(bone.head, rest[bone.parent].head).applyQuaternion(turn[bone.parent]).add(at[bone.parent]);
    if (dir) turn[i].setFromUnitVectors(bone.dir, v.set(...dir).normalize());
    else if (bone.parent >= 0) turn[i].copy(turn[bone.parent]);
    else turn[i].identity();
  });
  root.setFromAxisAngle(Z, roll).multiply(q.setFromAxisAngle(Y, yaw)).multiply(q.setFromAxisAngle(X, pitch));
  v.copy(rest[HAND].dir).multiplyScalar(rest[HAND].length * GRIP).applyQuaternion(turn[HAND]).add(at[HAND]).applyQuaternion(root);
  const hand = { x: v.x / TALL, y: v.y / TALL };
  const sole = Math.min(...ANKLES.map((i) => v.copy(at[i]).applyQuaternion(root).y)) - SOLE;
  return { hand, sole: sole / TALL };
};

/** The twist of a pose, `k` of the way to another's. */
export const twisting = (from: Pose, to: Pose, k: number): Vec3 => {
  const [a, b] = [from.twist ?? [0, 0], to.twist ?? [0, 0]];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0];
};

/** From the hips down to what he sits on, in heights. */
export const SEAT = 0.067;

/** The same pose with every bone named, for easing between any two. */
export const complete = (pose: Pose): Pose => {
  const out: Pose = {};
  rest.forEach((bone, i) => {
    const dir = pose[bone.name];
    if (dir) turn[i].setFromUnitVectors(bone.dir, v.set(...dir).normalize());
    else if (bone.parent >= 0) turn[i].copy(turn[bone.parent]);
    else turn[i].identity();
    v.copy(bone.dir).applyQuaternion(turn[i]);
    out[bone.name] = [v.x, v.y, v.z];
  });
  if (pose.twist) out.twist = pose.twist;
  return out;
};

type Full = Required<Omit<Pose, "twist">>;
const full = (pose: Pose): Full => ({ ...HANG_BASE, ...pose }) as Full;

const HANG_BASE: Pose = {
  hips: [0, 1, 0.06],
  spine: [0, 1, 0.06],
  chest: [-0.05, 1, 0.04],
  neck: [0, 1, 0.08],
  head: [0, 1, 0.04],
  uarmR: [-0.26, 0.95, 0.12],
  farmR: [0.14, 0.98, 0.08],
  handR: [0.06, 1, 0],
  uarmL: [0.5, -0.86, 0.02],
  farmL: [0.12, -0.93, 0.32],
  handL: [0, -0.95, 0.3],
  thighL: [0.12, -0.95, 0.28],
  shinL: [0.05, -0.94, -0.34],
  footL: [0.05, -0.7, 0.7],
  thighR: [-0.1, -0.99, 0.02],
  shinR: [-0.04, -0.9, -0.42],
  footR: [-0.05, -0.85, 0.5],
};
const STANDING: Pose = {
  hips: [0, 1, 0],
  spine: [0, 1, 0],
  chest: [0, 1, 0],
  uarmL: [0.55, -0.82, -0.12],
  farmL: [0.02, -0.86, 0.5],
  handL: [-0.12, -0.85, 0.5],
  uarmR: [-0.5, -0.86, -0.1],
  farmR: [-0.12, -0.8, 0.58],
  handR: [0.12, -0.85, 0.5],
  thighL: [0.24, -0.97, 0.06],
  shinL: [0.1, -0.99, -0.06],
  footL: [0.1, -0.4, 0.9],
  thighR: [-0.2, -0.97, -0.02],
  shinR: [-0.1, -0.99, -0.04],
  footR: [-0.1, -0.4, 0.9],
};

export const HANG = full({});
export const PULL = full({
  uarmR: [-0.1, 0.99, 0.05],
  farmR: [0.08, 0.99, 0.02],
  uarmL: [0.3, -0.95, -0.1],
  farmL: [0.1, -0.99, -0.05],
  thighL: [0.06, -1, 0.05],
  shinL: [0.03, -0.98, -0.18],
  thighR: [-0.06, -1, -0.05],
  shinR: [-0.03, -0.95, -0.3],
  footL: [0.03, -0.95, 0.3],
  footR: [-0.03, -0.95, 0.3],
});
export const SWING = full({
  hips: [0, 0.96, 0.2],
  spine: [0, 0.97, 0.2],
  chest: [-0.05, 0.98, 0.16],
  uarmL: [0.82, -0.25, -0.5],
  farmL: [0.6, 0.1, -0.55],
  thighL: [0.16, -0.4, 0.85],
  shinL: [0.06, -0.9, -0.38],
  footL: [0.05, -0.6, 0.7],
  thighR: [-0.12, -0.9, -0.3],
  shinR: [-0.06, -0.62, -0.75],
  footR: [-0.05, -0.95, -0.05],
});
// Both hands on the line, knees up.
export const CLING = full({
  uarmL: [-0.02, 0.86, 0.5],
  farmL: [-0.72, 0.68, 0.1],
  handL: [-0.4, 0.9, 0],
  head: [0, 0.98, -0.2],
  thighL: [0.18, 0.15, 0.97],
  shinL: [-0.1, -0.95, -0.2],
  thighR: [-0.18, 0.05, 0.98],
  shinR: [0.1, -0.95, -0.25],
});
export const ASLEEP = full({
  chest: [-0.05, 0.93, 0.36],
  neck: [0.02, 0.62, 0.78],
  head: [0.12, 0.6, 0.8],
  uarmL: [0.2, -0.97, 0.12],
  farmL: [0.05, -0.99, 0.08],
  handL: [0, -1, 0],
  thighL: [0.08, -0.99, 0.12],
  shinL: [0.03, -0.99, -0.12],
  footL: [0.03, -0.9, 0.4],
  thighR: [-0.08, -0.99, 0.06],
  shinR: [-0.02, -0.97, -0.22],
  footR: [-0.03, -0.9, 0.4],
});
// Leaning back in a chair that isn't there, one ankle on the other knee.
export const LOUNGE = full({
  hips: [0, 0.86, -0.5],
  spine: [0, 0.92, -0.38],
  chest: [0, 0.98, -0.18],
  neck: [0, 0.98, 0.2],
  head: [0, 0.96, 0.26],
  uarmL: [0.36, -0.7, 0.6],
  farmL: [-0.3, 0.12, 0.95],
  handL: [-0.2, -0.1, 0.97],
  thighL: [0.1, 0.02, 1],
  shinL: [0, -0.98, 0.16],
  footL: [0, -0.2, 1],
  thighR: [-0.5, 0.16, 0.85],
  shinR: [0.9, -0.15, 0.4],
  footR: [0.4, 0.5, 0.75],
});
export const HEADPHONE = full({
  uarmL: [0.88, -0.42, 0.1],
  farmL: [-0.5, 0.86, 0.02],
  handL: [-0.55, 0.8, 0],
  head: [0.16, 0.98, 0.1],
  neck: [0.06, 0.98, 0.14],
});
// Knees up, away from whatever is coming from below.
export const TOES_UP = full({
  neck: [0, 0.8, 0.6],
  head: [0, 0.75, 0.66],
  uarmL: [0.95, 0.1, 0.2],
  farmL: [0.8, 0.55, 0.2],
  thighL: [0.24, 0.3, 0.92],
  shinL: [0.05, -0.8, 0.55],
  thighR: [-0.24, 0.15, 0.95],
  shinR: [-0.05, -0.85, 0.5],
});
export const STAND = full(STANDING);
export const CROUCH = full({
  ...STANDING,
  hips: [0, 0.9, 0.42],
  spine: [0, 0.84, 0.54],
  chest: [0, 0.84, 0.54],
  neck: [0, 0.95, 0.3],
  uarmL: [0.8, -0.5, -0.3],
  farmL: [0.6, -0.4, 0.5],
  uarmR: [-0.8, -0.5, -0.3],
  farmR: [-0.6, -0.4, 0.5],
  thighL: [0.3, -0.45, 0.84],
  shinL: [0.05, -0.8, -0.6],
  thighR: [-0.3, -0.45, 0.84],
  shinR: [-0.05, -0.8, -0.6],
});
// Peering over the edge, hands on knees.
export const PEER = full({
  ...STANDING,
  hips: [0, 0.8, 0.6],
  spine: [0, 0.68, 0.73],
  chest: [0, 0.6, 0.8],
  neck: [0, 0.5, 0.86],
  head: [0, 0.55, 0.84],
  uarmL: [0.3, -0.92, 0.22],
  farmL: [0.02, -0.98, 0.16],
  uarmR: [-0.3, -0.92, 0.22],
  farmR: [-0.02, -0.98, 0.16],
  thighL: [0.2, -0.92, 0.34],
  shinL: [0.08, -0.94, -0.3],
  thighR: [-0.2, -0.92, 0.34],
  shinR: [-0.08, -0.94, -0.3],
});
export const PROUD = full({
  ...STANDING,
  chest: [0, 0.99, -0.1],
  neck: [0, 1, 0],
  head: [0, 0.99, -0.1],
  uarmL: [0.88, -0.45, -0.15],
  farmL: [-0.72, -0.66, 0.2],
  handL: [-0.8, -0.3, 0.3],
  uarmR: [-0.88, -0.45, -0.15],
  farmR: [0.72, -0.66, 0.2],
  handR: [0.8, -0.3, 0.3],
});
export const SIT = full({
  ...STANDING,
  hips: [0, 0.99, -0.12],
  spine: [0, 0.99, -0.08],
  uarmL: [0.42, -0.88, -0.2],
  farmL: [0.1, -0.98, 0.1],
  uarmR: [-0.42, -0.88, -0.2],
  farmR: [-0.1, -0.98, 0.1],
  thighL: [0.2, -0.12, 0.97],
  shinL: [0.04, -0.98, 0.18],
  footL: [0.05, -0.35, 0.93],
  thighR: [-0.2, -0.12, 0.97],
  shinR: [-0.04, -0.99, 0.02],
  footR: [-0.05, -0.35, 0.93],
});
export const TUCK = full({
  hips: [0, 0.96, 0.28],
  spine: [0, 0.85, 0.52],
  chest: [0, 0.75, 0.66],
  neck: [0, 0.7, 0.7],
  head: [0, 0.7, 0.7],
  uarmL: [0.5, -0.55, 0.66],
  farmL: [-0.25, -0.75, 0.6],
  handL: [-0.3, -0.7, 0.5],
  uarmR: [-0.5, -0.55, 0.66],
  farmR: [0.25, -0.75, 0.6],
  handR: [0.3, -0.7, 0.5],
  thighL: [0.2, 0.1, 0.97],
  shinL: [0.02, -0.94, -0.3],
  thighR: [-0.2, -0.05, 0.97],
  shinR: [-0.02, -0.9, -0.42],
});
export const FALL = full({
  uarmL: [0.8, 0.6, 0],
  farmL: [0.4, 0.9, 0.1],
  handL: [0.2, 0.95, 0.1],
  uarmR: [-0.8, 0.6, 0],
  farmR: [-0.4, 0.9, 0.1],
  handR: [-0.2, 0.95, 0.1],
  thighL: [0.35, -0.75, 0.55],
  shinL: [0.1, -0.8, -0.6],
  thighR: [-0.3, -0.92, -0.1],
  shinR: [-0.1, -0.7, -0.7],
});
