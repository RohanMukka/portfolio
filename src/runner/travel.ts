// The ways between sections: from the last thing Runner was doing in one to
// the first in the next, in one move. director.ts runs a trip whenever the
// scene changes; each uses what the page is doing at that point.
//
//   Hero to Work         falls in from the top, a parachute opens, drifts down
//   Work to About        lets go, lands on About's hairline as it comes up,
//                        rides it on a skateboard and off its end
//   About to Skills      (journey.ts: the leap)
//   Skills to Credentials  the last ring catapults him out of the top; he
//                        comes down hands first
//   Credentials to Contact  the crystal breaks up under him; he skydives until
//                        the points are a ring, then drops in
//   Contact to the city  (nothing: Contact shuts him in its mailbox)
//   back up, anywhere    a balloon brings him up from below, and bursts
//   two sections or more out by the nearest edge, in late and out of breath
//
// A trip holds still when it has to wait for the page (`settled`), and follows
// the place it's going to, which moves with the scroll. In the air he's behind
// everything on the page, so there's never a word he covers.

import { clamp, smooth } from "./bit";
import * as B from "./body";
import { PERCH } from "./journeySkills";
import { drawRing, releaseRings, ringPoint } from "./rings";
import { footholds, stageState } from "../stage/store";
import type { Crossing, Drawn, Going, Prop, Scene, SceneId, Travel } from "./director";
import type { Face } from "./figure";
import type { Mark } from "./extras";
import type { Pose, Vec3 } from "./poses";

type Point = { x: number; y: number };
/** Runner at a moment of a trip, placed by the hips. */
type Now = Point & { pose: Pose; yaw: number; roll: number; pitch: number; line?: Point | null; props?: Prop[]; face?: Face; mark?: Mark | null; squash?: number; room?: number; settled?: boolean; under?: boolean };
type Part = (dt: number) => Now | null;

const ORDER: SceneId[] = ["hero", "work", "about", "skills", "credentials", "contact", "footer"];
const TAU = Math.PI * 2;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

const beside: Travel["beside"] = (id, down) => ORDER[ORDER.indexOf(id) + (down ? 1 : -1)] ?? null;

const SECTIONS: [SceneId, string][] = [["contact", "contact"], ["credentials", "credentials"], ["skills", "skills"], ["about", "about"], ["work", "projects"]];
const here: Travel["here"] = () => SECTIONS.find(([, id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < innerHeight / 2)?.[0] ?? "hero";

/** About and Skills are one journey of their own (journey.ts). */
const goes: Travel["goes"] = (current, from, to) => {
  const was = current?.id ?? from;
  if (!was || was === to.id) return false;
  if ((was === "about" && to.id === "skills") || (was === "skills" && to.id === "about")) return false;
  return !!(ORDER.indexOf(to.id) > ORDER.indexOf(was) ? to.start : to.end) || (was === "work" && to.id === "about" && !!current);
};

// ---- the body ----

/** Eases a pose toward another; every bone named in both. */
const ease = (pose: Pose, to: Pose, k: number): Pose => {
  const out: Pose = {};
  for (const bone of B.BONES) out[bone] = [0, 1, 2].map((i) => lerp(pose[bone]![i], to[bone]![i], k)) as Vec3;
  out.twist = B.twisting(pose, to, k);
  return out;
};

/** What a scene draws, by the hips instead of its own anchor. */
const byHips = (d: Drawn): Now => {
  const pose = B.complete(d.pose);
  const roll = d.roll ?? 0;
  const pitch = d.pitch ?? 0;
  const { hand, sole } = B.reach(pose, d.yaw, -roll, pitch);
  const at =
    d.anchor === "grip" ? { x: d.x - hand.x * d.height, y: d.y + hand.y * d.height }
    : d.anchor === "feet" ? { x: d.x, y: d.y + sole * d.height }
    : d.anchor === "seat" ? { x: d.x, y: d.y - B.SEAT * d.height }
    : { x: d.x, y: d.y };
  return { ...at, pose, yaw: d.yaw, roll, pitch };
};

// Lying flat on the wind, arms and legs out, seen from the front and above.
const SKYDIVE = B.complete({
  hips: [0, 1, 0], spine: [0, 1, -0.12], chest: [0, 0.98, -0.25], neck: [0, 0.8, -0.6], head: [0, 0.7, -0.7],
  uarmL: [0.95, 0.1, -0.25], farmL: [0.35, 0.9, -0.3], handL: [0.2, 0.95, -0.2],
  uarmR: [-0.95, 0.1, -0.25], farmR: [-0.35, 0.9, -0.3], handR: [-0.2, 0.95, -0.2],
  thighL: [0.4, -0.88, -0.15], shinL: [0.15, -0.72, -0.68], footL: [0.1, -0.5, -0.85],
  thighR: [-0.4, -0.88, -0.15], shinR: [-0.15, -0.72, -0.68], footR: [-0.1, -0.5, -0.85],
});
/** What he does with the wind on him, `t` seconds in and round again: shakes
    in it, swims through it, waves at the visitor, reaches for the ring. */
const ROUND = 5.2;
const windy = (t: number): { pose: Pose; face: Face; roll: number } => {
  const f = 0.13 * Math.sin(t * 27);
  const g = 0.13 * Math.sin(t * 31 + 1);
  const kick = 0.3 * Math.sin(t * 9);
  const to = (v: Vec3, x: number, y: number, z: number): Vec3 => [v[0] + x, v[1] + y, v[2] + z];
  const pose: Pose = {
    ...SKYDIVE,
    farmL: to(SKYDIVE.farmL!, f, g, 0), handL: to(SKYDIVE.handL!, f * 2, g, 0),
    farmR: to(SKYDIVE.farmR!, g, f, 0), handR: to(SKYDIVE.handR!, g * 2, f, 0),
    thighL: to(SKYDIVE.thighL!, 0, 0, kick * 0.6), shinL: to(SKYDIVE.shinL!, f, kick, 0),
    thighR: to(SKYDIVE.thighR!, 0, 0, -kick * 0.6), shinR: to(SKYDIVE.shinR!, g, -kick, 0),
  };
  const u = t % ROUND;
  if (u > 0.9 && u < 2.7) {
    // Breaststroke: hands together over his head, wide, down, and up again.
    const a = 0.25 + 1.15 * (1 - Math.cos((u - 0.9) * (TAU / 0.9)));
    const x = Math.sin(a);
    const y = Math.cos(a);
    const frog = 0.5 - 0.5 * Math.cos((u - 0.9) * (TAU / 0.9) + 0.8);
    Object.assign(pose, {
      uarmL: [x, y, 0.15], farmL: [x * 0.8, y, 0.3], handL: [x * 0.7, y, 0.3],
      uarmR: [-x, y, 0.15], farmR: [-x * 0.8, y, 0.3], handR: [-x * 0.7, y, 0.3],
      thighL: [0.25 + 0.65 * frog, -0.75, 0.1], shinL: [0.2 - 0.45 * frog, -0.9, -0.3],
      thighR: [-0.25 - 0.65 * frog, -0.75, 0.1], shinR: [-0.2 + 0.45 * frog, -0.9, -0.3],
    });
    return { pose, face: "effort", roll: 0 };
  }
  if (u > 2.7 && u < 3.9) {
    const w = 0.6 * Math.sin((u - 2.7) * 17);
    Object.assign(pose, { head: [0.12, 0.7, -0.7], uarmL: [0.75, 0.65, 0.1], farmL: [w, 0.95, 0.1], handL: [w * 1.3, 0.9, 0.1] });
    return { pose, face: "wink", roll: 0.18 };
  }
  if (u > 3.9 && u < 4.8) {
    // The ring is on his other side.
    const by = 0.2 * Math.sin((u - 3.9) * 21);
    Object.assign(pose, { uarmR: [-0.95, -0.1 + by, 0.25], farmR: [-1, by, 0.2], handR: [-1, by, 0.1], uarmL: [0.8, 0.5, -0.3] });
    return { pose, face: "love", roll: -0.3 };
  }
  return { pose, face: "happy", roll: 0 };
};
/** Under the parachute: both hands up on its strings. */
const CANOPY = B.complete({
  ...B.HANG,
  uarmL: [0.42, 0.88, 0.1], farmL: [-0.08, 0.98, 0.1], handL: [0, 1, 0],
  uarmR: [-0.42, 0.88, 0.1], farmR: [0.08, 0.98, 0.1], handR: [0, 1, 0],
});

/** Arms and legs everywhere. */
const flail = (t: number): Pose => {
  const a = t * 19;
  const arm = (side: number, o: number): Vec3 => [side * 0.7, 0.75 * Math.sin(a + o), 0.7 * Math.cos(a + o)];
  return B.complete({
    ...B.FALL,
    uarmL: arm(1, 0), farmL: arm(1, 0.6), handL: arm(1, 0.9),
    uarmR: arm(-1, 2.2), farmR: arm(-1, 2.8), handR: arm(-1, 3.1),
    thighL: [0.35, -0.8, 0.75 * Math.sin(a * 0.8)], shinL: [0.1, -0.8, -0.5 + 0.4 * Math.sin(a * 0.8 - 0.9)],
    thighR: [-0.35, -0.8, -0.75 * Math.sin(a * 0.8)], shinR: [-0.1, -0.8, -0.5 - 0.4 * Math.sin(a * 0.8 - 0.9)],
  });
};

// ---- the trip ----

type Context = {
  now: Now;
  h: number;
  /** Where he's going, as it is now; null when the scene doesn't say. */
  goal: () => Now | null;
  to: Scene;
  /** Seconds since the page last moved. */
  idle: () => number;
  hurry: () => number;
  /** The page has gone past the place already: the scene brings him in. */
  missed: boolean;
  /** In the air until the page gets there, however long the visitor takes. */
  waits: boolean;
};

const top = (h: number) => -h * 1.1;
const bottom = (h: number) => innerHeight + h * 1.1;
/** Near enough to the window to land on. */
const inView = (g: Now, h: number) => g.y > h * 0.4 && g.y < innerHeight - h * 0.25;

/** Whether the page has gone past the place, by the top on the way down. */
const past = (c: Context, g: Now, down: boolean) => (c.missed = c.to.wants() > 0 && (down ? g.y <= c.h * 0.4 : g.y >= innerHeight - c.h * 0.25));

/** Moves the body itself toward a pose, and the turn toward the numbers given. */
const settleTo = (c: Context, dt: number, pose: Pose, yaw: number, roll: number, pitch: number, rate = 14) => {
  const k = 1 - Math.exp(-rate * dt);
  c.now.pose = ease(c.now.pose, pose, k);
  c.now.yaw = lerp(c.now.yaw, yaw, k);
  c.now.roll = lerp(c.now.roll, roll, k);
  c.now.pitch = lerp(c.now.pitch, pitch, k);
};
const put = (c: Context, x: number, y: number, more: Partial<Now> = {}): Now => {
  c.now.x = x;
  c.now.y = y;
  return { ...c.now, settled: false, ...more };
};
/** Out of the window, waiting. */
const waiting = (c: Context, y: number): Now => put(c, c.now.x, y, { settled: true });

/** Down the last stretch and into the scene's own first pose, over `seconds`. */
const land = (c: Context, seconds: number, flips = 0, fall: Pose = B.FALL): Part => {
  let t = 0;
  const from = { ...c.now };
  return (dt) => {
    const g = c.goal();
    if (!g || t >= 1) return null;
    t = Math.min(1, t + (dt / seconds) * c.hurry());
    const close = smooth(0.62, 1, t);
    settleTo(c, dt, close > 0 ? g.pose : flips ? B.TUCK : fall, g.yaw, g.roll, c.now.pitch, 12 + 40 * close);
    c.now.pitch = lerp(from.pitch, g.pitch + flips * TAU, smooth(0, 0.92, t));
    if (t >= 1) Object.assign(c.now, { pose: g.pose, yaw: g.yaw, roll: g.roll, pitch: g.pitch });
    return put(c, lerp(from.x, g.x, smooth(0, 1, t)), lerp(from.y, g.y, t ** 1.8), { under: !close });
  };
};

// Skills' last ring, pulled down by `amount`; where it is under him.
const sag = (amount: number): Point => {
  drawRing(3, PERCH[3], amount);
  return ringPoint({ layer: 3, deg: PERCH[3] });
};

// ---- leaving ----

/** Out by the nearest edge of the window, at once. */
const bolt = (c: Context): Part => {
  const up = c.now.y < innerHeight / 2;
  let v = up ? -700 : 200;
  let t = 0;
  return (dt) => {
    if (c.now.y < top(c.h) || c.now.y > bottom(c.h)) return null;
    t += dt;
    v += (up ? -4200 : 4200) * dt;
    settleTo(c, dt, up ? B.PULL : flail(t), 0.2, 0, 0);
    const x = c.now.x;
    return put(c, x, c.now.y + v * dt, { line: up ? { x, y: -40 } : null, face: "shocked" });
  };
};

/** Off Work's last card and down onto About's world, growing to his size there:
    a somersault if it's in sight, a jump out of the bottom of the window and he
    comes up with it if not. */
const ontoWorld = (c: Context): Part => {
  const from = { x: 0, y: 0, h: c.h };
  const LONG = 0.72;
  const intro = document.querySelector("#about [data-intro]")?.parentElement;
  let inWay = false;
  let t = 0;
  let v = 0;
  let wait = 0;
  return (dt) => {
    const g = c.goal();
    const tall = c.h;
    if (!g || t > LONG + 0.22) return null;
    if (!t && c.now.y > bottom(from.h)) return null;
    if (!t && g.y > innerHeight - tall * 0.2) {
      c.h = from.h;
      // Holds on for as long as there's a card to hold on to.
      if (!v && c.now.y > c.h * 0.9) return put(c, c.now.x, c.now.y, { settled: c.idle() > 0.4 });
      v += 4200 * dt;
      settleTo(c, dt, flail((wait += dt)), 0.3, 0, 0);
      return put(c, c.now.x, c.now.y + v * dt, { under: true });
    }
    const words = intro?.getBoundingClientRect();
    if (!t) {
      Object.assign(from, { x: c.now.x, y: c.now.y });
      inWay = !!words && words.top < g.y && words.bottom > from.y - tall;
    }
    t += dt * c.hurry();
    const s = Math.min(1, t / LONG);
    const landed = t - LONG;
    c.h = lerp(from.h, tall, smooth(0, 1, s));
    settleTo(c, dt, s < 0.12 ? B.CROUCH : s < 0.72 ? B.TUCK : landed < 0.1 ? B.FALL : B.CROUCH, g.yaw, 0, 0, 18);
    c.now.pitch = TAU * smooth(0.05, 0.85, s);
    // Up first, then down, wherever it is by now.
    const bow = Math.max(tall * 0.4, (from.y - g.y) / 2 + tall * 0.4) * 4 * s * (1 - s);
    // Round the intro, down the gap beside it, and never across the words.
    const round = inWay ? smooth(0, 0.3, s) * (1 - smooth(0.7, 1, s)) : 0;
    const x = lerp(from.x, g.x, s);
    const beside = words ? Math.min(x, words.left - tall * 0.55) : x;
    const y = landed > 0 ? g.y + (B.reach(c.now.pose, c.now.yaw, 0, 0).sole - B.reach(g.pose, g.yaw, 0, 0).sole) * tall : lerp(from.y, g.y, s) - bow;
    return put(c, lerp(x, beside, round), y, { under: s > 0.08 && s < 0.8, face: landed > 0 ? "happy" : "effort", squash: landed > 0 ? 1 - 0.2 * Math.sin(Math.PI * Math.min(1, landed / 0.2)) : 1 });
  };
};

/** The last ring sags under him, then throws him out of the top. */
const catapult = (c: Context): Part => {
  let t = 0;
  let v = 0;
  let spin = 0;
  const from = { x: c.now.x, y: c.now.y };
  const start = ringPoint({ layer: 3, deg: PERCH[3] });
  return (dt) => {
    if (c.now.y < top(c.h)) {
      releaseRings();
      return null;
    }
    t += dt * c.hurry();
    if (t < 0.5) {
      const by = smooth(0, 0.42, t);
      // On it all the way, as it gives and as the page takes it up: the list
      // under the tower is never behind him.
      const at = sag(by);
      settleTo(c, dt, t < 0.12 ? c.now.pose : B.CROUCH, 0.2, 0, 0, 16);
      return put(c, from.x + at.x - start.x, from.y + at.y - start.y, { face: "effort", mark: t > 0.15 ? "sweat" : null, squash: 1 - 0.22 * by });
    }
    if (!v) v = -Math.max(1500, innerHeight * 2.1);
    if (t < 0.75) sag(-0.35 * Math.exp((0.5 - t) * 6));
    v += 700 * dt;
    spin += 9 * dt;
    settleTo(c, dt, flail(t), 0.3, 0, 0);
    c.now.pitch = spin;
    return put(c, c.now.x + 60 * dt, c.now.y + v * dt, { under: true, face: "shocked", squash: 1.15 });
  };
};

// ---- arriving ----

/** The parachute, `away` of the way to blown out of sight. */
const canopy = (open: number, away: number): Partial<Now> =>
  away >= 1 ? {} : { room: 440, props: [{ id: "parachute", at: "chest", offset: [away * 0.5, 0.12 + away * 0.8, -0.05], turn: [0, 0, -away * 1.2], scale: 1 - away * 0.8, t: open }] };
/** The balloon in his right hand; `burst` 0 to 1 once it goes. */
const withBalloon = (c: Context, burst: number, tilt = 0): Partial<Now> => {
  if (burst >= 1) return {};
  const { hand } = B.reach(c.now.pose, c.now.yaw, -c.now.roll, c.now.pitch);
  return { room: 420, props: [{ id: "balloon", at: "world", offset: [hand.x, hand.y, 0.05], turn: [0, 0, tilt], t: burst }] };
};

/** In from the top, a parachute out of the backpack, and down onto the spot. */
const parachute = (c: Context): Part => {
  let t = 0;
  let last: Part | null = null;
  let x0 = 0;
  let y = top(c.h);
  let v = 1100;
  let open = 0;
  let gone = 0;
  return (dt) => {
    const g = c.goal();
    if (!g) return null;
    if (!t) x0 = c.now.x = g.x;
    if (!t && past(c, g, true)) return null;
    if (!t && !inView(g, c.h)) return waiting(c, top(c.h));
    t += dt * c.hurry();
    const high = g.y - c.h * 0.75;
    if (last) {
      gone = Math.min(1, gone + dt / 0.28); // away by the time he has landed
      const now = last(dt);
      return now && { ...now, ...canopy(1 - 0.75 * gone, gone) };
    }
    const opens = t > 0.22;
    if (opens) open = Math.min(1, open + dt * 5);
    // The canopy takes the speed off with a jerk.
    const drift = Math.max(230, (high - y) * 0.9) * c.hurry();
    v += ((opens ? drift : 1500) - v) * (1 - Math.exp(-(opens ? 9 : 3) * dt));
    y += v * dt;
    const fade = smooth(0, c.h, high - y);
    const swing = open * fade * Math.sin((t - 0.22) * 4.2);
    settleTo(c, dt, opens ? CANOPY : flail(t), 0.25 + 0.3 * swing, 0.2 * swing, 0, opens ? 9 : 14);
    x0 = lerp(x0, g.x, 1 - Math.exp(-10 * dt));
    if (y >= high) last = land(c, 0.3);
    return put(c, x0 + swing * c.h * 0.16, Math.min(y, high), { under: true, ...(open ? canopy(open, 0) : {}), face: open ? "happy" : "shocked", squash: open && open < 1 ? 1.12 : 1 });
  };
};

/** Falls in from the top, turning, and lands in the scene's first pose. */
const dropIn = (c: Context, flips: number): Part => {
  let last: Part | null = null;
  let up = 0;
  return (dt) => {
    const g = c.goal();
    if (!g) return null;
    if (last) {
      if (!up && g.y > c.h * 0.4) return last(dt);
      // The place has gone out of the top on his way down: back up he goes.
      if (c.now.y < top(c.h)) {
        c.missed = true;
        return null;
      }
      up += 5200 * dt;
      settleTo(c, dt, B.PULL, 0.2, 0, 0);
      return put(c, c.now.x, c.now.y - up * dt, { under: true, line: { x: c.now.x, y: -40 }, face: "shocked" });
    }
    c.now.x = g.x;
    c.now.pitch = g.pitch;
    // Up there for as long as it takes the page to come.
    if (past(c, g, true)) return null;
    // And until the list under the tower has gone: he'd fall behind its words.
    const list = c.to.id === "credentials" ? document.querySelector("#skills [data-list]")?.getBoundingClientRect().bottom : 0;
    if (!inView(g, c.h) || (list ?? 0) > innerHeight * 0.1) return waiting(c, top(c.h));
    c.now.y = top(c.h);
    last = land(c, 0.55 + (0.3 * g.y) / innerHeight, -flips, flips ? B.TUCK : B.FALL);
    return last(dt);
  };
};

/** Flat on the wind among the loose points until the ring is there. */
const skydive = (c: Context): Part => {
  const from = { ...c.now };
  let t = 0;
  let last: Part | null = null;
  return (dt) => {
    const g = c.goal();
    if (!g) return null;
    if (last) return last(dt);
    if (past(c, g, true)) return null;
    if (t && g.y < c.now.y + c.h * 0.5) {
      const by = document.querySelector("[data-ring]");
      if (by) return (last = missedRing(c, by))(dt);
    }
    t += dt * c.hurry();
    const heading = document.querySelector("[data-ring]");
    const ring = heading?.getBoundingClientRect();
    // The channel between the heading and the ring's right side. He stays up
    // there until the points are a ring to drop into.
    const side = ring ? ring.left + ring.width / 2 + ringRadius(ring) - c.h * 0.42 : g.x;
    if (g.y < innerHeight && t > 0.9 && c.to.wants() > 0) {
      c.waits = false;
      last = heading ? throughRing(c, heading, side) : land(c, 0.6);
      return last(dt);
    }
    c.waits = true;
    // The wind drops when the visitor stops: the last of the flutter fades.
    const calm = 1 - smooth(1.2, 2.4, Math.min(c.idle(), t));
    const flat = smooth(0.15, 0.6, t);
    const act = windy(t);
    const roll = act.roll + 0.3 * Math.sin(t * 1.5);
    settleTo(c, dt, flat ? ease(SKYDIVE, act.pose, calm) : B.FALL, 0.35 * Math.sin(t * 1.9) * calm, roll * calm, (0.8 + 0.15 * Math.sin(t * 2.7) * calm) * flat, 16);
    // From out of the window he comes in over the channel, not over the words.
    if (from.y <= top(c.h)) from.x = side;
    const k = smooth(0, 1.2, t);
    const x = lerp(from.x, side, k) + Math.sin(t * 2.6) * c.h * 0.14 * calm * k;
    const y = lerp(from.y, innerHeight * 0.36, k) + Math.sin(t * 5.3) * c.h * 0.05 * calm * k;
    return put(c, x, y, { under: true, settled: calm === 0 && t > 1.3, face: calm > 0.4 ? act.face : "happy", squash: 1 + 0.025 * Math.sin(t * 37) * calm });
  };
};
/** As the stage sizes Contact's ring to its heading (stage/scene.ts). */
const ringRadius = (r: DOMRect) => Math.max(r.width * 0.54, r.height * 1.1);
/** The page has gone by the ring before he was in it: up and away with it. */
const missedRing = (c: Context, heading: Element): Part => {
  let was = heading.getBoundingClientRect().top;
  let v = -500;
  return (dt) => {
    if (c.now.y < top(c.h)) {
      c.missed = true;
      return null;
    }
    const y = heading.getBoundingClientRect().top;
    v -= 4200 * dt;
    settleTo(c, dt, B.PULL, 0.2, 0, 0);
    const next = c.now.y + Math.min(0, y - was) + v * dt;
    was = y;
    return put(c, c.now.x, next, { under: true, line: { x: c.now.x, y: -40 }, face: "shocked" });
  };
};
const FALL_S = 0.34;
const ROLL_S = 1;
/** Down beside the words, onto the ring's inside, and round it head over heels:
    up the far side a little, back, and onto his feet at the bottom. */
const throughRing = (c: Context, heading: Element, side: number): Part => {
  const from = { ...c.now };
  let t = 0;
  let turned = 0;
  let gone: Part | null = null;
  return (dt) => {
    const g = c.goal();
    if (!g || t >= 1) return null;
    if (gone) return gone(dt);
    const box = heading.getBoundingClientRect();
    const ball = c.h * 0.3; // curled up, from his middle out
    const r = ringRadius(box) - ball;
    const middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    // Round from the bottom, towards his side; where he meets the ring.
    const meets = Math.asin(clamp((side - middle.x) / r, 0, 0.98));
    const on = (round: number): Point => ({ x: middle.x + Math.sin(round) * r, y: middle.y + Math.cos(round) * r });
    t = Math.min(1, t + (dt / (FALL_S + ROLL_S)) * c.hurry());
    const s = (t * (FALL_S + ROLL_S) - FALL_S) / ROLL_S;
    // Its foot is up by the menu, or over him already.
    if (g.y < Math.max(72, s < 0 ? c.now.y : 0)) return (gone = missedRing(c, heading))(dt);
    if (s < 0) {
      const k = 1 + s * (ROLL_S / FALL_S);
      settleTo(c, dt, k < 0.6 ? B.FALL : B.TUCK, -1.4, 0, 0, 16);
      const at = on(meets);
      return put(c, lerp(from.x, at.x, smooth(0, 0.7, k)), lerp(from.y, Math.max(from.y, at.y), k ** 1.6), { under: true, face: "shocked" });
    }
    const left = Math.exp(-2.2 * s) * Math.cos(1.5 * Math.PI * s); // 1 there, 0 at the bottom
    const at = on(meets * left);
    const turns = Math.max(1, Math.round((meets * r) / ball / TAU));
    const up = smooth(0.68, 0.95, s);
    turned = (g.pitch + TAU * turns) * (1 - left);
    settleTo(c, dt, up > 0 ? g.pose : B.TUCK, up > 0 ? g.yaw : -1.4, g.roll, 0, up > 0 ? 16 + 40 * up : 18);
    c.now.pitch = lerp(turned, g.pitch + TAU * turns, up);
    if (t >= 1) Object.assign(c.now, { pose: g.pose, yaw: g.yaw, roll: g.roll, pitch: g.pitch });
    return put(c, lerp(at.x, g.x, up), lerp(at.y, g.y, up), { under: up < 0.6, face: up > 0.5 ? "happy" : "dizzy" });
  };
};

/** How far the k is from its place in the name: it flies in and out with the
    points as the page scrolls. */
const adrift = (to: SceneId): Point => {
  const k = to === "hero" ? footholds.spots[footholds.spots.length - 1] : null;
  return k ? { x: k.restX - k.x, y: k.restY - k.y } : { x: 0, y: 0 };
};

/** Nothing to read where he comes up. For the hero that's once the first
    project's box has gone down out of the window, for Work About's intro. */
const clear = (to: SceneId) =>
  to === "hero" ? (document.querySelector("#projects [data-act]")?.getBoundingClientRect().top ?? Infinity) > innerHeight :
  // Contact's form, on the same side.
  to === "credentials" ? (document.querySelector("#contact form")?.getBoundingClientRect().top ?? Infinity) > innerHeight :
  to !== "work" || (document.querySelector("#about [data-intro]")?.getBoundingClientRect().top ?? Infinity) > innerHeight * 0.96;

/** Up from below on a balloon, which bursts just above the spot. */
const balloon = (c: Context, hanging: boolean): Part => {
  let y = bottom(c.h) + c.h;
  let x = c.now.x;
  let t = 0;
  let burst = -1;
  let last: Part | null = null;
  return (dt) => {
    const g = c.goal();
    if (!g) return null;
    // The crystal is still on its way in from the side until about here: he
    // floats beside the list, about where it's going.
    const { chapter } = stageState;
    const early = c.to.id === "credentials" && !last && (chapter > 4.25 || (chapter > 4.02 && Math.abs(g.x / innerWidth - 0.79) > 0.07));
    if (!t) x = c.now.x = early ? innerWidth * 0.79 : g.x;
    if (!t && past(c, g, false)) return null;
    if (!t && ((!early && !inView(g, c.h)) || !clear(c.to.id))) return waiting(c, bottom(c.h) + c.h);
    t += dt * c.hurry();
    if (last) {
      burst += dt * 4;
      const now = last(dt);
      return now && { ...now, ...withBalloon(c, burst), face: "shocked", mark: "!" };
    }
    // To just above a place to stand. Where he hangs from an edge, the balloon
    // meets it first.
    c.waits = early;
    x += ((early ? innerWidth * 0.79 : g.x) - x) * (1 - Math.exp(-(early ? 3 : 7) * dt));
    const high = early ? innerHeight * 0.45 : Math.max(72 + c.h * 0.5, g.y + c.h * (hanging ? 0.85 : -0.55));
    y = y > high ? Math.max(high, y + (high - 40 - y) * (1 - Math.exp(-3 * dt * c.hurry()))) : lerp(high, y, Math.exp(-7 * dt));
    const calm = 1 - smooth(1.2, 2.4, c.idle());
    const swing = Math.sin(t * 3.4) * (early ? calm : y > high ? smooth(0, c.h, y - high) : 0);
    settleTo(c, dt, B.HANG, 0.25, 0.14 * swing, 0, 9);
    const off = adrift(c.to.id);
    const formed = Math.abs(off.x) + Math.abs(off.y) < 6;
    // Up there until the letters are.
    const still = (!formed && y <= high && c.idle() > 1.5) || (early && y <= high + 1 && calm === 0);
    if (!early && y <= high && high - y < 3 && Math.abs(x - g.x) < 6 && formed) {
      burst = 0;
      last = land(c, 0.32);
    }
    return put(c, x + swing * c.h * 0.25, y, { under: true, ...withBalloon(c, 0, 0.25 * swing), face: "happy", settled: still });
  };
};

/** Bent over, hands on knees, getting his breath back. */
const puff = (c: Context): Part => {
  let t = 0;
  return (dt) => {
    const g = c.goal();
    t += dt * c.hurry();
    if (!g || t > 1.5) return null;
    const breath = 0.12 * Math.max(0, Math.sin(t * 11)) * (1 - smooth(1.1, 1.4, t));
    const bent: Pose = { ...B.PEER, chest: [0, 0.6 + breath, 0.8 - breath], neck: [0, 0.5 + breath, 0.86], head: [0, 0.4 + breath * 2, 0.9] };
    settleTo(c, dt, t < 1.2 ? bent : g.pose, g.yaw, g.roll, g.pitch, t < 1.2 ? 14 : 22);
    const rest = B.reach(g.pose, g.yaw, -g.roll, g.pitch).sole;
    return put(c, g.x, g.y + (B.reach(c.now.pose, c.now.yaw, -c.now.roll, 0).sole - rest) * c.h, { face: t < 1.2 ? "dizzy" : "calm", mark: t < 1.2 ? "sweat" : null });
  };
};

// ---- which way ----

const cross: Travel["cross"] = ({ from, to, last, idle }: Going): Crossing => {
  const down = !from || ORDER.indexOf(to.id) > ORDER.indexOf(from);
  const steps = from ? Math.abs(ORDER.indexOf(to.id) - ORDER.indexOf(from)) : 1;
  // These end a good way below where they begin, and the menu stops at the top
  // coming up too. Skills has no start(): there he comes in by himself.
  const long = to.id === "work" ? "projects" : to.id === "skills" ? "skills" : null;
  const atTop = steps > 1 && !!long && (document.getElementById(long)?.getBoundingClientRect().top ?? 0) > -innerHeight / 2;
  const spot = down || atTop ? to.start : to.end;
  const height = last?.height ?? spot?.()?.height ?? 100;
  const c: Context = {
    now: last ? byHips(last) : { x: innerWidth / 2, y: top(height), pose: { ...B.FALL }, yaw: 0.2, roll: 0, pitch: 0 },
    h: height,
    goal: () => {
      const d = spot?.();
      if (d) c.h = d.height;
      if (!d) return null;
      const at = byHips(d);
      const off = adrift(to.id);
      return { ...at, x: at.x + off.x, y: at.y + off.y };
    },
    to,
    idle,
    hurry: () => (steps > 1 ? 1.6 : 1),
    missed: false,
    waits: false,
  };
  const parts: (() => Part)[] = [];
  if (last) {
    if (steps > 1 || !down) parts.push(() => bolt(c));
    else if (from === "work") parts.push(() => ontoWorld(c));
    else if (from === "skills") parts.push(() => catapult(c));
    else if (from !== "credentials") parts.push(() => bolt(c));
  }
  const placed = !!spot;
  // From Work he jumps onto the world himself.
  if (placed && !(last && steps === 1 && down && from === "work")) {
    if (!down) parts.push(() => balloon(c, spot!().anchor === "grip"));
    // The menu stops with the ring's foot still under the window: he's in sight
    // on the wind until it comes up.
    else if (to.id === "contact") parts.push(() => skydive(c));
    else if (steps > 1) parts.push(() => dropIn(c, 1));
    else if (to.id === "work") parts.push(() => parachute(c));
    else parts.push(() => dropIn(c, 2));
    if (steps > 1 && spot!()?.anchor === "feet") parts.push(() => puff(c));
  }

  let part: Part | null = null;
  return {
    to: to.id,
    get placed() {
      return placed && !c.missed;
    },
    get waits() {
      return c.waits;
    },
    rest: () => spot?.() ?? null,
    update: (dt) => {
      for (;;) {
        if (!part) {
          const make = parts.shift();
          if (!make) return null;
          part = make();
        }
        const now = part(dt);
        if (now) {
          return { settled: false, ...now, anchor: "hips", height: c.h };
        }
        part = null;
        if (c.missed) return null;
      }
    },
  };
};

export default { goes, cross, beside, here } satisfies Travel;
