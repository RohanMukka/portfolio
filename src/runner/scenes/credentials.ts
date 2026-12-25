import { motionPaused } from "../../lib/motion";
import { add, clamp, smooth } from "../bit";
import * as B from "../body";
import { crystalMiddle, crystalThere, push, rim, rollOn, spin, stillCrystal, thump, watchCrystal } from "../crystal";
import { runnerHeight, wakeRunner, type Drawn, type Point, type Prop, type Scene } from "../director";
import { DAZED, HANDSTAND, HUG, limp, MOST, run, SPILL_S, STAR, UP } from "../moves/credentials";
import type { Pose } from "../poses";
import { gait, lift } from "../run";

// Runner in Credentials. In on a handstand, on the header's hairline; a
// cartwheel onto the crystal, which is a ball: the page's scroll rolls it and
// he has to run to stay on. Every degree drops a graduation cap on his head
// and every certificate another roll of paper on the pile in his arms.
// Scroll too fast and he goes in, round and round like the washing, and the
// papers go everywhere; when it slows he climbs back out and they rain back.

const TAU = Math.PI * 2;
const NAV = 72;
/** The same angle, within half a turn of 0. */
const near = (a: number) => a - TAU * Math.round(a / TAU);

// ---- the page ----

const offsetTop = (el: HTMLElement) => {
  // Where it comes to rest: the entries slide in.
  let y = 0;
  for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
  return y;
};
const measure = () => {
  const section = document.querySelector<HTMLElement>("#credentials");
  const header = section?.querySelector<HTMLElement>("header");
  const lists = section?.querySelectorAll<HTMLElement>("ol");
  if (!section || !header || lists?.length !== 2) return null;
  const middles = (list: HTMLElement) => [...list.children].map((li) => offsetTop(li as HTMLElement) + (li as HTMLElement).offsetHeight / 2);
  return {
    rule: offsetTop(header) + header.offsetHeight,
    end: offsetTop(section) + section.offsetHeight,
    degrees: middles(lists[0]),
    certificates: middles(lists[1]),
  };
};
let page: ReturnType<typeof measure> = null;

const tall = () => runnerHeight("credentials");
const ruleY = () => (page ? page.rule - window.scrollY : innerHeight * 2);
/** The crystal has gathered and there's room on it. */
const ready = () => crystalThere() > 0.75 && rim(0) > tall() * 0.8;
const passed = (ys: number[], line: number) => ys.filter((y) => y - window.scrollY < innerHeight * line).length;
const capsDue = () => (page ? Math.min(2, passed(page.degrees, 0.72)) : 0);
const rollsDue = () => (page ? Math.min(MOST, passed(page.certificates, 0.92)) : 0);

// ---- Runner now ----

/** hands: upside down on the hairline. hop: between there and the crystal.
    ride: on top of it. in, drum, out: falling into it, going round in it,
    and up out of it. away: bounced off, out of the window. */
type Mode = "hands" | "hop" | "ride" | "in" | "drum" | "out" | "away";
let mode: Mode = "hands";
let since = 0;
const hips: Point = { x: 0, y: 0 };
const from: Point & { roll: number } = { x: 0, y: 0, roll: 0 };
let to: "ride" | "hands" = "ride";
let pose: Pose = { ...B.STAND };
let yaw = 0.2;
let lean = 0; // clockwise
let stride = 0;
let slip = 0; // how far round the crystal he's been carried, clockwise from its top
let under = 0; // how far out his feet are from its middle
let over = 0; // seconds it has been too fast for him
let angle = Math.PI; // in the drum, clockwise from its top
let angleSpeed = 0;
let caps = 0;
let rolls = 0;
let bend = 0;
let bendSpeed = 0;
let spilled = SPILL_S;
let spilledMany = 0;
let lastScroll = 0;
let stretch = 0; // squashed below 0
let stretchSpeed = 0;
let startled = 0; // seconds left of a fright
let pokes = 0;
let strolling = false;
let falling = false; // in from the top, onto his hands

const HOP_S = 0.95;
const IN_S = 0.36;
const OUT_S = 0.72;
const TOO_FAST = 3.8;

const set = (next: Mode) => {
  mode = next;
  since = 0;
  from.x = hips.x;
  from.y = hips.y;
  from.roll = lean;
};
const follow = (next: Pose, k: number) => {
  let left = 0;
  for (const bone of B.BONES) {
    const a = pose[bone] ?? B.STAND[bone]!;
    const b = next[bone] ?? B.STAND[bone]!;
    left = Math.max(left, Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]));
    pose[bone] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  pose.twist = B.twisting(pose, next, k);
  return left;
};

/** The hips above his hands on the hairline, clear of Skills' lists as they
    go by above. */
const onHands = (): Point => {
  const h = tall();
  const { hand } = B.reach(pose, yaw, -lean, 0);
  return { x: Math.max(innerWidth * 0.62, innerWidth / 2 + 205) - hand.x * h, y: ruleY() + hand.y * h - 2 };
};
/** The hips above his feet, `round` the crystal from its top. */
const onCrystal = (round: number, out: number): Point => {
  const h = tall();
  const m = crystalMiddle();
  const legs = -B.reach(pose, yaw, 0, 0).sole * h;
  return { x: m.x + Math.sin(round) * out + Math.sin(lean) * legs, y: m.y - Math.cos(round) * out - Math.cos(lean) * legs };
};

/** The props are made in the model's own units. */
const MODEL = 1 / 1.95;
const ARMS: Prop["offset"] = [0, -0.05, 0.185];
const props = (): Prop[] => {
  const all: Prop[] = [];
  if (caps > 0) all.push({ id: "caps", at: "head", offset: [0, 0.1, 0], scale: MODEL, t: caps });
  if (rolls > 0) all.push({ id: "diplomas", at: "chest", offset: ARMS, turn: [0, 0, -bend], scale: MODEL, t: rolls });
  if (spilled > 0 && spilled < SPILL_S) all.push({ id: "spill", at: "chest", offset: ARMS, scale: MODEL, t: spilledMany + spilled });
  return all;
};

/** What his visor shows, and the sign over his head. */
const feeling = (): Pick<Drawn, "face" | "mark"> => {
  const felt = feels();
  // With a cap on, the sign would be drawn across it.
  return caps > 0 && mode === "ride" ? { face: felt.face } : felt;
};
const feels = (): Pick<Drawn, "face" | "mark"> => {
  const pace = Math.abs(spin.speed);
  if (mode === "drum") return { face: "dizzy" };
  if (mode === "in") return { face: "shocked", mark: "!" };
  if (mode === "hands") return { face: since < 1.7 ? "effort" : "calm" };
  if (mode === "hop" || mode === "out") return { face: "happy" };
  if (mode === "away" || startled > 0) return { face: "shocked", mark: startled > 0 ? "!?" : null };
  if (pace > TOO_FAST * 0.62) return { face: "shocked", mark: "sweat" };
  if (pace > 1.2) return { face: "effort" };
  if (strolling) return { face: "happy", mark: "♪" };
  // Pleased with what has just landed; then with himself.
  if (since < 1.5 || caps % 1 || rolls % 1) return { face: "happy" };
  return { face: caps >= 2 && rolls >= MOST ? "cool" : "calm" };
};

const draw = (settled: boolean): Drawn => {
  const h = tall();
  return { x: hips.x, y: hips.y, anchor: "hips", height: h, yaw, roll: lean, pose, squash: 1 + stretch, lookAt: mode === "ride" ? looking() : null, props: props(), ...feeling(), settled };
};

/** What he's reading: the entry the pointer is on, or the page's own latest. */
const looking = (): Point | null => {
  if (Math.abs(spin.speed) > 1) return null;
  const at = document.querySelector("#credentials ol > li:hover");
  if (at) {
    const r = at.getBoundingClientRect();
    return { x: r.right, y: r.top + r.height / 2 };
  }
  return null;
};

const spill = () => {
  if (rolls < 0.5) return;
  spilledMany = Math.round(rolls);
  spilled = 0;
  rolls = 0;
};

/** Where everything ends up, at once. */
const place = () => {
  stillCrystal();
  mode = ready() ? "ride" : "hands";
  since = 9;
  slip = bend = bendSpeed = stretch = stretchSpeed = startled = 0;
  strolling = false;
  spilled = SPILL_S;
  if (mode === "hands") {
    caps = rolls = 0;
    pose = add(B.STAND, HANDSTAND(0, 1));
    yaw = 0.25;
    lean = Math.PI;
    Object.assign(hips, onHands());
    return;
  }
  caps = capsDue();
  rolls = rollsDue();
  pose = add(B.STAND, rolls ? HUG : {});
  yaw = -0.35;
  lean = 0;
  under = rim(0);
  Object.assign(hips, onCrystal(0, under));
};

const update = (dt: number): Drawn => {
  if (!page) page = measure();
  if (!page) return draw(true);
  if (motionPaused()) {
    place();
    return draw(true);
  }
  const h = tall();
  const k = (rate: number) => 1 - Math.exp(-rate * dt);
  const scrolled = window.scrollY - lastScroll;
  lastScroll = window.scrollY;
  since += dt;
  if (spilled < SPILL_S) spilled += dt;
  let busy = spilled < SPILL_S;

  if (mode !== "hands" && mode !== "hop") push(clamp(scrolled, -140, 140) * 0.011);
  if (rollOn(dt)) busy = true;
  const speed = spin.speed;
  const pace = Math.abs(speed);
  let next: Pose = B.STAND;
  let turnTo = yaw;

  if (mode === "hands") {
    // Down onto his hands, a fight for balance, then still.
    const still = smooth(0.9, 1.7, since);
    next = HANDSTAND(since, still);
    turnTo = 0.25;
    lean = Math.PI + 0.13 * Math.sin(since * 7) * (1 - still);
    follow(next, k(16));
    const at = onHands();
    const drop = falling ? 1 - smooth(0, 1, clamp(since / 0.4) ** 2) : 0;
    hips.x = at.x;
    hips.y = at.y - drop * (at.y + h * 1.4);
    if (since < 1.9) busy = true;
    if (since > 0.75 && ready()) {
      falling = false;
      to = "ride";
      set("hop");
    }
  } else if (mode === "hop") {
    const s = clamp(since / HOP_S);
    const landing = to === "ride" ? (under = rim(0), onCrystal(0, under)) : onHands();
    next = s < 0.12 ? pose : s > 0.86 && to === "ride" ? B.CROUCH : to === "ride" ? STAR : HANDSTAND(0, 1);
    follow(next, k(18));
    turnTo = 0;
    // One cartwheel, the way he's going.
    lean = to === "ride" ? from.roll + (TAU - from.roll) * smooth(0.02, 0.95, s) : from.roll + (-Math.PI - from.roll) * smooth(0.02, 0.95, s);
    const high = Math.max(0, from.y - landing.y) * 0.25 + h * 0.75;
    hips.x = from.x + (landing.x - from.x) * s;
    hips.y = from.y + (landing.y - from.y) * s - high * 4 * s * (1 - s);
    busy = true;
    if (s >= 1) {
      set(to);
      if (to === "ride") {
        lean = 0;
        slip = 0;
        thump(420);
        stretchSpeed = -7;
        push(2.6); // it wasn't expecting him
      } else {
        lean = Math.PI;
        since = 0.8;
      }
    }
  } else if (mode === "ride") {
    // Run to stay on top. The faster it goes, the further it carries him.
    // As fast as the crystal goes by under his feet.
    const steps = gait((pace * under) / h);
    stride += steps.rate * dt;
    slip += (clamp(speed * 0.05, -0.42, 0.42) - slip) * k(7);
    const out = rim(slip);
    // Over the bumps at once, down the far side of them later.
    under += (out - under) * k(out > under ? 30 : 11);
    const hard = clamp(pace / TOO_FAST);
    const going = smooth(0.12, 0.7, pace);
    const crouch = since < 0.22 ? B.CROUCH : null;
    next = crouch ?? (going > 0.05 ? run(stride, steps, hard, rolls < 0.5) : since < 1.5 && !rollsDue() ? B.PROUD : B.STAND);
    if (rolls >= 0.5) next = add(next, HUG);
    if (caps % 1 > 0.05 && caps % 1 < 0.98) next = add(next, { neck: [0, 0.96, -0.2], head: [0, 0.92, -0.38] }); // here it comes
    const left = follow(next, k(crouch ? 18 : 18 + 42 * going));
    // Against the way it rolls; at rest, towards the words.
    turnTo = going > 0.05 ? (speed > 0 ? -1.25 : 1.25) : -0.35;
    lean += (slip * 0.7 - lean) * k(10);
    Object.assign(hips, onCrystal(slip, under + (crouch ? 0 : lift(stride, steps) * going * h)));
    if (left > 0.012 || Math.abs(turnTo - yaw) > 0.01 || Math.abs(slip) > 0.004 || Math.abs(out - under) > 0.3 || since < 0.3) busy = true;

    // What the page has got to: a cap for a degree, a roll for a certificate.
    const calm = pace < 2.8 && since > 0.35 && spilled >= SPILL_S;
    const dueCaps = capsDue();
    const dueRolls = caps >= dueCaps ? rollsDue() : 0;
    const drop = (now: number, due: number, seconds: number, weight: number) => {
      if (now === due || (now < due && !calm && now % 1 === 0)) return now;
      busy = true;
      if (now > due) return Math.max(due, now - dt / (seconds * 0.6));
      const n = Math.min(due, Math.floor(now) + 1, now + dt / seconds);
      if (n % 1 === 0) {
        thump(weight);
        stretchSpeed -= weight * 0.03;
        bendSpeed += weight * 0.01 * (Math.round(n) % 2 ? 1 : -1);
      }
      return n;
    };
    caps = drop(caps, dueCaps, 0.5, 110);
    rolls = drop(rolls, dueRolls, 0.24, 70);

    over = pace > TOO_FAST ? over + dt : 0;
    if (over > 0.12) {
      spill();
      set("in");
    } else if (crystalThere() < 0.6 && ruleY() > innerHeight * 0.35 && ruleY() < innerHeight * 1.05) {
      to = "hands";
      spill();
      caps = 0;
      set("hop");
    }
  } else if (mode === "in") {
    // Feet gone from under him, down through the top.
    const s = clamp(since / IN_S);
    const m = crystalMiddle();
    angle = Math.PI - Math.sign(speed) * 0.6;
    const low = rim(angle) - h * 0.36;
    follow(limp(stride), k(20));
    lean += Math.sign(speed) * 9 * dt;
    hips.x = from.x + (m.x + Math.sin(angle) * low - from.x) * s;
    hips.y = from.y + (m.y - Math.cos(angle) * low - from.y) * s * s;
    busy = true;
    if (s >= 1) {
      under = low;
      angleSpeed = speed * 0.4;
      thump(260);
      set("drum");
    }
  } else if (mode === "drum") {
    // Carried up the side, and down again: like the washing.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120);
      angleSpeed += (16 * Math.sin(angle) + 2.1 * (speed - angleSpeed)) * step;
      angle += angleSpeed * step;
    }
    const off = near(angle - Math.PI);
    const slow = pace < 2.2 && Math.abs(off) < 0.6;
    stride += (2 + pace * 1.4) * dt;
    follow(slow ? DAZED : limp(stride), k(12));
    turnTo = slow ? 0.1 : 0.5;
    if (slow) lean += (off + 0.1 * Math.sin(since * 9) - near(lean)) * k(9) + (near(lean) - lean);
    else lean += (angleSpeed * 0.8 + speed * 0.5) * dt;
    under += (rim(angle) - h * (slow ? 0.17 : 0.36) - under) * k(16);
    const m = crystalMiddle();
    hips.x = m.x + Math.sin(angle) * under;
    hips.y = m.y - Math.cos(angle) * under;
    busy = true;
    if (!slow) since = 0;
    else if (since > 0.55 && pace < 1.5) {
      lean = near(lean);
      thump(200);
      set("out");
    }
  } else if (mode === "away") {
    const s = Math.max(0, since - 0.12);
    follow(s ? STAR : B.CROUCH, k(16));
    lean += (s ? 5 : 0) * dt;
    hips.y = from.y - 1500 * s;
    if (hips.y < -h * 0.3) stillCrystal(); // he's off, and nobody will settle it later
    if (s && rolls > 0) spill();
    busy = true;
  } else {
    // Up out of the top, one fist first.
    const s = clamp(since / OUT_S);
    follow(s < 0.75 ? UP : B.CROUCH, k(18));
    turnTo = 0;
    lean = from.roll * (1 - smooth(0, 0.5, s));
    under = rim(0);
    const landing = onCrystal(0, under);
    hips.x = from.x + (landing.x - from.x) * smooth(0, 1, s);
    const high = Math.max(h * 0.9, (from.y - landing.y) * 0.45 + h * 0.35);
    hips.y = from.y + (landing.y - from.y) * s - high * 4 * s * (1 - s);
    busy = true;
    if (s >= 1) {
      slip = lean = 0;
      thump(330);
      stretchSpeed = -6;
      set("ride");
    }
  }
  yaw += (turnTo - yaw) * k(11);

  for (let left = dt; left > 0; left -= 1 / 120) {
    const step = Math.min(left, 1 / 120);
    stretchSpeed += (-420 * stretch - 22 * stretchSpeed) * step;
    stretch = clamp(stretch + stretchSpeed * step, -0.35, 0.3);
  }
  if (Math.abs(stretch) > 0.004 || Math.abs(stretchSpeed) > 0.05) busy = true;
  else stretch = stretchSpeed = 0;
  if (startled > 0) {
    startled -= dt;
    busy = true;
  }
  if (Math.abs(speed) < 0.05 || scrolled) strolling = false;

  // The pile sways behind the crystal's own turning.
  const wanted = clamp(-speed * 0.09, -0.6, 0.6);
  for (let left = dt; left > 0; left -= 1 / 120) {
    const step = Math.min(left, 1 / 120);
    bendSpeed += (60 * (wanted - bend) - 9 * bendSpeed) * step;
    bend += bendSpeed * step;
  }
  if (rolls > 0 && (Math.abs(bend - wanted) > 0.004 || Math.abs(bendSpeed) > 0.02)) busy = true;
  return draw(!busy);
};

let started = false;
const start = () => {
  if (started) return;
  started = true;
  page = measure();
  watchCrystal();
  new ResizeObserver(() => {
    page = measure();
    wakeRunner();
  }).observe(document.body);
  // A click on the crystal spins it, off to that side. (One on him is his:
  // poke().)
  addEventListener("click", (e) => {
    if (!here || mode === "hands" || mode === "hop" || mode === "away" || motionPaused()) return;
    if (e.target instanceof Element && e.target.closest("a, button, input, li, header, [data-cursor]")) return;
    const m = crystalMiddle();
    const x = e.clientX - m.x;
    if (Math.hypot(x, e.clientY - m.y) > rim(0) * 1.15) return;
    push(x < 0 ? -4 : 4);
    wakeRunner();
  });
};
let here = false;

/** Someone else is moving him now (travel.ts): leave the crystal be. */
const handOver = () => {
  if (!here) return;
  here = false;
  stillCrystal();
};

/** A spot as it would be drawn, without moving him there. */
const spot = (which: () => void): Drawn => {
  const kept = { mode, since, x: hips.x, y: hips.y, pose, yaw, lean, slip, under, caps, rolls, bend, bendSpeed, spilled, stretch };
  stretch = 0;
  handOver();
  which();
  const d = draw(true);
  ({ mode, since, pose, yaw, lean, slip, under, caps, rolls, bend, bendSpeed, spilled, stretch } = kept);
  hips.x = kept.x;
  hips.y = kept.y;
  return d;
};
const handsSpot = () => {
  caps = rolls = 0;
  mode = "hands";
  yaw = 0.25;
  lean = Math.PI;
  pose = add(B.STAND, HANDSTAND(0, 1));
  Object.assign(hips, onHands());
};
const topSpot = () => {
  mode = "ride";
  caps = capsDue();
  rolls = rollsDue();
  bend = 0;
  spilled = SPILL_S;
  pose = add(B.STAND, rolls ? HUG : {});
  yaw = -0.35;
  lean = slip = 0;
  under = rim(0);
  Object.assign(hips, onCrystal(0, under));
};

const scene: Scene = {
  id: "credentials",
  wants: () => {
    start();
    if (!page) return 0;
    return ruleY() < innerHeight * 0.92 && page.end - window.scrollY > innerHeight * 0.92 ? 1 : 0;
  },
  /** On his hands on the header's hairline. */
  start: () => spot(handsSpot),
  /** On top of the crystal, with all he has collected. */
  end: () => spot(topSpot),
  enter: (cameFrom, placed = false) => {
    here = true;
    lastScroll = window.scrollY;
    over = startled = pokes = stretch = stretchSpeed = 0;
    strolling = false;
    const below = cameFrom === "contact" || cameFrom === "footer";
    if (below || ruleY() < NAV + tall()) {
      topSpot();
      // Brought as far as the hairline, which has gone by: that's no place on
      // the crystal either.
      const there = placed && below;
      set(there ? "ride" : "out");
      if (!there) {
        // Nobody brought him: in from above.
        from.y = -tall() * 1.4;
        since = OUT_S * 0.5;
        caps = rolls = 0;
      }
    } else {
      handsSpot();
      set("hands");
      falling = !placed;
    }
  },
  update,
  exit: () => {
    // Off it like a trampoline, out of the top (unless he's taken from here).
    here = false;
    set("away");
    thump(700);
  },
  gone: () => mode === "away" && hips.y < -tall(),
  // Poked: he jumps, and so does the pile. The third time it's gone.
  poke: () => {
    if (mode !== "ride") return;
    pokes++;
    startled = 0.9;
    stretchSpeed = 6;
    thump(220);
    bendSpeed += pokes % 2 ? 4 : -4;
    if (pokes % 3 === 0) spill();
  },
  // Nobody about: a little stroll on it, with music.
  bored: () => {
    if (mode !== "ride") return;
    strolling = true;
    push(1.9);
  },
};
export default scene;
