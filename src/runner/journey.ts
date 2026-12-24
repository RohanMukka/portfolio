import { motionPaused } from "../lib/motion";
import { stageState } from "../stage/store";
import { clamp, smooth, STILL, type Bit } from "./bit";
import * as B from "./body";
import { runnerHeight, wakeRunner, type Drawn, type Point, type Scene } from "./director";
import { aboutBit, aboutExtra } from "./journeyAbout";
import { ledgeX, PERCH, skillsBit, skillsRest, skillsWay, type Place, type Way } from "./journeySkills";
import type { Pose, Vec3 } from "./poses";
import { followRings, releaseRings, restRings, ringPoint, RINGS, swayRings } from "./rings";
import { DIVE } from "./moves/skills";
import { world } from "./world";
import { fidget, lookingAt, poked, stopPun, watchWords } from "./skillPuns";

// Runner's way through About and Skills, as one journey the two scenes share,
// so going from one to the other is a single leap rather than an exit and an
// entrance. The scroll picks the stop Runner should be at; Runner gets there
// in his own time, does one small bit (journeyAbout.ts, journeySkills.ts) and
// holds still.
//
//   About   on top of the small world beside the steps (world.ts), with a
//           bit for each step, and running while it turns
//   leap    somersaults off it as it leaves, down onto Skills' own hairline
//   Skills  drops from ring to ring as the sentence builds them, then sits
//           on the last one

const BELOW = 0;
const STEP = 1; // … STEP + 4, About's steps
const LEDGE = 6;
const CLOUD = 7;
const RING = 8; // … RING + 3, the stack's layers
const ABOVE = 12;
const STEPS = 5;

const inAbout = (stop: number) => stop >= STEP && stop < LEDGE;
const inRings = (stop: number) => stop >= RING && stop < ABOVE;
const inSkills = (stop: number) => stop >= LEDGE && stop < ABOVE;
/** A stop in Skills as journeySkills.ts knows it. */
const place = (stop: number): Place => (stop === LEDGE ? "ledge" : stop === CLOUD ? "cloud" : stop - RING);

const TAU = Math.PI * 2;

// ---- the page ----

const NAV = 72;
const offsetTop = (el: HTMLElement) => {
  // Not getBoundingClientRect: the steps and titles slide in, and this is
  // where they come to rest.
  let y = 0;
  for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
  return y;
};

const measure = () => {
  const about = document.querySelector<HTMLElement>("#about");
  const skills = document.querySelector<HTMLElement>("#skills");
  const credentials = document.querySelector<HTMLElement>("#credentials");
  const aboutHeader = about?.querySelector<HTMLElement>("header");
  const skillsHeader = skills?.querySelector<HTMLElement>("header");
  const lists = about?.querySelectorAll<HTMLElement>("ol");
  const path = lists?.[lists.length - 1];
  const sentence = skills?.querySelector<HTMLElement>("[data-progress]");
  if (!path || !sentence || !aboutHeader || !skillsHeader || !credentials) return null;
  const bottom = (el: HTMLElement) => offsetTop(el) + el.offsetHeight;
  return {
    aboutRule: bottom(aboutHeader),
    skillsRule: bottom(skillsHeader),
    sentence: offsetTop(sentence),
    sentenceLength: sentence.offsetHeight,
    credentials: offsetTop(credentials),
    steps: [...path.children].map((li) => offsetTop(li as HTMLElement) + (li as HTMLElement).offsetHeight / 2),
  };
};
let page: ReturnType<typeof measure> = null;

// ---- where to be ----

const tall = () => runnerHeight("skills");

const wanted = (): number => {
  start();
  if (!page) return BELOW;
  const y = window.scrollY;
  const vh = innerHeight;
  // Until the top of the world is well in the window, however short that is.
  if (world.top ? world.top().y > vh * 0.96 : page.aboutRule - y > vh * 0.62) return BELOW;
  if (page.skillsRule - y > vh * 0.84) {
    // Not made yet, or not to be had.
    if (!world.top) return BELOW;
    const middle = y + vh / 2;
    let best = 0;
    page.steps.forEach((step, i) => {
      if (Math.abs(step - middle) < Math.abs(page!.steps[best] - middle)) best = i;
    });
    return STEP + Math.min(best, STEPS - 1);
  }
  if (page.credentials - y < vh * 0.9) return ABOVE;
  if (page.skillsRule - y > NAV + tall() * 1.3) return LEDGE;
  const read = (y - page.sentence) / Math.max(1, page.sentenceLength - vh);
  const built = stageState.layerAt.filter((at) => read > at).length;
  return built ? RING + built - 1 : CLOUD;
};

// ---- the bits ----

/** What Runner does at a stop, `t` seconds after getting there. */
const bit = (at: number, t: number, dt: number): Bit => {
  if (inAbout(at)) {
    const now = aboutBit(at - STEP, t, dt);
    since = now.t;
    return now.bit;
  }
  return skillsBit(place(at), t, dt);
};

// ---- getting there ----

const easeOut = (p: number) => (s: number) => 1 - (1 - s) ** p;
const easeIn = (p: number) => (s: number) => s ** p;
const both = (s: number) => smooth(0, 1, s);

const HOP = 0.7;
const way = (from: number, to: number): Way => {
  // Off the edge of the window: let go, or be hauled up.
  if (to === BELOW) return { seconds: 0.6, x: both, y: easeIn(2), pose: () => B.FALL, yaw: 0.2 };
  if (to === ABOVE) {
    const x = hips.x;
    return { seconds: 0.7, x: both, y: easeIn(1.8), pose: () => B.PULL, yaw: 0.3, line: () => ({ x, y: -40 }) };
  }
  if (from === ABOVE) {
    if (to === CLOUD) return { seconds: 0.8, x: both, y: easeIn(1.4), pose: () => DIVE, yaw: 1.45, pitch: 1.5 };
    if (inAbout(to)) return { seconds: 0.85, x: both, y: easeIn(1.5), pose: (s) => (s < 0.7 ? B.TUCK : B.FALL), yaw: 0.3, flips: 1 };
    return { seconds: 0.9, x: both, y: easeOut(2), bow: { x: -0.1, y: 0 }, pose: (s) => (s < 0.8 ? B.HANG : B.CROUCH), yaw: 0.3, line: () => ({ x: hips.x, y: -40 }) };
  }
  // The leap: off the world as it goes out of the top, clear of Skills' title,
  // then down onto its hairline, which gives like a trampoline and throws him up again.
  if (inAbout(from) && to === LEDGE) {
    const down = (s: number) => Math.min(1, s / HOP);
    return { seconds: 1.05 / HOP, x: (s) => easeOut(1.6)(down(s)), y: (s) => easeIn(2.1)(down(s)), pose: (s) => (s < 0.09 || (s > 0.62 && s < HOP) || s > 0.78 ? B.FALL : s > HOP ? B.CROUCH : B.TUCK), yaw: 1.2, flips: 1, hop: HOP };
  }
  // And back up on the world, before it's here.
  if (from === LEDGE && inAbout(to)) return { seconds: 0.75, x: both, y: easeOut(1.8), pose: (s) => (s < 0.12 ? B.CROUCH : s < 0.75 ? B.TUCK : B.FALL), yaw: 1.2, flips: -1 };
  return skillsWay(place(from), place(to));
};

// The next stop on the way to `goal`. When the page has jumped to the other
// section, he leaves by the edge of the window and comes back in where he's
// needed; only the leap crosses between them in the open.
const next = (from: number, goal: number) => {
  if (from === BELOW || from === ABOVE || goal === BELOW || goal === ABOVE) return goal;
  if (inAbout(from) && (inAbout(goal) || goal === LEDGE)) return goal;
  if (inRings(from) && inRings(goal)) return goal;
  if (from === LEDGE && (inAbout(goal) || goal === CLOUD || goal === RING)) return goal;
  if ((from === CLOUD && (goal === LEDGE || goal === RING)) || (from === RING && goal === CLOUD)) return goal;
  // By the nearer edge.
  return from >= RING + 2 ? BELOW : ABOVE;
};

// ---- Runner now ----

const hips: Point = { x: 0, y: 0 };
let pose: Pose = { ...B.HANG };
let yaw = 0.3;
let lean = 0;
let stop = BELOW;
let since = 0;
let move: { way: Way; to: number; s: number; from: Point; pitch: number; size: number } | null = null;
// Head over heels, and how far he has sat down (0 → 1).
let pitch = 0;
let seat = 0;
/** His size now, against Skills': smaller round the back of a ring, larger on
    the world. */
let size = 1;
let rope = 0;
/** What he does when clicked, or left alone for long. */
let extra: { what: "poke" | "bored"; t: number } | null = null;
/** Skills' hairline shaking where he hit it, `t` seconds ago. */
let twang: { x: number; t: number } | null = null;
const SAG = 0.2;
let ropeEnd: Point = { x: 0, y: 0 };
/** Whether he's in this part of the page, in either half. */
let here = false;

/** An angle as the shortest turn. */
const short = (a: number) => a - TAU * Math.round(a / TAU);

/** Eases the body toward a pose; returns how far is left. */
const follow = (to: Pose, k: number) => {
  let left = 0;
  for (const bone of B.BONES) {
    const a = pose[bone]!;
    const b = to[bone]!;
    pose[bone] = [0, 1, 2].map((i) => {
      const d = b[i] - a[i];
      left = Math.max(left, Math.abs(d));
      return a[i] + d * k;
    }) as Vec3;
  }
  return left;
};

/** Where the hips belong at a stop, for the body as it is now. */
const restAt = (at: number, b: Partial<Bit>, body: ReturnType<typeof B.reach>): Point => {
  const h = tall();
  if (at === BELOW) return { x: hips.x || innerWidth / 2, y: innerHeight + h };
  if (at === ABOVE) return { x: hips.x, y: -h * 1.4 };
  if (inAbout(at)) {
    // On his feet, or sat down on it.
    const top = onWorld();
    size = top.tall / h;
    return { x: top.x, y: top.y + (body.sole + (-B.SEAT - body.sole) * seat + (b.drop ?? 0)) * top.tall };
  }
  const rest = skillsRest(place(at), b, body, h, seat, page!.skillsRule - window.scrollY);
  size = rest.size;
  return rest;
};

/** The top of the world, or where it would be out of the window. */
const onWorld = () => world.top?.() ?? { x: hips.x, y: -tall(), tall: tall() };

const begin = (to: number) => {
  // Coming in, start just over the window at the right place.
  if (stop === BELOW || stop === ABOVE) {
    const h = tall();
    stop = ABOVE;
    hips.x = to === BELOW || to === ABOVE ? hips.x : inAbout(to) ? onWorld().x : to < RING ? ledgeX() : ringPoint({ layer: to - RING, deg: PERCH[to - RING] }).x;
    hips.y = -h * 1.4;
  }
  extra = null;
  stopPun();
  // The same way up, within a turn: he unwinds the short way.
  pitch = short(pitch);
  move = { way: way(stop, to), to, s: 0, from: { ...hips }, pitch, size };
};

/** The hairline as two lines that meet where it's pulled to. */
const twanged = (h: number) => {
  const { x, t } = twang!;
  const y = page!.skillsRule - window.scrollY;
  // Down with him at first, then shaking.
  const sag = t < 0.09 ? SAG * Math.sin((Math.PI * t) / 0.18) : SAG * Math.exp(-(t - 0.09) * 5) * Math.cos((t - 0.09) * 34);
  const mid = { x, y: y + sag * h };
  return [
    { from: { x: x - h * 1.5, y }, to: mid },
    { from: mid, to: { x: x + h * 1.5, y } },
  ];
};

const draw = (settled: boolean, b?: Bit): Drawn => {
  const h = tall() * size;
  const { hand } = B.reach(pose, yaw, lean, pitch);
  const grip = { x: hips.x + hand.x * h, y: hips.y - hand.y * h };
  return {
    ...grip,
    anchor: "grip",
    height: h,
    yaw,
    roll: -lean, // the director's runs clockwise
    pitch,
    pose,
    line: rope > 0.02 ? { x: grip.x + (ropeEnd.x - grip.x) * rope, y: grip.y + (ropeEnd.y - grip.y) * rope } : null,
    lookAt: inSkills(stop) && !motionPaused() ? lookingAt() : null,
    face: b?.face,
    props: b?.props,
    mark: b?.mark,
    squash: b?.squash,
    lines: twang ? twanged(h) : b?.lines,
    behind: b?.behind,
    settled,
  };
};

const update = (dt: number): Drawn => {
  if (!page) page = measure();
  const goal = page ? wanted() : BELOW;
  if (!page) return draw(true);

  // Paused: no motion of his own, only the right place to be, held still.
  if (motionPaused()) {
    stop = goal;
    move = null;
    since = 99;
    stopPun();
    const b = bit(stop, since, 0);
    pose = { ...b.pose };
    yaw = b.yaw;
    lean = b.roll ?? 0;
    pitch = b.pitch ?? 0;
    seat = b.seat ? 1 : 0;
    restRings();
    size = 1;
    rope = 0;
    Object.assign(hips, restAt(stop, b, B.reach(pose, yaw, lean, 0)));
    return draw(true, b);
  }

  const k = (rate: number) => 1 - Math.exp(-rate * dt);
  if (twang && ((twang.t += dt) > 0.8 || goal === BELOW)) twang = null;
  if (!move && inAbout(stop) && inAbout(goal)) {
    // The world brings the next place to him.
    if (goal !== stop) since = 0;
    stop = goal;
  }
  if (!move && goal !== stop) begin(next(stop, goal));

  let left = 0;
  let doing: Bit | undefined;
  let line: Point | null = null;
  if (move) {
    // Behind the page: quicker.
    const hurry = next(move.to, goal) === move.to || goal === move.to ? 1 : 1.8;
    move.s = Math.min(1, move.s + (dt / move.way.seconds) * hurry);
    const { way: w, s, to, from } = move;
    line = w.line?.() ?? null;
    follow(w.pose(s), k(16));
    yaw += short(w.yaw - yaw) * k(12);
    // On a line, the body trails out along it.
    const pulled = line ? 0.5 * Math.atan2(hips.x - line.x, Math.max(1, hips.y - line.y)) : 0;
    lean += (pulled - lean) * k(10);
    pitch = move.pitch + ((w.pitch ?? 0) + (w.flips ?? 0) * TAU - move.pitch) * smooth(0.08, 0.92, w.hop ? Math.min(1, s / w.hop) : s);
    seat += (0 - seat) * k(12);
    const target = restAt(to, {}, B.reach(pose, yaw, lean, to === LEDGE ? pitch : 0));
    // Larger or smaller on the way.
    size = move.size + (size - move.size) * both(s);
    const h = tall();
    const bow = Math.sin(Math.PI * s);
    hips.x = from.x + (target.x - from.x) * w.x(s) + (w.bow?.x ?? 0) * h * bow;
    hips.y = from.y + (target.y - from.y) * w.y(s) + (w.bow?.y ?? 0) * h * bow;
    if (w.hop && s > w.hop) {
      const u = (s - w.hop) / (1 - w.hop);
      if (!twang) twang = { x: hips.x, t: 0 };
      // Down into it, then up off it.
      hips.y += u < 0.2 ? h * SAG * Math.sin((Math.PI * u) / 0.2) : -h * 0.75 * Math.sin((Math.PI * (u - 0.2)) / 0.8);
    }
    if (s >= 1) {
      pitch = w.pitch ?? 0;
      stop = to;
      since = 0;
      move = null;
    }
    left = 1;
  } else if (stop !== BELOW && stop !== ABOVE) {
    since += dt;
    const more = extra && inAbout(stop) ? aboutExtra(extra.what, stop - STEP, (extra.t += dt)) : null;
    if (!more) extra = null;
    const b = (doing = more ?? bit(stop, since, dt));
    const roll = b.roll ?? 0;
    left = Math.max(follow(b.pose, k(14)), Math.abs(short(b.yaw - yaw)), Math.abs(roll - lean));
    yaw += short(b.yaw - yaw) * k(inSkills(stop) ? 16 : 9);
    const turned = b.pitch ?? 0;
    pitch += short(turned - pitch) * k(26);
    seat += ((b.seat ? 1 : 0) - seat) * k(14);
    lean += (roll - lean) * k(12);
    Object.assign(hips, restAt(stop, b, B.reach(pose, yaw, lean, 0)));
    line = b.hoist ? { x: hips.x, y: -40 } : null;
    if (since < STILL || b.busy) left = 1;
    if (inAbout(stop) && world.speed) left = 1;
  }

  // The line shoots out to where it's tied, and back into the hand.
  if (line) ropeEnd = line;
  rope += ((line ? 1 : 0) - rope) * k(line ? 14 : 38);
  if (rope > 0.02 && Math.abs((line ? 1 : 0) - rope) > 0.01) left = 1;

  if (swayRings(dt)) left = 1;

  return draw(left < 0.01 && !move && !twang, doing);
};

// ---- the two scenes ----

let started = false;
const start = () => {
  if (started) return;
  started = true;
  page = measure();
  new ResizeObserver(() => {
    page = measure();
    wakeRunner();
  }).observe(document.body);
  followRings();
  watchWords();
};

const LAST = RING + RINGS - 1;
/** On the last ring, as he ends there. */
const sitting = (): Drawn => {
  start();
  const b = bit(LAST, 99, 0);
  seat = 1;
  const at = page ? restAt(LAST, b, B.reach(b.pose, b.yaw, 0, 0)) : { x: 0, y: -innerHeight };
  return { ...at, anchor: "hips", height: tall(), yaw: b.yaw, pose: b.pose, settled: true };
};

/** On the world, as he comes to stand on it. */
const standing = (): Drawn => {
  start();
  const top = onWorld();
  return { x: top.x, y: top.y, anchor: "feet", height: top.tall, yaw: 0.3, pose: B.STAND, settled: true };
};

const other = { about: "skills", skills: "about" } as const;

/** One half of the journey as a scene for the director. */
export const half = (id: "about" | "skills"): Scene => {
  return {
    id,
    wants: () => {
      const at = wanted();
      return (id === "about" ? inAbout(at) : at >= LEDGE && at < ABOVE) ? 1 : 0;
    },
    // Not before there's a world to stand on.
    get start() {
      return id === "about" && world.top ? standing : undefined;
    },
    // From below, he comes back to the ring he sat on.
    get end() {
      return id === "skills" ? sitting : world.top ? standing : undefined;
    },
    // About lets him fall; out of Skills the last ring throws him.
    leaves: () => id === "about",
    enter: (_, placed) => {
      if (placed) {
        here = true;
        if (id === "about") {
          const goal = wanted();
          const d = standing();
          stop = inAbout(goal) ? goal : STEP;
          since = pitch = seat = rope = lean = 0;
          size = d.height / tall();
          extra = null;
          move = null;
          pose = { ...d.pose };
          yaw = d.yaw;
          return;
        }
        stop = LAST;
        since = 99;
        pitch = 0;
        seat = 1;
        size = 1;
        extra = null;
        move = null;
        rope = 0;
        const d = sitting();
        pose = { ...d.pose };
        yaw = d.yaw;
        lean = 0;
        return;
      }
      // Handed over by the other half: he's already here.
      if (here) return;
      here = true;
      stop = BELOW;
      move = null;
      rope = 0;
    },
    update,
    ...(id === "about" && { poke: () => void (extra = { what: "poke", t: 0 }), bored: () => void (extra = { what: "bored", t: 0 }) }),
    ...(id === "skills" && { poke: () => inRings(stop) && poked(), bored: () => inRings(stop) && fidget() }),
    exit: (next) => {
      here = next === other[id];
      if (id === "skills") releaseRings();
    },
    gone: () => here || (!move && (stop === BELOW || stop === ABOVE)),
  };
};
