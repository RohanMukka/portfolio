// A visitor plays with Runner: picks him up by whatever they got hold of,
// swings him about and throws him; he bounces off the window's edges and
// lands on the page itself. Left alone he flies off, and the section's own
// scene has him back. director.ts asks for a frame at a time.

import { reach } from "../body";
import { clamp } from "../bit";
import type { Drawn, Point, Prop } from "../director";
import type { Face, Mount } from "../figure";
import type { Mark } from "../extras";
import { mix, type Pose, type Vec3 } from "../poses";
import { gait, lift, stride } from "../run";
import { footing, makeLevel, type Ledge, type Words } from "./level";
import type { Keys } from "./keys";
import * as M from "./moves";

/** The figure as it was last drawn, from the middle of the window's corner. */
export type Seen = Point & {
  height: number;
  roll: number;
  pose: Pose;
  yaw: number;
  /** A place on him, from his hips. */
  spot: (at: Mount, offset?: Vec3) => Point;
};

// Everything is in his heights and seconds, so he's the same in any window.
const GRAVITY = 21;
/** The hardest a throw can be. */
const HARD = 21;
/** Off a wall, and off the floor, he keeps this much of his speed. */
const WALL = 0.55;
const FLOOR = 0.36;
/** Down faster than this he bounces. */
const BOUNCE = 7.5;
/** From his hips to his soles, standing, and to whatever touches when he lies. */
const LEG = 0.44;
const FLAT = 0.13;
/** Lying there, then getting up. */
const DOWN_S = 0.95;
const UP_S = 0.55;
/** Alone this long he goes; in front of something to read, he makes way. */
const ALONE_S = 8;
const READING_S = 0.25;
/** Kept this far from the window's sides, all of him is in it. */
const EDGE = 0.5;
/** At a run. */
const RUN = 4.2;
/** Scrolled on this far, in windows, he's not what they're looking at. */
const AWAY = 0.6;

const GRIPS: Record<M.Hold, { at: Mount; offset: Vec3 }> = {
  scruff: { at: "pack", offset: [0, 0, 0] },
  handL: { at: "palmL", offset: [0, 0, 0] },
  handR: { at: "palmR", offset: [0, 0, 0] },
  footL: { at: "footL", offset: [0, -0.02, 0] },
  footR: { at: "footR", offset: [0, -0.02, 0] },
};

// Steered with the keyboard.
const SPRINT = 5.2;
const JUMP = 10;
const AGAIN = 8.6;
/** Held on to, the second jump goes on with the backpack's jets: this fast, for this long. */
const JETS = 6.8;
const JETS_S = 0.5;
/** A little after running off an edge he can still jump, and a jump asked
    for a little before he lands still counts. */
const LATE_S = 0.1;
const EARLY_S = 0.13;
/** Under the umbrella he comes down no faster than this. */
const GLIDE = 2.3;
/** Nothing pressed for this long, and he's done. */
const IDLE_S = 12;
/** The part of the window he's kept in, from its top. */
const HIGH = 0.36;
const LOW = 0.62;

/** Taken by the elbow or the shin, it's the hand or the foot as well. */
const NEAR: Partial<Record<M.Hold, Mount>> = { handL: "farmL", handR: "farmR", footL: "shinL", footR: "shinR" };

const TAU = Math.PI * 2;
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const toward = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

type Phase = "off" | "held" | "air" | "down" | "stand" | "gone";

export const makePlay = (wake: () => void) => {
  const level = makeLevel();
  let phase: Phase = "off";
  let seen: Seen | null = null;
  let h = 100;
  let time = 0; // in this phase
  let x = 0;
  let y = 0; // his hips
  let vx = 0;
  let vy = 0;
  let roll = 0;
  let spin = 0;
  let yaw = 0;
  let pose: Pose = M.STAND;
  let flex = 0; // squash, on a spring
  let flexing = 0;

  // In the hand.
  let hold: M.Hold = "scruff";
  let hand: Point = { x: 0, y: 0 };
  let grip: Point = { x: 0, y: 0 }; // follows the hand a touch behind it
  let gvx = 0;
  let gvy = 0;
  let slip: Point = { x: 0, y: 0 }; // from the hand to where he was picked up
  let kick = 0;
  let dizzy = 0; // 0 to 1, from being shaken
  let way = 0;
  let trail: (Point & { t: number })[] = [];

  let throws = 0;
  let superman = false;
  let bounces = 0;
  let ledge: Ledge | null = null; // stood on; null is the window's own edge
  let ledgeX = 0; // along it
  let scrolled = 0; // since anyone last touched him
  let alone = 0;
  let timer = 0;
  /** Off the words he has come down on, to where there are none. */
  let hop: { x: number; y: number; ledge: Ledge | null; s: number } | null = null;
  let goal: number | null = null; // where he's running to, along the window
  let steps = 0;

  // Steered.
  let steering = false;
  let keys: Keys = { side: 0, down: false, jump: false };
  let base: (Ledge & { page: number }) | null = null; // the window's edge as it was, kept as a floor of the page
  let floated = 0; // seconds since he last stood
  let asked = 9; // and since a jump was asked for
  let jumps = 0;
  let fuel = 0; // seconds of the jets left
  let burn = 0; // how hard they burn
  let flip = 0; // how much of a somersault is left
  let glide = 0; // the umbrella, 0 shut to 1 open
  let moved = 0; // how far steering has just scrolled the page
  let idle = 0;
  let since = 0; // seconds of being steered

  const to = (next: Phase) => {
    phase = next;
    time = 0;
  };
  const floor = () => innerHeight - 5;
  const jolt = (by: number) => (flexing -= by);

  /** Would he be in front of any of these words, standing there? */
  const covers = (words: Words[], at: number, hips = y) => words.some((w) => w.left < at + h * 0.3 && w.right > at - h * 0.3 && w.top < hips + h * 0.36 && w.bottom > hips - h * 0.5);
  /** Is there something under his feet there? */
  const firm = (l: Ledge | null, at: number) => !l || Math.abs(footing(l, at) - at) < 1;
  /** The nearest place along here that isn't, or null. */
  const clear = (words: Words[]): number | null => {
    const from = Math.max(h * EDGE, ledge?.left ?? 0);
    const until = Math.min(innerWidth - h * EDGE, ledge?.right ?? Infinity);
    for (let by = 0; by < innerWidth; by += h * 0.2)
      for (const at of [x + by, x - by]) if (at >= from && at <= until && firm(ledge, at) && !covers(words, at)) return at;
    return null;
  };

  /** Come down in front of something to read, he bounces on to the nearest
      place that isn't; there being none, he goes. */
  const makeWay = () => {
    const words = level.words();
    const here = (ledge?.top ?? floor()) - h * LEG;
    // Lying, he takes up more of the line.
    if (!(phase === "down" ? [-0.3, 0, 0.3] : [0]).some((by) => covers(words, x + by * h, here))) return;
    let near = Infinity;
    for (const l of [null, ...level.ledges()]) {
      const hips = (l?.top ?? floor()) - h * LEG;
      if (l && (l.top < h * 1.1 || l.top > floor() - 8)) continue;
      const from = Math.max(h * EDGE, l?.left ?? 0);
      const until = Math.min(innerWidth - h * EDGE, l?.right ?? Infinity);
      for (let at = from; at <= until; at += h * 0.1) {
        const far = Math.hypot(at - x, hips - y);
        if (far >= near || !firm(l, at) || covers(words, at, hips)) continue;
        near = far;
        hop = { x: at, y: hips, ledge: l, s: 0 };
      }
    }
    if (!hop) return leave();
    bound(hop, near);
  };
  const bound = (there: NonNullable<typeof hop>, far: number) => {
    hop = there;
    hop.s = clamp(0.24 + (far / h) * 0.05, 0.28, 0.42);
    spin = vx = 0;
    ledge = null;
    jolt(-1.6);
    to("air");
  };

  const rest = () => {
    clearTimeout(timer);
    const words = level.words();
    if (!covers(words, x)) timer = window.setTimeout(leave, ALONE_S * 1000);
    else
      timer = window.setTimeout(() => {
        if (phase !== "stand") return;
        goal = clear(level.words());
        if (goal === null) leave();
        else wake();
      }, READING_S * 1000);
  };
  const leave = () => {
    clearTimeout(timer);
    if (phase === "off" || phase === "gone" || phase === "held") return;
    ledge = null;
    goal = hop = null;
    steering = false;
    to("gone");
    wake();
  };

  /** The nearest thing to take hold of; his backpack, given the choice. */
  const nearest = (p: Point, s: Seen): M.Hold => {
    let best: M.Hold = "scruff";
    let least = Infinity;
    for (const name of Object.keys(GRIPS) as M.Hold[]) {
      const to = (at: Point) => Math.hypot(s.x + at.x - p.x, s.y + at.y - p.y);
      const near = NEAR[name];
      const far = Math.min(to(s.spot(GRIPS[name].at, GRIPS[name].offset)) - (name === "scruff" ? h * 0.14 : 0), near ? to(s.spot(near)) : Infinity);
      if (far < least) [best, least] = [name, far];
    }
    return best;
  };

  const swing = (dt: number) => {
    // The grip is pulled after the hand, which also evens the mouse out.
    const ax = clamp((hand.x - grip.x) * 1600 - gvx * 80, -9e4, 9e4);
    const ay = clamp((hand.y - grip.y) * 1600 - gvy * 80, -9e4, 9e4);
    gvx += ax * dt;
    gvy += ay * dt;
    grip.x += gvx * dt;
    grip.y += gvy * dt;
    // He hangs from it as a weight on a rod, the rod from the grip to his middle.
    const s = seen!.spot(GRIPS[hold].at, GRIPS[hold].offset);
    const c = Math.cos(seen!.roll);
    const n = Math.sin(seen!.roll);
    const px = s.x * c + s.y * n;
    const py = -s.x * n + s.y * c + h * 0.08;
    const long = Math.max(h * 0.24, Math.hypot(px, py)) * 1.5;
    const hang = roll + Math.atan2(px, -py);
    const g = GRAVITY * h;
    // The wind of being swept along holds him back too.
    spin += ((clamp(ax + gvx * 2.2, -14 * g, 14 * g) * Math.cos(hang) - (g - clamp(ay, -6 * g, 6 * g)) * Math.sin(hang)) / long - spin * 3.2) * dt;
    spin = clamp(spin, -24, 24);
    roll += spin * dt;
    // Shaken: how often the way round changes, while it's quick.
    if (Math.abs(spin) > 5 && Math.sign(spin) !== way) {
      way = Math.sign(spin);
      dizzy = Math.min(1.2, dizzy + 0.13);
    }
    dizzy = Math.max(0, dizzy - dt * 0.22);
  };

  const letGo = () => {
    const now = performance.now();
    const from = trail.find((p) => now - p.t < 90);
    const last = trail[trail.length - 1];
    vx = vy = 0;
    // Held still before letting go is putting him down, not throwing.
    if (from && last && last !== from && now - last.t < 60) {
      const s = Math.max(0.016, (last.t - from.t) / 1000);
      vx = (last.x - from.x) / s;
      vy = (last.y - from.y) / s;
    }
    const fast = Math.hypot(vx, vy) / h;
    const cut = fast > HARD ? HARD / fast : 1;
    vx *= cut;
    vy *= cut;
    ({ x, y } = seen!);
    if (fast > 4) throws += 1;
    superman = fast > 12 && throws % 2 === 0;
    spin = superman ? 0 : clamp(spin * 0.8 + (vx / h) * 0.55, -15, 15);
    bounces = 0;
    ledge = null;
    to("air");
  };

  /** Half of how tall and wide he is, turned as he is. */
  const spanY = () => Math.abs(Math.cos(roll)) * LEG * h + Math.abs(Math.sin(roll)) * FLAT * h;
  const spanX = () => Math.abs(Math.sin(roll)) * 0.45 * h + Math.abs(Math.cos(roll)) * 0.28 * h;

  const under = (before: number, now: number): Ledge | null => {
    let best: Ledge | null = null;
    for (const l of level.ledges()) {
      if (l.top < h * 0.7 || l.top > floor() - 8 || x < l.left - 4 || x > l.right + 4) continue;
      if (before <= l.top + 3 && now >= l.top && (!best || l.top < best.top)) best = l;
    }
    return best;
  };

  /** On the way over there; the page may scroll under him meanwhile. */
  const over = (dt: number) => {
    const { ledge: on, s } = hop!;
    if (on) level.ledges();
    const left = Math.max(dt, s - time + dt);
    const end = (on?.top ?? floor()) - h * LEG;
    const k = Math.min(1, dt / left);
    // Straight there, but for the leap on top of it.
    const up = (t: number) => 4 * h * 0.42 * clamp(t / s) * (1 - clamp(t / s));
    const was = y + up(time - dt);
    x += (hop!.x - x) * k;
    y = was + (end - was) * k - up(time);
    vy = time < s / 2 ? -1 : 1; // rising, then falling
    roll += wrap(-roll) * toward(16, dt);
    if (time < s) return;
    x = hop!.x;
    y = end;
    roll = 0;
    ledge = on;
    if (on) ledgeX = x - on.left;
    hop = null;
    vx = vy = 0;
    jolt(1.8);
    to("stand");
  };

  const fly = (dt: number) => {
    vy += GRAVITY * h * dt;
    const before = y + spanY();
    x += vx * dt;
    y += vy * dt;
    roll += spin * dt;
    if (superman) {
      const aim = Math.atan2(vx, -vy);
      roll += wrap(aim - roll) * toward(14, dt);
      if (vy > 9 * h) superman = false;
    }
    const wide = spanX();
    if ((x < wide && vx < 0) || (x > innerWidth - wide && vx > 0)) {
      x = clamp(x, wide, innerWidth - wide);
      jolt(Math.abs(vx / h) * 0.35);
      spin = -spin * 0.6 + (vy / h) * (vx > 0 ? -0.35 : 0.35);
      vx *= -WALL;
      superman = false;
    }
    if (vy <= 0) return;
    const on = under(before, y + spanY());
    if (!on && y + spanY() < floor()) return;
    const top = on?.top ?? floor();
    const hard = vy / h;
    on?.hit?.(clamp(hard / 18));
    const tilt = wrap(roll);
    y = top - spanY();
    const feet = Math.abs(tilt) < 0.65;
    // Between a letter's uprights, or off its shoulder: on to where it holds him.
    const sure = on ? footing(on, x) : x;
    if (on && Math.abs(sure - x) > h * 0.15) return bound({ x: sure, y: top - h * LEG, ledge: on, s: 0 }, Math.abs(sure - x));
    if (hard > (feet ? 13 : BOUNCE) && bounces < 3) {
      bounces += 1;
      jolt(hard * 0.35);
      vy *= -FLOOR;
      vx *= 0.72;
      spin = spin * 0.55 + (vx / h) * 0.7;
      superman = false;
      return;
    }
    ledge = on;
    if (on) ledgeX = x - on.left;
    vy = 0;
    superman = false;
    if (feet) {
      roll = tilt;
      jolt(hard * 0.5);
      to("stand");
    } else {
      // Down on whichever side is nearer.
      roll = tilt;
      jolt(hard * 0.25);
      to("down");
    }
    makeWay();
  };

  /** What he stands or lies on, as the page moves it; false once it's no
      place to be. */
  const carried = (dt: number): boolean => {
    if (ledge) level.ledges();
    x += vx * dt;
    const sure = ledge ? footing(ledge, x) : x;
    if (Math.abs(sure - x) > 0.5 && goal === null && !(steering && keys.side)) {
      vx += (clamp((sure - x) * 9, -3 * h, 3 * h) - vx) * toward(14, dt);
    } else if (steering && phase === "stand") {
      vx += (keys.side * SPRINT * h - vx) * toward(keys.side && Math.sign(vx) !== -keys.side ? 9 : 13, dt);
      if (!keys.side && Math.abs(vx) < 4) vx = 0;
    } else if (goal === null) {
      vx *= Math.exp(-(phase === "down" ? 5 : 7) * dt);
      if (Math.abs(vx) < 4) vx = 0;
    } else vx += (Math.sign(goal - x) * RUN * h - vx) * toward(9, dt);
    x = clamp(x, h * EDGE, innerWidth - h * EDGE);
    if (!ledge) return true;
    if (Number.isFinite(ledge.left)) {
      ledgeX += vx * dt;
      const held = clamp(ledge.left + ledgeX, h * EDGE, innerWidth - h * EDGE);
      ledgeX = held - ledge.left;
      x = held;
    } else ledge.top = ledge === base ? base.page - window.scrollY : (level.floors().sort((a, b) => Math.abs(a.top - ledge!.top) - Math.abs(b.top - ledge!.top))[0]?.top ?? ledge.top);
    if (steering) return x > ledge.left - h * 0.1 && x < ledge.right + h * 0.1;
    if (x < ledge.left - 6 || x > ledge.right + 6) return false;
    if (ledge.top < h * 0.7) return false;
    if (ledge.top > floor()) ledge = null; // the window's edge has him now
    return true;
  };

  const pulled = () => {
    // The page is scrolled out from under him.
    vy = 0;
    ledge = null;
    goal = null;
    spin = steering ? 0 : (vx / h) * 0.5;
    bounces = 0;
    if (steering) {
      y = seen!.y;
      floated = 0;
      jumps = 0;
    }
    to("air");
  };

  /** Keeps him in the middle of the window; how far the page went. */
  const follow = (dt: number): number => {
    const at = seen!.y;
    const off = Math.min(0, at - innerHeight * HIGH) + Math.max(0, at - innerHeight * LOW);
    if (Math.abs(off) < 1) return 0;
    const was = window.scrollY;
    window.scrollTo({ top: was + off * toward(Math.abs(off) > innerHeight * 0.25 ? 14 : 7, dt), behavior: "instant" });
    return window.scrollY - was;
  };

  const leap = () => {
    const second = floated > LATE_S;
    vy = -(second ? AGAIN : JUMP) * h;
    jumps += 1;
    asked = 9;
    floated = LATE_S + 1;
    if (second) {
      flip = TAU;
      fuel = JETS_S;
    }
    jolt(-2.2);
    ledge = null;
    if (phase !== "air") to("air");
  };

  /** In the air with someone at the keys: `y` is his hips, upright. */
  const pilot = (dt: number) => {
    floated += dt;
    asked += dt;
    if (asked < EARLY_S && (floated < LATE_S || jumps < 2)) leap();
    // Let go of early, a jump is a small one.
    const up = vy < 0 && !keys.jump && !flip;
    vy += GRAVITY * h * (up ? 2.3 : 1.12) * dt;
    const lit = keys.jump && fuel > 0 && !flip && jumps > 1;
    if (!keys.jump) fuel = 0;
    if (lit) {
      fuel -= dt;
      vy += (-JETS * h - vy) * toward(16, dt);
    }
    burn += ((lit ? 1 : 0) - burn) * toward(18, dt);
    if (burn < 0.03) burn = 0;
    const open = !lit && keys.jump && vy > 0 && jumps > 1 && !flip;
    glide += ((open ? 1 : 0) - glide) * toward(open ? 9 : 16, dt);
    if (glide < 0.02) glide = 0;
    if (open) vy = Math.min(vy, (GLIDE + 14 * (1 - glide)) * h);
    vy = Math.min(vy, 15 * h);
    vx += (keys.side * SPRINT * h - vx) * toward(keys.side ? 6 : 2.5, dt);
    flip = Math.max(0, flip - 15 * dt);
    const before = y + LEG * h;
    x += vx * dt;
    y += vy * dt;
    if (x < h * EDGE || x > innerWidth - h * EDGE) {
      x = clamp(x, h * EDGE, innerWidth - h * EDGE);
      vx = 0;
    }
    if (vy <= 0) return;
    const now = y + LEG * h;
    let on: Ledge | null = null;
    for (const l of [...level.ledges(), ...level.floors(), ...(base ? [base] : [])]) {
      if (x < l.left - h * 0.06 || x > l.right + h * 0.06) continue;
      if (before <= l.top + 3 && now >= l.top && (!on || l.top < on.top)) on = l;
    }
    if (!on) return;
    const hard = vy / h;
    on.hit?.(clamp(hard / 18));
    ledge = on;
    ledgeX = Number.isFinite(on.left) ? x - on.left : x;
    y = on.top - LEG * h;
    vy = floated = jumps = flip = glide = fuel = burn = 0;
    roll = 0;
    jolt(hard * 0.32);
    to("stand");
  };

  const spring = (dt: number) => {
    // Small steps, so a slow frame can't blow it up.
    const n = Math.ceil(dt / 0.008);
    for (let i = 0; i < n; i++) {
      flexing += (-620 * flex - 21 * flexing) * (dt / n);
      flex += flexing * (dt / n);
    }
    flex = clamp(flex, -0.38, 0.3);
    if (Math.abs(flex) < 0.002 && Math.abs(flexing) < 0.02) flex = flexing = 0;
  };

  const stars = (t: number): Prop[] => [{ id: "stars", at: "head", offset: [0, 0.27, 0], scale: 0.2 * clamp(t / 0.15), t }];

  return {
    get on() {
      return phase !== "off";
    },
    get holding() {
      return phase === "held";
    },
    /** Taken hold of at a point of the window. */
    grab: (p: Point, s: Seen) => {
      clearTimeout(timer);
      if (phase === "off") {
        dizzy = 0;
        flex = flexing = 0;
        yaw = s.yaw;
      }
      seen = s;
      h = s.height;
      hold = nearest(p, s);
      const at = s.spot(GRIPS[hold].at, GRIPS[hold].offset);
      slip = { x: s.x + at.x - p.x, y: s.y + at.y - p.y };
      hand = { ...p };
      grip = { ...p };
      gvx = gvy = 0;
      roll = wrap(s.roll);
      spin = phase === "air" ? spin * 0.4 : 0;
      pose = s.pose;
      trail = [{ ...p, t: performance.now() }];
      kick = 1;
      goal = hop = null;
      steering = false;
      scrolled = 0;
      alone = 0;
      to("held");
    },
    move: (p: Point) => {
      hand = { ...p };
      trail.push({ ...p, t: performance.now() });
      if (trail.length > 24) trail.shift();
    },
    drop: () => {
      if (phase === "held") letGo();
    },
    /** Clicked, while he stands about. */
    poke: () => {
      if (phase !== "stand") return;
      vy = -5.5 * h;
      spin = 0;
      ledge = null;
      bounces = 0;
      to("air");
    },
    leave,
    /** He's on his feet, or will be, and nobody has hold of him. */
    get ready() {
      return phase === "stand" || phase === "down" || phase === "air";
    },
    get steering() {
      return steering;
    },
    /** Someone is at the keys. `s`: where he is, if he wasn't being played with. */
    steer: (s: Seen | null) => {
      if (s) {
        seen = s;
        h = s.height;
        ({ x, y, yaw, pose } = s);
        roll = wrap(s.roll);
        dizzy = flex = flexing = vx = 0;
        throws = 0;
      }
      clearTimeout(timer);
      if (steering || phase === "held" || phase === "gone") return;
      steering = true;
      goal = hop = null;
      superman = false;
      idle = since = 0;
      floated = LATE_S + 1;
      jumps = 1;
      asked = 9;
      flip = glide = moved = fuel = burn = 0;
      base = { left: -Infinity, right: Infinity, page: floor() + window.scrollY, top: floor() };
      if (phase === "stand") ledge ??= base;
      else {
        if (phase === "down") y -= h * 0.3;
        ledge = null;
        vy = Math.min(vy, -4 * h);
        to("air");
      }
    },
    /** What to tell the visitor about the keys now. */
    get hint(): "start" | "jump" | null {
      if (steering) return since < 6 ? "jump" : null;
      return phase === "stand" && goal === null && time > 0.7 ? "start" : null;
    },
    press: (next: Keys, jumped: boolean) => {
      keys = next;
      idle = 0;
      if (jumped) asked = 0;
    },
    stop: () => {
      clearTimeout(timer);
      phase = "off";
      ledge = base = hop = null;
      steering = false;
      dizzy = 0;
      level.clear();
    },
    /** The next frame, or null once he's away. `by`: how far the page scrolled. */
    update: (dt: number, by: number, now: Seen, pointer: Point | null): Drawn | null => {
      seen = now;
      time += dt;
      if (steering) {
        // The scroll steering made last time was already counted then.
        const was = moved;
        moved = phase === "stand" || phase === "air" ? follow(dt) : 0;
        by += moved - was;
        idle += dt;
        since += dt;
        if (idle > IDLE_S) leave();
        if (base) base.top = base.page - window.scrollY;
      } else {
        by -= moved;
        moved = 0;
        scrolled += by;
      }
      const ringing = level.ring(dt, h);
      // In the air he belongs to the page, on the window's edge to the window.
      if (phase === "air") y -= by;
      if (phase !== "held" && phase !== "gone" && Math.abs(scrolled) > innerHeight * AWAY) leave();
      spring(dt);

      let face: Face = "calm";
      let mark: Mark | null = null;
      let props: Prop[] | undefined;
      let want: Pose = M.STAND;
      let rate = 16;
      let facing = 0;
      let settled = false;
      let lookAt: Point | null = null;

      if (phase === "held") {
        const steps = Math.ceil(dt / 0.004);
        for (let i = 0; i < steps; i++) swing(dt / steps);
        const busy = clamp(Math.abs(spin) / 5 + Math.hypot(gvx, gvy) / (h * 9));
        // He struggles, tires of it, and starts again when he's swung.
        kick += (Math.max(busy * 0.9, time < 1.8 ? 1 : 0) - kick) * toward(3, dt);
        if (kick < 0.02 && !busy) kick = 0;
        want = M.held(hold, Math.sin(time * 13) * 0.75 * kick, Math.sin(time * 16) * 0.7 * kick, clamp(spin * 0.09, -1, 1));
        rate = 18;
        const k = Math.exp(-14 * time);
        const woozy = dizzy > 0.75;
        face = woozy ? "dizzy" : time < 0.7 || busy > 0.7 ? "shocked" : kick > 0.3 ? "effort" : throws > 3 ? "angry" : "blink";
        mark = time < 0.5 ? "!" : !woozy && kick < 0.05 && time > 2.5 ? "…" : null;
        if (woozy) props = stars(time);
        pose = mix(pose, want, toward(rate, dt));
        yaw += (0 - yaw) * toward(10, dt);
        settled = kick === 0 && Math.abs(spin) < 0.03 && Math.hypot(hand.x - grip.x, hand.y - grip.y) < 0.3 && time > 3 && !dizzy && !ringing && !flex;
        const { at, offset } = GRIPS[hold];
        return { x: grip.x + slip.x * k, y: grip.y + slip.y * k, anchor: "hips", pin: { at, offset }, limp: 1, height: h, yaw, roll, pose, face, mark, props, squash: 1 + flex, settled };
      }

      if (phase === "gone") {
        // The backpack has jets.
        const burn = clamp(time / 0.35);
        if (time > 0.35) {
          vy -= 34 * h * dt;
          y += vy * dt;
          x += Math.sin(time * 7) * h * 0.25 * dt;
        } else vy = 0;
        roll += wrap(-roll) * toward(12, dt);
        spin = 0;
        want = time < 0.35 ? M.landing(0.7) : M.RISE;
        pose = mix(pose, want, toward(14, dt));
        yaw += (0.35 - yaw) * toward(8, dt);
        if (y < -h) return null;
        return { x, y: y + (time < 0.35 ? h * 0.06 * burn : 0), anchor: "hips", height: h, yaw, roll, pose, face: "happy", props: [{ id: "jets", at: "chest", offset: [0, -0.01, -0.15], scale: 0.97, t: burn }], squash: 1 + flex, settled: false };
      }

      if (phase === "air" && steering) {
        const steps = Math.ceil(dt / 0.006);
        for (let i = 0; i < steps && (phase as Phase) === "air"; i++) pilot(dt / steps);
        roll += wrap(-roll) * toward(12, dt);
        if ((phase as Phase) === "air") {
          const go = Math.abs(vx) > h * 0.4 ? Math.sign(vx) : 0;
          want = flip ? M.TUCK : glide ? M.GLIDE : vy < 0 ? M.RISE : M.FALL;
          pose = mix(pose, want, toward(flip ? 26 : 15, dt));
          yaw += (go * (flip ? 1.35 : 0.95) - yaw) * toward(12, dt);
          const lean = roll + clamp(vx / (h * SPRINT), -1, 1) * 0.12;
          if (glide) {
            const { hand } = reach(pose, yaw, -lean, 0);
            props = [{ id: "umbrella", at: "world", offset: [hand.x, hand.y, 0.05], turn: [0, 0, -lean], scale: Math.min(1, glide * 1.6), t: glide }];
          }
          if (burn) props = [...(props ?? []), { id: "jets", at: "chest", offset: [0, -0.01, -0.15], scale: 0.97, t: burn }];
          return { x, y, anchor: "hips", height: h, yaw, roll: lean, pitch: flip ? TAU - flip : 0, pose, face: vy > 11 * h ? "shocked" : flip ? "effort" : "happy", props, squash: 1 + flex, room: glide ? 460 : undefined, settled: false };
        }
      }

      if (phase === "air") {
        const steps = Math.ceil(dt / 0.006);
        if (hop) over(dt);
        else for (let i = 0; i < steps && (phase as Phase) === "air" && !hop; i++) fly(dt / steps);
        if (superman) {
          want = M.SUPER;
          face = "cool";
        } else {
          const calm = Math.abs(spin) < 1.6 && Math.hypot(vx, vy) < 8 * h;
          want = calm ? (vy < 0 ? M.RISE : M.FALL) : M.flail(time);
          face = dizzy > 0.75 ? "dizzy" : calm ? "happy" : "shocked";
          // Upright again in time to land, if he's not going round fast.
          if (calm) roll += wrap(-roll) * toward(7, dt);
        }
        rate = 15;
        // Thrown out of the top: he'll be back.
        if (y < -h * 0.6) mark = null;
      }

      if (phase === "down") {
        const on = carried(dt);
        if (!on) pulled();
        const side = Math.sign(wrap(roll)) || 1;
        const up = clamp((time - DOWN_S) / UP_S);
        const k = up * up * (3 - 2 * up);
        roll += (side * (Math.PI / 2) * (1 - k) - roll) * toward(20, dt);
        want = up > 0 ? mix(M.SPLAT, M.landing(0.9), k) : M.SPLAT;
        if (on) y = (ledge?.top ?? floor()) - h * (FLAT + (0.34 - FLAT) * k) - Math.sin(Math.PI * k) * h * 0.05;
        face = up > 0.5 ? (throws > 3 ? "angry" : "effort") : "dizzy";
        if (time < DOWN_S + 0.3) props = stars(time);
        rate = 14;
        if (up >= 1) {
          roll = 0;
          to("stand");
          flexing += 1.4;
          vx = 0;
        }
      }

      if (phase === "stand") {
        if (!carried(dt)) pulled();
        roll += wrap(-roll) * toward(12, dt);
        spin = 0;
        const deep = clamp(1 - time / (steering ? 0.22 : 0.45));
        // Sliding to a stop he leans back; dizzy, he sways.
        if (steering) {
          floated = 0;
          asked += dt;
          jumps = 0;
          if (keys.down && ledge) {
            // Down through it, starting just past its top.
            if (ledge === base) base = null;
            vy = 1.5 * h;
            y = ledge.top + 6 - LEG * h;
            ledge = null;
            floated = LATE_S + 1;
            jumps = 1;
            to("air");
          } else if (asked < EARLY_S) {
            y = now.y;
            leap();
          }
        }
        let off = 0;
        const running = goal !== null || (steering && (keys.side !== 0 || Math.abs(vx) > h));
        const turning = steering && keys.side !== 0 && Math.sign(vx) === -keys.side;
        const slide = running && !turning ? -0.5 * clamp(vx / (h * RUN), -1, 1) : clamp(vx / (h * 3), -1, 1);
        const sway = dizzy > 0.05 ? Math.sin(time * 6) * dizzy * 0.16 : 0;
        dizzy = Math.max(0, dizzy - dt * 0.35);
        want = mix(throws > 0 && throws <= 3 ? M.PROUD : M.STAND, M.landing(1), Math.max(deep * deep, Math.abs(slide) * 0.8));
        rate = 20;
        facing = pointer ? clamp((pointer.x - x) / innerWidth, -0.45, 0.45) : 0;
        if (running) {
          const going = gait(vx / h);
          steps += going.rate * dt;
          want = stride(steps, going);
          rate = 60; // any slower and his feet slide
          off = lift(steps, going) * h;
          facing = Math.sign(turning ? keys.side : vx || keys.side) * 1.15;
          if (turning) want = M.landing(0.8);
        }
        face = dizzy > 0.25 ? "dizzy" : throws > 3 ? "angry" : throws ? "happy" : "calm";
        if (throws > 3 && time > 0.5 && time < 2) mark = "!?";
        if (dizzy > 0.25) props = stars(time);
        lookAt = running ? null : pointer;
        pose = mix(pose, want, toward(rate, dt));
        yaw += (facing - yaw) * toward(9, dt);
        const lean = roll - slide * 0.22 + sway;
        if ((phase as Phase) === "stand") y = now.y;
        if (goal !== null && Math.abs(goal - x) < h * 0.12) {
          goal = null;
          vx *= 0.4;
          alone = 0;
          time = 0.2;
        }
        if (alone === 0 && time > 0.2 && !steering) {
          alone = 1;
          rest();
        }
        settled = time > 1.4 && !running && !vx && !flex && !dizzy && !ringing && Math.abs(facing - yaw) < 0.01 && !(throws > 3 && time < 2.1);
        // Off it, or jumping, he goes on from where he is.
        const up = (phase as Phase) !== "stand";
        return { x, y: up ? y : (ledge?.top ?? floor()) - off, anchor: up ? "hips" : "feet", height: h, yaw, roll: lean, pose, face, mark, props, lookAt, squash: 1 + flex, settled };
      }
      alone = 0;
      pose = mix(pose, want, toward(rate, dt));
      yaw += (facing - yaw) * toward(8, dt);
      return { x, y, anchor: "hips", limp: superman ? undefined : 0.6, height: h, yaw, roll, pose, face, mark, props, lookAt, squash: 1 + flex, settled };
    },
  };
};
