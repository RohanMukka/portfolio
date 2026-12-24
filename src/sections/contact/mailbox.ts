// The mailbox under Contact's links ("my inbox is always open"). It works
// by itself: a sent message flies in, a copied email comes out as a copy.
// When Runner is on the page he lives in it, and his scene
// (src/runner/scenes/contact.ts) reads what the mailbox is doing and joins
// in. Kept free of three.js and of the runner code, so it also works where he
// doesn't. It draws only while something moves.

import { motionPaused } from "../../lib/motion";

type Point = { x: number; y: number };

/** What is going on in there:
    copy     the door slams, the inside flashes like a photocopier, a copy comes out
    resume   a sheet drops from the resume button
    sending  a paper plane takes off from the form and circles until there's an answer
    sent     it has flown in: the door slams, the flag goes up
    failed   it has run out of air
    knock    someone clicked the box
    post     it rattles, and shoots out whoever is in it (the footer's city) */
export type Act = "copy" | "resume" | "sending" | "sent" | "failed" | "knock" | "post";
export const SECONDS: Record<Act, number> = { copy: 2.9, resume: 3.1, sending: Infinity, sent: 3.6, failed: 2.6, knock: 1.5, post: 1 };
/** Into "post", when he comes flying out. */
export const POSTED_S = 0.45;

export const LAUNCH_S = 0.75;
export const LAP_S = 1;
/** From the top of the last lap into the box. */
export const DIVE_S = 0.32;

export const mailbox = {
  act: null as Act | null,
  /** Seconds into the act. */
  t: 0,
  /** Someone lives here now: the door stands open between acts. */
  home: false,
  /** 0 shut, 1 open. */
  door: 0,
  /** Being typed at, just outside: nothing moves. */
  typing: false,
  /** The pointer is on Send: a message may be coming. */
  aimed: false,
  /** The plane or the sheet, in window pixels, while it's in the air. */
  flying: null as Point | null,
  /** Hears after every change, and once more when all is still. */
  onChange: null as (() => void) | null,
  /** True while anything here is still moving. */
  busy: false,
};

type Parts = { root: HTMLElement; box: HTMLElement; door: HTMLElement; flash: HTMLElement; flag: HTMLElement; copy: HTMLElement; sheet: HTMLElement; plane: HTMLElement };
let parts: Parts | null = null;

let doorSpeed = 0;
let flag = 0;
let flagUp = 0;
let flagSpeed = 0;
let shake = 0;
let shakeSpeed = 0;
/** While sending: the answer, once it's in. */
let answer: "sent" | "failed" | null = null;
/** When the plane left its circle (seconds into "sending"). */
let left = 0;
let from: Point = { x: 0, y: 0 };
let slammed = false;

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const TAU = Math.PI * 2;

/** The box in window pixels: its middle, the sill he sits on, and its scale. */
export const boxAt = () => {
  if (!parts || !parts.root.offsetParent) return null;
  const r = parts.root.getBoundingClientRect();
  if (!r.width) return null;
  return { x: r.left + r.width / 2, sill: r.top + r.height * SILL, top: r.top, bottom: r.bottom, s: r.width / WIDE };
};
/** The drawing's size, and how far down it the sill is. */
export const WIDE = 150;
export const HIGH = 156;
const SILL = 99 / HIGH;
/** How far the door falls open, in degrees: it sticks out like a tongue. */
const OPEN = 122;

export const setHome = (home: boolean) => {
  if (mailbox.home === home) return;
  mailbox.home = home;
  kick();
};
/** Something heavy landed in it, or left it. */
export const bump = (speed: number) => {
  shakeSpeed += speed;
  kick();
};

/** Starts an act, from a point of the window if it comes from one. */
export const play = (act: Act, at?: DOMRect) => {
  if (!parts || !boxAt()) return;
  if (motionPaused()) {
    if (act === "sent") flag = flagUp = 1;
    draw();
    return;
  }
  // The plane is already up: its answer is in, and it flies on to it.
  if (mailbox.act === "sending" && (act === "sent" || act === "failed")) {
    answer = act;
    return kick();
  }
  if (mailbox.act === "sending") return;
  mailbox.act = act;
  mailbox.t = 0;
  slammed = false;
  answer = null;
  left = 0;
  if (act === "sending") flagUp = 0;
  if (at) from = { x: at.left + at.width / 2, y: at.top + at.height / 2 };
  kick();
};
export const setTyping = (typing: boolean) => {
  if (mailbox.typing === typing) return;
  mailbox.typing = typing;
  mailbox.onChange?.();
};

export const aim = (on: boolean) => {
  mailbox.aimed = on;
  mailbox.onChange?.();
};

// ---- where things fly ----

const bezier = (a: Point, b: Point, c: Point, d: Point, t: number): Point => {
  const u = 1 - t;
  const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: a.x * k[0] + b.x * k[1] + c.x * k[2] + d.x * k[3], y: a.y * k[0] + b.y * k[1] + c.y * k[2] + d.y * k[3] };
};
/** The circle it waits in: the empty space under the links, left of the box. */
const circle = () => {
  const b = boxAt()!;
  return { x: b.x - 200 * b.s, y: b.sill - 12 * b.s, rx: 92 * b.s, ry: 34 * b.s };
};
const lap = (t: number): Point => {
  const c = circle();
  // From the bottom, clockwise: left, up, and back over the top.
  const a = Math.PI / 2 + ((t - LAUNCH_S) / LAP_S) * TAU;
  return { x: c.x + Math.cos(a) * c.rx, y: c.y + Math.sin(a) * c.ry };
};
/** Its face, when he's sitting in it. */
const inside = (): Point => {
  const b = boxAt()!;
  return { x: b.x, y: b.sill - 34 * b.s };
};
const planeAt = (t: number): Point => {
  const c = circle();
  const b = boxAt()!;
  if (t < LAUNCH_S) {
    const s = t / LAUNCH_S;
    const reach = c.rx * 0.55 * (LAUNCH_S * TAU) / LAP_S / 3;
    return bezier(from, { x: from.x + 50 * b.s, y: from.y + 100 * b.s }, { x: c.x + reach * 2.4, y: c.y + c.ry }, { x: c.x, y: c.y + c.ry }, s ** 1.25);
  }
  if (!left || t < left) return lap(t);
  const s = (t - left) / DIVE_S;
  const top = lap(left);
  if (answer === "sent") {
    const to = inside();
    return { x: top.x + (to.x - top.x) * s ** 1.3, y: top.y + (to.y - top.y) * s ** 1.6 };
  }
  // Out of air: one last hop, then the nose drops.
  const far = Math.min(1, s / 2.6);
  return { x: top.x + c.rx * 0.9 * (1 - (1 - far) ** 2), y: top.y - 26 * b.s * Math.sin(Math.PI * Math.min(1, far * 1.6)) * (far < 0.625 ? 1 : 0) + (b.bottom - top.y) * far ** 3 };
};
/** The sheet from the resume button: side to side, down onto his face. */
const SHEET_S = 1.05;
const sheetAt = (t: number): Point => {
  const to = inside();
  const s = clamp(t / SHEET_S);
  return { x: from.x + (to.x - from.x) * smooth(0, 1, s) + Math.sin(s * Math.PI * 3) * 26 * (1 - s), y: from.y + (to.y - from.y) * s ** 0.7 + 14 * (1 - s) };
};

// ---- each frame ----

const wantsDoor = () => {
  const { act, t, home } = mailbox;
  // Empty, it opens only for what comes in or out.
  switch (act) {
    case "copy":
      return t < 0.14 ? home : t > 1.25 && t < 2.6 ? true : t >= 2.6 ? home : false;
    case "resume":
      return home || (t > 0.5 && t < 1.5);
    case "sending":
      return home || t > LAUNCH_S * 0.6;
    case "sent":
      return t < 0.5 ? true : t < 1.6 ? false : home;
    case "knock":
      return t < 0.95 ? false : home;
    case "post":
      return t > POSTED_S - 0.06 && t < 0.75;
    default:
      return home;
  }
};

const place = (el: HTMLElement, at: Point | null, turn: number, scale = 1) => {
  if (!at) {
    el.style.display = "none";
    return;
  }
  const b = parts!.root.getBoundingClientRect();
  el.style.display = "";
  el.style.transform = `translate3d(${(at.x - b.left).toFixed(1)}px,${(at.y - b.top).toFixed(1)}px,0) translate(-50%,-50%) rotate(${turn.toFixed(3)}rad) scale(${scale.toFixed(3)})`;
};

const draw = () => {
  if (!parts) return;
  const { act, t, door } = mailbox;
  const b = boxAt();
  if (!b) return;
  parts.box.style.transform = `rotate(${(shake * 7).toFixed(2)}deg)`;
  // Hinged along the sill: shut it stands in the opening, open it hangs.
  parts.door.style.transform = `perspective(520px) rotateX(${(-door * OPEN).toFixed(1)}deg)`;
  parts.door.parentElement!.style.zIndex = door > 0.9 ? "0" : "41";
  // It turns on its pin, towards you: seen from the front, it flips over.
  parts.flag.style.transform = `scaleY(${(-Math.cos(flag * Math.PI)).toFixed(3)})`;
  const bright = act === "copy" ? smooth(0.32, 0.42, t) * (1 - smooth(1.15, 1.3, t)) : 0;
  parts.flash.style.opacity = bright.toFixed(2);
  parts.flash.style.transform = `translateX(${(-60 + 120 * (0.5 - 0.5 * Math.cos(clamp((t - 0.38) / 0.8) * TAU))).toFixed(1)}px)`;
  // The copy: up out of the box, held up, and back in.
  const out = act === "copy" ? smooth(1.35, 1.6, t) * (1 - smooth(2.3, 2.55, t)) : 0;
  parts.copy.style.visibility = out > 0.01 ? "visible" : "hidden";
  parts.copy.style.transform = `translateY(${(100 - out * 76).toFixed(1)}%) rotate(${(-4 + 3 * Math.sin(t * 9) * (1 - smooth(1.6, 2.2, t))).toFixed(2)}deg)`;

  mailbox.flying = null;
  if (act === "sending") {
    const at = planeAt(t);
    const ahead = planeAt(t + 0.02);
    mailbox.flying = at;
    // The icon's own nose points up and to the right.
    const gone = left && answer === "failed" ? smooth(left + DIVE_S * 2.2, left + DIVE_S * 2.6, t) : 0;
    place(parts.plane, at, Math.atan2(ahead.y - at.y, ahead.x - at.x) + Math.PI / 4, 1 - gone);
  } else place(parts.plane, null, 0);
  if (act === "resume" && t < 2.45) {
    const to = inside();
    const at = t < SHEET_S ? sheetAt(t) : { x: to.x + 3 * Math.sin(t * 30) * (1 - smooth(1.6, 1.8, t)), y: to.y + (mailbox.home ? 24 * b.s * smooth(1.75, 1.95, t) : 46 * b.s * smooth(1.05, 1.3, t)) };
    mailbox.flying = t < SHEET_S ? at : null;
    const turn = t < SHEET_S ? Math.cos((t / SHEET_S) * Math.PI * 3) * 0.5 * (1 - t / SHEET_S) : 0.06 * Math.sin(t * 26) * (1 - smooth(1.5, 1.8, t));
    const small = (0.55 + 0.45 * smooth(0, 0.3, t)) * (1 - (mailbox.home ? smooth(2.3, 2.45, t) : smooth(1.1, 1.3, t)));
    place(parts.sheet, small > 0.02 ? at : null, turn, small);
  } else place(parts.sheet, null, 0);
};

const step = (dt: number) => {
  if (mailbox.act) {
    mailbox.t += dt;
    const { act, t } = mailbox;
    if (act === "sending") {
      // Leaves the circle over its top, so it flies on the way it was going.
      if (answer && !left && t > LAUNCH_S) left = LAUNCH_S + LAP_S * (Math.ceil((t - LAUNCH_S) / LAP_S - 0.5) + 0.5);
      if (left && t >= left + (answer === "sent" ? DIVE_S : DIVE_S * 2.6)) {
        mailbox.act = answer;
        mailbox.t = 0;
        if (answer === "sent") {
          flagUp = 1;
          shakeSpeed += 9;
        }
      }
    }
    if (act === "copy" && t > 0.4 && t < 1.15) shakeSpeed += Math.sin(t * 80) * dt * 60;
    if (act === "post" && t < POSTED_S) shakeSpeed += Math.sin(t * 70) * dt * 260 * t;
    if (mailbox.act && mailbox.t >= SECONDS[mailbox.act]) mailbox.act = null;
  }
  for (let rest = dt; rest > 0; rest -= 1 / 120) {
    const d = Math.min(rest, 1 / 120);
    const to = wantsDoor() ? 1 : 0;
    // It falls open and bounces; shut, it slams.
    doorSpeed += ((to - mailbox.door) * (to ? 170 : 420) - doorSpeed * (to ? 11 : 26)) * d;
    mailbox.door += doorSpeed * d;
    if (mailbox.door < 0) {
      mailbox.door = 0;
      if (doorSpeed < -2 && !slammed) {
        slammed = true;
        shakeSpeed += 3;
      }
      doorSpeed = 0;
    }
    if (to) slammed = false;
    const up = mailbox.act === "sent" && mailbox.t < 0.75 ? 0 : flagUp;
    flagSpeed += ((up - flag) * 240 - flagSpeed * 10) * d;
    flag += flagSpeed * d;
    shakeSpeed += (-shake * 420 - shakeSpeed * 13) * d;
    shake += shakeSpeed * d;
  }
  const to = wantsDoor() ? 1 : 0;
  const quiet = Math.abs(to - mailbox.door) + Math.abs(flagUp - flag) + Math.abs(shake) < 0.004 && Math.abs(doorSpeed) + Math.abs(flagSpeed) + Math.abs(shakeSpeed) < 0.03;
  if (quiet && !mailbox.act) {
    mailbox.door = to;
    flag = flagUp;
    shake = doorSpeed = flagSpeed = shakeSpeed = 0;
  }
  return !quiet || mailbox.act !== null;
};

let frame = 0;
let before = 0;
const tick = (now: number) => {
  frame = 0;
  const dt = Math.min(0.05, Math.max(0, now - before) / 1000);
  before = now;
  mailbox.busy = step(dt);
  draw();
  mailbox.onChange?.();
  if (mailbox.busy) frame = requestAnimationFrame(tick);
};
const kick = () => {
  if (!parts) return;
  if (motionPaused()) return settle();
  mailbox.busy = true;
  if (frame) return;
  before = performance.now();
  frame = requestAnimationFrame(tick);
};
/** Straight to where it all ends (motion paused). */
export const settle = () => {
  cancelAnimationFrame(frame);
  frame = 0;
  if (mailbox.act === "sent" || (mailbox.act === "sending" && answer === "sent")) flagUp = 1;
  mailbox.act = null;
  mailbox.busy = false;
  mailbox.door = wantsDoor() ? 1 : 0;
  flag = flagUp;
  shake = doorSpeed = flagSpeed = shakeSpeed = 0;
  draw();
  mailbox.onChange?.();
};

export const mount = (found: Parts) => {
  parts = found;
  draw();
  return () => {
    cancelAnimationFrame(frame);
    frame = 0;
    parts = null;
    mailbox.act = null;
  };
};
