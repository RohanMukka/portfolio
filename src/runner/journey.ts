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
import { fidget, lookingAt, poked, stopPun, watchWords } from "./skillPuns";

// Runner's way through About and Skills, as one journey the two scenes share,
// so going from one to the other is a single leap rather than an exit and an
// entrance. The scroll picks the stop Runner should be at; Runner gets there
// in his own time, does one small bit (journeyAbout.ts, journeySkills.ts) and
// holds still.
//
//   About   hangs from the header's hairline, down the empty strip between
//           the dates and the steps, with a bit for each step
//   leap    somersaults through the gap under the last step onto Skills'
//           own hairline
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
  const intro = about?.querySelector<HTMLElement>("p[data-stage-safe]");
  const sentence = skills?.querySelector<HTMLElement>("[data-progress]");
  if (!path || !intro || !sentence || !aboutHeader || !skillsHeader || !credentials) return null;
  const bottom = (el: HTMLElement) => offsetTop(el) + el.offsetHeight;
  return {
    aboutRule: bottom(aboutHeader),
    skillsTop: offsetTop(skillsHeader),
    skillsRule: bottom(skillsHeader),
    sentence: offsetTop(sentence),
    sentenceLength: sentence.offsetHeight,
    credentials: offsetTop(credentials),
    steps: [...path.children].map((li) => offsetTop(li as HTMLElement) + (li as HTMLElement).offsetHeight / 2),
    strip: (intro.getBoundingClientRect().right + path.getBoundingClientRect().left) / 2,
  };
};
let page: ReturnType<typeof measure> = null;

// ---- where to be ----

const tall = () => runnerHeight("about");

const wanted = (): number => {
  start();
  if (!page) return BELOW;
  const y = window.scrollY;
  const vh = innerHeight;
  if (page.aboutRule - y > vh * 0.62) return BELOW;
  if (page.skillsRule - y > vh * 0.84) {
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

/** Where the line is tied, for the stops that hang. */
const tie = (): Point =>
  // The body hangs to one side of the hand: this puts the body mid-strip.
  ({ x: page!.strip - tall() * 0.13, y: Math.max(-40, page!.aboutRule - window.scrollY) });

/** Where the hand holds the line at rest, straight below the tie. */
const holdY = (stop: number) => {
  const h = tall();
  const low = innerHeight * (0.35 + 0.035 * (stop - STEP));
  // Below the header's hairline as it goes by, and above Skills' title as it
  // comes up.
  const floor = page!.skillsTop - window.scrollY - h * 1.2;
  return Math.min(Math.max(low, page!.aboutRule - window.scrollY + h * 0.5), floor);
};

// ---- the bits ----

/** What Runner does at a stop, `t` seconds after getting there. */
const bit = (at: number, t: number, dt: number): Bit => {
  if (inAbout(at)) {
    const { y } = tie();
    return aboutBit(at - STEP, t, page!.skillsTop - window.scrollY < innerHeight * 0.66, y > NAV ? (holdY(at) - y) / tall() : null);
  }
  return skillsBit(place(at), t, dt);
};

// ---- getting there ----

const easeOut = (p: number) => (s: number) => 1 - (1 - s) ** p;
const easeIn = (p: number) => (s: number) => s ** p;
const both = (s: number) => smooth(0, 1, s);
const sprung = (s: number) => 1 - Math.exp(-6.5 * s) * Math.cos(7 * s) * (1 - s);

const HOP = 0.7;
const way = (from: number, to: number): Way => {
  const toTie = () => tie();
  // Off the edge of the window: let go, or be hauled up.
  if (to === BELOW) return { seconds: 0.6, x: both, y: easeIn(2), pose: () => B.FALL, yaw: 0.2 };
  if (to === ABOVE) {
    const x = hips.x;
    return { seconds: 0.7, x: both, y: easeIn(1.8), pose: () => B.PULL, yaw: 0.3, line: () => ({ x, y: -40 }) };
  }
  // Up from below on the line like a bungee, or down it from above.
  if (from === BELOW && inAbout(to)) return { seconds: 1.15, x: both, y: sprung, pose: (s) => (s < 0.45 ? B.PULL : B.HANG), yaw: 0.3, line: toTie };
  if (from === ABOVE) {
    if (to === CLOUD) return { seconds: 0.8, x: both, y: easeIn(1.4), pose: () => DIVE, yaw: 1.45, pitch: 1.5 };
    if (inAbout(to)) return { seconds: 0.9, x: both, y: sprung, pose: () => B.HANG, yaw: 0.3, line: toTie };
    return { seconds: 0.9, x: both, y: easeOut(2), bow: { x: -0.1, y: 0 }, pose: (s) => (s < 0.8 ? B.HANG : B.CROUCH), yaw: 0.3, line: () => ({ x: hips.x, y: -40 }) };
  }
  // The leap: out flat under the last step, clear of Skills' title, then down
  // onto its hairline, which gives like a trampoline and throws him up again.
  if (inAbout(from) && to === LEDGE) {
    const down = (s: number) => Math.min(1, s / HOP);
    return { seconds: 1.05 / HOP, x: (s) => easeOut(1.6)(down(s)), y: (s) => easeIn(2.1)(down(s)), pose: (s) => (s < 0.09 || (s > 0.62 && s < HOP) || s > 0.78 ? B.FALL : s > HOP ? B.CROUCH : B.TUCK), yaw: 1.2, flips: 1, hop: HOP };
  }
  if (inAbout(from) && inAbout(to)) return { seconds: 0.45, x: both, y: both, pose: () => B.HANG, yaw: 0.3, line: toTie };
  return skillsWay(place(from), place(to));
};

// The next stop on the way to `goal`. When the page has jumped to the other
// section, he leaves by the edge of the window and comes back in where he's
// needed; only the leap crosses between them in the open.
const next = (from: number, goal: number) => {
  if (from === BELOW || from === ABOVE || goal === BELOW || goal === ABOVE) return goal;
  if (inAbout(from) && (inAbout(goal) || goal === LEDGE)) return goal;
  if (inRings(from) && inRings(goal)) return goal;
  // Back up the page the last step is in the way: off the bottom, and down the
  // strip again from the top.
  if (from === LEDGE && inAbout(goal)) return BELOW;
  if (from === LEDGE && (goal === CLOUD || goal === RING)) return goal;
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
let move: { way: Way; to: number; s: number; from: Point; pitch: number } | null = null;
// The sway on the line: angle and speed.
let sway = 0;
let swaySpeed = 0;
// Head over heels, and how far he has sat down (0 → 1).
let pitch = 0;
let seat = 0;
/** His size now: smaller round the back of a ring. */
let size = 1;
let rope = 0;
/** What he does when clicked, or left alone for long. */
let extra: { what: "poke" | "bored"; t: number } | null = null;
/** Skills' hairline shaking where he hit it, `t` seconds ago. */
let twang: { x: number; t: number } | null = null;
const SAG = 0.2;
let ropeEnd: Point = { x: 0, y: 0 };
let lastScroll = 0;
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
  if (at === BELOW) return { x: hips.x || page!.strip, y: innerHeight + h };
  if (at === ABOVE) return { x: hips.x, y: -h * 1.4 };
  if (inAbout(at)) {
    const top = tie();
    const length = holdY(at) + (b.drop ?? 0) * h - top.y;
    return { x: top.x + Math.sin(sway) * length - body.hand.x * h, y: top.y + Math.cos(sway) * length + body.hand.y * h };
  }
  const rest = skillsRest(place(at), b, body, h, seat, page!.skillsRule - window.scrollY);
  size = rest.size;
  return rest;
};

const begin = (to: number) => {
  // Coming in, start just past the edge of the window at the right place.
  if (stop === BELOW || stop === ABOVE) {
    const h = tall();
    const fromTop = stop === ABOVE || !inAbout(to) || page!.aboutRule - window.scrollY < 0;
    if (fromTop) stop = ABOVE;
    hips.x = to === BELOW || to === ABOVE ? hips.x : inAbout(to) ? tie().x : to < RING ? ledgeX() : ringPoint({ layer: to - RING, deg: PERCH[to - RING] }).x;
    hips.y = fromTop ? -h * 1.4 : innerHeight + h;
    sway = swaySpeed = 0;
  }
  extra = null;
  stopPun();
  // The same way up, within a turn: he unwinds the short way.
  pitch = short(pitch);
  move = { way: way(stop, to), to, s: 0, from: { ...hips }, pitch };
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
    sway = swaySpeed = 0;
    stopPun();
    const b = bit(stop, since, 0);
    pose = { ...b.pose };
    yaw = b.yaw;
    lean = b.roll ?? 0;
    pitch = b.pitch ?? 0;
    seat = b.seat ? 1 : 0;
    restRings();
    size = 1;
    rope = inAbout(stop) ? 1 : 0;
    if (rope) ropeEnd = tie();
    Object.assign(hips, restAt(stop, b, B.reach(pose, yaw, lean, 0)));
    return draw(true, b);
  }

  const k = (rate: number) => 1 - Math.exp(-rate * dt);
  if (twang && ((twang.t += dt) > 0.8 || goal === BELOW)) twang = null;
  if (!move && goal !== stop) begin(next(stop, goal));

  // Scrolling past sets him swaying on the line.
  const scrolled = window.scrollY - lastScroll;
  lastScroll = window.scrollY;
  // Letting go of About's line, he falls with the page and more: its heading
  // comes down right behind him.
  if (move?.to === BELOW && inAbout(stop) && scrolled < 0) move.from.y -= scrolled;
  swaySpeed += clamp(scrolled, -60, 60) * 0.0025 * (dt > 0 ? 1 : 0);
  const at = move ? move.to : stop;
  const most = inAbout(at) ? clamp((tall() * 0.11) / Math.max(1, holdY(at) - tie().y), 0, 0.16) : 0.16;
  for (let left = dt; left > 0; left -= 1 / 120) {
    const step = Math.min(left, 1 / 120);
    swaySpeed += (-22 * sway - 3.4 * swaySpeed) * step;
    sway += swaySpeed * step;
    // In About's strip, only as wide as the strip allows.
    if (Math.abs(sway) > most) {
      sway = Math.sign(sway) * most;
      swaySpeed *= -0.3;
    }
  }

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
    const pulled = line && !inAbout(to) ? 0.5 * Math.atan2(hips.x - line.x, Math.max(1, hips.y - line.y)) : 0;
    lean += ((inAbout(to) ? sway : pulled) - lean) * k(10);
    pitch = move.pitch + ((w.pitch ?? 0) + (w.flips ?? 0) * TAU - move.pitch) * smooth(0.08, 0.92, w.hop ? Math.min(1, s / w.hop) : s);
    seat += (0 - seat) * k(12);
    const target = restAt(to, {}, B.reach(pose, yaw, lean, inAbout(to) || to === LEDGE ? pitch : 0));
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
      if (inAbout(to) && !inAbout(stop)) swaySpeed += 0.5;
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
    const roll = (b.roll ?? 0) + (inAbout(stop) ? sway : 0);
    left = Math.max(follow(b.pose, k(14)), Math.abs(short(b.yaw - yaw)), Math.abs(roll - lean));
    yaw += short(b.yaw - yaw) * k(inSkills(stop) ? 16 : 9);
    const turned = b.pitch ?? 0;
    pitch += short(turned - pitch) * k(26);
    seat += ((b.seat ? 1 : 0) - seat) * k(14);
    lean += (roll - lean) * k(12);
    Object.assign(hips, restAt(stop, b, B.reach(pose, yaw, lean, 0)));
    line = inAbout(stop) ? tie() : b.hoist ? { x: hips.x, y: -40 } : null;
    if (since < STILL || b.busy) left = 1;
    if (inAbout(stop)) left = Math.max(left, Math.abs(sway) * 2, Math.abs(swaySpeed));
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

const other = { about: "skills", skills: "about" } as const;

/** One half of the journey as a scene for the director. */
export const half = (id: "about" | "skills"): Scene => {
  return {
    id,
    wants: () => {
      const at = wanted();
      return (id === "about" ? inAbout(at) : at >= LEDGE && at < ABOVE) ? 1 : 0;
    },
    // From below, he comes back to the ring he sat on.
    end: id === "skills" ? sitting : undefined,
    // About lets go of the line; out of Skills the last ring throws him.
    leaves: () => id === "about",
    enter: (_, placed) => {
      lastScroll = window.scrollY;
      if (placed) {
        here = true;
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
