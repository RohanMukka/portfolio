import { motionPaused } from "../lib/motion";
import { onStageLabels, stageState } from "../stage/store";
import * as B from "./body";
import { runnerHeight, wakeRunner, type Drawn, type Scene } from "./director";
import type { Pose, Vec3 } from "./poses";

// Runner's way through About and Skills, as one journey the two scenes share,
// so going from one to the other is a single leap rather than an exit and an
// entrance. The scroll picks the stop Runner should be at; Runner gets there
// in his own time, does one small bit and holds still.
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
const RINGS = 4;

const inAbout = (stop: number) => stop >= STEP && stop < LEDGE;
const inRings = (stop: number) => stop >= RING && stop < ABOVE;
const hangs = (stop: number) => inAbout(stop) || stop === CLOUD;

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const TAU = Math.PI * 2;
type Point = { x: number; y: number };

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

// ---- the rings ----

// The Skills stack as the stage draws it (stack() in stage/particles.ts, seen
// from its rest view in stage/world.ts).
const RADIUS = 1.9;
const SPACING = 0.95;
const TILT = 0.42;
const TAN_HALF = Math.tan((20 * Math.PI) / 180);
const VIEW = 10;
/** The furthest a layer moves on screen as the camera leans, in pixels. */
const LEAN = 70;

const front: Point[] = [];
/** A point on a layer, in window pixels. 90° is the front, 180° the left. */
const ringPoint = (layer: number, degrees: number): Point => {
  const place = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    const y = (1.5 - layer) * SPACING;
    const z = Math.sin(a) * RADIUS;
    const px = innerHeight / 2 / (TAN_HALF * (VIEW - (y * Math.sin(TILT) + z * Math.cos(TILT) - 1)));
    return {
      x: innerWidth / 2 + (Math.cos(a) * RADIUS + 0.55 * VIEW * TAN_HALF * (innerWidth / innerHeight)) * px,
      y: innerHeight / 2 - (y * Math.cos(TILT) - z * Math.sin(TILT)) * px,
    };
  };
  const p = place(degrees);
  // The camera leans with the pointer: follow the front points it reports, but
  // not off after them as it flies to the next section.
  const seen = front[layer];
  if (!seen) return p;
  const f = place(90);
  return { x: p.x + clamp(seen.x - f.x, -LEAN, LEAN), y: p.y + clamp(seen.y - f.y, -LEAN, LEAN) };
};
// Left of the front, where the layers' tags aren't.
const PERCH = [128, 112, 126, 114];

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

const ledgeX = () => ringPoint(0, 118).x;

/** Where the line is tied, for the stops that hang. */
const tie = (stop: number): Point =>
  // The body hangs to one side of the hand: this puts the body mid-strip.
  stop === CLOUD ? { x: ledgeX(), y: -40 } : { x: page!.strip - tall() * 0.13, y: Math.max(-40, page!.aboutRule - window.scrollY) };

/** Where the hand holds the line at rest, straight below the tie. */
const holdY = (stop: number) => {
  const h = tall();
  if (stop === CLOUD) return innerHeight * 0.26;
  const low = innerHeight * (0.35 + 0.035 * (stop - STEP));
  // Below the header's hairline as it goes by, and above Skills' title as it
  // comes up.
  const floor = page!.skillsTop - window.scrollY - h * 1.2;
  return Math.min(Math.max(low, page!.aboutRule - window.scrollY + h * 0.5), floor);
};

// ---- the bits ----

type Bit = {
  pose: Pose;
  yaw: number;
  /** Down from the resting place, in heights. */
  drop?: number;
  /** Turns the whole body (radians). */
  roll?: number;
};
const add = (pose: Pose, more: Pose): Pose => ({ ...pose, ...more });
const wag = (v: Vec3, x: number, y: number, z: number): Vec3 => [v[0] + x, v[1] + y, v[2] + z];

/** What Runner does at a stop, `t` seconds after getting there. Every bit is
    still by STILL. */
const STILL = 2.7;
const bit = (stop: number, t: number): Bit => {
  const end = 1 - smooth(STILL - 0.7, STILL, t);
  switch (stop) {
    // Hyderabad: hello.
    case STEP: {
      const up = smooth(0.1, 0.4, t) * end;
      const s = Math.sin(t * 9) * up;
      return {
        pose: up > 0.02 ? add(B.HANG, { uarmL: [0.85, 0.35, 0.2], farmL: [0.25 + 0.55 * s, 0.95, 0.15], handL: [0.1 + 0.6 * s, 0.95, 0.1] }) : B.HANG,
        yaw: 0.25,
      };
    }
    // The internship, "15% faster": so is the line. It slips, he scrabbles,
    // then holds on with both hands.
    case STEP + 1: {
      const slip = t < 0.35 ? 0 : 0.95 * (1 - Math.exp(-(t - 0.35) * 9) * Math.cos((t - 0.35) * 11));
      const back = smooth(1.5, 2.5, t);
      const k = smooth(0.3, 0.4, t) * (1 - smooth(1, 1.25, t));
      const w = Math.sin(t * 26) * k;
      return {
        pose:
          k > 0.02
            ? add(B.FALL, { uarmR: B.HANG.uarmR, farmR: B.HANG.farmR, handR: B.HANG.handR, uarmL: wag([0.8, 0.4, 0.2], 0, 0.6 * w, 0), thighL: [0.3, -0.6, 0.7 * w], thighR: [-0.3, -0.6, -0.7 * w] })
            : t > 0.4
              ? add(B.CLING, back > 0 && back < 1 ? { farmL: wag(B.CLING.farmL!, 0, 0, 0.5 * Math.sin(t * 14)) } : {})
              : B.HANG,
        yaw: 0.35,
        drop: slip * (1 - back * 0.75),
      };
    }
    // "Across the world": sprints there, on air, then sleeps off the jet lag.
    case STEP + 2: {
      const run = smooth(0, 0.2, t) * (1 - smooth(1.3, 1.75, t));
      const a = t * 17;
      const leg = (o: number): Pose[keyof Pose] => [0, -0.75, Math.sin(a + o) * 1.1];
      const shin = (o: number): Pose[keyof Pose] => [0, -0.8, -0.55 + 0.6 * Math.sin(a + o - 0.9)];
      return run > 0.05
        ? {
            pose: add(B.HANG, {
              chest: [0, 0.96, 0.25],
              uarmL: [0.25, -0.75, -0.8 * Math.sin(a)],
              farmL: [0.05, 0.1, 0.95],
              thighL: leg(0),
              shinL: shin(0),
              thighR: leg(Math.PI),
              shinR: shin(Math.PI),
            }),
            yaw: 1.25,
            roll: -0.18,
          }
        : { pose: B.ASLEEP, yaw: 0.3, drop: 0.05 * Math.sin(t * 3) * end };
    }
    // The job: typing from a chair that isn't there.
    case STEP + 3: {
      const tap = Math.sin(t * 24) * (Math.sin(t * 3.1) > -0.3 ? 1 : 0) * end * smooth(0.3, 0.5, t);
      return { pose: add(B.LOUNGE, { farmL: wag(B.LOUNGE.farmL!, 0, 0.16 * tap, 0), handL: wag(B.LOUNGE.handL!, 0.1 * tap, 0.35 * tap, 0) }), yaw: 0.75 };
    }
    // Research, EEG: hand to the headphones, nodding along. Once Skills'
    // title comes up underneath, he keeps his feet clear of it.
    case STEP + 4: {
      if (page && page.skillsTop - window.scrollY < innerHeight * 0.66) return { pose: B.TOES_UP, yaw: 0.45 };
      const beat = Math.max(0, Math.sin(t * 7.2)) * end;
      return {
        pose: add(B.HEADPHONE, { neck: [0.06, 0.98, 0.14 + 0.45 * beat], head: [0.16, 0.98, 0.1 + 0.5 * beat], shinL: [0.05, -0.94, -0.34 + 0.5 * beat] }),
        yaw: 0.3,
      };
    }
    // Lands, all under control, then looks where to go next.
    case LEDGE:
      return t < 0.3 ? { pose: B.CROUCH, yaw: 0.9 } : t < 1.5 ? { pose: B.PROUD, yaw: 0.2 } : { pose: B.STAND, yaw: -0.35 };
    case CLOUD:
      return { pose: t < 1.2 ? B.SWING : B.HANG, yaw: 0.5 };
    // A ring is narrow: arms going round until he has it.
    case RING: {
      const w = (1 - smooth(1.1, 1.9, t)) * smooth(0.12, 0.3, t);
      const a = t * 15;
      if (t < 0.12) return { pose: B.CROUCH, yaw: 0.5 };
      return {
        pose:
          w > 0.02
            ? add(B.STAND, {
                chest: [0.22 * Math.sin(t * 8) * w, 0.97, 0.1],
                uarmL: [0.9, 0.75 * Math.sin(a), 0.5 * Math.cos(a)],
                farmL: [0.9, 0.75 * Math.sin(a), 0.5 * Math.cos(a)],
                uarmR: [-0.9, -0.75 * Math.sin(a), 0.5 * Math.cos(a)],
                farmR: [-0.9, -0.75 * Math.sin(a), 0.5 * Math.cos(a)],
                thighR: [-0.45 * w - 0.2, -0.95, 0.25 * w],
              })
            : B.PEER,
        yaw: 0.35,
        roll: 0.13 * Math.sin(t * 8) * w,
      };
    }
    case RING + 1:
      return { pose: t < 0.35 ? B.CROUCH : B.PROUD, yaw: t < 0.35 ? -0.4 : 0.2 };
    case RING + 2:
      return { pose: t < 0.35 ? B.CROUCH : B.PEER, yaw: 0.45 };
    // The stack stands: sits down on it, swinging his feet.
    default: {
      const s = Math.sin(t * 5) * end;
      return { pose: add(B.SIT, { shinL: [0.04, -0.98, 0.18 + 0.4 * s], shinR: [-0.04, -0.99, 0.02 - 0.4 * s] }), yaw: 0.3 };
    }
  }
};

// ---- getting there ----

type Way = {
  seconds: number;
  /** How far along across and down, for `s` 0 → 1. */
  x: (s: number) => number;
  y: (s: number) => number;
  /** Bows the path, in heights. */
  bow?: Point;
  pose: (s: number) => Pose;
  yaw: number;
  /** Turns of somersault. */
  flips?: number;
  line?: () => Point;
};
const easeOut = (p: number) => (s: number) => 1 - (1 - s) ** p;
const easeIn = (p: number) => (s: number) => s ** p;
const both = (s: number) => smooth(0, 1, s);
const sprung = (s: number) => 1 - Math.exp(-6.5 * s) * Math.cos(7 * s) * (1 - s);

const way = (from: number, to: number): Way => {
  const toTie = () => tie(to);
  // Off the edge of the window: let go, or be hauled up.
  if (to === BELOW) return { seconds: 0.6, x: both, y: easeIn(2), pose: () => B.FALL, yaw: 0.2 };
  if (to === ABOVE) {
    const x = hips.x;
    return { seconds: 0.7, x: both, y: easeIn(1.8), pose: () => B.PULL, yaw: 0.3, line: () => ({ x, y: -40 }) };
  }
  // Up from below on the line like a bungee, or down it from above.
  if (from === BELOW && hangs(to)) return { seconds: 1.15, x: both, y: sprung, pose: (s) => (s < 0.45 ? B.PULL : B.HANG), yaw: 0.3, line: toTie };
  if (from === ABOVE) {
    if (hangs(to)) return { seconds: 0.9, x: both, y: sprung, pose: () => B.HANG, yaw: 0.3, line: toTie };
    return { seconds: 0.9, x: both, y: easeOut(2), bow: { x: -0.4, y: 0 }, pose: (s) => (s < 0.8 ? B.HANG : B.CROUCH), yaw: 0.3, line: () => ({ x: hips.x, y: -40 }) };
  }
  // The leap: out flat under the last step, clear of Skills' title, then down
  // onto its hairline.
  if (inAbout(from) && to === LEDGE) return { seconds: 1.05, x: easeOut(1.6), y: easeIn(2.1), pose: (s) => (s < 0.12 || s > 0.88 ? B.FALL : B.TUCK), yaw: 1.2, flips: 1 };
  if (inAbout(from) && inAbout(to)) return { seconds: 0.45, x: both, y: both, pose: () => B.HANG, yaw: 0.3, line: toTie };
  if (to === CLOUD) return { seconds: 0.75, x: both, y: both, bow: { x: 0, y: -0.25 }, pose: () => B.SWING, yaw: 0.9, line: toTie };
  // Down a layer: swings out through the ring on a line from its far side.
  if (inRings(from) && inRings(to) && to > from) {
    const layer = from - RING;
    return { seconds: 1.15, x: both, y: easeIn(1.6), bow: { x: 0.65, y: -0.1 }, pose: (s) => (s < 0.8 ? B.SWING : B.FALL), yaw: 0.9, line: () => ringPoint(layer, 268) };
  }
  // Up a layer: hauled up by one.
  if (inRings(from) && inRings(to)) {
    const layer = Math.max(0, to - RING);
    return { seconds: 0.8, x: both, y: easeOut(1.8), bow: { x: -0.1, y: -0.35 }, pose: (s) => (s < 0.75 ? B.PULL : B.FALL), yaw: 0.4, line: () => ringPoint(layer, 268) };
  }
  return { seconds: 0.8, x: both, y: easeIn(1.5), bow: { x: 0.1, y: -0.4 }, pose: (s) => (s < 0.8 ? B.TUCK : B.FALL), yaw: 0.5, flips: inRings(to) ? 1 : 0 };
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
let move: { way: Way; to: number; s: number; from: Point } | null = null;
// The sway on the line: angle and speed.
let sway = 0;
let swaySpeed = 0;
let rope = 0;
let ropeEnd: Point = { x: 0, y: 0 };
let lastScroll = 0;
/** Whether he's in this part of the page, in either half. */
let here = false;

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
const restAt = (at: number, drop: number, body: ReturnType<typeof B.reach>): Point => {
  const h = tall();
  if (at === BELOW) return { x: hips.x || page!.strip, y: innerHeight + h };
  if (at === ABOVE) return { x: hips.x, y: -h * 1.4 };
  if (hangs(at)) {
    const top = tie(at);
    const length = holdY(at) + drop * h - top.y;
    return { x: top.x + Math.sin(sway) * length - body.hand.x * h, y: top.y + Math.cos(sway) * length + body.hand.y * h };
  }
  if (at === LEDGE) return { x: ledgeX(), y: page!.skillsRule - window.scrollY + body.sole * h };
  const layer = at - RING;
  const p = ringPoint(layer, PERCH[layer]);
  // Sitting on the last one: the seat, not the soles.
  return layer === RINGS - 1 ? { x: p.x, y: p.y - h * 0.05 } : { x: p.x, y: p.y + body.sole * h };
};

const begin = (to: number) => {
  // Coming in, start just past the edge of the window at the right place.
  if (stop === BELOW || stop === ABOVE) {
    const h = tall();
    const fromTop = stop === ABOVE || !hangs(to) || page!.aboutRule - window.scrollY < 0;
    if (fromTop) stop = ABOVE;
    hips.x = to === BELOW || to === ABOVE ? hips.x : hangs(to) ? tie(to).x : to === LEDGE ? ledgeX() : ringPoint(to - RING, PERCH[to - RING]).x;
    hips.y = fromTop ? -h * 1.4 : innerHeight + h;
    sway = swaySpeed = 0;
  }
  move = { way: way(stop, to), to, s: 0, from: { ...hips } };
};

const draw = (settled: boolean, pitch: number): Drawn => {
  const h = tall();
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
    settled,
  };
};

const update = (dt: number): Drawn => {
  if (!page) page = measure();
  const goal = page ? wanted() : BELOW;
  if (!page) return draw(true, 0);

  // Paused: no motion of his own, only the right place to be, held still.
  if (motionPaused()) {
    stop = goal;
    move = null;
    since = STILL + 1;
    sway = swaySpeed = 0;
    const b = bit(stop, since);
    pose = { ...b.pose };
    yaw = b.yaw;
    lean = b.roll ?? 0;
    rope = hangs(stop) ? 1 : 0;
    if (rope) ropeEnd = tie(stop);
    Object.assign(hips, restAt(stop, b.drop ?? 0, B.reach(pose, yaw, lean, 0)));
    return draw(true, 0);
  }

  const k = (rate: number) => 1 - Math.exp(-rate * dt);
  if (!move && goal !== stop) begin(next(stop, goal));

  // Scrolling past sets him swaying on the line.
  const scrolled = window.scrollY - lastScroll;
  lastScroll = window.scrollY;
  swaySpeed += clamp(scrolled, -60, 60) * 0.0025 * (dt > 0 ? 1 : 0);
  const at = move ? move.to : stop;
  const most = inAbout(at) ? clamp((tall() * 0.11) / Math.max(1, holdY(at) - tie(at).y), 0, 0.16) : 0.16;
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
  let pitch = 0;
  let line: Point | null = null;
  if (move) {
    // Behind the page: quicker.
    const hurry = next(move.to, goal) === move.to || goal === move.to ? 1 : 1.8;
    move.s = Math.min(1, move.s + (dt / move.way.seconds) * hurry);
    const { way: w, s, to, from } = move;
    line = w.line?.() ?? null;
    follow(w.pose(s), k(16));
    yaw += (w.yaw - yaw) * k(12);
    // On a line, the body trails out along it.
    const pulled = line && !inAbout(to) ? 0.5 * Math.atan2(hips.x - line.x, Math.max(1, hips.y - line.y)) : 0;
    lean += ((inAbout(to) ? sway : pulled) - lean) * k(10);
    pitch = (w.flips ?? 0) * TAU * smooth(0.08, 0.92, s);
    const target = restAt(to, 0, B.reach(pose, yaw, lean, pitch));
    const h = tall();
    const bow = Math.sin(Math.PI * s);
    hips.x = from.x + (target.x - from.x) * w.x(s) + (w.bow?.x ?? 0) * h * bow;
    hips.y = from.y + (target.y - from.y) * w.y(s) + (w.bow?.y ?? 0) * h * bow;
    if (s >= 1) {
      if (hangs(to) && !inAbout(stop)) swaySpeed += 0.5;
      stop = to;
      since = 0;
      move = null;
    }
    left = 1;
  } else if (stop !== BELOW && stop !== ABOVE) {
    since += dt;
    const b = bit(stop, since);
    const roll = (b.roll ?? 0) + (hangs(stop) ? sway : 0);
    left = Math.max(follow(b.pose, k(14)), Math.abs(b.yaw - yaw), Math.abs(roll - lean));
    yaw += (b.yaw - yaw) * k(9);
    lean += (roll - lean) * k(12);
    Object.assign(hips, restAt(stop, b.drop ?? 0, B.reach(pose, yaw, lean, 0)));
    line = hangs(stop) ? tie(stop) : null;
    if (since < STILL) left = 1;
    if (hangs(stop)) left = Math.max(left, Math.abs(sway) * 2, Math.abs(swaySpeed));
  }

  // The line shoots out to where it's tied, and back into the hand.
  if (line) ropeEnd = line;
  rope += ((line ? 1 : 0) - rope) * k(line ? 14 : 38);
  if (rope > 0.02 && Math.abs((line ? 1 : 0) - rope) > 0.01) left = 1;

  return draw(left < 0.01 && !move, pitch);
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
  // The rings move with the camera, a little after the scroll.
  onStageLabels((set, points, visible) => {
    if (set !== "skills") return;
    if (visible < 0.05) {
      front.length = 0;
      return;
    }
    const moved = points.some((p, i) => !front[i] || Math.abs(p.x - front[i].x) + Math.abs(p.y - front[i].y) > 0.2);
    points.forEach((p, i) => (front[i] = { x: p.x, y: p.y }));
    if (moved) wakeRunner();
  });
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
    enter: () => {
      lastScroll = window.scrollY;
      // Handed over by the other half: he's already here.
      if (here) return;
      here = true;
      stop = BELOW;
      move = null;
      rope = 0;
    },
    update,
    exit: (next) => {
      here = next === other[id];
    },
    gone: () => here || (!move && (stop === BELOW || stop === ABOVE)),
  };
};
