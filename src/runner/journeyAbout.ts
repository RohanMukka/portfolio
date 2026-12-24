// Runner's bits in About: one for each step, as he hangs beside it. Each is
// about what the step says, and is over within 4.3 seconds.

import { add, clamp, smooth, wag, type Bit } from "./bit";
import * as B from "./body";
import * as M from "./moves/about";

/** Props made in the model's units, in his heights. */
const MODEL = 1 / 1.95;
const TAU = Math.PI * 2;
/** Out to 1 and shivering back to 0, like a line that takes a weight. */
const bounce = (t: number, rate = 5) => (t < 0 ? 0 : Math.exp(-rate * t) * Math.cos(t * 13));

// ---- Hyderabad: hello. Up the line at a run, into the section's hairline ----

let bonks = false;
let far = 0;
const hello = (t: number, rule: number | null): Bit => {
  if (t < 0.1) bonks = rule !== null && rule > 0.35 && rule < 2.2;
  if (rule !== null) far = rule;
  // Without a hairline to hit, only the wave.
  const s = bonks ? t : t + 2.3;
  const up = smooth(2.35, 2.6, s) * (1 - smooth(3.3, 3.65, s));
  if (s >= 2.3) {
    const w = Math.sin(s * 11) * up;
    return {
      pose: up > 0.02 ? add(B.HANG, { uarmL: [0.85, 0.35, 0.2], farmL: [0.25 + 0.6 * w, 0.95, 0.15], handL: [0.1 + 0.7 * w, 0.95, 0.1], head: [0.14, 0.98, 0.04] }) : B.HANG,
      yaw: 0.2,
      face: "happy",
      busy: s < 3.75,
    };
  }
  const top = -(far - 0.05);
  if (s < 0.4) return { pose: M.COILED, yaw: 0.2, drop: 0.12 * smooth(0, 0.35, s), squash: 1 - 0.14 * smooth(0.05, 0.35, s), face: "happy", busy: true };
  if (s < 0.6) return { pose: M.ROCKET, yaw: 0.2, drop: 0.12 + (top - 0.12) * ((s - 0.4) / 0.2) ** 1.5, squash: 1.18, face: "happy", busy: true };
  const hit = s - 0.6;
  // Flat against it, a moment, and off.
  const fall = smooth(0.22, 0.5, hit);
  const wobble = Math.sin(hit * 12) * (1 - smooth(1.2, 1.7, hit));
  const shake = hit > 1.35 ? Math.sin(hit * 38) * 0.5 : 0;
  return {
    pose: fall < 0.1 ? M.BONKED : add(M.LIMP, { neck: [0.4 * wobble, 0.85, 0.4], head: [0.55 * wobble, 0.8, 0.35], shinL: [0.05, -0.97, -0.2 + 0.3 * wobble] }),
    yaw: 0.2 + shake,
    drop: top * (1 - fall) + 0.22 * bounce(hit - 0.42) * smooth(0.35, 0.5, hit),
    squash: fall < 0.1 ? 0.66 + 0.24 * smooth(0, 0.22, hit) : 1,
    face: hit > 1.35 ? "blink" : "dizzy",
    props: hit < 1.4 ? [{ id: "stars", at: "head", offset: [0, 0.27, 0], scale: 0.2 * smooth(0.02, 0.15, hit), t: hit }] : undefined,
    busy: true,
  };
};

// ---- The internship, "15% faster": there's a jet in the backpack ----

const faster = (t: number, rule: number | null): Bit => {
  // As far up as the line goes.
  const most = Math.min(1.15, Math.max(0.3, (rule ?? 9) - 0.5));
  const jets = (burn: number): Bit["props"] => [{ id: "jets", at: "chest", offset: [0, -0.01, -0.15], scale: MODEL * 1.9, t: burn }];
  const buzz = Math.sin(t * 70);
  if (t < 0.5) return { pose: M.COILED, yaw: 0.95 + 0.06 * buzz, drop: 0.1 * smooth(0, 0.4, t) + 0.015 * buzz, face: "effort", squash: 1 - 0.12 * smooth(0, 0.4, t), props: jets(0.15 + 0.3 * t), busy: true };
  if (t < 1) {
    const k = smooth(0.5, 0.95, t);
    return { pose: M.ROCKET, yaw: 0.95, drop: 0.1 - (most + 0.1) * k, face: "happy", squash: 1 + 0.2 * Math.sin(Math.PI * k), props: jets(1), busy: true };
  }
  // It coughs, and goes out.
  if (t < 1.45) return { pose: B.PULL, yaw: 0.95, drop: -most + 0.05 * Math.sin(t * 40), face: "shocked", props: jets(0.25 + 0.35 * Math.max(0, Math.sin(t * 34))), busy: true };
  const smoke = 1 + clamp((t - 1.45) / 1.1);
  if (t < 1.95) return { pose: M.OOPS, yaw: 0, drop: -most, face: t < 1.7 ? "blink" : "shocked", mark: "…", props: jets(smoke), busy: true };
  const k = clamp((t - 1.95) / 0.32);
  const caught = t - 2.27;
  const drop = caught < 0 ? -most + (most + 0.75) * k * k : 0.75 * bounce(caught, 3.6) * (1 - smooth(1.2, 1.6, caught));
  return {
    pose: caught < 0 ? B.FALL : B.CLING,
    yaw: 0.35,
    drop,
    face: caught < 0.5 ? "shocked" : "calm",
    squash: caught < 0 ? 1.15 : 1 + 0.18 * bounce(caught, 6),
    mark: caught < 0 ? undefined : "sweat",
    props: t < 2.6 ? jets(smoke) : undefined,
    busy: t < 4,
  };
};

// ---- "Across the world": runs there, then sleeps off the jet lag ----

const BALL = 0.3;
const abroad = (t: number): Bit => {
  const pop = clamp(t / 0.3);
  const big = BALL * (1 + 2.7 * (pop - 1) ** 3 + 1.7 * (pop - 1) ** 2);
  const way = smooth(0.3, 2.4, t);
  const sit = smooth(2.45, 2.85, t);
  const drop = 0.33 * sit;
  // Under his feet, and staying there as he sits down on it.
  const props: Bit["props"] = [{ id: "globe", at: "world", offset: [0.02, -0.45 - BALL + drop, 0], scale: big, t: way }];
  if (t < 2.2) return { pose: M.run(t * 19), yaw: 1.2, roll: 0.08, drop: 0.02 * Math.sin(t * 38), face: t < 1.5 ? "happy" : "effort", mark: t > 1.6 ? "sweat" : undefined, props, busy: true };
  if (t < 2.5) return { pose: M.LIMP, yaw: 0.6, face: "blink", props, busy: true };
  return { pose: M.NODDED_OFF, yaw: 0.35, drop, face: "asleep", mark: t < 3 ? "z" : t < 3.5 ? "zz" : "zzz", props, busy: t < 4 };
};

// ---- The job: there's a bug in it ----

const job = (t: number): Bit => {
  const SLAM = 2.75;
  const shut = clamp((t - SLAM) / 0.07);
  // One last kick from inside.
  const kick = Math.sin(Math.PI * clamp((t - 3.55) / 0.22));
  const lid = 1 - shut + 0.22 * kick;
  const props: NonNullable<Bit["props"]> = [{ id: "laptop", at: "hips", offset: [0, 0.03 + 0.05 * kick, 0.26], turn: [0.53, 0, 0.12], scale: MODEL * 1.05, t: lid }];
  if (t > 0.9 && t < SLAM + 0.02) {
    const out = smooth(0.9, 1.15, t);
    const about = smooth(1.3, 1.45, t) * (1 - smooth(2.2, 2.4, t));
    const a = (t - 1.3) * 8.5;
    const keys = [0, 0.1, 0.24];
    const round = [Math.sin(a) * 0.24, 0.56 + 0.05 * Math.sin(a * 1.7), 0.12 + Math.cos(a) * 0.24];
    props.push({ id: "bug", at: "hips", offset: keys.map((v, i) => v + (round[i] - v) * about) as [number, number, number], turn: [0.4, about ? a + Math.PI / 2 : Math.PI, 0], scale: MODEL * 1.15 * out, t: t < 2.4 ? t : -1 });
  }
  const at = { yaw: 0.55, props, busy: t < 4 };
  if (t < 1.1) {
    const tap = Math.sin(t * 30);
    return { ...at, pose: add(M.AT_WORK, { farmL: wag(B.LOUNGE.farmL!, 0, 0.18 * tap, 0), handL: wag(B.LOUNGE.handL!, 0.1 * tap, 0.4 * tap, 0) }), face: "happy", mark: t < 0.8 ? "♪" : undefined };
  }
  if (t < 1.35) return { ...at, pose: M.AT_WORK, face: "blink", mark: "?" };
  if (t < 2.3) {
    const flap = Math.sin(t * 24);
    return { ...at, pose: add(M.AT_WORK, { ...M.HAND_UP, farmL: [0.5 * flap, 0.9, 0.35], neck: [0.2 * Math.sin(t * 8), 0.95, 0.05], head: [0.35 * Math.sin(t * 8), 0.9, 0], shinL: [0.05, -0.8, 0.5 * flap], shinR: [-0.05, -0.8, -0.5 * flap] }), drop: 0.03 * flap, face: "shocked", mark: "!" };
  }
  if (t < SLAM - 0.08) return { ...at, pose: add(M.AT_WORK, M.HAND_UP), face: "angry" };
  const after = t - SLAM;
  return { ...at, pose: add(M.AT_WORK, M.HAND_DOWN), drop: 0.07 * bounce(after, 6), squash: 1 - 0.2 * bounce(after, 7) * smooth(-0.02, 0.05, after), yaw: after > 0.4 ? 0.3 : 0.55, face: after < 0.4 ? "effort" : kick > 0.01 ? "shocked" : after < 0.8 ? "cool" : "wink" };
};

// ---- Research, EEG: four feelings, read off his head ----

/** Whether Skills' title was coming up, for when he's clicked. */
let close = false;
const lab = (t: number, titleNear: boolean): Bit => {
  close = titleNear;
  const cap = (n: number): Bit["props"] => [{ id: "eegCap", at: "head", offset: [0, 0.2 * MODEL, 0], scale: MODEL * smooth(0, 0.2, t), t: n }];
  // Skills' title comes up underneath: feet clear of it, and a fifth.
  if (titleNear) return { pose: B.TOES_UP, yaw: 0.45, face: "shocked", mark: "sweat", props: cap(4) };
  const EACH = 0.72;
  const n = Math.floor((t - 0.3) / EACH);
  const s = (t - 0.3) % EACH;
  const pop = 0.16 * bounce(s, 8);
  const w = Math.sin(t * 28);
  if (n === 0) return { pose: add(M.JOY, { farmL: [0.2 + 0.3 * w, 0.95, 0.1] }), yaw: 0.2, drop: -0.09 * Math.abs(Math.sin(s * 9)), squash: 1 + pop, face: "happy", props: cap(1), busy: true };
  if (n === 1) return { pose: M.GLOOM, yaw: 0.3, drop: 0.12 * smooth(0, 0.4, s), squash: 1 - 0.08 * smooth(0, 0.4, s), face: "sad", props: cap(2), busy: true };
  if (n === 2) return { pose: add(M.RAGE, { farmL: [-0.1 + 0.35 * w, 0.9, 0.3], shinL: [0.05, -0.9, 0.45 * w], shinR: [-0.05, -0.9, -0.45 * w] }), yaw: 0.3 + 0.08 * w, squash: 1 + pop, face: "angry", props: cap(3), busy: true };
  if (n === 3) return { pose: M.FRIGHT, yaw: 0.1, drop: -0.14 * Math.exp(-6 * s), squash: 1.12 + pop, face: "shocked", mark: "!", props: cap(4), busy: true };
  // And, as if nothing had been the matter, none.
  return { pose: B.HANG, yaw: 0.2, face: t > 3.45 && t < 3.6 ? "blink" : "calm", props: cap(0), busy: t < 4 };
};

/** Step 0 to 4, `t` seconds after getting there. `titleNear`: Skills' title is
    coming up underneath. `rule`: how far About's hairline is above his hand, in
    heights, while it's in view. */
export const aboutBit = (step: number, t: number, titleNear: boolean, rule: number | null): Bit =>
  step === 0 ? hello(t, rule) : step === 1 ? faster(t, rule) : step === 2 ? abroad(t) : step === 3 ? job(t) : lab(t, titleNear);

/** Clicked on, or left alone for long; null once it's over. */
export const aboutExtra = (what: "poke" | "bored", step: number, t: number): Bit | null => {
  const rest = aboutBit(step, 99, step === 4 && close, null);
  if (what === "poke") {
    if (t > 1.5) return null;
    // Out of his skin, all the way round, and a look.
    if (t < 0.55) return { ...rest, pose: M.FRIGHT, drop: (rest.drop ?? 0) * (step === 2 ? 1 : 0) - 0.22 * Math.sin(Math.PI * clamp(t / 0.45)), squash: 1 + 0.2 * bounce(t, 6), face: "shocked", mark: "!", busy: true };
    return { ...rest, yaw: 0, face: step === 2 ? "blink" : "angry", mark: "…", busy: true };
  }
  if (t > 3) return null;
  // Legs going like a child's on a swing.
  const k = smooth(0, 0.4, t) * (1 - smooth(2.4, 2.9, t));
  const s = Math.sin((t / 0.75) * TAU) * k;
  if (step === 2) return { ...rest, drop: (rest.drop ?? 0) + 0.02 * s, mark: t % 1.5 < 0.75 ? "zz" : "zzz", busy: true };
  return { ...rest, pose: add(rest.pose, { shinL: [0.05, -0.85, 0.6 * s], shinR: [-0.05, -0.85, -0.6 * s], head: [0.3 * s, 0.95, 0.1] }), roll: 0.06 * s, face: "happy", mark: "♪", busy: true };
};
