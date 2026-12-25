// Running, worked out from the ground up: where each foot is planted, how his
// hips are thrown from one footing to the next, and the legs, arms and
// shoulders that follow from it. Pure, like heroMoves.ts. Distances are in
// Runner's heights, y up; angles are in radians.

import type { Bone, Vec3 } from "./poses";

type Full = Record<Bone, Vec3> & { twist: Vec3 };
export type Footing = {
  x: number;
  /** The top of it as it is, and how far it has been pressed down. */
  y: number;
  press: number;
};

// The skeleton's own lengths (body.ts), in heights.
const THIGH = 0.373 / 1.95;
const SHIN = 0.343 / 1.95;
const HIP = 0.1 / 1.95; // out to each side
const BALL = { y: -0.13 / 1.95, z: 0.13 / 1.95 }; // of the foot, from the ankle
const FOOT = { y: -0.386, z: 0.917 }; // the way it points, flat
const DEG = Math.PI / 180;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** From one value and rate to another, over `span`. */
const ease = (a: number, va: number, b: number, vb: number, span: number, k: number) => {
  const k2 = k * k;
  const k3 = k2 * k;
  return a * (2 * k3 - 3 * k2 + 1) + va * span * (k3 - 2 * k2 + k) + b * (3 * k2 - 2 * k3) + vb * span * (k3 - k2);
};
/** Smoothly through all of these. */
const through = (at: number[], value: number[], t: number) => {
  let i = 0;
  while (i < at.length - 2 && t >= at[i + 1]) i++;
  const rate = (j: number) => {
    const a = Math.max(0, j - 1);
    const b = Math.min(at.length - 1, j + 1);
    return (value[b] - value[a]) / (at[b] - at[a]);
  };
  return ease(value[i], rate(i), value[i + 1], rate(i + 1), at[i + 1] - at[i], clamp((t - at[i]) / (at[i + 1] - at[i])));
};

/** A leg by its joints: the thigh forward of straight down, the knee's bend,
    and how far the heel is up (0: the sole is level). */
type Leg = { thigh: number; knee: number; heel: number };

/** The leg that puts the ball of the foot at z, y from its hip joint. */
const planted = (z: number, y: number, heel: number): Leg => {
  const az = z - (BALL.z * Math.cos(heel) + BALL.y * Math.sin(heel));
  const ay = y - (BALL.y * Math.cos(heel) - BALL.z * Math.sin(heel));
  const far = clamp(Math.hypot(az, ay), 0.08, (THIGH + SHIN) * 0.997);
  const knee = Math.PI - Math.acos(clamp((THIGH ** 2 + SHIN ** 2 - far ** 2) / (2 * THIGH * SHIN), -1));
  const inner = Math.acos(clamp((THIGH ** 2 + far ** 2 - SHIN ** 2) / (2 * THIGH * far), -1));
  return { thigh: Math.atan2(az, -ay) + inner, knee, heel };
};

/** Through the air from pushing off to coming down, `k` of the way: the heel
    comes up behind, the knee is driven through, and the shin reaches out. */
const swung = (from: Leg, to: Leg, k: number, hard: number): Leg => {
  const at = [0, 0.24, 0.5, 0.78, 1];
  const thigh = through(at, [from.thigh, lerp(from.thigh, -4 * DEG, 0.55), 42 * DEG * hard, 72 * DEG * hard, to.thigh], k);
  const knee = Math.max(0.05, through(at, [from.knee, 92 * DEG * hard, 124 * DEG * hard, 78 * DEG * hard, to.knee], k));
  // The foot trails its shin, then is cocked ready for the ground.
  const trail = through([0, 0.3, 0.7, 1], [from.heel + from.thigh - from.knee, 0.45, -0.05, to.heel + to.thigh - to.knee], k);
  return { thigh, knee, heel: trail - thigh + knee };
};

const mixLeg = (a: Leg, b: Leg, k: number): Leg => ({ thigh: lerp(a.thigh, b.thigh, k), knee: lerp(a.knee, b.knee, k), heel: lerp(a.heel, b.heel, k) });

const legBones = (side: 1 | -1, { thigh, knee, heel }: Leg): [Vec3, Vec3, Vec3] => {
  const shin = thigh - knee;
  return [
    [side * 0.05, -Math.cos(thigh), Math.sin(thigh)],
    [side * -0.05, -Math.cos(shin), Math.sin(shin)],
    [side * 0.06, FOOT.y * Math.cos(heel) - FOOT.z * Math.sin(heel), FOOT.z * Math.cos(heel) + FOOT.y * Math.sin(heel)],
  ];
};
/** `swing`: 1 all the way forward, -1 all the way back. */
const armBones = (side: 1 | -1, swing: number, hard: number): [Vec3, Vec3, Vec3] => {
  const upper = (-12 + 50 * swing * hard) * DEG;
  const fore = upper + (92 + 18 * swing) * DEG;
  const across = -0.12 - 0.22 * Math.max(0, swing);
  return [
    [side * 0.3, -Math.cos(upper), Math.sin(upper)],
    [side * across, -Math.cos(fore), Math.sin(fore)],
    [side * across, -Math.cos(fore + 0.15), Math.sin(fore + 0.15)],
  ];
};

/** All of him from his legs. `swing` is 1 with the left leg forward; `lean` is his body's, forward. */
const whole = (left: Leg, right: Leg, swing: number, lean: number, hard = 1): Full => {
  const [thighL, shinL, footL] = legBones(1, left);
  const [thighR, shinR, footR] = legBones(-1, right);
  const [uarmL, farmL, handL] = armBones(1, -swing, hard);
  const [uarmR, farmR, handR] = armBones(-1, swing, hard);
  const tilt = (a: number): Vec3 => [0, Math.cos(a), Math.sin(a)];
  return {
    hips: tilt(lean * 0.7), spine: tilt(lean), chest: tilt(lean * 1.1), neck: tilt(lean * 0.6 + 0.05), head: tilt(lean * 0.2),
    uarmL, farmL, handL, uarmR, farmR, handR, thighL, shinL, footL, thighR, shinR, footR,
    // The shoulders go against the hips.
    twist: [-0.22 * swing * hard, 0.42 * swing * hard, 0],
  };
};

/** Hip joints forward of the middle of the hips, as they turn. */
const joint = (side: 1 | -1, twist: number) => -side * HIP * Math.sin(twist);

/** How he runs at a speed: steps a second, how hard he works at it (0 to 1),
    and how much of a step each foot is down for. A foot on the ground goes back
    exactly as fast as the ground does, so it never slides. */
export type Gait = { rate: number; hard: number; down: number };
/** `speed` is in his heights a second. */
export const gait = (speed: number): Gait => {
  const v = Math.abs(speed);
  const rate = Math.min(5.4, 1.7 + 0.72 * v);
  const hard = clamp(0.35 + v / 6.5);
  return { rate, hard, down: clamp((SWEEP * hard * rate) / Math.max(v, 0.1), 0.12, 0.7) };
};
/** How far back a foot goes while it's down, flat out. */
const SWEEP = 0.38;
/** His hips over the ground: lowest over a planted foot, highest between two. */
const height = (phase: number, { hard, down }: Gait) => 0.368 - 0.012 * hard - 0.024 * hard * Math.cos((phase - down / 2) * 2 * Math.PI);
const swingAt = (phase: number) => Math.cos((phase - 0.1) * Math.PI);

/** Running over ground that isn't given step by step: `phase` counts his
    steps, and the left foot comes down at every even one. */
export const stride = (phase: number, g: Gait): Full => {
  const swing = swingAt(phase);
  const foot = (side: 1 | -1): Leg => {
    const p = (((phase + (side === 1 ? 0 : 1)) % 2) + 2) % 2;
    const at = (q: number) => {
      const k = q / g.down;
      const then = phase - p + q;
      return planted(SWEEP * g.hard * (0.44 - k) - joint(side, -0.22 * swingAt(then) * g.hard), -height(then, g), smooth(0.35, 1, k) * 0.8);
    };
    const land = () => planted(SWEEP * g.hard * 0.44 - joint(side, -0.22 * swingAt(phase - p + 2) * g.hard), -height(phase - p + 2, g), 0);
    return p < g.down ? at(p) : swung(at(g.down), land(), (p - g.down) / (2 - g.down), 0.55 + 0.45 * g.hard);
  };
  return whole(foot(1), foot(-1), swing, 0.1 + 0.26 * g.hard, g.hard);
};
/** How far his lower foot is off the ground at that moment. */
export const lift = (phase: number, g: Gait) => {
  const p = ((phase % 1) + 1) % 1;
  return p < g.down ? 0 : 0.05 * g.hard * Math.sin(((p - g.down) / (1 - g.down)) * Math.PI);
};

/** When and how he runs over a row of footings: he pushes off the first from
    a crouch, and off the last into the air. */
export type Course = {
  /** From when his weight goes forward, and how high his hips are then. */
  from: number;
  crouch: number;
  /** When a foot comes down on each after the first. */
  steps: number[];
  /** When he lands, where, and how high his hips are then. */
  lands: number;
  end: Footing;
  landing: number;
  /** What he falls with, in heights a second a second. */
  gravity: number;
  yaw: number;
};
export type Running = { pose: Full; x: number; y: number; /** When he leaves the last, to fly. */ off: number };

export const running = (t: number, spots: Footing[], c: Course): Running => {
  const n = spots.length;
  const tops = spots.map((s) => s.y + s.press);
  const endTop = c.end.y + c.end.press;
  const START = 0.17; // seconds of pushing off the first
  // How long each foot is down: as far as a leg reaches, at the speed he goes.
  const speed = (i: number) => (spots[Math.min(n - 1, i + 1)].x - spots[i - 1].x) / ((i === n - 1 ? c.steps[i - 1] : c.steps[i]) - (i === 1 ? c.from + START * 0.7 : c.steps[i - 2]));
  const down = [c.from, ...c.steps];
  const off = down.map((d, i) => d + (i === 0 ? START : Math.min(0.105, 0.37 / speed(i)) * (i === n - 1 ? 1.15 : 1)));

  // Along: over each foot a little before the middle of its time down.
  const over = [c.from, ...c.steps.map((d, j) => d + (off[j + 1] - d) * 0.42), c.lands];
  const xs = [...spots.map((s) => s.x), c.end.x];
  const rate = (i: number) => (i === 0 ? 0 : i >= n - 1 ? (xs[n] - xs[n - 1]) / (over[n] - over[n - 1]) : (xs[i + 1] - xs[i - 1]) / (over[i + 1] - (i === 1 ? over[0] + START * 0.4 : over[i - 1])));
  const xAt = (s: number) => {
    let j = 0;
    while (j < n - 1 && s >= over[j + 1]) j++;
    return ease(xs[j], rate(j), xs[j + 1], rate(j + 1), over[j + 1] - over[j], (s - over[j]) / (over[j + 1] - over[j]));
  };

  // Up and down: thrown from each push to the next footing, caught by the leg
  // there, and thrown again. Higher ground is met with a bent knee.
  const meets = tops.map((y, j) => (j === 0 ? y + c.crouch : y + 0.385 - 0.3 * clamp(y - tops[j - 1], 0, 0.4)));
  const leaves = tops.map((y, j) => y + 0.4 - (j < n - 1 ? 0.12 * clamp(y - tops[j + 1], 0, 0.4) : -0.015));
  const lands = [...meets.slice(1), endTop + c.landing];
  const until = [...c.steps, c.lands];
  const thrown = (j: number) => (lands[j] - leaves[j]) / (until[j] - off[j]) + (c.gravity * (until[j] - off[j])) / 2;
  let j = 0;
  while (j < n - 1 && t >= down[j + 1]) j++;
  const inAir = t >= off[j];
  const s = t - off[j];
  const hit = j === 0 ? 0 : thrown(j - 1) - c.gravity * (down[j] - off[j - 1]);
  const k = clamp((t - down[j]) / (off[j] - down[j]));
  const y = inAir ? leaves[j] + thrown(j) * s - (c.gravity * s * s) / 2 : ease(meets[j], hit, leaves[j], thrown(j), off[j] - down[j], k);
  const x = xAt(t);

  // On alternate feet; the first is pushed off with the right.
  const phase = j + (t - down[j]) / ((until[j] ?? c.lands) - down[j]);
  const swing = -Math.cos((Math.min(phase, n - 1 + 0.15) + (j === 0 ? 0 : -0.08)) * Math.PI);
  const twist = -0.22 * swing;
  const across = Math.sin(c.yaw);
  const aside = Math.cos(c.yaw) * HIP * 0.6;
  /** The leg with its foot on footing f, at this moment of its time there. */
  const on = (f: number, side: 1 | -1, at: number, hx: number, hy: number) =>
    planted((spots[f].x - hx - side * aside) / across - joint(side, twist), spots[f].y - hy, smooth(0.3, 1, at) * (f === 0 ? 0.95 : 0.85));
  const highAt = (f: number, end: boolean) => (end ? leaves[f] : meets[f]);
  const leg = (side: 1 | -1): Leg => {
    const mine = side === 1 ? 1 : 0; // the left has the odd ones
    // The left leaves the first footing at once, to be driven forward.
    const early = side === 1 && t < down[1];
    const f = early ? 0 : j - ((j + mine) % 2);
    const lifts = early ? c.from + 0.05 : off[f];
    if (t < lifts) return on(f, side, early ? 0 : (t - down[f]) / (off[f] - down[f]), x, y);
    const next = early ? 1 : f + 2;
    const from = on(f, side, early ? 0.6 : 1, xAt(lifts), early ? tops[0] + c.crouch : highAt(f, true));
    if (next < n) return swung(from, on(next, side, 0, xAt(down[next]), highAt(next, false)), (t - lifts) / (down[next] - lifts), 1);
    // No more ground: the knee is driven up and held.
    const up: Leg = { thigh: 88 * DEG, knee: 100 * DEG, heel: 0.35 };
    return f === n - 1 ? mixLeg(from, { thigh: -0.1, knee: 0.9, heel: 1.2 }, smooth(0, 0.16, t - lifts)) : swung(from, up, clamp((t - lifts) / (off[n - 1] - lifts)), 1);
  };
  const rising = 1 - smooth(c.from, c.steps[1], t);
  const lean = lerp(0.38, 0.85, rising) - 0.22 * smooth(c.steps[n - 2] - 0.1, off[n - 1], t);
  return { pose: whole(leg(1), leg(-1), swing, lean), x, y, off: off[n - 1] };
};

/** Where along the footings x is: 1.5 is halfway from the second to the third. */
export const alongTo = (x: number, spots: Footing[]) => {
  let i = 0;
  while (i < spots.length - 2 && x > spots[i + 1].x) i++;
  return i + (x - spots[i].x) / (spots[i + 1].x - spots[i].x);
};
