import { SIT, STAND, TUCK, FALL } from "../body";
import type { Pose, Vec3 } from "../poses";

// How Runner holds himself in Contact: running in the ring, and sitting in
// the mailbox's open door. Every pose names every bone (body.ts).

type Full = Required<Pose>;
const on = (base: Pose, more: Pose) => ({ ...base, ...more }) as Full;

/** A sprint: `a` is how far along the stride, `k` how hard (0 to 1). */
export const run = (a: number, k: number): Full => {
  const leg = (o: number): Vec3 => [0, -0.8, Math.sin(a + o) * 1.15 * k];
  const shin = (o: number): Vec3 => [0, -0.8, (-0.55 + 0.6 * Math.sin(a + o - 0.9)) * k];
  const foot = (o: number): Vec3 => [0, -0.45 - 0.3 * Math.sin(a + o - 0.6) * k, 0.8];
  const swing = Math.sin(a) * k;
  return on(STAND, {
    hips: [0, 0.97, 0.22 * k],
    spine: [0, 0.96, 0.3 * k],
    chest: [0, 0.95, 0.32 * k],
    neck: [0, 0.98, 0.2],
    head: [0, 0.99, 0.12],
    uarmL: [0.28, -0.7, -0.85 * swing],
    farmL: [0.1, 0.15 + 0.3 * swing, 0.95],
    handL: [0.05, 0.3, 0.95],
    uarmR: [-0.28, -0.7, 0.85 * swing],
    farmR: [-0.1, 0.15 - 0.3 * swing, 0.95],
    handR: [-0.05, 0.3, 0.95],
    thighL: leg(0),
    shinL: shin(0),
    footL: foot(0),
    thighR: leg(Math.PI),
    shinR: shin(Math.PI),
    footR: foot(Math.PI),
  });
};
/** After the ride: the head goes on going round. */
export const dizzy = (t: number, k: number): Full => {
  const x = Math.sin(t * 9) * 0.34 * k;
  const z = Math.cos(t * 9) * 0.3 * k;
  return on(STAND, {
    hips: [x * 0.4, 1, 0.05],
    spine: [x * 0.7, 1, z * 0.4],
    chest: [x, 1, z * 0.6],
    neck: [-x, 0.95, 0.15 + z],
    head: [-x * 1.5, 0.95, 0.1 + z * 1.3],
    uarmL: [0.85, -0.45 + x, 0.1],
    farmL: [0.8, -0.25 - x, 0.35],
    uarmR: [-0.85, -0.45 - x, 0.1],
    farmR: [-0.8, -0.25 + x, 0.35],
    thighL: [0.34, -0.94, 0.12],
    thighR: [-0.34, -0.94, 0.02],
  });
};
/** Out of the ring: arms going like a windmill. */
export const dropping = (s: number): Full => {
  const a = s * 26;
  return on(FALL, {
    uarmL: [0.75, 0.7 * Math.sin(a), 0.6 * Math.cos(a)],
    farmL: [0.7, 0.7 * Math.sin(a), 0.6 * Math.cos(a)],
    uarmR: [-0.75, 0.7 * Math.cos(a), 0.6 * Math.sin(a)],
    farmR: [-0.7, 0.7 * Math.cos(a), 0.6 * Math.sin(a)],
  });
};

// ---- in the mailbox: elbows in, it's narrow ----

export const SEATED = on(SIT, {
  neck: [0, 0.99, 0.1],
  head: [0, 1, 0.04],
  uarmL: [0.34, -0.92, 0.12],
  farmL: [-0.02, -0.78, 0.6],
  handL: [-0.2, -0.75, 0.6],
  uarmR: [-0.34, -0.92, 0.12],
  farmR: [0.02, -0.78, 0.6],
  handR: [0.2, -0.75, 0.6],
});
/** Small enough for the door to shut. */
export const CURLED = on(TUCK, {
  thighL: [0.12, 0.62, 0.78],
  shinL: [-0.02, -0.9, 0.2],
  footL: [0, -0.3, 0.95],
  thighR: [-0.12, 0.62, 0.78],
  shinR: [0.02, -0.9, 0.2],
  footR: [0, -0.3, 0.95],
  uarmL: [0.4, -0.7, 0.6],
  farmL: [-0.5, -0.3, 0.8],
  uarmR: [-0.4, -0.7, 0.6],
  farmR: [0.5, -0.3, 0.8],
});
/** Both hands over the visor: not looking. */
export const COVER = on(SEATED, {
  neck: [0, 0.95, 0.3],
  head: [0, 0.95, 0.3],
  uarmL: [0.42, -0.12, 0.9],
  farmL: [-0.62, 0.76, 0.12],
  handL: [-0.75, 0.62, 0.05],
  uarmR: [-0.42, -0.12, 0.9],
  farmR: [0.62, 0.76, 0.12],
  handR: [0.75, 0.62, 0.05],
});
/** A goalkeeper. */
export const READY = on(SEATED, {
  hips: [0, 0.96, 0.18],
  spine: [0, 0.95, 0.28],
  chest: [0, 0.95, 0.28],
  neck: [0, 1, 0],
  uarmL: [0.75, -0.45, 0.5],
  farmL: [0.35, 0.75, 0.55],
  handL: [0.1, 0.85, 0.5],
  uarmR: [-0.75, -0.45, 0.5],
  farmR: [-0.35, 0.75, 0.55],
  handR: [-0.1, 0.85, 0.5],
});
export const FEET_UP = on(READY, {
  thighL: [0.24, 0.4, 0.88],
  shinL: [0.15, -0.1, 0.98],
  footL: [0.1, 0.8, 0.6],
  thighR: [-0.24, 0.4, 0.88],
  shinR: [-0.15, -0.1, 0.98],
  footR: [-0.1, 0.8, 0.6],
});
/** Holds a sheet of paper up in front of him. */
export const HOLD = on(SEATED, {
  uarmL: [0.55, -0.7, 0.45],
  farmL: [-0.1, 0.1, 1],
  handL: [-0.35, 0.2, 0.9],
  uarmR: [-0.55, -0.7, 0.45],
  farmR: [0.1, 0.1, 1],
  handR: [0.35, 0.2, 0.9],
});
export const reading = (t: number): Full => {
  const nod = 0.12 * Math.sin(t * 13);
  return on(HOLD, { neck: [0, 0.92, 0.36 + nod], head: [0.02, 0.86, 0.5 + nod] });
};
export const THUMB = on(SEATED, {
  chest: [0.04, 0.99, 0.05],
  uarmL: [0.6, -0.5, 0.62],
  farmL: [0.15, 0.7, 0.7],
  handL: [0, 0.95, 0.3],
  head: [0.1, 0.99, 0.02],
});
/** Something is stuck to his face. */
export const flail = (t: number): Full => {
  const a = t * 27;
  return on(SEATED, {
    neck: [0.22 * Math.sin(a), 0.97, -0.1],
    head: [0.3 * Math.sin(a), 0.95, -0.1],
    uarmL: [0.85, 0.4 * Math.sin(a), 0.35],
    farmL: [0.35, 0.85, 0.4 * Math.cos(a)],
    uarmR: [-0.85, -0.4 * Math.sin(a), 0.35],
    farmR: [-0.35, 0.85, -0.4 * Math.cos(a)],
    thighL: [0.2, -0.1, 0.97],
    shinL: [0.04, -0.8, 0.5 * Math.sin(a)],
    shinR: [-0.04, -0.8, -0.5 * Math.sin(a)],
  });
};
/** Knocked over backwards: only the legs are left, going. */
export const kick = (t: number): Full => {
  const a = t * 24;
  return on(SEATED, {
    uarmL: [0.9, 0.35, 0.25],
    farmL: [0.7, 0.6, 0.3],
    uarmR: [-0.9, 0.35, 0.25],
    farmR: [-0.7, 0.6, 0.3],
    thighL: [0.25, -0.35 + 0.3 * Math.sin(a), 0.9],
    shinL: [0.12, -0.2 - 0.4 * Math.sin(a), 0.95],
    thighR: [-0.25, -0.35 - 0.3 * Math.sin(a), 0.9],
    shinR: [-0.12, -0.2 + 0.4 * Math.sin(a), 0.95],
  });
};
export const cheer = (t: number): Full => {
  const up = Math.sin(t * 15) * 0.16;
  return on(SEATED, {
    chest: [0, 0.99, -0.08],
    neck: [0, 0.99, -0.06],
    head: [0, 0.98, -0.14],
    uarmL: [0.42, 0.86 + up, 0.2],
    farmL: [0.16, 0.98, 0.1],
    handL: [0.05, 1, 0.1],
    uarmR: [-0.42, 0.86 + up, 0.2],
    farmR: [-0.16, 0.98, 0.1],
    handR: [-0.05, 1, 0.1],
    shinL: [0.04, -0.95, 0.15 + up * 2],
    shinR: [-0.04, -0.95, 0.15 - up * 2],
  });
};
export const shrug = (t: number): Full => {
  const up = smoothIn(t) * 0.25;
  return on(SEATED, {
    neck: [0.16, 0.98, 0.05],
    head: [0.3, 0.95, 0.08],
    uarmL: [0.62, -0.78 + up, 0.2],
    farmL: [0.75, 0.42, 0.5],
    handL: [0.95, 0.1, 0.25],
    uarmR: [-0.62, -0.78 + up, 0.2],
    farmR: [-0.75, 0.42, 0.5],
    handR: [-0.95, 0.1, 0.25],
  });
};
const smoothIn = (t: number) => Math.min(1, t / 0.3);
/** Nobody has written for a while: leans out and looks both ways. */
export const PEEK = on(SEATED, {
  hips: [0, 0.93, 0.36],
  spine: [0, 0.88, 0.48],
  chest: [0, 0.86, 0.5],
  neck: [0, 0.98, 0.2],
  uarmL: [0.4, -0.88, 0.05],
  farmL: [0.05, -0.95, 0.2],
  uarmR: [-0.4, -0.88, 0.05],
  farmR: [-0.05, -0.95, 0.2],
});
export const wave = (t: number): Full => {
  const s = Math.sin(t * 11);
  return on(SEATED, { chest: [0.05, 0.99, 0.03], head: [-0.08, 0.99, 0.04], uarmL: [0.72, 0.3, 0.55], farmL: [0.12 + 0.42 * s, 0.93, 0.3], handL: [0.5 * s, 0.95, 0.2] });
};
