import { add } from "../bit";
import * as B from "../body";
import type { Pose, Vec3 } from "../poses";

// How he holds himself in Skills' stunts and puns, beyond body.ts.

const other = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
/** Both arms alike, given for the left one: upper arm, forearm, hand. */
export const arms = (u: Vec3, f: Vec3, h: Vec3 = f): Pose => ({ uarmL: u, farmL: f, handL: h, uarmR: other(u), farmR: other(f), handR: other(h) });
export const left = (u: Vec3, f: Vec3, h: Vec3 = f): Pose => ({ uarmL: u, farmL: f, handL: h });
export const right = (u: Vec3, f: Vec3, h: Vec3 = f): Pose => ({ uarmR: u, farmR: f, handR: h });
/** Both legs alike, given for the left one: thigh, shin, foot. */
export const legs = (t: Vec3, s: Vec3, f: Vec3 = [0.1, -0.4, 0.9]): Pose => ({ thighL: t, shinL: s, footL: f, thighR: other(t), shinR: other(s), footR: other(f) });
export const back = (y: number, z: number): Pose => ({ hips: [0, y, z], spine: [0, y, z], chest: [0, y, z], neck: [0, 1, z * 0.4], head: [0, 1, 0] });

const on = (...more: Pose[]): Pose => more.reduce(add, B.STAND);

const STRAIGHT = legs([0.06, -1, 0], [0.03, -1, -0.06], [0.05, -0.95, 0.3]);
export const DIVE = on(arms([0.16, 0.98, 0.05], [-0.1, 0.99, 0.05]), STRAIGHT);
export const READY = on(back(0.94, 0.25), arms([0.35, 0.9, 0.25], [-0.35, 0.94, 0.1]), legs([0.16, -0.85, 0.45], [0.06, -0.9, -0.42]));
export const SUNBATHE = on(back(1, 0.05), arms([0.92, 0.38, -0.05], [-0.75, 0.6, -0.3]), {
  thighL: [0.12, -0.75, 0.62],
  shinL: [0.04, -0.72, -0.68],
  footL: [0.1, -0.7, 0.6],
  thighR: [0.02, -0.78, 0.62],
  shinR: [0.62, -0.3, 0.7],
  footR: [0.2, 0.4, 0.88],
});
export const FLAIL = on(arms([0.72, 0.68, 0.1], [0.5, 0.82, 0.3]), { head: [0, 0.95, -0.3], thighL: [0.5, -0.4, 0.75], shinL: [0.35, -0.85, 0.35], thighR: [-0.5, -0.6, 0.6], shinR: [-0.4, -0.8, -0.3] });
export const STAR = on(arms([0.8, 0.6, 0], [0.75, 0.66, 0]), legs([0.62, -0.78, 0], [0.6, -0.8, 0], [0.6, -0.6, 0.5]));
export const BALL = on(back(0.7, 0.7), { neck: [0, 0.4, 0.92], head: [0, 0.35, 0.93] }, arms([0.45, -0.35, 0.82], [-0.5, -0.55, 0.65]), legs([0.12, 0.45, 0.9], [0.02, -0.9, -0.42], [0.05, -0.6, 0.8]));
export const TADA = on(back(0.99, -0.12), arms([0.66, 0.74, 0.1], [0.55, 0.83, 0.1]), legs([0.12, -0.99, 0.02], [0.02, -0.99, -0.05]));
export const LEAP = on(back(0.96, 0.25), left([0.3, 0.3, 0.9], [0.1, 0.35, 0.93]), right([-0.55, 0.1, -0.83], [-0.4, 0.2, -0.9]), {
  thighL: [0.12, -0.1, 0.99],
  shinL: [0.06, -0.2, 0.98],
  footL: [0.05, 0.3, 0.95],
  thighR: [-0.12, -0.25, -0.96],
  shinR: [-0.06, -0.1, -0.99],
  footR: [-0.05, -0.6, -0.8],
});
/** Flat out: `a` is how far round the legs are (radians). */
export const sprint = (a: number): Pose => {
  const thigh = (o: number, x: number): Vec3 => [x, -0.72, Math.sin(a + o) * 1.05];
  const shin = (o: number, x: number): Vec3 => [x, -0.75, -0.55 + 0.65 * Math.sin(a + o - 0.9)];
  const swing = Math.sin(a);
  return on(back(0.9, 0.42), {
    uarmL: [0.3, -0.7, -0.95 * swing],
    farmL: [0.02, 0.25 - 0.3 * swing, 0.9],
    uarmR: [-0.3, -0.7, 0.95 * swing],
    farmR: [-0.02, 0.25 + 0.3 * swing, 0.9],
    thighL: thigh(0, 0.1),
    shinL: shin(0, 0.05),
    thighR: thigh(Math.PI, -0.1),
    shinR: shin(Math.PI, -0.05),
  });
};
// Under the ring above: flattened by it, holding it on bent arms, throwing it off.
const SQUAT = legs([0.6, -0.42, 0.68], [0.05, -0.92, -0.38]);
export const SQUASHED = on(back(0.86, 0.5), { neck: [0, 0.7, 0.7], head: [0, 0.8, 0.6] }, arms([0.85, -0.4, 0.1], [0.6, -0.7, 0.3]), SQUAT);
export const STRAIN = on(back(0.98, 0.15), { neck: [0, 0.9, 0.4], head: [0, 0.94, 0.33] }, arms([0.92, 0.35, 0.1], [0.05, 0.99, 0.05], [0.8, 0.5, 0]), SQUAT);
export const HOLD = on(back(1, 0), { head: [0, 0.95, -0.3] }, arms([0.5, 0.86, 0.05], [0.12, 0.99, 0], [0.7, 0.6, 0]), legs([0.3, -0.95, 0.05], [0.12, -0.99, -0.05]));
export const FLEX = on(back(0.99, -0.08), arms([0.98, 0.12, 0.05], [-0.25, 0.96, 0.05], [-0.6, 0.75, 0.05]), legs([0.3, -0.95, 0.05], [0.12, -0.99, -0.05]));
export const DUCK = add(B.SIT, { ...back(0.85, 0.5), neck: [0, 0.75, 0.6], head: [0, 0.8, 0.55], ...arms([0.75, 0.45, 0.45], [-0.8, 0.6, -0.1]) });
