import { motionPaused } from "../../lib/motion";
import { bump, boxAt, mailbox, play, setHome } from "../../sections/contact/mailbox";
import { stageState, turnWheel, wheel } from "../../stage/store";
import { smooth } from "../bit";
import * as B from "../body";
import { gait, lift, stride } from "../run";
import * as C from "../moves/contact";
import { runnerHeight, wakeRunner, type Drawn, type Scene } from "../director";
import type { Pose, Vec3 } from "../poses";

// Runner in Contact. First the ring round "Let's talk." is a hamster wheel:
// he runs in it, it runs faster, and it takes him all the way round. As the
// form comes up he drops down the gap beside it into the mailbox ("my inbox
// is always open") and lives there: he copies the email, reads the resume
// and catches the message (mailbox.ts says what is going on). While someone
// types he covers his eyes and nothing moves.

type Point = { x: number; y: number };
type Stop = "ring" | "box";

const NAV = 72;
const TAU = Math.PI * 2;
const tall = () => runnerHeight("contact");

// ---- the page ----

let heading: HTMLElement | null = null;
/** The ring in window pixels, as the stage draws it (placeRing in stage/scene.ts). */
const ringAt = () => {
  if (!heading?.isConnected) heading = document.querySelector<HTMLElement>("[data-ring]");
  if (!heading) return null;
  const r = heading.getBoundingClientRect();
  const radius = Math.max(r.width * 0.54, r.height * 1.1);
  // Measured without the slide it comes in with.
  const line = heading.nextElementSibling as HTMLElement | null;
  const under = line ? r.top + line.offsetTop + line.offsetHeight - heading.offsetTop : 0;
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  // Does he fit between the line under the heading and the ring?
  return { x, y, r: radius, roomy: y + radius - tall() * 1.02 > under };
};

/** The stage has this much of the ring together before he sets foot in it. */
const GATHERING = 4.55;
const WHOLE = 4.93;
let stop: Stop | null = null;
let timer = 0;
const wanted = (): Stop | null => {
  const box = boxAt();
  const vh = window.innerHeight;
  if (box && box.bottom < vh + (stop === "box" ? 40 : -4)) return box.sill > NAV + tall() * 0.6 ? "box" : null;
  const ring = ringAt();
  if (!ring?.roomy) return null;
  const low = ring.y + ring.r;
  // On a low window the menu stops with its foot just under the edge.
  if (low > vh + (stop === "ring" ? 60 : tall() * 0.45) || low < NAV + tall()) return null;
  // The points gather into the ring a little after the page has stopped, and
  // nothing on the page moves then: ask again shortly.
  if (stop !== "ring" && stageState.chapter < GATHERING) {
    clearTimeout(timer);
    timer = window.setTimeout(wakeRunner, 150);
    return null;
  }
  return "ring";
};

// ---- Runner now ----

const hips: Point = { x: 0, y: 0 };
let pose: Pose = { ...B.STAND };
let yaw = 0;
let lean = 0;
let pitch = 0;
/** Seconds at this stop. */
let since = 0;
/** The ride has been had this visit. */
let ran = false;
/** Seconds of coming in by himself still to go. */
let coming = 0;
let bored = -1;
/** Where his hips were, measured from the ring's lowest point. */
let aboveRing = 0;
let landed = false;
let fall: { s: number; from: Point } | null = null;
let leaving: { v: number } | null = null;
let spin = 0;
/** How many steps he has run. */
let steps = 0;
let lastScroll = 0;
let pointer: Point | null = null;

const near = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
/** Eases the body toward a pose; returns how far is left. */
const follow = (to: Pose, k: number) => {
  let left = 0;
  for (const bone of B.BONES) {
    const a = pose[bone]!;
    const b = to[bone]!;
    pose[bone] = [0, 1, 2].map((i) => {
      left = Math.max(left, Math.abs(b[i] - a[i]));
      return a[i] + (b[i] - a[i]) * k;
    }) as Vec3;
  }
  pose.twist = B.twisting(pose, to, k);
  return left;
};
type Show = Pick<Drawn, "lookAt" | "face" | "mark" | "squash">;
const draw = (settled: boolean, more: Show = {}): Drawn => ({ x: hips.x, y: hips.y, anchor: "hips", height: tall(), yaw, roll: -lean, pitch, pose, settled, ...more });

// ---- the wheel ----

/** The act in the ring, `t` seconds in: how fast it turns (radians a second),
    where he is in it (radians from the bottom, right is positive), how. */
const TRIP = 1.75;
const LANDS = 2.95;
const WHEEL_S = 4.5;
const COMING_S = 1;
const wheelAct = (t: number) => {
  const speed = t < 0.3 ? 0 : t < LANDS ? 1.4 + 4.2 * smooth(0.7, TRIP, t) : 5.6 * (1 - smooth(LANDS, LANDS + 0.6, t));
  if (t < TRIP) {
    // Gains on it, holds it, loses it.
    return { speed, at: 0.16 * smooth(0.3, 0.8, t) - 0.62 * smooth(1, TRIP, t) ** 1.4, ball: false };
  }
  if (t < LANDS) {
    const s = (t - TRIP) / (LANDS - TRIP);
    return { speed, at: -0.46 - (TAU - 0.46) * (0.75 * s + 0.25 * s * s), ball: true };
  }
  // Slides up the other side a little, and back.
  const u = t - LANDS;
  return { speed, at: -0.3 * Math.exp(-3.2 * u) * Math.sin(6 * u), ball: false };
};

const inRing = (dt: number): Drawn => {
  const ring = ringAt()!;
  const h = tall();
  if (coming > 0) {
    // Falls in past the ring's right side and rolls down the inside of it.
    coming = Math.max(0, coming - dt);
    const s = 1 - coming / COMING_S;
    const at = s < 0.4 ? Math.PI / 2 : (Math.PI / 2) * (1 - smooth(0.4, 1, s) ** 0.9);
    const r = ring.r - 0.3 * h;
    lean = at;
    hips.x = ring.x + Math.sin(at) * r;
    hips.y = s < 0.4 ? -h + (ring.y + h) * (s / 0.4) ** 1.6 : ring.y + Math.cos(at) * r;
    pitch += 13 * dt;
    follow(B.TUCK, near(20, dt));
    return draw(false, { face: "shocked" });
  }
  const t = since;
  // Waits for the ring to be whole.
  if (ran || t > 0 || stageState.chapter > WHOLE) since += dt;
  const act = !ran && t < WHEEL_S;
  if (!act) ran = true;

  // After the act the page's scrolling turns it, and he keeps up.
  const scrolled = window.scrollY - lastScroll;
  lastScroll = window.scrollY;
  const push = dt > 0 ? Math.max(-9, Math.min(9, scrolled / dt / ring.r)) : 0;
  spin += (push - spin) * near(push ? 10 : 5, dt);
  if (Math.abs(spin) < 0.02 && !push) spin = 0;
  const now = act ? wheelAct(t) : { speed: spin, at: -0.05 * spin, ball: false };
  /** His hips from the ring, in heights, over what his legs take up. */
  let off = 0;
  if (dt) turnWheel(wheel.turn + now.speed * dt);

  let left: number;
  const fast = Math.abs(now.speed);
  const way = now.speed < 0 ? -1 : 1;
  if (now.ball) {
    left = follow(t < TRIP + 0.12 ? B.FALL : B.TUCK, near(18, dt));
    pitch -= 15 * dt;
    yaw += (1.2 - yaw) * near(12, dt);
  } else {
    // Whole turns are the same as none: he gets up from the nearest one.
    pitch = pitch % TAU;
    if (pitch < -Math.PI) pitch += TAU;
    if (pitch > Math.PI) pitch -= TAU;
    pitch += -pitch * near(14, dt);
    const dizzy = act && t > LANDS;
    if (dizzy) {
      const k = 1 - smooth(3.6, 4.4, t);
      left = follow(k > 0.02 ? C.dizzy(t, k) : B.STAND, near(14, dt));
      yaw += (0.15 - yaw) * near(6, dt);
    } else if (fast > 0.35) {
      const going = gait((fast * ring.r) / h);
      steps += going.rate * dt;
      left = follow(stride(steps, going) as typeof pose, near(18 + 42 * smooth(0.35, 1.6, fast), dt)); // slower at speed, and his feet slide
      off += lift(steps, going);
      yaw += (1.2 * way - yaw) * near(12, dt);
    } else {
      left = follow(act ? B.PEER : B.STAND, near(12, dt));
      yaw += ((act ? 0.5 : 0.15) - yaw) * near(8, dt);
    }
  }
  const { sole } = B.reach(pose, yaw, 0, 0);
  off = now.ball ? 0.3 : off - sole;
  lean = now.at;
  hips.x = ring.x + Math.sin(now.at) * (ring.r - off * h);
  hips.y = ring.y + Math.cos(now.at) * (ring.r - off * h);
  aboveRing = hips.y - ring.y - ring.r;
  const settled = !act && spin === 0 && left < 0.01 && Math.abs(pitch) < 0.01;
  const show: Show = !act
    ? { lookAt: spin ? null : pointer, face: fast > 2 ? "effort" : "calm" }
    : t < 0.55
      ? { face: "shocked" }
      : t < 1.3
        ? { face: "happy" }
        : t < TRIP
          ? { face: "effort" }
          : t < LANDS
            ? { face: "shocked" }
            : t < 4.2
              ? { face: "dizzy", squash: 1 - 0.22 * Math.exp(-7 * (t - LANDS)) }
              : {};
  return draw(settled, show);
};

// ---- the mailbox ----

/** From the sill up to his hips, in heights. */
const SEAT = 0.075;
const FALL_S = 0.85;
const WAVE_S = 1.9;
const BORED_S = 2.6;

/** What he does in the box; `sit` seconds after getting there. */
const inside = (sit: number): { pose: Pose; rate?: number; pitch?: number; yaw?: number } & Show => {
  const { act, t, door, typing, aimed, flying } = mailbox;
  switch (act) {
    case "copy":
      if (t < 0.12) return { pose: B.FALL, rate: 24, face: "shocked", mark: "!" };
      if (t < 1.3) return { pose: C.CURLED, rate: 30 };
      if (t < 2.5) return { pose: C.HOLD, face: "happy" };
      break;
    case "resume":
      if (t < 1.05) return { pose: C.READY, lookAt: flying, face: "love" };
      if (t < 1.75) return { pose: C.flail(t), rate: 26, face: "shocked", mark: "!?" };
      if (t < 2.45) return { pose: C.reading(t) };
      return { pose: C.THUMB, face: "wink" };
    case "sending":
      // It comes by under his feet first.
      return { pose: t > 0.45 && t < 1 ? C.FEET_UP : C.READY, lookAt: flying, rate: 16, face: t > 0.45 && t < 1 ? "shocked" : "effort" };
    case "sent":
      if (t < 0.5) return { pose: C.kick(t), pitch: -1.25, rate: 26, face: "shocked" };
      if (t < 1.6) return { pose: C.CURLED, rate: 30 };
      if (t < 2.9) return { pose: C.cheer(t), rate: 18, face: "happy", mark: "♥" };
      break;
    case "failed":
      if (t < 1.9) return { pose: C.shrug(t), face: "sad", mark: "?" };
      break;
    case "knock":
      if (t < 1) return { pose: C.CURLED, rate: 30 };
      break;
  }
  if (door < 0.55) return { pose: C.CURLED, rate: 30 };
  if (typing) return { pose: C.COVER };
  if (aimed) return { pose: C.READY, face: "effort", lookAt: pointer };
  if (sit < WAVE_S) return { pose: C.wave(sit), face: "happy", lookAt: pointer };
  if (bored >= 0) return { pose: C.PEEK, mark: "…", yaw: 0.75 * Math.sin(Math.min(bored / BORED_S, 1) * TAU) };
  return { pose: C.SEATED, lookAt: pointer };
};

const inBox = (dt: number): Drawn => {
  const h = tall();
  const box = boxAt();
  if (!box) return draw(true);
  const seat = { x: box.x, y: box.sill - h * SEAT };
  since += dt;
  if (fall) {
    fall.s = Math.min(1, fall.s + dt / FALL_S);
    const { s, from } = fall;
    follow(s < 0.62 ? C.dropping(s) : B.TUCK, near(18, dt));
    yaw += (0.1 - yaw) * near(8, dt);
    lean += -lean * near(8, dt);
    pitch += -pitch * near(10, dt);
    const ring = ringAt()!;
    // The ring goes on moving with the page while he falls out of it.
    const top = ring.y + ring.r + from.y;
    hips.x = from.x + (seat.x - from.x) * smooth(0.6, 1, s); // straight down the gap first
    hips.y = top + (seat.y - top) * s ** 1.9;
    if (s >= 1) {
      fall = null;
      landed = true;
      since = 0;
      bump(5);
    }
    return draw(false, { face: "shocked", squash: 1 + 0.18 * smooth(0.2, 0.6, s) * (1 - smooth(0.85, 1, s)) });
  }
  if (bored >= 0 && (bored += dt) > BORED_S) bored = -1;
  const now = inside(since);
  const rate = now.rate ?? 13;
  let left = follow(now.pose, near(rate, dt));
  const to = { pitch: now.pitch ?? 0, yaw: now.yaw ?? 0 };
  left = Math.max(left, Math.abs(to.pitch - pitch), Math.abs(to.yaw - yaw), Math.abs(lean));
  pitch += (to.pitch - pitch) * near(17, dt);
  yaw += (to.yaw - yaw) * near(9, dt);
  lean += -lean * near(9, dt);
  Object.assign(hips, seat);
  const settled = !mailbox.busy && left < 0.01 && bored < 0 && (since > WAVE_S || mailbox.typing);
  // Sitting down hard squashes him for a moment.
  const squash = 1 - 0.3 * Math.exp(-9 * since) * Math.cos(20 * since) * (landed ? 1 : 0);
  return draw(settled, { lookAt: now.lookAt, face: now.face, mark: now.mark, squash });
};

// ---- the scene ----

const onPointer = (e: PointerEvent) => {
  if (e.pointerType !== "touch") pointer = { x: e.clientX, y: e.clientY };
};

const go = (to: Stop, placed = false) => {
  landed = false;
  bored = -1;
  if (stop === "ring" && to === "box") {
    fall = { s: 0, from: { x: hips.x, y: aboveRing } };
    ran = true;
  } else if (to === "box") {
    fall = null;
    pose = { ...C.CURLED };
    yaw = lean = pitch = 0;
  } else {
    pose = { ...B.STAND };
    yaw = 0.15;
    lean = pitch = spin = 0;
    coming = placed ? 0 : COMING_S;
    lastScroll = window.scrollY;
  }
  setHome(to === "box");
  stop = to;
  since = 0;
};

const update = (dt: number): Drawn => {
  if (leaving) {
    if (stop === "box") {
      follow(C.CURLED, near(30, dt));
      pitch += -pitch * near(20, dt);
      const box = boxAt();
      if (box) Object.assign(hips, { x: box.x, y: box.sill - tall() * SEAT });
    } else {
      leaving.v += innerHeight * 5 * dt;
      hips.y += leaving.v * dt;
      follow(B.FALL, near(14, dt));
    }
    return draw(false);
  }
  const goal = wanted() ?? stop ?? "box";
  if (goal !== stop) {
    // Back up to the ring: the door shuts on him first, then he's up there.
    if (stop === "box" && goal === "ring" && !motionPaused()) {
      if (mailbox.home) setHome(false);
      if (mailbox.door > 0.02) {
        follow(C.CURLED, near(30, dt));
        const box = boxAt();
        if (box) Object.assign(hips, { x: box.x, y: box.sill - tall() * SEAT });
        return draw(false);
      }
    }
    go(goal);
  }
  if (motionPaused()) {
    // No motion of his own, only the right place.
    ran = true;
    fall = null;
    coming = 0;
    since = 9;
    spin = 0;
    pitch = 0;
    pose = stop === "box" ? { ...(mailbox.typing ? C.COVER : C.SEATED) } : { ...B.STAND };
    yaw = stop === "box" ? 0 : 0.15;
    lastScroll = window.scrollY;
  }
  return stop === "ring" ? inRing(dt) : inBox(dt);
};

const scene: Scene = {
  id: "contact",
  wants: () => (wanted() ? 1 : 0),
  enter: (_, placed) => {
    stop = null;
    leaving = null;
    pointer = null;
    mailbox.onChange = wakeRunner;
    window.addEventListener("pointermove", onPointer, { passive: true });
    const first = wanted();
    if (placed && first) go(first, true);
  },
  update,
  // The way in lands him in the ring; there's none out, he shuts the door.
  start: () => {
    const h = tall();
    const ring = ringAt();
    const box = boxAt();
    const at = ring?.roomy || !box ? { x: ring?.x ?? innerWidth / 2, y: (ring?.y ?? 0) + (ring?.r ?? 0) + B.reach(B.STAND, 0.15, 0, 0).sole * h } : { x: box.x, y: box.sill - h * SEAT };
    return { ...at, anchor: "hips", height: h, yaw: 0.15, pose: ring?.roomy || !box ? B.STAND : C.SEATED, settled: true };
  },
  end: () => {
    const h = tall();
    const box = boxAt();
    return { x: box?.x ?? innerWidth / 2, y: (box?.sill ?? innerHeight * 2) - h * SEAT, anchor: "hips", height: h, yaw: 0, pose: C.CURLED, settled: true };
  },
  poke: () => {
    if (stop === "box") play("knock");
    else if (since > WHEEL_S && !coming) {
      // Pushed: round again.
      ran = false;
      since = TRIP - 0.25;
    }
  },
  bored: () => {
    if (stop === "box") bored = 0;
  },
  exit: () => {
    leaving = { v: 0 };
    window.removeEventListener("pointermove", onPointer);
    // The door shuts by itself from here (mailbox.ts), whoever is watching.
    mailbox.onChange = null;
    clearTimeout(timer);
    setHome(false);
  },
  gone: () => {
    if (!leaving || (stop === "box" && mailbox.door > 0.03)) return false;
    if (stop !== "box" && hips.y < innerHeight + tall()) return false;
    stop = null;
    return true;
  },
};

/** In the mailbox he leaves by shutting the door, whatever way across there is. */
export default Object.assign(scene, { leaves: () => stop === "box" });
