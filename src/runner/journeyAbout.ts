// Runner on About's small world. While it turns he runs to stay on top of it,
// and flies over the sea on the jets in his backpack; once it stops he does a
// bit about the step beside it, over within 4.3 seconds.

import { add, clamp, smooth, wag, type Bit } from "./bit";
import * as B from "./body";
import * as M from "./moves/about";
import { dizzy } from "./moves/contact";
import { run } from "./moves/credentials";
import { gait, lift } from "./run";
import { world } from "./world";

/** Props made in the model's units, in his heights. */
const MODEL = 1 / 1.95;
const TAU = Math.PI * 2;
/** Out to 1 and shivering back to 0, like something that takes a weight. */
const bounce = (t: number, rate = 5) => (t < 0 ? 0 : Math.exp(-rate * t) * Math.cos(t * 13));
const jets = (burn: number): Bit["props"] => [{ id: "jets", at: "chest", offset: [0, -0.01, -0.15], scale: MODEL * 1.9, t: burn }];

// ---- Hyderabad: hello ----

const hello = (t: number): Bit => {
  const up = smooth(0.1, 0.35, t) * (1 - smooth(2.3, 2.7, t));
  const w = Math.sin(t * 11);
  const hop = t < 1.2 ? Math.abs(Math.sin((t / 0.6) * Math.PI)) : 0;
  return {
    pose: up > 0.02 ? add(B.STAND, { uarmL: [0.75, 0.75, 0.15], farmL: [0.1 + 0.5 * w, 0.95, 0.15], handL: [0.6 * w, 0.95, 0.1], head: [0.12, 0.98, 0.04], ...(hop > 0.2 && { thighL: [0.3, -0.8, 0.5], shinL: [0.1, -0.8, -0.6] }) }) : B.PROUD,
    yaw: 0.2,
    drop: -0.16 * hop,
    face: "happy",
    busy: t < 3,
  };
};

// ---- The internship, "15% faster": there's a jet in the backpack ----

const faster = (t: number): Bit => {
  const HIGH = 0.36;
  const buzz = Math.sin(t * 70);
  if (t < 0.55) return { pose: B.CROUCH, yaw: 0.7 + 0.05 * buzz, face: "effort", squash: 1 - 0.1 * smooth(0, 0.4, t), props: jets(0.15 + 0.4 * t), busy: true };
  if (t < 1.05) {
    const k = smooth(0.55, 1, t);
    return { pose: M.ROCKET, yaw: 0.7, drop: -HIGH * k, face: "happy", squash: 1 + 0.18 * Math.sin(Math.PI * k), props: jets(1), busy: true };
  }
  // It coughs, and goes out.
  if (t < 1.6) return { pose: M.HOVER, yaw: 0.6, drop: -HIGH + 0.05 * Math.sin(t * 40), face: "shocked", props: jets(0.25 + 0.35 * Math.max(0, Math.sin(t * 34))), busy: true };
  const smoke = 1 + clamp((t - 1.6) / 1.1);
  if (t < 2.05) return { pose: M.HOVER, yaw: 0, drop: -HIGH, face: t < 1.8 ? "blink" : "shocked", mark: "…", props: jets(smoke), busy: true };
  const down = clamp((t - 2.05) / 0.26);
  const hit = t - 2.31;
  if (hit < 0) return { pose: B.FALL, yaw: 0.2, drop: -HIGH * (1 - down * down), face: "shocked", squash: 1.12, props: jets(smoke), busy: true };
  if (hit < 0.5) return { pose: B.CROUCH, yaw: 0.3, face: "dizzy", squash: 1 - 0.3 * bounce(hit, 7), props: jets(smoke), busy: true };
  return { pose: B.PROUD, yaw: 0.3, face: t < 3.4 ? "wink" : "cool", props: smoke < 2 ? jets(smoke) : undefined, busy: t < 3.6 };
};

// ---- Across the world: all that way, and then the jet lag ----

const abroad = (t: number): Bit => {
  const nod = smooth(1.2, 1.7, t);
  if (t < 1.3) {
    const s = Math.sin(t * 6);
    return { pose: add(B.STAND, { uarmL: [0.6, 0.8, 0], farmL: [-0.4, 0.9, -0.1], uarmR: [-0.6, 0.8, 0], farmR: [0.4, 0.9, -0.1], chest: [0.15 * s, 0.98, -0.12], head: [0.1 * s, 0.95, -0.25] }), yaw: 0.3, squash: 1 + 0.05 * smooth(0, 0.5, t), face: t < 0.6 ? "happy" : "blink", busy: true };
  }
  return { pose: M.NODDING, yaw: 0.45, seat: true, roll: -0.05 * nod, face: "asleep", mark: t < 2.2 ? "z" : t < 2.9 ? "zz" : "zzz", busy: t < 3.4 };
};

// ---- The job: there's a bug in it ----

const job = (t: number): Bit => {
  const SLAM = 2.75;
  const shut = clamp((t - SLAM) / 0.07);
  // One last kick from inside.
  const kick = Math.sin(Math.PI * clamp((t - 3.55) / 0.22));
  const props: NonNullable<Bit["props"]> = [{ id: "laptop", at: "hips", offset: [0, 0.03 + 0.05 * kick, 0.26], turn: [0.3, 0, 0], scale: MODEL * 1.05, t: 1 - shut + 0.22 * kick }];
  if (t > 0.9 && t < SLAM + 0.02) {
    const out = smooth(0.9, 1.15, t);
    const about = smooth(1.3, 1.45, t) * (1 - smooth(2.2, 2.4, t));
    const a = (t - 1.3) * 8.5;
    const keys = [0, 0.1, 0.24];
    const round = [Math.sin(a) * 0.24, 0.56 + 0.05 * Math.sin(a * 1.7), 0.12 + Math.cos(a) * 0.24];
    props.push({ id: "bug", at: "hips", offset: keys.map((v, i) => v + (round[i] - v) * about) as [number, number, number], turn: [0.4, about ? a + Math.PI / 2 : Math.PI, 0], scale: MODEL * 1.15 * out, t: t < 2.4 ? t : -1 });
  }
  const at = { yaw: 0.5, seat: true, props, busy: t < 4 };
  if (t < 1.1) {
    const tap = Math.sin(t * 30);
    return { ...at, pose: add(M.TYPING, { farmL: wag(M.TYPING.farmL!, 0, 0.18 * tap, 0), farmR: wag(M.TYPING.farmR!, 0, -0.18 * tap, 0) }), face: "happy", mark: t < 0.8 ? "♪" : undefined };
  }
  if (t < 1.35) return { ...at, pose: M.TYPING, face: "blink", mark: "?" };
  if (t < 2.3) {
    const flap = Math.sin(t * 24);
    return { ...at, pose: add(M.TYPING, { ...M.HANDS_UP, farmL: [0.5 * flap, 0.9, 0.35], farmR: [0.5 * flap, 0.9, 0.35], neck: [0.2 * Math.sin(t * 8), 0.95, 0.05], head: [0.35 * Math.sin(t * 8), 0.9, 0] }), drop: -0.03 * Math.abs(flap), face: "shocked", mark: "!" };
  }
  if (t < SLAM - 0.08) return { ...at, pose: add(M.TYPING, M.HANDS_UP), face: "angry" };
  const after = t - SLAM;
  return { ...at, pose: add(M.TYPING, M.HANDS_DOWN), squash: 1 - 0.2 * bounce(after, 7) * smooth(-0.02, 0.05, after), yaw: after > 0.4 ? 0.3 : 0.5, face: after < 0.4 ? "effort" : kick > 0.01 ? "shocked" : after < 0.8 ? "cool" : "wink" };
};

// ---- Research, EEG: four feelings, read off his head ----

const lab = (t: number): Bit => {
  const cap = (n: number): Bit["props"] => [{ id: "eegCap", at: "head", offset: [0, 0.2 * MODEL, 0], scale: MODEL * smooth(0, 0.2, t), t: n }];
  const EACH = 0.72;
  const n = Math.floor((t - 0.3) / EACH);
  const s = (t - 0.3) % EACH;
  const pop = 0.16 * bounce(s, 8);
  const w = Math.sin(t * 28);
  if (n === 0) return { pose: add(M.JOY, { farmL: [0.2 + 0.3 * w, 0.95, 0.1], farmR: [-0.2 + 0.3 * w, 0.95, 0.1] }), yaw: 0.2, drop: -0.2 * Math.abs(Math.sin(s * 9)), squash: 1 + pop, face: "happy", props: cap(1), busy: true };
  if (n === 1) return { pose: M.GLOOM, yaw: 0.3, squash: 1 - 0.1 * smooth(0, 0.4, s), face: "sad", props: cap(2), busy: true };
  if (n === 2) return { pose: add(M.RAGE, { farmL: [-0.1 + 0.35 * w, 0.9, 0.3], farmR: [0.1 + 0.35 * w, 0.9, 0.3], ...(w > 0 && { thighL: [0.3, -0.5, 0.8], shinL: [0.05, -0.95, -0.2] }) }), yaw: 0.3 + 0.08 * w, squash: 1 + pop, face: "angry", props: cap(3), busy: true };
  if (n === 3) return { pose: M.FRIGHT, yaw: 0.1, drop: -0.24 * Math.exp(-6 * s), squash: 1.1 + pop, face: "shocked", mark: "!", props: cap(4), busy: true };
  // And, as if nothing had been the matter, none.
  return { pose: B.STAND, yaw: 0.2, face: t > 3.45 && t < 3.6 ? "blink" : "calm", props: cap(0), busy: t < 4 };
};

const STEPS = [hello, faster, abroad, job, lab];

// ---- while it turns ----

/** From the wheels up to the deck. */
const DECK = 0.07;
/** Where he is in his stride, which way he last went, and how high he flies. */
let steps = 0;
/** How far the ground goes by for each radian, in his heights. */
const GROUND = 1.26;
let way = 1;
let high = 0;
/** The most it has turned, in radians a second, since he last stood still. */
let most = 0;
/** Seconds he has been standing on it again. */
let stood = 9;
let swimming = false;

const moving = (dt: number): Bit => {
  const fast = Math.abs(world.speed);
  way = Math.sign(world.speed) || way;
  most = Math.max(most, fast);
  high += ((world.wet ? 1 : 0) - high) * (1 - Math.exp(-(world.wet ? 9 : 7) * dt));
  if (high > 0.12) {
    // Flat out over the sea, a fist first.
    const w = Math.sin(performance.now() / 90);
    return { pose: M.FLYING, yaw: 1.45 * way, pitch: 1.05 * high, drop: -0.5 * high + 0.02 * w, face: "cool", props: jets(0.75 + 0.2 * w), busy: true };
  }
  // In from the project on a skateboard, to the first place.
  if (world.at < 0) {
    const s = 0.1 * Math.sin(performance.now() / 110);
    const { sole } = B.reach(M.SURF, 1.1 * way, 0, 0);
    return { pose: M.SURF, yaw: 1.1 * way, roll: -0.14 * way + s, drop: -DECK, face: "cool", props: [{ id: "board", at: "world", offset: [0, sole - DECK, 0], turn: [0, 0, 0.14 * way - s] }], busy: true };
  }
  const going = gait(fast * GROUND);
  steps += going.rate * dt;
  const hard = clamp(fast / 3.2);
  return {
    pose: run(steps, going, 0, true),
    running: smooth(0.1, 1, fast),
    yaw: 1.3 * way,
    roll: -0.07 * way * hard,
    drop: -lift(steps, going),
    face: fast > 6 ? "shocked" : hard > 0.75 ? "effort" : "happy",
    mark: fast > 4 ? "sweat" : undefined,
    busy: true,
  };
};

/** Step 0 to 4, `t` seconds after getting there. */
export const aboutBit = (step: number, t: number, dt: number): { bit: Bit; t: number } => {
  if (Math.abs(world.speed) > 0.1 && dt > 0) {
    stood = 0;
    return { bit: moving(dt), t: 0 };
  }
  high = 0;
  stood += dt;
  swimming = world.wet;
  // Stopped half way over: the sea is as good a place as any.
  if (swimming) {
    const s = 0.06 * Math.sin(stood * 3) * (1 - smooth(2, 3, stood));
    return { bit: { pose: M.AFLOAT, yaw: 0.9 * way, seat: true, roll: s, drop: -0.02 + s * 0.3, face: "cool", mark: stood < 2.5 ? "♪" : undefined, busy: stood < 3 }, t: 0 };
  }
  // Spun by hand: the world has stopped, his head hasn't.
  if (most > 7 && dt > 0) {
    if (stood < 1.7) {
      const k = 1 - smooth(1.2, 1.7, stood);
      return { bit: { pose: dizzy(stood, k), yaw: 0.2, face: "dizzy", props: [{ id: "stars", at: "head", offset: [0, 0.27, 0], scale: 0.2 * k, t: stood }], busy: true }, t: 0 };
    }
  }
  most = 0;
  return { bit: STEPS[step](t), t };
};

/** Clicked on, or left alone for long; null once it's over. */
export const aboutExtra = (what: "poke" | "bored", step: number, t: number): Bit | null => {
  if (Math.abs(world.speed) > 0.1 || swimming) return null;
  const rest = STEPS[step](99);
  if (what === "poke") {
    if (t > 1.5) return null;
    // Out of his skin, and a look.
    if (t < 0.55) return { ...rest, seat: false, pose: M.FRIGHT, drop: -0.26 * Math.sin(Math.PI * clamp(t / 0.45)), squash: 1 + 0.2 * bounce(t, 6), face: "shocked", mark: "!", busy: true };
    return { ...rest, seat: false, pose: B.PROUD, yaw: 0, face: step === 2 ? "blink" : "angry", mark: "…", busy: true };
  }
  if (t > 3) return null;
  // To the music.
  const k = smooth(0, 0.4, t) * (1 - smooth(2.4, 2.9, t));
  const s = Math.sin((t / 0.75) * TAU) * k;
  if (rest.seat) return { ...rest, roll: (rest.roll ?? 0) + 0.04 * s, mark: step === 2 ? (t % 1.5 < 0.75 ? "zz" : "zzz") : "♪", busy: true };
  return { ...rest, pose: add(B.STAND, { hips: [0.12 * s, 1, 0], chest: [-0.14 * s, 1, 0], head: [0.3 * s, 0.95, 0.1], uarmL: [0.6, -0.7, 0.35 * s], uarmR: [-0.6, -0.7, -0.35 * s] }), drop: -0.05 * Math.abs(s), face: "happy", mark: "♪", busy: true };
};
